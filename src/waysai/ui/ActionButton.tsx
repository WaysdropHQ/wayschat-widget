import React, { useEffect, useState } from 'react'
import { css } from '@emotion/css'
import { useWaysAi } from '../controller'
import { useWaysAiStore } from '../store'
import type { Action } from '../types'
import { Icon } from './icons'
import { problemMessage } from './useProblem'
import { ui } from './styles'

/** True once `expiresAt` has passed. One timer, set for the moment of expiry. */
export const useExpired = (expiresAt: string | null): boolean => {
  const at = expiresAt ? Date.parse(expiresAt) : null
  const [expired, setExpired] = useState(() => at !== null && at <= Date.now())
  useEffect(() => {
    if (at === null) return undefined
    const wait = at - Date.now()
    if (wait <= 0) {
      setExpired(true)
      return undefined
    }
    // setTimeout caps at 2^31 ms; a card that lives longer than 24 days can re-check later.
    const t = setTimeout(() => setExpired(Date.now() >= at), Math.min(wait, 2 ** 31 - 1))
    return () => clearTimeout(t)
  }, [at])
  return expired
}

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
  const expired = useExpired(action.expiresAt)
  const off = disabled || expired
  return (
    <button
      type="button"
      className={`${ui.btn(style ?? action.style)}${className ? ` ${className}` : ''}`}
      disabled={off || busy}
      aria-busy={busy || undefined}
      aria-disabled={off || busy || undefined}
      onClick={() => (onPress ? onPress() : waysai.tap(action))}
    >
      {busy ? <span className={ui.spinner} aria-hidden="true" /> : action.icon ? <Icon name={action.icon} size={16} /> : null}
      <span>{expired ? `${action.label} (expired)` : action.label}</span>
    </button>
  )
}

/** The first problem among these actions, shown where the person tapped. */
export const ProblemNote: React.FC<{ actions: readonly Action[] }> = ({ actions }) => {
  const waysai = useWaysAi()
  const found = useWaysAiStore((s) => {
    for (const a of actions) {
      const p = s.problems[a.id]
      if (p) return p
    }
    return null
  })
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
