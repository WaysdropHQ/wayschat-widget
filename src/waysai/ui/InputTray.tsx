import React, { useEffect, useId, useRef } from 'react'
import { css } from '@emotion/css'
import { useWaysAi } from '../controller'
import { useWaysAiStore } from '../store'
import type { Action, ActionValue, Input } from '../types'
import { ChoiceEditor, FileEditor, FormFields, TextEditor } from './Editors'
import { NumberPad } from './NumberPad'
import { ui } from './styles'
import { useProblem } from './useProblem'

/**
 * The tray above the composer: the keypad, text, choice, file or form a
 * button asked for, or the confirm sheet. It is a dialog that does not trap
 * the rest of the chat; Escape or Cancel closes it and focus goes back to the
 * button that opened it.
 */
const Editor: React.FC<{
  input: Input
  label: string
  submitLabel: string
  busy: boolean
  problem: ReturnType<typeof useProblem>['problem']
  onSubmit: (v: ActionValue) => void
  onCancel: () => void
}> = ({ input, label, submitLabel, busy, problem, onSubmit, onCancel }) => {
  const error = problem?.message ?? null
  switch (input.type) {
    case 'NUMBER':
      return <NumberPad input={input} title={label} submitLabel={submitLabel} busy={busy} error={error} onSubmit={onSubmit} onCancel={onCancel} />
    case 'TEXT':
      return <TextEditor input={input} label={label} submitLabel={submitLabel} busy={busy} error={error} onSubmit={onSubmit} onCancel={onCancel} />
    case 'CHOICE':
      return <ChoiceEditor input={input} label={label} submitLabel={submitLabel} busy={busy} error={error} onSubmit={onSubmit} onCancel={onCancel} />
    case 'FILE':
      return <FileEditor input={input} label={label} submitLabel={submitLabel} busy={busy} error={error} onSubmit={onSubmit} onCancel={onCancel} />
    case 'FORM':
      return <FormFields fields={input.fields} submitLabel={input.submitLabel || submitLabel} busy={busy} problem={problem} onSubmit={onSubmit} onCancel={onCancel} />
  }
}

const Confirm: React.FC<{ action: Action; value: ActionValue | null }> = ({ action, value }) => {
  const waysai = useWaysAi()
  const { busy, problem } = useProblem([action])
  const d = action.do
  const noRef = useRef<HTMLButtonElement>(null)
  const yesRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (d.type === 'CONFIRM' && !d.input) (action.style === 'DANGER' ? noRef : yesRef).current?.focus({ preventScroll: true })
  }, [action.style, d])
  if (d.type !== 'CONFIRM') return null
  const cancel = () => waysai.closeTray()
  return (
    <div className={styles.col}>
      <p className={styles.body}>{d.body}</p>
      {d.input ? (
        <Editor
          input={d.input}
          label={d.title}
          submitLabel={d.yes}
          busy={busy}
          problem={problem}
          onSubmit={(v) => void waysai.run(action, v)}
          onCancel={cancel}
        />
      ) : (
        <>
          {problem && <p className={ui.problem} role="alert">{problem.message}</p>}
          <div className={styles.row}>
            <button ref={yesRef} type="button" className={`${ui.btn(action.style === 'DANGER' ? 'DANGER' : 'PRIMARY')} ${styles.grow}`} disabled={busy} aria-busy={busy || undefined} onClick={() => void waysai.run(action, value)}>
              {busy && <span className={ui.spinner} aria-hidden="true" />}
              <span>{d.yes}</span>
            </button>
            <button ref={noRef} type="button" className={ui.btn('DEFAULT')} onClick={cancel}>{d.no}</button>
          </div>
        </>
      )}
    </div>
  )
}

const InputTray: React.FC = () => {
  const waysai = useWaysAi()
  const tray = useWaysAiStore((s) => s.tray)
  const titleId = useId()
  const action = tray?.action ?? null
  const { busy, problem } = useProblem(action ? [action] : [])
  const fresh = useWaysAiStore((s) => !!action && s.freshId === action.id)
  if (!tray || !action) return null
  const d = action.do
  if (d.type !== 'INPUT' && d.type !== 'CONFIRM') return null
  const title = d.type === 'CONFIRM' ? d.title : d.input.type === 'FORM' ? d.input.title : action.label
  return (
    <div
      className={styles.tray}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          waysai.closeTray()
        }
      }}
    >
      <div className={styles.head}>
        <h3 id={titleId} className={ui.heading}>{title}</h3>
        <button type="button" className={ui.iconBtn} aria-label="Close" onClick={() => waysai.closeTray()}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <p className={fresh ? styles.fresh : ui.srOnly} role="status">
        {fresh ? 'Up to date. Tap again to confirm.' : null}
      </p>
      {d.type === 'CONFIRM' ? (
        <Confirm key={tray.key} action={action} value={tray.value} />
      ) : (
        <Editor key={tray.key} input={d.input} label={title} submitLabel="Send" busy={busy} problem={problem} onSubmit={(v) => void waysai.run(action, v)} onCancel={() => waysai.closeTray()} />
      )}
    </div>
  )
}

export default InputTray

const styles = {
  tray: css`
    flex-shrink: 0;
    max-height: 82%;
    overflow-y: auto;
    padding: 12px 14px 14px;
    background: var(--wds-surface);
    border-top: 1px solid var(--wds-border);
    border-radius: 16px 16px 0 0;
    box-shadow: 0 -6px 16px color-mix(in oklch, var(--wds-fg) 6%, transparent);
  `,
  head: css`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin: -6px -8px 4px 0;
  `,
  col: css`display: flex; flex-direction: column; gap: 10px;`,
  fresh: css`margin: 0 0 8px; font-size: 12px; color: var(--wds-muted); line-height: 1.4;`,
  body: css`margin: 0; font-size: 14px; line-height: 1.45; color: var(--wds-fg);`,
  row: css`display: flex; gap: 8px;`,
  grow: css`flex: 1;`,
}
