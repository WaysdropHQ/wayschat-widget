import React, { useEffect, useMemo, useRef, useState } from 'react'
import { css } from '@emotion/css'
import { formatMoney } from '../../lib/money'
import { fromPairs } from '../util'
import { checkRange, groupThousands, pressKey, scaledToTyped, typedComma, typedToScaled } from '../numbers'
import type { ActionValue, NumberInput } from '../types'
import { Icon } from './icons'
import { focusRing, noMotion, ui } from './styles'
import { usePhone } from './usePhone'

type Props = {
  input: NumberInput
  title: string
  submitLabel: string
  busy: boolean
  /** A problem the server named for this value, shown under the display. */
  error: string | null
  onSubmit: (value: ActionValue) => void
  onCancel: () => void
}

const ROW_NONE = ''

const symbolOf = (currency: string): string => {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency
  } catch {
    return currency
  }
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const

/**
 * The keypad. Values are whole-number strings at the input's scale (CONTRACT
 * 7.1): typed text becomes `"250000"` for 2,500.00 and is never a float.
 * Weight is kg at scale 3, so the kg/g switch lives here and nowhere else.
 */
export const NumberPad: React.FC<Props> = ({ input, title, submitLabel, busy, error, onSubmit, onCancel }) => {
  const rows = input.rows.length > 0 ? input.rows : [{ key: ROW_NONE, label: title }]
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [active, setActive] = useState(rows[0]?.key ?? ROW_NONE)
  const [grams, setGrams] = useState(false)
  const [announce, setAnnounce] = useState('')
  const phone = usePhone()
  const refs = useRef<Record<string, HTMLInputElement | null>>({})

  const canSwitchUnit = input.unit === 'WEIGHT' && input.scale === 3
  const decimals = canSwitchUnit && grams ? 0 : input.scale
  const maxInt = Math.min(12, input.max.length)

  const scaledOf = (text: string): string | null => (text === '' ? null : typedToScaled(text, decimals))
  const checks = rows.map((r) => checkRange(scaledOf(typed[r.key] ?? ''), input.min, input.max))
  const ready = checks.every((c) => c === 'OK')
  const firstBad = checks.findIndex((c) => c === 'LOW' || c === 'HIGH')

  useEffect(() => {
    refs.current[active]?.focus({ preventScroll: true })
    // Focus once when the pad opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setRowText = (key: string, text: string) => setTyped((t) => ({ ...t, [key]: text }))

  const press = (key: (typeof KEYS)[number]) => {
    const next = pressKey(typed[active] ?? '', key, decimals, maxInt)
    setRowText(active, next)
    refs.current[active]?.focus({ preventScroll: true })
  }

  const onChange = (key: string, raw: string) => {
    const cleaned = typedComma(groupThousands(typed[key] ?? ''), raw).replace(/,/g, '').replace(/[^\d.]/g, '')
    let text = ''
    for (const ch of cleaned) text = pressKey(text, ch, decimals, maxInt)
    setRowText(key, text)
  }

  const switchUnit = (toGrams: boolean) => {
    if (toGrams === grams) return
    // Keep what was typed: the same weight in the other unit.
    const next: Record<string, string> = {}
    for (const r of rows) {
      const text = typed[r.key] ?? ''
      const scaled = text === '' ? null : typedToScaled(text, grams ? 0 : 3)
      next[r.key] = scaled === null ? '' : toGrams ? scaled : scaledToTyped(scaled, 3)
    }
    setGrams(toGrams)
    setTyped(next)
  }

  const submit = () => {
    if (!ready || busy) return
    const scaledAll = rows.map((r) => scaledOf(typed[r.key] ?? '')) as string[]
    if (input.rows.length === 0) onSubmit({ type: 'NUMBER', value: scaledAll[0] as string })
    else onSubmit({ type: 'NUMBERS', values: fromPairs(input.rows.map((r, i) => [r.key, scaledAll[i] as string])) })
  }

  const unitText = canSwitchUnit ? (grams ? 'g' : 'kg') : input.suffix ?? (input.unit === 'PERCENT' ? '%' : input.unit === 'DAYS' ? 'days' : '')
  const prefix = input.unit === 'MONEY' && input.currency ? symbolOf(input.currency) : ''

  // Say the value once the person pauses, not on every key.
  useEffect(() => {
    const t = setTimeout(() => {
      const text = typed[active] ?? ''
      setAnnounce(text === '' ? '' : `${prefix}${groupThousands(text)} ${unitText}`.trim())
    }, 500)
    return () => clearTimeout(t)
  }, [typed, active, prefix, unitText])

  const limit = (which: 'min' | 'max'): string => {
    const v = input[which]
    if (input.unit === 'MONEY' && input.currency) return formatMoney({ amountMinor: v, currency: input.currency, scale: input.scale })
    return `${groupThousands(scaledToTyped(v, input.scale))}${unitText ? ` ${canSwitchUnit ? 'kg' : unitText}` : ''}`
  }
  const rangeMessage = firstBad >= 0 ? (checks[firstBad] === 'LOW' ? `Enter at least ${limit('min')}.` : `Enter at most ${limit('max')}.`) : null

  return (
    <div className={styles.pad} role="group" aria-label={title}>
      {canSwitchUnit && (
        <div className={styles.unit} role="radiogroup" aria-label="Unit">
          {[false, true].map((g) => (
            <button key={String(g)} type="button" role="radio" aria-checked={grams === g} className={styles.unitBtn(grams === g)} onClick={() => switchUnit(g)}>
              {g ? 'g' : 'kg'}
            </button>
          ))}
        </div>
      )}
      {rows.map((r, i) => (
        <label key={r.key} className={styles.display(active === r.key, checks[i] === 'LOW' || checks[i] === 'HIGH')}>
          {input.rows.length > 0 && <span className={styles.rowLabel}>{r.label}</span>}
          <span className={styles.valueWrap}>
            {prefix && <span className={styles.unit2}>{prefix}</span>}
            <input
              ref={(el) => { refs.current[r.key] = el }}
              className={styles.value}
              inputMode={phone ? (decimals === 0 ? 'numeric' : 'decimal') : window.matchMedia?.('(pointer: coarse)').matches ? 'none' : 'decimal'}
              enterKeyHint="send"
              autoComplete="off"
              spellCheck={false}
              aria-label={input.rows.length > 0 ? r.label : title}
              aria-invalid={checks[i] === 'LOW' || checks[i] === 'HIGH' ? true : undefined}
              aria-describedby={rangeMessage ? 'wds-pad-hint' : undefined}
              placeholder="0"
              value={groupThousands(typed[r.key] ?? '')}
              // Only as wide as what is in it, so the unit or the currency sign sits next to the number.
              style={{ width: `${Math.max(1, groupThousands(typed[r.key] ?? '').length) + 0.5}ch` }}
              onFocus={() => setActive(r.key)}
              onChange={(e) => onChange(r.key, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submit()
                }
              }}
            />
            {unitText && <span className={styles.unit2}>{unitText}</span>}
          </span>
        </label>
      ))}
      <p id="wds-pad-hint" className={rangeMessage || error ? ui.problem : ui.srOnly} role={rangeMessage || error ? 'alert' : undefined}>
        {error ?? rangeMessage}
      </p>
      {/* A phone types numbers with its own keyboard: drawn keys would take half the screen. */}
      {!phone && (
        <div className={styles.keys}>
          {KEYS.map((k) =>
            k === '.' && decimals === 0 ? (
              <span key={k} />
            ) : (
              <button key={k} type="button" className={styles.key} aria-label={k === 'back' ? 'Delete' : k === '.' ? 'Decimal point' : k} onClick={() => press(k)}>
                {k === 'back' ? <Icon name="backspace" size={20} /> : k}
              </button>
            ),
          )}
        </div>
      )}
      <div className={styles.actions}>
        <button type="button" className={`${ui.btn('PRIMARY')} ${styles.send}`} disabled={!ready || busy} aria-busy={busy || undefined} onClick={submit}>
          {busy ? <span className={ui.spinner} aria-hidden="true" /> : <Icon name="send" size={16} />}
          <span>{submitLabel}</span>
        </button>
        <button type="button" className={ui.btn('DEFAULT')} onClick={onCancel}>
          Cancel
        </button>
      </div>
      <span className={ui.srOnly} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}

const styles = {
  pad: css`
    display: flex;
    flex-direction: column;
    gap: 8px;
  `,
  unit: css`
    display: inline-flex;
    align-self: flex-start;
    padding: 2px;
    border-radius: 10px;
    background: var(--wds-muted-bg);
    border: 1px solid var(--wds-border);
  `,
  unitBtn: (on: boolean) => css`
    min-width: 52px;
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: none;
    border-radius: 8px;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    color: ${on ? 'var(--wds-on-primary)' : 'var(--wds-fg)'};
    background: ${on ? 'var(--wds-primary)' : 'transparent'};
    ${focusRing}
  `,
  display: (on: boolean, bad: boolean) => css`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 52px;
    padding: 4px 12px;
    border-radius: 10px;
    background: var(--wds-bg);
    border: 2px solid ${bad ? 'var(--wds-bad)' : on ? 'var(--wds-primary)' : 'var(--wds-border)'};
    cursor: text;
  `,
  rowLabel: css`
    font-size: 13px;
    color: var(--wds-fg);
    min-width: 0;
    overflow-wrap: anywhere;
  `,
  valueWrap: css`
    display: flex;
    align-items: baseline;
    gap: 4px;
    margin-left: auto;
    min-width: 0;
  `,
  value: css`
    min-height: 44px;
    max-width: 180px;
    padding: 0;
    border: none;
    outline: none;
    background: transparent;
    color: var(--wds-fg);
    font: inherit;
    font-size: 22px;
    font-weight: 700;
    text-align: right;
    font-variant-numeric: tabular-nums;
    &::placeholder { color: var(--wds-muted); }
  `,
  unit2: css`
    font-size: 18px;
    font-weight: 700;
    color: var(--wds-muted);
  `,
  keys: css`
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  `,
  key: css`
    min-height: ${44}px;
    border: none;
    border-radius: 8px;
    background: var(--wds-muted-bg);
    color: var(--wds-fg);
    font: inherit;
    font-size: 20px;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    &:hover { filter: brightness(0.96); }
    &:active { filter: brightness(0.92); }
    ${focusRing}
    ${noMotion}
  `,
  actions: css`
    display: flex;
    gap: 8px;
  `,
  send: css`
    flex: 1;
  `,
}
