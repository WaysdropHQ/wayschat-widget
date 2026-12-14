import { useWaysAiStore, type ProblemView, type WaysAiState } from '../store'
import type { Action } from '../types'

/**
 * The newest problem among these actions, unless one of them was tapped after
 * it (then it is stale). A card's buttons share one note.
 */
export const currentProblem = (s: WaysAiState, actions: readonly Action[]): ProblemView | null => {
  let newest: ProblemView | null = null
  let lastStart = 0
  for (const a of actions) {
    const p = s.problems[a.id]
    if (p && (!newest || p.at > newest.at)) newest = p
    const t = s.started[a.id]
    if (t !== undefined && t > lastStart) lastStart = t
  }
  return newest && newest.at >= lastStart ? newest : null
}

/** The text for a problem, in the widget's voice: what happened and what to do. */
export const problemMessage = (p: { code: string; message?: string | null }): string => {
  switch (p.code) {
    case 'OFFLINE': return 'No connection. Check your network and tap again.'
    case 'TIMEOUT': return 'That took too long. Tap again to retry.'
    case 'ACTION_EXPIRED': return 'This has expired. Ask me again.'
    case 'ACTION_NOT_FOUND': return 'This is no longer available.'
    case 'ACTION_CHANGED': return p.message ?? 'This changed since you saw it. The card is updated.'
    case 'PERMISSION_REQUIRED': return p.message ?? 'You do not have permission to do this.'
    case 'VALUE_INVALID': return p.message ?? 'That value is not valid. Check it and try again.'
    default: return 'That did not go through. Tap again to retry.'
  }
}

/** Busy state and the first problem for the actions a card submits through. */
export const useProblem = (actions: readonly Action[]) => {
  const busy = useWaysAiStore((s) => actions.some((a) => a.id in s.busy))
  const found = useWaysAiStore((s) => currentProblem(s, actions))
  const problem = found ? { message: problemMessage(found.problem), field: 'field' in found.problem ? found.problem.field : null } : null
  return { busy, message: problem?.message ?? null, problem }
}
