import React, { useEffect, useRef } from 'react'
import { css } from '@emotion/css'
import { useWaysAi } from '../controller'
import { useWaysAiStore } from '../store'
import type { Action } from '../types'
import { Icon } from './icons'
import { currentProblem, problemMessage } from './useProblem'
import { ui } from './styles'

type ButtonProps = {
  action: Action
  /** Overrides the action's own style (a picker's submit is always the primary button). */
  style?: Action['style']
  disabled?: boolean
  /** Called instead of the default tap (a picker submits the chosen ids). */
  onPress?: () => void
  className?: string
}

export const ActionButton: React.FC<ButtonProps> = ({ action, style, disabled, onPress, className }) => {
  const waysai = useWaysAi()
  const busy = useWaysAiStore((s) => action.id in s.busy)
  const fresh = useWaysAiStore((s) => s.freshId === action.id)
  const ref = useRef<HTMLButtonElement>(null)
  // Just renewed: the next tap is on this one.
  useEffect(() => {
    if (!fresh) return
    ref.current?.focus({ preventScroll: true })
    // All of it: in a sideways list a button half in sight counts as seen to the browser.
    ref.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [fresh])
  return (
    <button
      ref={ref}
      type="button"
      data-wds-action={action.id}
      className={`${ui.btn(style ?? action.style)}${className ? ` ${className}` : ''}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      aria-disabled={disabled || busy || undefined}
      onClick={() => (onPress ? onPress() : waysai.tap(action))}
    >
      {busy ? <span className={ui.spinner} aria-hidden="true" /> : action.icon ? <Icon name={action.icon} size={16} /> : null}
      <span>{action.label}</span>
    </button>
  )
}

/** The first problem among these actions, shown where the person tapped. */
export const ProblemNote: React.FC<{ actions: readonly Action[] }> = ({ actions }) => {
  const waysai = useWaysAi()
  const found = useWaysAiStore((s) => currentProblem(s, actions))
  if (!found) return null
  const { problem } = found
  const again = 'again' in problem ? problem.again : null
  return (
    <p className={ui.problem} role="alert">
      <span>{problemMessage(problem)}</span>
      {again && (
        <button type="button" className={againBtn} onClick={() => waysai.tap(again)}>
          {again.label}
        </button>
      )}
    </p>
  )
}

const againBtn = css`
  min-height: 44px;
  padding: 0 4px;
  border: none;
  background: none;
  color: var(--wds-primary);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
  &:focus-visible { outline: 2px solid var(--wds-primary); outline-offset: 2px; }
`

const row = css`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`

/** A row of buttons with its problem note. */
export const ActionRow: React.FC<{ actions: readonly Action[]; className?: string }> = ({ actions, className }) => {
  if (actions.length === 0) return null
  return (
    <div className={className}>
      <div className={row}>
        {actions.map((a) => (
          <ActionButton key={a.id} action={a} />
        ))}
      </div>
      <ProblemNote actions={actions} />
    </div>
  )
}
