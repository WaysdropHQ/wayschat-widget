/**
 * The WaysAI HTTP client. One place decides how a request proves who sent it
 * (CONTRACT 7.11 and 7.12) and how a failure is told apart:
 *
 * - a token: `Authorization: Bearer`, as the upload call always did;
 * - `webSession`: the website's httpOnly cookie, `credentials: 'include'` plus
 *   `X-Waysdrop-Client: web`, only ever to `apiUrl` (our API address);
 * - a guest: `X-Visitor-Id`. The server ignores it when a session is present.
 *
 * Every call has a timeout. Nothing retries on its own: a tap that failed
 * because the network was down keeps its key, so the person's next tap is the
 * same one to the server (CONTRACT 7.2).
 */
import type { ChatConfig, ChatMessage, ChatMessageWire } from '../types'
import { toChatMessage } from '../lib/attachments'
import {
  parseCardUpdates,
  parseChatList,
  parseChatSummaryOrNull,
  parseHome,
  parseProblem,
  parseAction,
  parseStrip,
  unwrap,
} from './parse'
import type { Action, ActionProblem, ActionValue, CardUpdate, ChatList, ChatSummary, Strip, WaysAiHome } from './types'

export type ApiFailure =
  /** No answer: offline, DNS, CORS, or the server closed the connection. */
  | { readonly kind: 'OFFLINE' }
  | { readonly kind: 'TIMEOUT' }
  /** The server named an action problem. */
  | { readonly kind: 'PROBLEM'; readonly problem: ActionProblem; readonly status: number }
  /** Anything else: a status we have no copy for. */
  | { readonly kind: 'HTTP'; readonly status: number }
  /** A success that was not in the shape the contract promises. */
  | { readonly kind: 'BAD_SHAPE' }

export class WaysAiApiError extends Error {
  constructor(readonly failure: ApiFailure) {
    super(failure.kind)
    this.name = 'WaysAiApiError'
  }
}

export type ActionResult = {
  readonly messages: ChatMessage[]
  readonly cards: CardUpdate[]
  readonly strip: Strip | null
}

/** A renewed button: nothing was done. `action` is null when it can't be done any more. */
export type RenewResult = ActionResult & { readonly action: Action | null }

export type ChatPage = {
  readonly chat: ChatSummary | null
  readonly messages: ChatMessage[]
  readonly nextCursor: string | null
}

export type UploadedFile = { readonly uploadId: string; readonly name: string; readonly bytes: number; readonly mime: string }

type ApiConfig = Pick<ChatConfig, 'apiUrl' | 'token' | 'webSession'>

const TIMEOUT_MS = 15_000
const UPLOAD_TIMEOUT_MS = 90_000
const BASE = '/v2/waysai'

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const SENDER_ROLES: ReadonlySet<string> = new Set(['VISITOR', 'USER', 'MEMBER', 'BOT'])

/** A message from a REST page: the fields the widget reads must be there, the rest is validated by `toChatMessage`. */
export const parseWireMessage = (raw: unknown): ChatMessage | null => {
  if (!isRec(raw)) return null
  const { id, createdAt, direction, senderRole } = raw
  if (typeof id !== 'string' || !id || typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) return null
  if (direction !== 'INBOUND' && direction !== 'OUTBOUND') return null
  if (typeof senderRole !== 'string' || !SENDER_ROLES.has(senderRole)) return null
  return toChatMessage(raw as unknown as ChatMessageWire)
}

const messages = (raw: unknown): ChatMessage[] => {
  if (!Array.isArray(raw)) return []
  const out: ChatMessage[] = []
  const n = Math.min(raw.length, 200)
  for (let i = 0; i < n; i++) {
    const m = parseWireMessage(raw[i])
    if (m) out.push(m)
  }
  return out
}

export type ApiContext = {
  readonly getProfileId: () => string | null
  /** The socket said VISITOR: this person has no account session. */
  readonly isGuest: () => boolean
  /** The id the server minted for this browser (socket `connected`), else the one the site passed. */
  readonly getVisitorId: () => string | null
}

export const createWaysAiApi = (config: ApiConfig, { getProfileId, isGuest, getVisitorId }: ApiContext) => {
  const origin = config.apiUrl.replace(/\/+$/, '')

  const identity = (): { headers: Record<string, string>; credentials: RequestCredentials } => {
    const headers: Record<string, string> = {}
    if (config.token) headers.Authorization = `Bearer ${config.token}`
    else if (isGuest()) {
      const visitorId = getVisitorId()
      if (visitorId) headers['X-Visitor-Id'] = visitorId
    }
    if (config.webSession) headers['X-Waysdrop-Client'] = 'web'
    return { headers, credentials: config.webSession ? 'include' : 'same-origin' }
  }

  async function request(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    opts: { body?: unknown; form?: FormData; key?: string; headers?: Record<string, string>; timeoutMs?: number } = {},
  ): Promise<unknown> {
    const { headers, credentials } = identity()
    const init: RequestInit = { method, credentials, headers: { Accept: 'application/json', ...headers, ...opts.headers } }
    if (opts.key) (init.headers as Record<string, string>)['Idempotency-Key'] = opts.key
    if (opts.form) init.body = opts.form
    else if (opts.body !== undefined) {
      ;(init.headers as Record<string, string>)['Content-Type'] = 'application/json'
      init.body = JSON.stringify(opts.body)
    }

    const ctrl = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      ctrl.abort()
    }, opts.timeoutMs ?? TIMEOUT_MS)
    let res: Response
    try {
      res = await fetch(origin + path, { ...init, signal: ctrl.signal })
    } catch {
      throw new WaysAiApiError({ kind: timedOut ? 'TIMEOUT' : 'OFFLINE' })
    } finally {
      clearTimeout(timer)
    }

    let json: unknown = null
    try {
      json = await res.json()
    } catch {
      json = null
    }
    if (!res.ok) {
      const problem = parseProblem(json)
      throw new WaysAiApiError(problem ? { kind: 'PROBLEM', problem, status: res.status } : { kind: 'HTTP', status: res.status })
    }
    return unwrap(json)
  }

  const withProfile = (params: Record<string, string | null | undefined>): string => {
    const q = new URLSearchParams()
    const profileId = getProfileId()
    if (profileId) q.set('profileId', profileId)
    for (const [k, v] of Object.entries(params)) if (v) q.set(k, v)
    const s = q.toString()
    return s ? `?${s}` : ''
  }

  const shape = <T,>(v: T | null): T => {
    if (v === null) throw new WaysAiApiError({ kind: 'BAD_SHAPE' })
    return v
  }

  const page = (raw: unknown): ChatPage => {
    if (!isRec(raw)) throw new WaysAiApiError({ kind: 'BAD_SHAPE' })
    return {
      chat: raw.chat == null ? null : parseChatSummaryOrNull(raw.chat),
      messages: messages(raw.messages),
      nextCursor: typeof raw.nextCursor === 'string' && raw.nextCursor ? raw.nextCursor : null,
    }
  }

  const result = (raw: unknown): ActionResult =>
    isRec(raw)
      ? { messages: messages(raw.messages), cards: parseCardUpdates(raw.cards), strip: raw.strip == null ? null : parseStrip(raw.strip) }
      : { messages: [], cards: [], strip: null }

  return {
    home: async (): Promise<WaysAiHome> => shape(parseHome(await request('GET', `${BASE}/home${withProfile({})}`))),

    strip: async (): Promise<Strip> => shape(parseStrip(await request('GET', `${BASE}/strip${withProfile({})}`))),

    chats: async (q: string, cursor: string | null): Promise<ChatList> =>
      shape(parseChatList(await request('GET', `${BASE}/chats${withProfile({ q: q || null, cursor })}`))),

    newChat: async (): Promise<ChatPage> => page(await request('POST', `${BASE}/chats${withProfile({})}`, { body: {} })),

    chat: async (id: string, before: string | null): Promise<ChatPage> =>
      page(await request('GET', `${BASE}/chats/${encodeURIComponent(id)}${before ? `?before=${encodeURIComponent(before)}` : ''}`)),

    resume: async (id: string): Promise<ChatPage> =>
      page(await request('POST', `${BASE}/chats/${encodeURIComponent(id)}/resume`, { body: {} })),

    deleteChat: async (id: string): Promise<void> => {
      await request('DELETE', `${BASE}/chats/${encodeURIComponent(id)}`)
    },

    /** `key` is one UUID per tap; a retry of the same tap passes the same key. */
    runAction: async (actionId: string, value: ActionValue | null, key: string): Promise<ActionResult> => {
      const raw = await request('POST', `${BASE}/actions/${encodeURIComponent(actionId)}`, {
        key,
        body: value ? { value } : {},
      })
      return result(raw)
    },

    renew: async (actionId: string): Promise<RenewResult> => {
      const raw = await request('POST', `${BASE}/actions/${encodeURIComponent(actionId)}/renew`, { body: {} })
      if (!isRec(raw)) throw new WaysAiApiError({ kind: 'BAD_SHAPE' })
      return { ...result(raw), action: raw.action == null ? null : parseAction(raw.action) }
    },

    /** False: the answer had already ended. */
    stop: async (chatId: string, messageId: string): Promise<boolean> => {
      const raw = await request('POST', `${BASE}/chats/${encodeURIComponent(chatId)}/stop`, { body: { messageId } })
      return isRec(raw) && raw.stopping === true
    },

    /** Guests get a ticket first (the one support chat uses); a signed-in person does not need one. */
    upload: async (file: File): Promise<UploadedFile> => {
      const headers: Record<string, string> = {}
      if (!config.token && isGuest()) {
        const t = await request('POST', '/v2/uploads/tickets', { body: { purpose: 'bulk-upload' } })
        const ticket = isRec(t) && typeof t.ticket === 'string' ? t.ticket : null
        if (!ticket) throw new WaysAiApiError({ kind: 'BAD_SHAPE' })
        headers['X-Upload-Ticket'] = ticket
      }
      const form = new FormData()
      form.append('file', file)
      const raw = await request('POST', `${BASE}/uploads`, { form, headers, timeoutMs: UPLOAD_TIMEOUT_MS })
      if (!isRec(raw) || typeof raw.uploadId !== 'string' || !raw.uploadId) throw new WaysAiApiError({ kind: 'BAD_SHAPE' })
      return {
        uploadId: raw.uploadId,
        name: typeof raw.name === 'string' ? raw.name : file.name,
        bytes: typeof raw.bytes === 'number' ? raw.bytes : file.size,
        mime: typeof raw.mime === 'string' ? raw.mime : file.type,
      }
    },
  }
}

export type WaysAiApi = ReturnType<typeof createWaysAiApi>
