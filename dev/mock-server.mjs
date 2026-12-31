// A stand-in for the WaysAI server (REST + socket) for building and testing the
// widget before the real one exists. Not shipped. Run: node dev/mock-server.mjs
// Needs `socket.io`: it is read from the waysdrop-server checkout, so the widget
// gets no new dependency (set SOCKET_IO_FROM to point elsewhere).
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import * as fx from './fixtures.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const from = process.env.SOCKET_IO_FROM ?? path.resolve(here, '../../waysdrop-server/package.json')
const { Server } = createRequire(from)('socket.io')
const PORT = Number(process.env.PORT ?? 4010)
const OUT = path.join(here, '.out')

const state = {
  ordersCard: fx.orders(1, false),
  changesCard: fx.changes(1),
  weightCard: fx.weightQuestion(1),
  flaky: new Set(),
  log: [],
  chats: structuredClone(fx.chatList),
  // Set from the outside with /__set: how a button is renewed ('same', 'gone', 'none' for a server without it).
  renew: 'same',
  turns: new Map(),
}

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}
const ok = (res, data) => json(res, 200, { success: true, message: 'OK', data })
const readBody = (req) => new Promise((resolve) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => resolve(Buffer.concat(chunks)))
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.map': 'application/json' }

const bubble = (label) => ({ id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, direction: 'INBOUND', senderRole: 'USER', type: 'TEXT', content: label, createdAt: new Date().toISOString() })
const botMsg = (content, cards = []) => ({ id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, direction: 'OUTBOUND', senderRole: 'BOT', type: 'TEXT', content, createdAt: new Date().toISOString(), attachments: cards })
const stripLeft = (n) => ({ ...fx.strip(), count: n, summary: `${n} waiting`, items: fx.strip().items.slice(0, n) })

function runAction(id, value) {
  const label = id.replace(/^[a-z]+:/, '')
  if (id === 'ok:accept-o1') {
    state.ordersCard = fx.orders(state.ordersCard.rev + 1, true)
    return { messages: [bubble('Accept'), botMsg('Accepted #WD-10248. Looking for a courier.')], cards: [{ messageId: 'm-orders', card: state.ordersCard }], strip: stripLeft(2) }
  }
  if (id === 'ok:weight') {
    state.weightCard = fx.weightQuestion(state.weightCard.rev + 1, `Weight: ${value?.value ?? '?'} (in grams at scale 3)`)
    return { messages: [bubble('Send weight'), botMsg('Got it.')], cards: [{ messageId: 'm-q2', card: state.weightCard }], strip: null }
  }
  if (id === 'ok:apply') {
    state.changesCard = { ...fx.changes(state.changesCard.rev + 1), status: { label: 'Applied', tone: 'GOOD' }, actions: [{ ...fx.changes().actions[1] }] }
    return { messages: [bubble('Apply changes'), botMsg('Applied 3 changes.')], cards: [{ messageId: 'm-changes', card: state.changesCard }], strip: null }
  }
  if (id === 'ok:look-orders') return { messages: [bubble('Show new orders'), botMsg('You have 2 new orders.', [state.ordersCard])], cards: [], strip: null }
  if (id === 'ok:look-low' || id === 'ok:look-sales') return { messages: [bubble(label), botMsg('Here are your numbers.', [{ ...fx.stats(), cardId: fx.uuid(40 + Math.floor(Math.random() * 50)) }])], cards: [], strip: null }
  return { messages: [bubble(label), botMsg(`Done: ${id}${value ? `. You sent ${JSON.stringify(value)}` : ''}`)], cards: [], strip: null }
}

/** The old button's card again: with a fresh button in its place, or without it when it can't be done any more. */
function renew(id) {
  const gone = state.renew === 'gone'
  const card = structuredClone(state.ordersCard)
  card.rev += 1
  let fresh = null
  for (const it of card.items) {
    it.actions = it.actions.flatMap((a) => {
      if (a.id !== id) return [a]
      if (gone) return []
      fresh = { ...a, id: a.id.replace(/^expired:/, 'ok:'), expiresAt: new Date(Date.now() + 600_000).toISOString() }
      return [fresh]
    })
  }
  state.ordersCard = card
  return { cards: [{ messageId: 'm-orders', card }], action: fresh, messages: gone ? [botMsg('Order #WD-10247 is already accepted.')] : [], strip: null }
}

/** One answer with its `waysai-turn` events. The words typed pick the case: slow, rounds, failed, lost. */
async function turn(socket, text) {
  const id = `w-${Date.now()}`
  const record = { stopped: false }
  state.turns.set(id, record)
  const news = (stateName, words, canRetry = false) => socket.emit('waysai-turn', { chatId: 'chat-1', messageId: id, state: stateName, text: words, canStop: stateName === 'WORKING', canRetry })
  const delta = (t) => socket.emit('waysai-delta', { chatId: 'chat-1', messageId: id, text: t })
  const say = (content) => socket.emit('support-new-message', { chatId: 'chat-1', message: { id, direction: 'OUTBOUND', senderRole: 'BOT', type: 'TEXT', content, createdAt: new Date().toISOString(), attachments: [] } })
  const wait = async (ms) => { for (let t = 0; t < ms && !record.stopped; t += 100) await sleep(100) }
  news('WORKING', 'Working on it')
  // An answer that goes quiet: nothing more is ever sent.
  if (text.includes('lost')) return
  if (text.includes('rounds')) {
    delta("I'll check your sales for this week and your orders first.")
    await wait(1500)
    news('WORKING', 'Checking your sales')
    await wait(2500)
    delta('You sold')
    await wait(3000)
  } else {
    news('WORKING', 'Checking your sales')
    await wait(text.includes('slow') ? 9000 : 2500)
  }
  if (record.stopped) {
    await sleep(900)
    say('Stopped. Nothing was changed.')
    news('STOPPED', null)
  } else if (text.includes('failed')) {
    say("I couldn't answer that.")
    news('FAILED', null, true)
  } else {
    say('You sold 14 items this week, mostly Ofada Rice 2kg.')
    news('DONE', null)
  }
  state.turns.delete(id)
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`)
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*')
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key, X-Visitor-Id, X-Waysdrop-Client, X-Upload-Ticket')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS')
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }

  const p = url.pathname
  if (p === '/__log') return json(res, 200, state.log)
  if (p === '/__set') { for (const [k, v] of url.searchParams) state[k] = v; return json(res, 200, {}) }
  if (p === '/__reset') { Object.assign(state, { ordersCard: fx.orders(1, false), changesCard: fx.changes(1), weightCard: fx.weightQuestion(1), log: [], chats: structuredClone(fx.chatList) }); state.flaky.clear(); return json(res, 200, {}) }
  if (p === '/__push') {
    // Another device changed a card: the same change goes out on the socket.
    state.ordersCard = fx.orders(state.ordersCard.rev + 3, true)
    io.emit('waysai-updated', { chatId: 'chat-1', cards: [{ messageId: 'm-orders', card: state.ordersCard }], strip: stripLeft(1) })
    return json(res, 200, {})
  }

  if (p.startsWith('/v2/waysai') || p.startsWith('/v2/uploads')) {
    const raw = await readBody(req)
    const guest = !req.headers.authorization && !req.headers.cookie
    state.log.push({ method: req.method, path: p + url.search, key: req.headers['idempotency-key'] ?? null, visitor: req.headers['x-visitor-id'] ?? null, auth: req.headers.authorization ?? null, client: req.headers['x-waysdrop-client'] ?? null, ticket: req.headers['x-upload-ticket'] ?? null, body: raw.length < 2000 ? raw.toString() : '[big]' })
    const profileId = url.searchParams.get('profileId')

    if (p === '/v2/uploads/tickets') return json(res, 201, { ticket: 't-1', expiresAt: new Date(Date.now() + 600_000).toISOString(), maxFiles: 1 })
    if (p === '/v2/waysai/uploads') {
      await sleep(600)
      return ok(res, { uploadId: `up-${Date.now()}`, name: 'file', bytes: raw.length, mime: 'application/octet-stream' })
    }
    if (p === '/v2/waysai/home') {
      if (url.searchParams.get('profileId') === 'p-personal') return ok(res, { ...fx.home(false), chat: null, profiles: fx.home(false).profiles.map((x) => ({ ...x, current: x.profileId === 'p-personal' })), strip: { count: 0, summary: '', items: [] } })
      if (process.env.HOME_FAILS) return json(res, 404, { code: 'NOT_FOUND' })
      return ok(res, fx.home(guest))
    }
    if (p === '/v2/waysai/strip') return ok(res, guest ? { count: 0, summary: '', items: [] } : fx.strip())
    if (p === '/v2/waysai/chats' && req.method === 'GET') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase()
      await sleep(150)
      return ok(res, { items: state.chats.filter((c) => !q || c.title.toLowerCase().includes(q)), nextCursor: null })
    }
    if (p === '/v2/waysai/chats' && req.method === 'POST') return ok(res, { chat: { id: 'chat-new', title: 'New chat', updatedAt: new Date().toISOString(), preview: null }, messages: [] })
    const chatMatch = p.match(/^\/v2\/waysai\/chats\/([^/]+)(\/resume)?$/)
    if (chatMatch) {
      const [, id, resume] = chatMatch
      if (req.method === 'DELETE') { state.chats = state.chats.filter((c) => c.id !== id); return ok(res, {}) }
      const chat = state.chats.find((c) => c.id === id) ?? fx.home(guest).chat
      const messages = id === 'chat-1' ? fx.conversation(state) : [fx.conversation(state)[0]]
      if (profileId === 'p-personal') return ok(res, { chat: null, messages: [], nextCursor: null })
      return ok(res, { chat, messages, nextCursor: null, ...(resume ? {} : {}) })
    }
    const stopMatch = p.match(/^\/v2\/waysai\/chats\/[^/]+\/stop$/)
    if (stopMatch && req.method === 'POST') {
      const turn = state.turns.get(JSON.parse(raw.toString()).messageId)
      if (turn) turn.stopped = true
      return ok(res, { stopping: !!turn })
    }
    const renewMatch = p.match(/^\/v2\/waysai\/actions\/([^/]+)\/renew$/)
    if (renewMatch && req.method === 'POST') {
      if (state.renew === 'none') return json(res, 404, { statusCode: 404, message: 'Cannot POST' })
      await sleep(700)
      return ok(res, renew(decodeURIComponent(renewMatch[1])))
    }
    const actionMatch = p.match(/^\/v2\/waysai\/actions\/(.+)$/)
    if (actionMatch && req.method === 'POST') {
      const id = decodeURIComponent(actionMatch[1])
      const body = raw.length ? JSON.parse(raw.toString()) : {}
      const kind = id.split(':')[0]
      if (kind === 'slow') await sleep(2000)
      if (kind === 'expired') return json(res, 410, { code: 'ACTION_EXPIRED', message: 'Expired', details: { again: { id: 'ok:look-orders', label: 'Show orders again', style: 'DEFAULT', icon: null, do: { type: 'RUN' }, expiresAt: null } } })
      if (kind === 'changed') return json(res, 409, { code: 'ACTION_CHANGED', details: { cards: [{ messageId: 'm-orders', card: fx.orders(state.ordersCard.rev + 5, true) }], strip: stripLeft(1) } })
      if (kind === 'perm') return json(res, 403, { code: 'PERMISSION_REQUIRED', details: { message: 'You need the Offers permission to publish. Ask the store owner.' } })
      if (kind === 'invalid') return json(res, 422, { code: 'VALUE_INVALID', details: { message: 'That store address does not look right.', field: 'url' } })
      if (id === 'fail:once') {
        const key = req.headers['idempotency-key'] ?? ''
        if (!state.flaky.has(key)) { state.flaky.add(key); return json(res, 503, {}) }
      }
      if (id === 'gone:x') return json(res, 404, { code: 'ACTION_NOT_FOUND' })
      return ok(res, runAction(id, body.value))
    }
    return json(res, 404, { code: 'NOT_FOUND' })
  }

  // The harness page and its bundle.
  const file = p === '/' ? '/index.html' : p
  const full = path.join(OUT, path.normalize(file).replace(/^(\.\.[/\\])+/, ''))
  if (full.startsWith(OUT) && fs.existsSync(full) && fs.statSync(full).isFile()) {
    res.writeHead(200, { 'Content-Type': mime[path.extname(full)] ?? 'application/octet-stream' })
    return fs.createReadStream(full).pipe(res)
  }
  res.writeHead(404)
  res.end('not found')
})

const io = new Server(server, { cors: { origin: true, credentials: true } })
io.on('connection', (socket) => {
  const auth = socket.handshake.auth ?? {}
  if (auth.token) socket.emit('connected', { message: 'ok', role: 'USER', userId: 'u1', profiles: [] })
  else socket.emit('connected', { message: 'ok', role: 'VISITOR', visitorId: auth.visitorId || `v-${socket.id.slice(0, 6)}` })

  socket.on('support-send-message', async (dto) => {
    const text = String(dto.content ?? '')
    const mine = { id: `s-${Date.now()}`, direction: 'INBOUND', senderRole: auth.token ? 'USER' : 'VISITOR', type: 'TEXT', content: text, createdAt: new Date().toISOString() }
    socket.emit('support-message-sent', { chatId: 'chat-1', message: mine })
    if (/slow|rounds|failed|lost/.test(text)) return void turn(socket, text)
    if (text.includes('question')) return void socket.emit('support-new-message', { chatId: 'chat-1', message: botMsg('How much does it weigh when packed?', [{ ...fx.weightQuestion(1), cardId: fx.uuid(60) }]) })
    socket.emit('support-typing', { chatId: 'chat-1', isTyping: true, actor: 'WAYSAI' })
    await sleep(500)
    const reply = 'Sure. Here is what I found for you, and a card you can act on right away.'
    const id = `w-${Date.now()}`
    for (let i = 1; i <= 6; i++) {
      socket.emit('waysai-delta', { chatId: 'chat-1', messageId: id, text: reply.slice(0, Math.ceil((reply.length * i) / 6)) })
      await sleep(180)
    }
    const cards = /order/i.test(text) ? [state.ordersCard] : /stat|sales/i.test(text) ? [fx.stats()] : /upload|file/i.test(text) ? [fx.upload()] : []
    socket.emit('support-new-message', { chatId: 'chat-1', message: { id, direction: 'OUTBOUND', senderRole: 'BOT', type: 'TEXT', content: reply, createdAt: new Date().toISOString(), attachments: cards } })
  })
})

server.listen(PORT, () => console.log(`mock WaysAI on http://localhost:${PORT}`))
