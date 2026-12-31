/**
 * The strict reader for everything WaysAI sends. The payload is server data
 * that ends up as text, images and links, so each value is checked here and
 * nothing downstream trusts it.
 *
 * Rules: every `parseX` returns the value or null and never throws. An unknown
 * card type, input type, action kind or malformed entry is dropped on its own
 * (the card, item or button, not its neighbours). Unknown tones become
 * NEUTRAL, unknown icons null (the card's kind icon shows instead). Text is
 * plain: it is only ever rendered as a text node. URLs must be https or a
 * path on this site. Lists are scanned up to a hard limit, so the cost is
 * O(size of the payload) and a hostile one cannot make it spin.
 */
import type { Money } from '../types'
import { parseMoney, safeHttpsUrl } from '../lib/attachments'
import type {
  Action,
  ActionDo,
  ActionProblem,
  ActionProblemCode,
  Card,
  CardUpdate,
  ChatList,
  ChatSummary,
  Choice,
  Field,
  Input,
  Item,
  ItemKind,
  ItemsCard,
  NumberInput,
  NumberUnit,
  SimpleInput,
  Status,
  Strip,
  StripItem,
  Tone,
  TurnNews,
  TurnState,
  WaysAiHome,
  WaysAiProfile,
} from './types'

type Rec = Record<string, unknown>

const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)

const MAX_TEXT = 2000
const MAX_URL = 2048
const MAX_ID = 200

const str = (v: unknown, max = MAX_TEXT): string | null => {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t.length > 0 && t.length <= max ? t : null
}

/** Like `str` but a longer string is cut, not rejected (display copy). */
const text = (v: unknown, max = MAX_TEXT): string | null => {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t.length > 0 ? t.slice(0, max) : null
}

const int = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : null

/** A whole-number string at some scale: digits only, up to 18 of them. */
const WHOLE = /^\d{1,18}$/
const whole = (v: unknown): string | null => (typeof v === 'string' && WHOLE.test(v) ? v : null)

const TONES: ReadonlySet<string> = new Set(['NEUTRAL', 'INFO', 'GOOD', 'WARN', 'BAD'])
const tone = (v: unknown): Tone => (typeof v === 'string' && TONES.has(v) ? (v as Tone) : 'NEUTRAL')

const ICON_NAME = /^[a-z][a-z-]{0,30}$/
const icon = (v: unknown): string | null => (typeof v === 'string' && ICON_NAME.test(v) ? v : null)

const ITEM_KINDS: ReadonlySet<string> = new Set([
  'ORDER', 'DELIVERY', 'JOB', 'STOP', 'ROUTE', 'PRODUCT', 'DRAFT', 'OFFER', 'PERSON',
  'CHANNEL', 'POST', 'PLACE', 'PACKAGE', 'FLEET', 'TRANSACTION', 'OTHER',
])

/** Takes at most `limit` valid entries out of the first `scan` of an array. */
function collect<T>(raw: unknown, limit: number, parse: (v: unknown) => T | null, scan = limit * 3): T[] {
  if (!Array.isArray(raw)) return []
  const out: T[] = []
  const n = Math.min(raw.length, scan)
  for (let i = 0; i < n && out.length < limit; i++) {
    try {
      const v = parse(raw[i])
      if (v !== null) out.push(v)
    } catch {
      // Exotic input (a throwing getter, a proxy) costs only its own entry.
    }
  }
  return out
}

/** The exported readers never throw: whatever goes wrong is "not a valid one". */
const guarded = <A extends unknown[], R>(fn: (...args: A) => R | null) => (...args: A): R | null => {
  try {
    return fn(...args)
  } catch {
    return null
  }
}

// ─── Links ──────────────────────────────────────────────────────────────────

/**
 * An OPEN or template link: https, or a path on this site (resolved against
 * `origin`). No other scheme survives; no credentials in the URL.
 */
export const safeLink = (
  v: unknown,
  origin: string | null = typeof window === 'undefined' ? null : window.location.origin,
): string | null => {
  if (typeof v !== 'string' || v.length === 0 || v.length > MAX_URL) return null
  if (v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\')) {
    return origin && origin !== 'null' ? origin + v : null
  }
  const https = safeHttpsUrl(v)
  if (!https) return null
  const u = new URL(https)
  return u.username || u.password ? null : u.href
}

// ─── Money ──────────────────────────────────────────────────────────────────

const money = (v: unknown): Money | null => parseMoney(v)

// ─── Inputs ─────────────────────────────────────────────────────────────────

const UNITS: ReadonlySet<string> = new Set(['MONEY', 'WEIGHT', 'COUNT', 'PERCENT', 'DAYS'])

const parseNumberInput = (v: Rec): NumberInput | null => {
  if (typeof v.unit !== 'string' || !UNITS.has(v.unit)) return null
  const scale = int(v.scale, 0, 6)
  const min = whole(v.min)
  const max = whole(v.max)
  if (scale === null || min === null || max === null) return null
  const currency = typeof v.currency === 'string' && /^[A-Z]{3}$/.test(v.currency) ? v.currency : null
  if (v.unit === 'MONEY' && currency === null) return null
  const rows = collect(v.rows, 12, (r) => {
    if (!isRec(r)) return null
    const key = str(r.key, MAX_ID)
    const label = text(r.label, 80)
    return key && label ? { key, label } : null
  })
  return { type: 'NUMBER', unit: v.unit as NumberUnit, currency, scale, min, max, suffix: text(v.suffix, 12), rows }
}

const parseChoice = (v: unknown): Choice | null => {
  if (!isRec(v)) return null
  const value = str(v.value, MAX_ID)
  const label = text(v.label, 120)
  return value && label ? { value, label } : null
}

export const parseSimpleInput = (v: unknown): SimpleInput | null => {
  if (!isRec(v)) return null
  switch (v.type) {
    case 'NUMBER':
      return parseNumberInput(v)
    case 'TEXT': {
      const maxLength = int(v.maxLength, 1, 4000)
      if (maxLength === null) return null
      return {
        type: 'TEXT',
        maxLength,
        placeholder: text(v.placeholder, 120),
        suggestions: collect(v.suggestions, 8, (s) => text(s, 120)),
      }
    }
    case 'CHOICE': {
      const options = collect(v.options, 40, parseChoice)
      return options.length > 0 ? { type: 'CHOICE', options, many: v.many === true } : null
    }
    case 'FILE': {
      const maxBytes = int(v.maxBytes, 1, 2 ** 31)
      if (maxBytes === null) return null
      return { type: 'FILE', accept: collect(v.accept, 20, (a) => str(a, 100)), maxBytes }
    }
    default:
      return null
  }
}

export const parseField = (v: unknown): Field | null => {
  if (!isRec(v)) return null
  const key = str(v.key, MAX_ID)
  const label = text(v.label, 120)
  const input = parseSimpleInput(v.input)
  // A field with no readable input can't be filled in, so the form can't be valid: drop the field.
  if (!key || !label || !input) return null
  // NUMBER with rows is not allowed inside a form (CONTRACT 7.4).
  if (input.type === 'NUMBER' && input.rows.length > 0) return null
  return {
    key,
    label,
    hint: text(v.hint, 240),
    required: v.required === true,
    secret: v.secret === true,
    value: typeof v.value === 'string' ? v.value.slice(0, MAX_TEXT) : null,
    input,
  }
}

export const parseInput = (v: unknown): Input | null => {
  if (!isRec(v)) return null
  if (v.type !== 'FORM') return parseSimpleInput(v)
  const title = text(v.title, 120)
  const fields = collect(v.fields, 20, parseField)
  if (!title || fields.length === 0) return null
  return { type: 'FORM', title, fields, submitLabel: text(v.submitLabel, 40) ?? 'Send' }
}

// ─── Actions ────────────────────────────────────────────────────────────────

const parseDo = (v: unknown): ActionDo | null => {
  if (!isRec(v)) return null
  switch (v.type) {
    case 'RUN':
      return { type: 'RUN' }
    case 'INPUT': {
      const input = parseInput(v.input)
      return input ? { type: 'INPUT', input } : null
    }
    case 'CONFIRM': {
      const title = text(v.title, 120)
      const body = text(v.body, 600)
      if (!title || !body) return null
      const input = v.input == null ? null : parseInput(v.input)
      // A confirm that asks for something we can't read can't be answered: drop the button.
      if (v.input != null && input === null) return null
      return { type: 'CONFIRM', title, body, yes: text(v.yes, 40) ?? 'Confirm', no: text(v.no, 40) ?? 'Cancel', input }
    }
    case 'OPEN': {
      const screen = str(v.screen, 40)
      if (!screen) return null
      const params: Record<string, string> = {}
      if (isRec(v.params)) {
        let n = 0
        for (const k of Object.keys(v.params)) {
          if (n++ >= 10) break
          const val = v.params[k]
          if (typeof val === 'string' && val.length <= MAX_ID) params[k] = val
        }
      }
      return { type: 'OPEN', screen, params, url: safeLink(v.url) }
    }
    default:
      return null
  }
}

const parseActionRaw = (v: unknown): Action | null => {
  if (!isRec(v)) return null
  const id = str(v.id, MAX_ID)
  const label = text(v.label, 60)
  const doo = parseDo(v.do)
  if (!id || !label || !doo) return null
  // A button that only opens a screen we have no address for does nothing here: hide it.
  if (doo.type === 'OPEN' && doo.url === null) return null
  const style = v.style === 'PRIMARY' || v.style === 'DANGER' ? v.style : 'DEFAULT'
  const expiresAt = typeof v.expiresAt === 'string' && !Number.isNaN(Date.parse(v.expiresAt)) ? v.expiresAt : null
  return { id, label, style, icon: icon(v.icon), do: doo, expiresAt }
}

const actions = (raw: unknown, limit: number): Action[] => collect(raw, limit, parseAction)

// ─── Items and cards ────────────────────────────────────────────────────────

const parseStatus = (v: unknown): Status | null => {
  if (!isRec(v)) return null
  const label = text(v.label, 40)
  return label ? { label, tone: tone(v.tone) } : null
}

export const parseItem = (v: unknown): Item | null => {
  if (!isRec(v)) return null
  const id = str(v.id, MAX_ID)
  const title = text(v.title, 200)
  if (!id || !title) return null
  const notice = isRec(v.notice) ? text(v.notice.text, 200) : null
  return {
    id,
    imageUrl: safeHttpsUrl(v.imageUrl),
    icon: icon(v.icon),
    initials: text(v.initials, 3),
    eyebrow: text(v.eyebrow, 80),
    title,
    subtitle: text(v.subtitle, 200),
    lines: collect(v.lines, 4, (l) => text(l, 240)),
    amount: money(v.amount),
    oldAmount: money(v.oldAmount),
    amountNote: text(v.amountNote, 60),
    status: parseStatus(v.status),
    notice: notice && isRec(v.notice) ? { text: notice, tone: tone(v.notice.tone) } : null,
    tags: collect(v.tags, 8, (t) => text(t, 60)),
    selected: v.selected === true,
    disabled: v.disabled === true,
    actions: actions(v.actions, 3),
  }
}

const parseItemsCard = (v: Rec, cardId: string, rev: number): ItemsCard | null => {
  const items = collect(v.items, 20, parseItem, 60)
  if (items.length === 0) return null
  const layout = v.layout === 'LIST' || v.layout === 'GRID' ? v.layout : 'CAROUSEL'
  let selection: ItemsCard['selection'] = null
  if (isRec(v.selection)) {
    const submit = parseAction(v.selection.submit)
    const min = int(v.selection.min, 0, 20)
    const max = int(v.selection.max, 1, 20)
    // A picker with no way to submit is not a picker; its items still show.
    if (submit && min !== null && max !== null && min <= max) {
      selection = { mode: v.selection.mode === 'ONE' ? 'ONE' : 'MANY', min, max, submit }
    }
  }
  return {
    type: 'ITEMS',
    cardId,
    rev,
    kind: typeof v.kind === 'string' && ITEM_KINDS.has(v.kind) ? (v.kind as ItemKind) : 'OTHER',
    title: text(v.title, 120),
    note: text(v.note, 200),
    layout,
    items,
    selection,
    footer: actions(v.footer, 3),
  }
}

const parseCardBody = (v: Rec, cardId: string, rev: number): Card | null => {
  switch (v.type) {
    case 'ITEMS':
      return parseItemsCard(v, cardId, rev)
    case 'CHANGES': {
      const title = text(v.title, 120)
      const rows = collect(v.rows, 20, (r) => {
        if (!isRec(r)) return null
        const id = str(r.id, MAX_ID)
        const rowTitle = text(r.title, 200)
        const changes = collect(r.changes, 8, (c) => {
          if (!isRec(c)) return null
          const label = text(c.label, 60)
          const to = text(c.to, 120)
          return label && to ? { label, from: text(c.from, 120), to } : null
        })
        return id && rowTitle && changes.length > 0 ? { id, title: rowTitle, changes, note: text(r.note, 200) } : null
      }, 60)
      if (!title || rows.length === 0) return null
      return { type: 'CHANGES', cardId, rev, title, note: text(v.note, 300), status: parseStatus(v.status), rows, actions: actions(v.actions, 3) }
    }
    case 'STATS': {
      const tiles = collect(v.tiles, 6, (t) => {
        if (!isRec(t)) return null
        const label = text(t.label, 60)
        const value = text(t.value, 40)
        if (!label || !value) return null
        return { label, value, note: text(t.note, 80), tone: tone(t.tone), action: t.action == null ? null : parseAction(t.action) }
      })
      return tiles.length > 0 ? { type: 'STATS', cardId, rev, tiles } : null
    }
    case 'QUESTION': {
      const about = v.about == null ? null : parseItem(v.about)
      let step: { index: number; total: number } | null = null
      if (isRec(v.step)) {
        const index = int(v.step.index, 1, 999)
        const total = int(v.step.total, 1, 999)
        if (index !== null && total !== null && index <= total) step = { index, total }
      }
      let input: { accepts: SimpleInput; submit: Action } | null = null
      if (isRec(v.input)) {
        const accepts = parseSimpleInput(v.input.accepts)
        const submit = parseAction(v.input.submit)
        if (accepts && submit) input = { accepts, submit }
      }
      const answered = text(v.answered, 300)
      const choices = actions(v.choices, 10)
      // Nothing to read, nothing to tap and nothing to type: not a card.
      if (!about && !answered && choices.length === 0 && !input) return null
      return { type: 'QUESTION', cardId, rev, about, step, answered, choices, input }
    }
    case 'BUTTONS': {
      const list = actions(v.actions, 10)
      return list.length > 0 ? { type: 'BUTTONS', cardId, rev, actions: list } : null
    }
    case 'UPLOAD': {
      const title = text(v.title, 120)
      const submit = parseAction(v.submit)
      const maxBytes = int(v.maxBytes, 1, 2 ** 31)
      if (!title || !submit || maxBytes === null) return null
      let template: { label: string; url: string } | null = null
      if (isRec(v.template)) {
        const label = text(v.template.label, 60)
        const url = safeHttpsUrl(v.template.url)
        if (label && url) template = { label, url }
      }
      return { type: 'UPLOAD', cardId, rev, title, note: text(v.note, 300), accept: collect(v.accept, 20, (a) => str(a, 100)), maxBytes, template, submit }
    }
    case 'FORM': {
      const title = text(v.title, 120)
      const submit = parseAction(v.submit)
      const fields = collect(v.fields, 20, parseField)
      if (!title || !submit || fields.length === 0) return null
      return { type: 'FORM', cardId, rev, title, note: text(v.note, 300), fields, submit, status: parseStatus(v.status) }
    }
    case 'LINK': {
      const title = text(v.title, 120)
      const action = parseAction(v.action)
      if (!title || !action) return null
      return { type: 'LINK', cardId, rev, icon: icon(v.icon) ?? 'link', title, note: text(v.note, 200), action }
    }
    default:
      return null
  }
}

const UUID = /^[0-9a-fA-F-]{8,64}$/

const parseCardRaw = (v: unknown): Card | null => {
  if (!isRec(v) || typeof v.type !== 'string') return null
  const cardId = typeof v.cardId === 'string' && UUID.test(v.cardId) ? v.cardId : null
  const rev = int(v.rev, 0, Number.MAX_SAFE_INTEGER)
  if (cardId === null || rev === null) return null
  return parseCardBody(v, cardId, rev)
}

/** The cards of a message's `attachments`: the new types only, PRODUCTS is read by `parseAttachments`. */
export const parseCards = (raw: unknown): Card[] => collect(raw, 12, parseCard, 24)

export const parseCardUpdates = (raw: unknown): CardUpdate[] =>
  collect(raw, 50, (u) => {
    if (!isRec(u)) return null
    const messageId = str(u.messageId, MAX_ID)
    const card = parseCard(u.card)
    return messageId && card ? { messageId, card } : null
  })

// ─── Strip, home, chats ─────────────────────────────────────────────────────

const parseStripRaw = (v: unknown): Strip | null => {
  if (!isRec(v)) return null
  const count = int(v.count, 0, 1_000_000)
  if (count === null) return null
  const items = collect(v.items, 20, (i): StripItem | null => {
    const item = parseItem(i)
    if (!item || !isRec(i)) return null
    let jumpTo: StripItem['jumpTo'] = null
    if (isRec(i.jumpTo)) {
      const messageId = str(i.jumpTo.messageId, MAX_ID)
      const cardId = str(i.jumpTo.cardId, MAX_ID)
      if (messageId && cardId) jumpTo = { messageId, cardId }
    }
    return { ...item, jumpTo }
  }, 40)
  return { count, summary: text(v.summary, 200) ?? '', items }
}

const parseChatSummary = (v: unknown): ChatSummary | null => {
  if (!isRec(v)) return null
  const id = str(v.id, MAX_ID)
  if (!id) return null
  return {
    id,
    title: text(v.title, 120) ?? 'New chat',
    updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : '',
    preview: text(v.preview, 200),
  }
}

export const parseChatSummaryOrNull = (v: unknown): ChatSummary | null => parseChatSummary(v)

const parseProfile = (v: unknown): WaysAiProfile | null => {
  if (!isRec(v)) return null
  const profileId = str(v.profileId, MAX_ID)
  const name = text(v.name, 80)
  const type = str(v.type, 20)
  return profileId && name && type
    ? { profileId, type, name, imageUrl: safeHttpsUrl(v.imageUrl), current: v.current === true }
    : null
}

const parseHomeRaw = (v: unknown): WaysAiHome | null => {
  if (!isRec(v)) return null
  const strip = parseStrip(v.strip) ?? { count: 0, summary: '', items: [] }
  return {
    chat: v.chat == null ? null : parseChatSummary(v.chat),
    profiles: collect(v.profiles, 10, parseProfile),
    suggestions: actions(v.suggestions, 8),
    menu: collect(v.menu, 40, (m) => {
      if (!isRec(m)) return null
      const action = parseAction(m.action)
      return action ? { action, note: text(m.note, 120) } : null
    }),
    strip,
  }
}

const parseChatListRaw = (v: unknown): ChatList | null => {
  if (!isRec(v) || !Array.isArray(v.items)) return null
  return {
    items: collect(v.items, 50, parseChatSummary, 100),
    nextCursor: typeof v.nextCursor === 'string' && v.nextCursor ? v.nextCursor : null,
  }
}

// ─── Action results and problems ────────────────────────────────────────────

const PROBLEMS: ReadonlySet<string> = new Set([
  'ACTION_EXPIRED', 'ACTION_NOT_FOUND', 'ACTION_CHANGED', 'PERMISSION_REQUIRED', 'VALUE_INVALID',
])

/** `code` and `details` sit side by side (CONTRACT 7.14), or inside `error`. A code we don't know is not an action problem. */
const parseProblemRaw = (body: unknown): ActionProblem | null => {
  if (!isRec(body)) return null
  const holder = isRec(body.error) ? body.error : body
  const code = holder.code
  if (typeof code !== 'string' || !PROBLEMS.has(code)) return null
  const details = isRec(holder.details) ? holder.details : isRec(body.details) ? body.details : {}
  return {
    code: code as ActionProblemCode,
    message: text(details.message, 240),
    field: text(details.field, MAX_ID),
    again: details.again == null ? null : parseAction(details.again),
    cards: parseCardUpdates(details.cards),
    strip: details.strip == null ? null : parseStrip(details.strip),
  }
}

const TURN_STATES: ReadonlySet<string> = new Set(['WORKING', 'DONE', 'STOPPED', 'FAILED'])

const parseTurnNewsRaw = (v: unknown): TurnNews | null => {
  if (!isRec(v) || typeof v.state !== 'string' || !TURN_STATES.has(v.state)) return null
  const chatId = str(v.chatId, MAX_ID)
  const messageId = str(v.messageId, MAX_ID)
  if (!chatId || !messageId) return null
  return { chatId, messageId, state: v.state as TurnState, text: text(v.text, 200), canStop: v.canStop === true, canRetry: v.canRetry === true }
}

/** Both envelopes: `{ success, data }` and the bare shape. */
export const unwrap = (body: unknown): unknown =>
  isRec(body) && 'data' in body && ('success' in body || 'message' in body) ? body.data : body

export const parseAction = guarded(parseActionRaw)
export const parseCard = guarded(parseCardRaw)
export const parseHome = guarded(parseHomeRaw)
export const parseStrip = guarded(parseStripRaw)
export const parseChatList = guarded(parseChatListRaw)
export const parseProblem = guarded(parseProblemRaw)
export const parseTurnNews = guarded(parseTurnNewsRaw)
