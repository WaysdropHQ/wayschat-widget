import { create } from 'zustand'
import { nextText, NO_TURNS, type Turns } from './turn'
import type { Action, ActionProblem, ActionValue, Card, CardUpdate, Strip, WaysAiHome } from './types'

/** What sits in the tray above the composer while the person answers a button. */
export type Tray = {
  /** The tapped button; the answer is sent to this id. */
  readonly action: Action
  /** An answer already given (a picker's chosen ids) that a confirm sheet sends on yes. */
  readonly value: ActionValue | null
  /** Stays the same when the button is renewed under an open sheet, so what was typed stays. */
  readonly key: number
}

export type ProblemView = {
  /** When it was set (ms), so the newest problem wins over an older one on the same card. */
  readonly at: number
  readonly problem: ActionProblem | { readonly code: 'OFFLINE' | 'TIMEOUT' | 'FAILED' }
}

export type WaysAiState = {
  /** 'idle': not asked yet. 'unavailable': the server has no WaysAI; the widget stays a plain chat. */
  homeStatus: 'idle' | 'loading' | 'ready' | 'unavailable'
  home: WaysAiHome | null
  /** The profile the person picked; null lets the server choose. */
  profileId: string | null
  strip: Strip | null
  /** The newest version of each card seen so far; a card in a message shows whichever has the higher rev. */
  cards: Readonly<Record<string, Card>>
  /** Action ids with a request in flight. */
  busy: Readonly<Record<string, true>>
  problems: Readonly<Record<string, ProblemView>>
  /** When each action was last started (ms): a problem older than a later tap is stale. */
  started: Readonly<Record<string, number>>
  /** The WaysAI chat whose messages are on screen; null until one is known. */
  shownChatId: string | null
  /** The reply as it is written, by message id. */
  streaming: Readonly<Record<string, string>>
  turns: Turns
  /** Why the last Stop did not reach the server. */
  stopProblem: string | null
  /** The answer that was being made never came, also after reading the chat again. */
  unanswered: boolean
  /** The button just renewed: it takes the keyboard and says to tap again. */
  freshId: string | null
  /** Buttons this device still calls past due after renewing, or that can't be renewed: never sent round again. */
  renewed: Readonly<Record<string, true>>
  tray: Tray | null
  /** The single polite live-region sentence. */
  announcement: string
  /** Set by the strip's "jump": the message and card to scroll to. */
  jumpTo: { messageId: string; cardId: string; n: number } | null
}

type WaysAiActions = {
  setHomeStatus: (s: WaysAiState['homeStatus']) => void
  setHome: (home: WaysAiHome) => void
  setProfileId: (id: string | null) => void
  setStrip: (strip: Strip | null) => void
  applyCards: (updates: readonly CardUpdate[]) => void
  setBusy: (actionId: string, busy: boolean) => void
  setProblem: (actionId: string, problem: ProblemView['problem'] | null) => void
  setStreaming: (messageId: string, text: string) => void
  clearStreaming: (messageId?: string) => void
  openTray: (tray: Pick<Tray, 'action' | 'value'> | null) => void
  /** The open sheet now answers to another button (a renewed one). */
  retargetTray: (action: Action) => void
  setShownChat: (chatId: string | null) => void
  setTurns: (next: (turns: Turns) => Turns) => void
  setStopProblem: (words: string | null) => void
  setUnanswered: (unanswered: boolean) => void
  setFresh: (actionId: string) => void
  markRenewed: (actionId: string) => void
  announce: (text: string) => void
  jump: (messageId: string, cardId: string) => void
  /** A new chat or another profile: nothing of the old thread carries over. */
  resetThread: () => void
  reset: () => void
}

const initial: WaysAiState = {
  homeStatus: 'idle',
  home: null,
  profileId: null,
  strip: null,
  cards: {},
  busy: {},
  problems: {},
  started: {},
  shownChatId: null,
  streaming: {},
  turns: NO_TURNS,
  stopProblem: null,
  unanswered: false,
  freshId: null,
  renewed: {},
  tray: null,
  announcement: '',
  jumpTo: null,
}

export const useWaysAiStore = create<WaysAiState & WaysAiActions>((set) => ({
  ...initial,
  setHomeStatus: (homeStatus) => set({ homeStatus }),
  setHome: (home) => set({ home, strip: home.strip, homeStatus: 'ready' }),
  setProfileId: (profileId) => set({ profileId }),
  setStrip: (strip) => set({ strip }),
  // Replace by cardId only when the rev is higher; an older or repeated event changes nothing.
  applyCards: (updates) =>
    set((state) => {
      let next: Record<string, Card> | null = null
      for (const { card } of updates) {
        const have = (next ?? state.cards)[card.cardId]
        if (have && have.rev >= card.rev) continue
        next = next ?? { ...state.cards }
        next[card.cardId] = card
      }
      return next ? { cards: next } : {}
    }),
  setBusy: (actionId, busy) =>
    set((state) => {
      const next = { ...state.busy }
      if (busy) next[actionId] = true
      else delete next[actionId]
      return busy
        ? { busy: next, started: { ...state.started, [actionId]: Date.now() }, freshId: state.freshId === actionId ? null : state.freshId }
        : { busy: next }
    }),
  setProblem: (actionId, problem) =>
    set((state) => {
      const next = { ...state.problems }
      if (problem) next[actionId] = { at: Date.now(), problem }
      else delete next[actionId]
      return { problems: next }
    }),
  setStreaming: (messageId, text) =>
    set((state) => ({ streaming: { ...state.streaming, [messageId]: nextText(state.streaming[messageId], text) } })),
  clearStreaming: (messageId) =>
    set((state) => {
      if (messageId === undefined) return { streaming: {} }
      if (!(messageId in state.streaming)) return {}
      const next = { ...state.streaming }
      delete next[messageId]
      return { streaming: next }
    }),
  openTray: (tray) => set((state) => ({ tray: tray ? { ...tray, key: (state.tray?.key ?? 0) + 1 } : null })),
  retargetTray: (action) => set((state) => (state.tray ? { tray: { ...state.tray, action } } : {})),
  setShownChat: (shownChatId) => set({ shownChatId }),
  setTurns: (next) => set((state) => ({ turns: next(state.turns) })),
  setStopProblem: (stopProblem) => set({ stopProblem }),
  setUnanswered: (unanswered) => set({ unanswered }),
  setFresh: (freshId) => set({ freshId }),
  markRenewed: (actionId) => set((state) => ({ renewed: { ...state.renewed, [actionId]: true } })),
  announce: (announcement) => set({ announcement }),
  jump: (messageId, cardId) => set((state) => ({ jumpTo: { messageId, cardId, n: (state.jumpTo?.n ?? 0) + 1 } })),
  resetThread: () =>
    set({ cards: {}, busy: {}, problems: {}, started: {}, shownChatId: null, streaming: {}, turns: NO_TURNS, stopProblem: null, unanswered: false, freshId: null, renewed: {}, tray: null, jumpTo: null }),
  reset: () => set(initial),
}))

/** The newest known version of a card: the one in the message, or a later one an update brought. */
export const latestCard = (cards: Readonly<Record<string, Card>>, card: Card): Card => {
  const seen = cards[card.cardId]
  return seen && seen.rev > card.rev ? seen : card
}
