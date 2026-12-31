/**
 * Buttons that ran out (contract 3.4). A button past its `expiresAt` stays
 * tappable: the tap asks the server for a fresh one and never does the action
 * itself. Pure.
 */
import type { Action, Card, Item } from './types'

export const pastDue = (action: Action, now: number): boolean => action.expiresAt !== null && Date.parse(action.expiresAt) <= now

const ofItems = (items: readonly Item[]): Action[] => items.flatMap((i) => i.actions)

/** Every button on a card, in no particular order. O(buttons). */
export const actionsOf = (card: Card): readonly Action[] => {
  switch (card.type) {
    case 'ITEMS': return [...ofItems(card.items), ...card.footer, ...(card.selection ? [card.selection.submit] : [])]
    case 'CHANGES': return card.actions
    case 'STATS': return card.tiles.flatMap((t) => (t.action ? [t.action] : []))
    case 'QUESTION': return [...(card.about?.actions ?? []), ...card.choices, ...(card.input ? [card.input.submit] : [])]
    case 'BUTTONS': return card.actions
    case 'UPLOAD':
    case 'FORM': return [card.submit]
    case 'LINK': return [card.action]
  }
}

/** The line under a card: what to do after a renewal, or why a button may be out of date. */
export const ageNote = (actions: readonly Action[], freshId: string | null, expired: (a: Action) => boolean): string | null => {
  const fresh = actions.find((a) => a.id === freshId)
  if (fresh) return `Up to date. Tap again to ${fresh.label === 'Accept' ? 'accept' : 'confirm'}.`
  return actions.some(expired) ? 'Prices and stock may have changed.' : null
}

/** The next moment one of these runs out, or null. O(n). */
export const nextExpiry = (actions: readonly Action[], now: number): number | null => {
  let next: number | null = null
  for (const a of actions) {
    const at = a.expiresAt ? Date.parse(a.expiresAt) : NaN
    if (at > now && (next === null || at < next)) next = at
  }
  return next
}

/**
 * What an open sheet asks with once its button was renewed; null when the
 * fresh button asks nothing, so the sheet closes. A card's question keeps its
 * own input: the server renews the submit button, which asks nothing itself.
 */
export const askAfterRenew = (old: Action, fresh: Action): Action | null => {
  if (fresh.do.type === 'INPUT' || fresh.do.type === 'CONFIRM') return fresh
  if (fresh.do.type === 'RUN' && old.do.type === 'INPUT') return { ...fresh, do: old.do }
  return null
}
