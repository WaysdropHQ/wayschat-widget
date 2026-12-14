import React, { useId, useState } from 'react'
import { css } from '@emotion/css'
import { useWaysAi } from '../controller'
import { useWaysAiStore } from '../store'
import type { ButtonsCard, ChangesCard, FormCard, LinkCard, QuestionCard, StatsCard, UploadCard } from '../types'
import { ActionButton, ActionRow, ProblemNote } from './ActionButton'
import { ChoiceEditor, FileDrop, FormFields, SubmitRow, TextEditor } from './Editors'
import { Icon } from './icons'
import { cardCss, focusRing, tone, ui } from './styles'
import { NumberPad } from './NumberPad'
import { useProblem } from './useProblem'
import { openLink } from '../links'
import { ItemsCardView } from './ItemsCardView'
import type { Item } from '../types'

// ─── CHANGES ────────────────────────────────────────────────────────────────

export const ChangesCardView: React.FC<{ card: ChangesCard }> = ({ card }) => {
  const id = useId()
  return (
    <section className={styles.card} aria-labelledby={id}>
      <header className={styles.head}>
        <h3 id={id} className={ui.heading}>{card.title}</h3>
        {card.status && <span className={ui.pill(card.status.tone)}>{card.status.label}</span>}
      </header>
      {card.note && <p className={ui.note}>{card.note}</p>}
      <ul className={styles.list}>
        {card.rows.map((row) => (
          <li key={row.id} className={styles.changeRow}>
            <span className={styles.rowTitle}>{row.title}</span>
            {row.changes.map((c, i) => (
              <span key={i} className={styles.change}>
                <span className={styles.changeLabel}>{c.label}</span>
                <span>
                  {c.from !== null && (
                    <>
                      <s className={styles.from}>{c.from}</s>
                      <span className={ui.srOnly}> changes to </span>
                      <span aria-hidden="true" className={styles.arrow}><Icon name="chevron-right" size={12} /></span>
                    </>
                  )}
                  <b className={styles.to}>{c.to}</b>
                </span>
              </span>
            ))}
            {row.note && <span className={ui.note}>{row.note}</span>}
          </li>
        ))}
      </ul>
      <ActionRow actions={card.actions} />
    </section>
  )
}

// ─── STATS ──────────────────────────────────────────────────────────────────

export const StatsCardView: React.FC<{ card: StatsCard }> = ({ card }) => (
  <ul className={styles.stats} aria-label="Numbers">
    {card.tiles.map((t, i) => {
      const inner = (
        <>
          <span className={styles.statLabel}>{t.label}</span>
          <span className={styles.statValue(t.tone)}>{t.value}</span>
          {t.note && <span className={ui.note}>{t.note}</span>}
        </>
      )
      return (
        <li key={i} className={styles.stat}>
          {t.action ? <StatButton action={t.action}>{inner}</StatButton> : <div className={styles.statBody}>{inner}</div>}
          {t.action && <ProblemNote actions={[t.action]} />}
        </li>
      )
    })}
  </ul>
)

const StatButton: React.FC<{ action: StatsCard['tiles'][number]['action'] & object; children: React.ReactNode }> = ({ action, children }) => {
  const waysai = useWaysAi()
  const busy = useWaysAiStore((s) => action.id in s.busy)
  return (
    <button type="button" className={styles.statBtn} aria-label={action.label} aria-busy={busy || undefined} disabled={busy} onClick={() => waysai.tap(action)}>
      {children}
    </button>
  )
}

// ─── BUTTONS (the chips under a reply) ──────────────────────────────────────

export const ButtonsCardView: React.FC<{ card: ButtonsCard }> = ({ card }) => (
  <div className={styles.chips} role="group" aria-label="Quick replies">
    {card.actions.map((a) => (
      <ActionButton key={a.id} action={a} style={a.style === 'DANGER' ? 'DANGER' : 'DEFAULT'} className={styles.chip(a.style === 'PRIMARY')} />
    ))}
    <ProblemNote actions={card.actions} />
  </div>
)

// ─── QUESTION ───────────────────────────────────────────────────────────────

const AboutItem: React.FC<{ item: Item }> = ({ item }) => (
  <ItemsCardView
    card={{ type: 'ITEMS', cardId: `about-${item.id}`, rev: 0, kind: 'OTHER', title: null, note: null, layout: 'LIST', items: [item], selection: null, footer: [] }}
  />
)

export const QuestionCardView: React.FC<{ card: QuestionCard }> = ({ card }) => {
  const waysai = useWaysAi()
  const submit = card.input?.submit
  const { busy, message } = useProblem(submit ? [submit] : [])
  return (
    <section className={styles.card} aria-label={card.step ? `Question ${card.step.index} of ${card.step.total}` : 'Question'}>
      {card.step && (
        <div className={styles.step} aria-hidden="true">
          <span className={styles.stepBar}><span className={styles.stepFill(card.step.index / card.step.total)} /></span>
          <span className={ui.note}>{card.step.index} of {card.step.total}</span>
        </div>
      )}
      {card.about && <AboutItem item={card.about} />}
      {card.answered ? (
        <p className={styles.answered}><Icon name="check" size={16} /> <span>{card.answered}</span></p>
      ) : (
        <>
          {card.choices.length > 0 && <ActionRow actions={card.choices} />}
          {card.input && submit && (
            <QuestionInput accepts={card.input.accepts} busy={busy} error={message} onSubmit={(v) => void waysai.run(submit, v)} />
          )}
        </>
      )}
    </section>
  )
}

const QuestionInput: React.FC<{ accepts: NonNullable<QuestionCard['input']>['accepts']; busy: boolean; error: string | null; onSubmit: (v: Parameters<React.ComponentProps<typeof TextEditor>['onSubmit']>[0]) => void }> = ({ accepts, busy, error, onSubmit }) => {
  switch (accepts.type) {
    case 'NUMBER':
      return <NumberPad input={accepts} title="Your answer" submitLabel="Send" busy={busy} error={error} onSubmit={onSubmit} onCancel={() => undefined} />
    case 'TEXT':
      return <TextEditor input={accepts} label="Your answer" submitLabel="Send" busy={busy} error={error} onSubmit={onSubmit} />
    case 'CHOICE':
      return <ChoiceEditor input={accepts} label="Your answer" submitLabel="Send" busy={busy} error={error} onSubmit={onSubmit} />
    case 'FILE':
      return <QuestionFile accepts={accepts} busy={busy} error={error} onSubmit={onSubmit} />
  }
}

const QuestionFile: React.FC<{ accepts: Extract<NonNullable<QuestionCard['input']>['accepts'], { type: 'FILE' }>; busy: boolean; error: string | null; onSubmit: (v: { type: 'FILE'; uploadId: string }) => void }> = ({ accepts, busy, error, onSubmit }) => {
  const [uploadId, setUploadId] = useState<string | null>(null)
  return (
    <div className={styles.col}>
      <FileDrop accept={accepts.accept} maxBytes={accepts.maxBytes} label="Choose a file" onUploaded={setUploadId} />
      {error && <p className={ui.problem} role="alert">{error}</p>}
      <SubmitRow label="Send" disabled={!uploadId} busy={busy} onSubmit={() => uploadId && onSubmit({ type: 'FILE', uploadId })} />
    </div>
  )
}

// ─── UPLOAD ─────────────────────────────────────────────────────────────────

export const UploadCardView: React.FC<{ card: UploadCard }> = ({ card }) => {
  const waysai = useWaysAi()
  const id = useId()
  const [uploadId, setUploadId] = useState<string | null>(null)
  const { busy, message } = useProblem([card.submit])
  return (
    <section className={styles.card} aria-labelledby={id}>
      <h3 id={id} className={ui.heading}>{card.title}</h3>
      {card.note && <p className={ui.note}>{card.note}</p>}
      <FileDrop accept={card.accept} maxBytes={card.maxBytes} label="Choose a file" onUploaded={setUploadId} />
      {card.template && (
        <button type="button" className={styles.linkBtn} onClick={() => card.template && openLink(card.template.url)}>
          <Icon name="file" size={16} /> {card.template.label}
        </button>
      )}
      {message && <p className={ui.problem} role="alert">{message}</p>}
      <SubmitRow label={card.submit.label} disabled={!uploadId} busy={busy} onSubmit={() => uploadId && void waysai.run(card.submit, { type: 'FILE', uploadId })} />
    </section>
  )
}

// ─── FORM ───────────────────────────────────────────────────────────────────

export const FormCardView: React.FC<{ card: FormCard }> = ({ card }) => {
  const waysai = useWaysAi()
  const id = useId()
  const { busy, problem } = useProblem([card.submit])
  return (
    <section className={styles.card} aria-labelledby={id}>
      <header className={styles.head}>
        <h3 id={id} className={ui.heading}>{card.title}</h3>
        {card.status && <span className={ui.pill(card.status.tone)}>{card.status.label}</span>}
      </header>
      {card.note && <p className={ui.note}>{card.note}</p>}
      <FormFields fields={card.fields} submitLabel={card.submit.label} busy={busy} problem={problem} onSubmit={(v) => void waysai.run(card.submit, v)} />
    </section>
  )
}

// ─── LINK ───────────────────────────────────────────────────────────────────

export const LinkCardView: React.FC<{ card: LinkCard }> = ({ card }) => {
  const waysai = useWaysAi()
  return (
    <div className={styles.card}>
      <button type="button" className={styles.link} onClick={() => waysai.tap(card.action)}>
        <span className={styles.linkIcon} aria-hidden="true"><Icon name={card.icon} size={18} /></span>
        <span className={styles.linkText}>
          <b>{card.title}</b>
          {card.note && <span className={ui.note}>{card.note}</span>}
          <span className={styles.linkAction}>{card.action.label}</span>
        </span>
        <Icon name="chevron-right" size={16} />
      </button>
      <ProblemNote actions={[card.action]} />
    </div>
  )
}

const styles = {
  card: css`
    ${cardCss}
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  `,
  col: css`display: flex; flex-direction: column; gap: 8px;`,
  head: css`display: flex; align-items: center; justify-content: space-between; gap: 8px;`,
  list: css`list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px;`,
  changeRow: css`display: flex; flex-direction: column; gap: 4px; padding-top: 10px; border-top: 1px solid var(--wds-border); &:first-of-type { padding-top: 0; border-top: none; }`,
  rowTitle: css`font-size: 14px; font-weight: 700; color: var(--wds-fg); overflow-wrap: anywhere;`,
  change: css`display: flex; justify-content: space-between; gap: 8px; font-size: 13px; color: var(--wds-fg); text-align: right;`,
  changeLabel: css`color: var(--wds-muted); text-align: left;`,
  from: css`color: var(--wds-muted); margin-right: 4px;`,
  arrow: css`display: inline-flex; vertical-align: middle; margin-right: 4px; color: var(--wds-muted);`,
  to: css`font-weight: 700;`,
  stats: css`
    list-style: none; margin: 0; padding: 0; width: 100%;
    display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px;
  `,
  stat: css`${cardCss} padding: 0; display: flex; flex-direction: column;`,
  statBody: css`display: flex; flex-direction: column; gap: 2px; padding: 12px; text-align: left;`,
  statBtn: css`
    display: flex; flex-direction: column; gap: 2px; padding: 12px; width: 100%; min-height: 44px; text-align: left;
    border: none; background: none; font: inherit; color: inherit; cursor: pointer; border-radius: 12px;
    &:disabled { opacity: 0.6; cursor: default; }
    ${focusRing}
  `,
  statLabel: css`font-size: 12px; color: var(--wds-muted);`,
  statValue: (t: Parameters<typeof tone>[0]) => css`font-size: 22px; font-weight: 700; line-height: 1.2; color: ${t === 'NEUTRAL' ? 'var(--wds-fg)' : tone(t).fg};`,
  chips: css`display: flex; flex-wrap: wrap; gap: 8px; width: 100%;`,
  chip: (primary: boolean) => css`
    border-radius: 22px;
    ${primary ? '' : 'background: var(--wds-surface);'}
    ${primary ? 'color: var(--wds-primary); background: var(--wds-primary-soft); border-color: var(--wds-primary-border);' : ''}
  `,
  step: css`display: flex; align-items: center; gap: 8px;`,
  stepBar: css`flex: 1; height: 4px; border-radius: 2px; background: var(--wds-muted-bg); overflow: hidden;`,
  stepFill: (r: number) => css`display: block; height: 100%; width: ${Math.round(r * 100)}%; background: var(--wds-primary); border-radius: 2px;`,
  answered: css`margin: 0; display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--wds-good); font-weight: 600;`,
  linkBtn: css`
    align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 4px;
    border: none; background: none; color: var(--wds-primary); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
    ${focusRing}
  `,
  link: css`
    display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 0; text-align: left;
    border: none; background: none; font: inherit; color: var(--wds-fg); cursor: pointer; border-radius: 8px;
    ${focusRing}
  `,
  linkIcon: css`display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 10px; flex-shrink: 0; color: var(--wds-primary); background: var(--wds-primary-soft);`,
  linkText: css`display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; b { font-size: 14px; }`,
  linkAction: css`font-size: 12.5px; font-weight: 600; color: var(--wds-primary);`,
}
