import React, { useEffect, useId, useMemo, useRef, useState } from 'react'
import { css } from '@emotion/css'
import { useWaysAi } from '../controller'
import { WaysAiApiError } from '../api'
import { scaledToTyped, typedToScaled } from '../numbers'
import type { ActionValue, ChoiceInput, Field, FileInput, TextInput } from '../types'
import { Icon } from './icons'
import { fromPairs } from '../util'
import { focusRing, ui } from './styles'

/**
 * The text, choice, file and form inputs shared by the tray (an INPUT or
 * CONFIRM button) and the QUESTION, UPLOAD and FORM cards. Each reports a
 * finished `ActionValue`; none sends anything itself.
 */

type Submit = (value: ActionValue) => void

export const SubmitRow: React.FC<{ label: string; disabled?: boolean; busy: boolean; onCancel?: () => void; onSubmit: () => void }> = ({ label, disabled, busy, onCancel, onSubmit }) => (
  <div className={styles.actions}>
    <button type="button" className={`${ui.btn('PRIMARY')} ${styles.grow}`} disabled={disabled || busy} aria-busy={busy || undefined} onClick={onSubmit}>
      {busy ? <span className={ui.spinner} aria-hidden="true" /> : null}
      <span>{label}</span>
    </button>
    {onCancel && (
      <button type="button" className={ui.btn('DEFAULT')} onClick={onCancel}>
        Cancel
      </button>
    )}
  </div>
)

// ─── Text ───────────────────────────────────────────────────────────────────

export const TextEditor: React.FC<{
  input: TextInput
  label: string
  submitLabel: string
  busy: boolean
  error: string | null
  onSubmit: Submit
  onCancel?: () => void
}> = ({ input, label, submitLabel, busy, error, onSubmit, onCancel }) => {
  const [value, setValue] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus({ preventScroll: true }), [])
  const id = useId()
  const send = () => value.trim() && onSubmit({ type: 'TEXT', value: value.trim() })
  return (
    <div className={styles.stack}>
      <label htmlFor={id} className={ui.heading}>{label}</label>
      <input
        id={id}
        ref={ref}
        className={ui.field}
        value={value}
        maxLength={input.maxLength}
        placeholder={input.placeholder ?? undefined}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            send()
          }
        }}
      />
      {input.suggestions.length > 0 && (
        <div className={styles.chips} role="group" aria-label="Suggestions">
          {input.suggestions.map((s) => (
            <button key={s} type="button" className={styles.chip} onClick={() => setValue(s.slice(0, input.maxLength))}>
              {s}
            </button>
          ))}
        </div>
      )}
      {error && <p id={`${id}-err`} className={ui.problem} role="alert">{error}</p>}
      <SubmitRow label={submitLabel} disabled={!value.trim()} busy={busy} onCancel={onCancel} onSubmit={send} />
    </div>
  )
}

// ─── Choice ─────────────────────────────────────────────────────────────────

export const ChoiceEditor: React.FC<{
  input: ChoiceInput
  label: string
  submitLabel: string
  busy: boolean
  error: string | null
  onSubmit: Submit
  onCancel?: () => void
}> = ({ input, label, submitLabel, busy, error, onSubmit, onCancel }) => {
  const [picked, setPicked] = useState<readonly string[]>([])
  const toggle = (v: string) => setPicked((p) => (input.many ? (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]) : [v]))
  return (
    <div className={styles.stack} role={input.many ? 'group' : 'radiogroup'} aria-label={label}>
      <span className={ui.heading}>{label}</span>
      {input.options.map((o) => (
        <button
          key={o.value}
          type="button"
          role={input.many ? 'checkbox' : 'radio'}
          aria-checked={picked.includes(o.value)}
          className={styles.option(picked.includes(o.value))}
          onClick={() => toggle(o.value)}
        >
          <span>{o.label}</span>
          {picked.includes(o.value) && <Icon name="check" size={16} />}
        </button>
      ))}
      {error && <p className={ui.problem} role="alert">{error}</p>}
      <SubmitRow label={submitLabel} disabled={picked.length === 0} busy={busy} onCancel={onCancel} onSubmit={() => onSubmit({ type: 'CHOICE', values: picked })} />
    </div>
  )
}

// ─── File ───────────────────────────────────────────────────────────────────

const mb = (bytes: number): string => (bytes >= 1024 * 1024 ? `${Math.round((bytes / 1024 / 1024) * 10) / 10} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

/** Does `file` fit an `accept` list of MIME types ("image/*", "application/pdf") and extensions (".csv")? */
export const fileAccepted = (file: Pick<File, 'name' | 'type'>, accept: readonly string[]): boolean => {
  if (accept.length === 0) return true
  const name = file.name.toLowerCase()
  return accept.some((a) => {
    const t = a.toLowerCase()
    if (t.startsWith('.')) return name.endsWith(t)
    if (t.endsWith('/*')) return file.type.toLowerCase().startsWith(t.slice(0, -1))
    return file.type.toLowerCase() === t
  })
}

type Picked = { file: File; state: 'ready' | 'uploading' | 'done' | 'failed'; uploadId: string | null; problem: string | null }

/** Picks a file, checks it on the device, uploads it, and hands back the upload id. */
export const useFileUpload = (accept: readonly string[], maxBytes: number) => {
  const waysai = useWaysAi()
  const [picked, setPicked] = useState<Picked | null>(null)
  const choose = async (file: File | null) => {
    if (!file) return
    if (!fileAccepted(file, accept)) return setPicked({ file, state: 'failed', uploadId: null, problem: 'That file type is not accepted here.' })
    if (file.size > maxBytes) return setPicked({ file, state: 'failed', uploadId: null, problem: `That file is too big. The limit is ${mb(maxBytes)}.` })
    setPicked({ file, state: 'uploading', uploadId: null, problem: null })
    try {
      const up = await waysai.api.upload(file)
      setPicked({ file, state: 'done', uploadId: up.uploadId, problem: null })
    } catch (e) {
      const f = e instanceof WaysAiApiError ? e.failure : null
      const problem =
        f?.kind === 'OFFLINE' ? 'No connection. Check your network and choose the file again.'
        : f?.kind === 'HTTP' && f.status === 429 ? 'You have uploaded a lot today. Try again later.'
        : 'The upload did not go through. Choose the file again.'
      setPicked({ file, state: 'failed', uploadId: null, problem })
    }
  }
  return { picked, choose, clear: () => setPicked(null) }
}

export const FileDrop: React.FC<{ accept: readonly string[]; maxBytes: number; label: string; onUploaded: (uploadId: string | null) => void }> = ({ accept, maxBytes, label, onUploaded }) => {
  const { picked, choose, clear } = useFileUpload(accept, maxBytes)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  // Held in a ref so a parent that passes a new function each render cannot re-run this.
  const report = useRef(onUploaded)
  report.current = onUploaded
  useEffect(() => report.current(picked?.state === 'done' ? picked.uploadId : null), [picked])
  return (
    <div className={styles.stack}>
      <input
        ref={input}
        id={id}
        type="file"
        className={ui.srOnly}
        accept={accept.join(',') || undefined}
        tabIndex={-1}
        onChange={(e) => {
          void choose(e.target.files?.[0] ?? null)
          e.target.value = ''
        }}
      />
      <button type="button" className={styles.drop} onClick={() => input.current?.click()} disabled={picked?.state === 'uploading'}>
        <Icon name="upload" size={20} />
        <span>{picked ? picked.file.name : label}</span>
        <small>{accept.length > 0 ? `${accept.join(', ')} · ` : ''}up to {mb(maxBytes)}</small>
      </button>
      {picked?.state === 'uploading' && <p className={ui.note} role="status"><span className={ui.spinner} aria-hidden="true" /> Uploading {picked.file.name}</p>}
      {picked?.state === 'done' && (
        <p className={ui.note} role="status">
          Ready to send.{' '}
          <button type="button" className={styles.link} onClick={clear}>Choose another</button>
        </p>
      )}
      {picked?.problem && <p className={ui.problem} role="alert">{picked.problem}</p>}
    </div>
  )
}

export const FileEditor: React.FC<{
  input: FileInput
  label: string
  submitLabel: string
  busy: boolean
  error: string | null
  onSubmit: Submit
  onCancel?: () => void
}> = ({ input, label, submitLabel, busy, error, onSubmit, onCancel }) => {
  const [uploadId, setUploadId] = useState<string | null>(null)
  return (
    <div className={styles.stack}>
      <span className={ui.heading}>{label}</span>
      <FileDrop accept={input.accept} maxBytes={input.maxBytes} label="Choose a file" onUploaded={setUploadId} />
      {error && <p className={ui.problem} role="alert">{error}</p>}
      <SubmitRow label={submitLabel} disabled={!uploadId} busy={busy} onCancel={onCancel} onSubmit={() => uploadId && onSubmit({ type: 'FILE', uploadId })} />
    </div>
  )
}

// ─── Form ───────────────────────────────────────────────────────────────────

type FormValues = Record<string, string>

/** What a field holds before the person touches it: the server's value, as the form's own text. */
const initialValue = (f: Field): string => {
  if (f.value === null) return ''
  if (f.input.type === 'NUMBER') return scaledToTyped(f.value, f.input.scale)
  return f.value
}

/** The value as CONTRACT 7.4 wants it: NUMBER whole-number string, CHOICE one value or a JSON array, FILE the upload id. */
const wireValue = (f: Field, text: string): string | null => {
  if (text === '') return null
  if (f.input.type === 'NUMBER') return typedToScaled(text, f.input.scale)
  return text
}

const fieldProblem = (f: Field, text: string): string | null => {
  if (text === '') return f.required ? 'This is required.' : null
  if (f.input.type === 'NUMBER') {
    const scaled = typedToScaled(text, f.input.scale)
    if (scaled === null) return `Enter a number with up to ${f.input.scale} decimals.`
  }
  return null
}

const FieldControl: React.FC<{ field: Field; value: string; error: string | null; onChange: (v: string) => void }> = ({ field, value, error, onChange }) => {
  const id = useId()
  const describedBy = [field.hint ? `${id}-hint` : null, error ? `${id}-err` : null].filter(Boolean).join(' ') || undefined
  const { input } = field
  let control: React.ReactNode
  if (input.type === 'CHOICE') {
    const many = input.many
    let chosen: string[] = []
    if (many) {
      try {
        const parsed: unknown = value ? JSON.parse(value) : []
        chosen = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
      } catch {
        chosen = []
      }
    }
    control = (
      <div role={many ? 'group' : 'radiogroup'} aria-labelledby={`${id}-label`} aria-describedby={describedBy} className={styles.stack}>
        {input.options.map((o) => {
          const on = many ? chosen.includes(o.value) : value === o.value
          return (
            <button
              key={o.value}
              type="button"
              role={many ? 'checkbox' : 'radio'}
              aria-checked={on}
              className={styles.option(on)}
              onClick={() => onChange(many ? JSON.stringify(on ? chosen.filter((c) => c !== o.value) : [...chosen, o.value]) : o.value)}
            >
              <span>{o.label}</span>
              {on && <Icon name="check" size={16} />}
            </button>
          )
        })}
      </div>
    )
  } else if (input.type === 'FILE') {
    control = <FileDrop accept={input.accept} maxBytes={input.maxBytes} label="Choose a file" onUploaded={(u) => onChange(u ?? '')} />
  } else if (input.type === 'NUMBER') {
    control = (
      <input
        id={id}
        className={ui.field}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value.replace(/,/g, '').replace(/[^\d.]/g, ''))}
      />
    )
  } else {
    control = (
      <input
        id={id}
        className={ui.field}
        // A secret is never remembered by the browser, spell-checked or shown.
        type={field.secret ? 'password' : 'text'}
        autoComplete={field.secret ? 'new-password' : 'off'}
        spellCheck={false}
        autoCapitalize="off"
        maxLength={input.maxLength}
        placeholder={input.placeholder ?? undefined}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }
  return (
    <div className={styles.stack}>
      <label id={`${id}-label`} htmlFor={input.type === 'CHOICE' || input.type === 'FILE' ? undefined : id} className={styles.label}>
        {field.label}
        {!field.required && <span className={styles.optional}> (optional)</span>}
      </label>
      {control}
      {field.hint && <p id={`${id}-hint`} className={ui.note}>{field.hint}</p>}
      {error && <p id={`${id}-err`} className={ui.problem} role="alert">{error}</p>}
    </div>
  )
}

export const FormFields: React.FC<{
  fields: readonly Field[]
  submitLabel: string
  busy: boolean
  /** From the server: `{ message, field? }`. */
  problem: { message: string; field: string | null } | null
  onSubmit: Submit
  onCancel?: () => void
}> = ({ fields, submitLabel, busy, problem, onSubmit, onCancel }) => {
  const [values, setValues] = useState<FormValues>(() => fromPairs(fields.map((f) => [f.key, initialValue(f)])))
  const [tried, setTried] = useState(false)
  const errors = useMemo(() => fromPairs(fields.map((f) => [f.key, fieldProblem(f, values[f.key] ?? '')])), [fields, values])
  const hasError = Object.values(errors).some(Boolean)
  const submit = () => {
    setTried(true)
    if (hasError) return
    const out: Record<string, string> = {}
    for (const f of fields) {
      const w = wireValue(f, values[f.key] ?? '')
      if (w !== null) out[f.key] = w
    }
    onSubmit({ type: 'FORM', fields: out })
  }
  return (
    <form
      className={styles.stack}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {fields.map((f) => (
        <FieldControl
          key={f.key}
          field={f}
          value={values[f.key] ?? ''}
          error={(tried ? errors[f.key] : null) ?? (problem && problem.field === f.key ? problem.message : null)}
          onChange={(v) => setValues((s) => (s[f.key] === v ? s : { ...s, [f.key]: v }))}
        />
      ))}
      {problem && !problem.field && <p className={ui.problem} role="alert">{problem.message}</p>}
      <SubmitRow label={submitLabel} busy={busy} onCancel={onCancel} onSubmit={submit} />
    </form>
  )
}

const styles = {
  stack: css`
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  `,
  actions: css`
    display: flex;
    gap: 8px;
  `,
  grow: css`
    flex: 1;
  `,
  label: css`
    font-size: 13px;
    font-weight: 600;
    color: var(--wds-fg);
  `,
  optional: css`
    font-weight: 400;
    color: var(--wds-muted);
  `,
  chips: css`
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  `,
  chip: css`
    min-height: 44px;
    padding: 0 12px;
    border-radius: 22px;
    border: 1px solid var(--wds-border);
    background: var(--wds-muted-bg);
    color: var(--wds-fg);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
    ${focusRing}
  `,
  option: (on: boolean) => css`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 44px;
    padding: 0 12px;
    border-radius: 10px;
    border: 1px solid ${on ? 'var(--wds-primary)' : 'var(--wds-border)'};
    background: ${on ? 'var(--wds-primary-soft)' : 'var(--wds-bg)'};
    color: var(--wds-fg);
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
    ${focusRing}
  `,
  drop: css`
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-height: 88px;
    padding: 12px;
    border-radius: 12px;
    border: 1.5px dashed var(--wds-primary-border);
    background: var(--wds-primary-soft);
    color: var(--wds-primary);
    font: inherit;
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
    overflow-wrap: anywhere;
    small { font-size: 11.5px; font-weight: 400; color: var(--wds-muted); }
    &:disabled { opacity: 0.6; cursor: default; }
    ${focusRing}
  `,
  link: css`
    min-height: 44px;
    padding: 0;
    border: none;
    background: none;
    color: var(--wds-primary);
    font: inherit;
    font-weight: 600;
    text-decoration: underline;
    cursor: pointer;
    ${focusRing}
  `,
}
