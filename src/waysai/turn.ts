/**
 * Where the answers of the open chat are: the one being written now, and how
 * the finished ones ended. Fed by the `waysai-turn` socket event, which an
 * older server never sends: everything here then stays empty and the chat
 * shows the typing dots as before. Pure.
 */
import type { TurnNews, TurnState } from './types'

export type RunningTurn = {
  /** The WaysAI chat, where Stop is sent. */
  readonly chatId: string
  readonly messageId: string
  readonly words: string
  readonly canStop: boolean
  readonly stopping: boolean
  /** A step is running, not text being written: the words show under text already there. */
  readonly atWork: boolean
  /** When this answer was first heard of, and last heard of (ms). */
  readonly since: number
  readonly heardAt: number
}

export type EndedTurn = { readonly state: Exclude<TurnState, 'WORKING'>; readonly canRetry: boolean }

export type Turns = {
  readonly running: RunningTurn | null
  /** By the answer's message id. */
  readonly ended: Readonly<Record<string, EndedTurn>>
}

export const NO_TURNS: Turns = { running: null, ended: {} }

/** No news of an answer for this long: the chat is read again. */
export const SILENCE_MS = 45_000

/** The server's own default. */
const WORKING_ON_IT = 'Working on it'

export const turnNews = (turns: Turns, news: TurnNews, now: number): Turns => {
  const same = turns.running?.messageId === news.messageId ? turns.running : null
  if (news.state === 'WORKING') {
    // Late: this answer is already over.
    if (news.messageId in turns.ended) return turns
    return {
      ...turns,
      running: {
        chatId: news.chatId,
        messageId: news.messageId,
        words: news.text ?? same?.words ?? WORKING_ON_IT,
        canStop: news.canStop,
        stopping: same?.stopping ?? false,
        atWork: true,
        since: same?.since ?? now,
        heardAt: now,
      },
    }
  }
  return {
    running: same ? null : turns.running,
    ended: { ...turns.ended, [news.messageId]: { state: news.state, canRetry: news.canRetry } },
  }
}

const change = (turns: Turns, messageId: string, next: Partial<RunningTurn>): Turns =>
  turns.running?.messageId === messageId ? { ...turns, running: { ...turns.running, ...next } } : turns

/** Text of the answer arrived, so no step is running. */
export const turnWrote = (turns: Turns, messageId: string, now: number): Turns => change(turns, messageId, { atWork: false, heardAt: now })

export const turnStopping = (turns: Turns, messageId: string, stopping: boolean): Turns => change(turns, messageId, { stopping })

/** No news for too long, or nothing left to stop: the chat is read again instead. */
export const turnLost = (turns: Turns): Turns => (turns.running ? { ...turns, running: null } : turns)

/**
 * The text to show after a `waysai-delta`. Each one is the whole text of the
 * round being written: a longer one adds to it, a new round starts over. Only
 * a beginning of what is already shown is an old one that came late. O(n).
 */
export const nextText = (shown: string | undefined, delta: string): string => (shown !== undefined && shown.startsWith(delta) ? shown : delta)

type Said = { readonly id: string; readonly direction: string; readonly content?: string | null; readonly file?: unknown }

/** What the person typed before `messageId`, to send it again; null when it wasn't words. O(n). */
export const askedBefore = (thread: readonly Said[], messageId: string): string | null => {
  for (let i = thread.findIndex((m) => m.id === messageId) - 1; i >= 0; i--) {
    const m = thread[i]!
    if (m.direction === 'INBOUND') return m.content && !m.file ? m.content : null
  }
  return null
}
