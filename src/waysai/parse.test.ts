import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAction, parseCard, parseCards, parseHome, parseProblem, parseStrip, parseTurnNews, safeLink, unwrap } from './parse'
import { toChatMessage } from '../lib/attachments'
import type { ChatMessageWire } from '../types'

const ID = '00000000-0000-4000-8000-000000000001'
const run = { id: 'a1', label: 'Accept', style: 'PRIMARY', icon: 'check', do: { type: 'RUN' }, expiresAt: null }
const item = (extra: Record<string, unknown> = {}) => ({ id: 'i1', title: 'Order 1', ...extra })
const items = (list: unknown[], extra: Record<string, unknown> = {}) => ({ type: 'ITEMS', cardId: ID, rev: 1, kind: 'ORDER', layout: 'LIST', items: list, footer: [], ...extra })

test('an unknown card type is dropped, its neighbours stay', () => {
  const cards = parseCards([{ type: 'HOLOGRAM', cardId: ID, rev: 1 }, items([item()]), 'text', null, 5])
  assert.equal(cards.length, 1)
  assert.equal(cards[0]?.type, 'ITEMS')
})

test('a card needs a cardId and a whole-number rev', () => {
  assert.equal(parseCard(items([item()], { cardId: undefined })), null)
  assert.equal(parseCard(items([item()], { cardId: 'not a uuid!!' })), null)
  assert.equal(parseCard(items([item()], { rev: 1.5 })), null)
  assert.equal(parseCard(items([item()], { rev: -1 })), null)
})

test('a bad item is dropped, not the card; a card with no good item is dropped', () => {
  const c = parseCard(items([item(), { id: '', title: 'x' }, { id: 'i3' }, 7]))
  assert.ok(c && c.type === 'ITEMS')
  assert.equal(c.items.length, 1)
  assert.equal(parseCard(items([{ nope: true }])), null)
})

test('at most 20 items, 4 lines, 8 tags, 3 actions per item', () => {
  const many = Array.from({ length: 40 }, (_, i) => item({ id: `i${i}`, lines: ['a', 'b', 'c', 'd', 'e', 'f'], tags: Array.from({ length: 12 }, (_, t) => `t${t}`), actions: [run, run, run, run, run].map((a, n) => ({ ...a, id: `a${n}` })) }))
  const c = parseCard(items(many))
  assert.ok(c && c.type === 'ITEMS')
  assert.equal(c.items.length, 20)
  assert.equal(c.items[0]?.lines.length, 4)
  assert.equal(c.items[0]?.tags.length, 8)
  assert.equal(c.items[0]?.actions.length, 3)
})

test('unknown tones become NEUTRAL, unknown icons null, http images are dropped', () => {
  const c = parseCard(items([item({ status: { label: 'New', tone: 'PURPLE' }, icon: 'Not An Icon', imageUrl: 'http://x.com/a.png' })]))
  assert.ok(c && c.type === 'ITEMS')
  assert.equal(c.items[0]?.status?.tone, 'NEUTRAL')
  assert.equal(c.items[0]?.icon, null)
  assert.equal(c.items[0]?.imageUrl, null)
})

test('markup in text is kept as plain text (it is only ever rendered as a text node)', () => {
  const c = parseCard(items([item({ title: '<img src=x onerror=alert(1)>' })]))
  assert.ok(c && c.type === 'ITEMS')
  assert.equal(c.items[0]?.title, '<img src=x onerror=alert(1)>')
})

test('actions: unknown kinds and OPEN with no usable address are dropped', () => {
  assert.ok(parseAction(run))
  assert.equal(parseAction({ ...run, do: { type: 'TELEPORT' } }), null)
  assert.equal(parseAction({ ...run, do: { type: 'OPEN', screen: 'ORDER', params: {}, url: null } }), null)
  assert.equal(parseAction({ ...run, do: { type: 'OPEN', screen: 'ORDER', params: {}, url: 'javascript:alert(1)' } }), null)
  assert.equal(parseAction({ ...run, do: { type: 'OPEN', screen: 'ORDER', params: {}, url: 'data:text/html,hi' } }), null)
  assert.ok(parseAction({ ...run, do: { type: 'OPEN', screen: 'ORDER', params: { id: '1' }, url: 'https://waysdrop.com/orders/1' } }))
  assert.equal(parseAction({ ...run, id: 'x'.repeat(201) }), null)
  assert.equal(parseAction({ ...run, label: '' }), null)
})

test('links: https or a path on this site, never credentials or other schemes', () => {
  assert.equal(safeLink('https://waysdrop.com/a', 'https://staging.waysdrop.com'), 'https://waysdrop.com/a')
  assert.equal(safeLink('/orders/1', 'https://waysdrop.com'), 'https://waysdrop.com/orders/1')
  assert.equal(safeLink('//evil.com/x', 'https://waysdrop.com'), null)
  assert.equal(safeLink('/\\evil.com', 'https://waysdrop.com'), null)
  assert.equal(safeLink('http://waysdrop.com', 'https://waysdrop.com'), null)
  assert.equal(safeLink('https://user:pw@waysdrop.com/', null), null)
  assert.equal(safeLink('/x', null), null)
})

test('a CONFIRM that asks for something unreadable is dropped', () => {
  const confirm = { ...run, do: { type: 'CONFIRM', title: 'Sure?', body: 'This cannot be undone.', yes: 'Yes', no: 'No', input: { type: 'TEXT' } } }
  assert.equal(parseAction(confirm), null)
  const ok = { ...confirm, do: { ...confirm.do, input: { type: 'TEXT', maxLength: 50, placeholder: null, suggestions: [] } } }
  assert.ok(parseAction(ok))
})

test('NUMBER inputs: scale, min and max are whole-number strings; MONEY needs a currency', () => {
  const num = { type: 'NUMBER', unit: 'WEIGHT', currency: null, scale: 3, min: '10', max: '50000', suffix: null, rows: [] }
  const withInput = (input: unknown) => parseAction({ ...run, do: { type: 'INPUT', input } })
  assert.ok(withInput(num))
  assert.equal(withInput({ ...num, min: '1.5' }), null)
  assert.equal(withInput({ ...num, max: 'lots' }), null)
  assert.equal(withInput({ ...num, scale: 9 }), null)
  assert.equal(withInput({ ...num, unit: 'MONEY' }), null)
  assert.ok(withInput({ ...num, unit: 'MONEY', currency: 'NGN', scale: 2 }))
})

test('a picker without a submit button is still a card, just not a picker', () => {
  const c = parseCard(items([item()], { selection: { mode: 'MANY', min: 1, max: 3, submit: { nope: 1 } } }))
  assert.ok(c && c.type === 'ITEMS')
  assert.equal(c.selection, null)
  const picker = parseCard(items([item()], { selection: { mode: 'ONE', min: 1, max: 1, submit: run } }))
  assert.ok(picker && picker.type === 'ITEMS' && picker.selection?.mode === 'ONE')
})

test('every other card type reads', () => {
  const base = { cardId: ID, rev: 1 }
  const fieldText = { key: 'k', label: 'Key', required: true, secret: true, input: { type: 'TEXT', maxLength: 10 } }
  assert.equal(parseCard({ ...base, type: 'CHANGES', title: 'T', rows: [{ id: 'r', title: 'Milk', changes: [{ label: 'Stock', from: '1', to: '2' }] }], actions: [run] })?.type, 'CHANGES')
  assert.equal(parseCard({ ...base, type: 'STATS', tiles: [{ label: 'Orders', value: '5', tone: 'GOOD' }] })?.type, 'STATS')
  assert.equal(parseCard({ ...base, type: 'QUESTION', choices: [run] })?.type, 'QUESTION')
  assert.equal(parseCard({ ...base, type: 'BUTTONS', actions: [run] })?.type, 'BUTTONS')
  assert.equal(parseCard({ ...base, type: 'UPLOAD', title: 'Up', accept: ['.csv'], maxBytes: 1000, submit: run })?.type, 'UPLOAD')
  assert.equal(parseCard({ ...base, type: 'FORM', title: 'F', fields: [fieldText], submit: run })?.type, 'FORM')
  assert.equal(parseCard({ ...base, type: 'LINK', icon: 'link', title: 'L', action: run })?.type, 'LINK')
})

test('empty cards are dropped: no buttons, no tiles, nothing to answer', () => {
  const base = { cardId: ID, rev: 1 }
  assert.equal(parseCard({ ...base, type: 'BUTTONS', actions: [] }), null)
  assert.equal(parseCard({ ...base, type: 'STATS', tiles: [] }), null)
  assert.equal(parseCard({ ...base, type: 'QUESTION', choices: [] }), null)
  assert.equal(parseCard({ ...base, type: 'CHANGES', title: 'T', rows: [] }), null)
})

test('a FORM field with NUMBER rows is refused (CONTRACT 7.4)', () => {
  const base = { cardId: ID, rev: 1, type: 'FORM', title: 'F', submit: run }
  const rows = { key: 'k', label: 'K', input: { type: 'NUMBER', unit: 'COUNT', currency: null, scale: 0, min: '0', max: '9', suffix: null, rows: [{ key: 'a', label: 'A' }] } }
  assert.equal(parseCard({ ...base, fields: [rows] }), null)
})

test('hostile input never throws', () => {
  const evil = { type: 'ITEMS', cardId: ID, get rev(): number { throw new Error('boom') } }
  assert.equal(parseCard(evil), null)
  assert.deepEqual(parseCards('nope'), [])
  assert.deepEqual(parseCards(Array.from({ length: 5000 }, () => ({ type: 'x' }))), [])
})

test('problems: code and details side by side, or inside error', () => {
  const p = parseProblem({ code: 'ACTION_EXPIRED', details: { again: run } })
  assert.equal(p?.code, 'ACTION_EXPIRED')
  assert.equal(p?.again?.id, 'a1')
  assert.equal(parseProblem({ error: { code: 'VALUE_INVALID', details: { message: 'Too high', field: 'weight' } } })?.field, 'weight')
  const changed = parseProblem({ code: 'ACTION_CHANGED', details: { cards: [{ messageId: 'm1', card: items([item()]) }, { messageId: '', card: {} }] } })
  assert.equal(changed?.cards.length, 1)
  assert.equal(parseProblem({ code: 'SOMETHING_ELSE' }), null)
  assert.equal(parseProblem(null), null)
})

test('both envelopes are accepted', () => {
  assert.deepEqual(unwrap({ success: true, message: 'ok', data: { a: 1 } }), { a: 1 })
  assert.deepEqual(unwrap({ a: 1 }), { a: 1 })
})

test('the strip and home keep what reads', () => {
  const s = parseStrip({ count: 2, summary: '2 orders', items: [{ ...item(), jumpTo: { messageId: 'm', cardId: ID } }, { nope: 1 }] })
  assert.equal(s?.items.length, 1)
  assert.deepEqual(s?.items[0]?.jumpTo, { messageId: 'm', cardId: ID })
  const home = parseHome({ chat: null, profiles: [{ profileId: 'p', type: 'Store', name: 'Shop', current: true }, {}], suggestions: [run, 'x'], menu: [{ action: run, note: 'n' }], strip: { count: 0, summary: '', items: [] } })
  assert.equal(home?.profiles.length, 1)
  assert.equal(home?.suggestions.length, 1)
  assert.equal(home?.menu[0]?.note, 'n')
})

test('only WaysAI (BOT) messages carry cards', () => {
  const wire = (senderRole: string): ChatMessageWire => ({ id: 'm', direction: 'OUTBOUND', senderRole: senderRole as 'BOT', type: 'TEXT', createdAt: new Date().toISOString(), attachments: [items([item()])] })
  assert.equal(toChatMessage(wire('BOT')).cards?.length, 1)
  assert.equal(toChatMessage(wire('MEMBER')).cards, null)
  assert.equal(toChatMessage(wire('VISITOR')).cards, null)
})

test('turn news needs a chat, a message and a known state', () => {
  const news = { chatId: 'c1', messageId: 'm1', state: 'WORKING', text: 'Checking your sales', canStop: true, canRetry: false }
  assert.deepEqual(parseTurnNews(news), news)
  assert.equal(parseTurnNews({ ...news, state: 'PAUSED' }), null)
  assert.equal(parseTurnNews({ ...news, messageId: 5 }), null)
  assert.equal(parseTurnNews(null), null)
  assert.equal(parseTurnNews({ ...news, text: null, canStop: 'yes' })?.canStop, false)
})
