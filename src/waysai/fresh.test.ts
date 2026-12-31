import test from 'node:test'
import assert from 'node:assert/strict'
import { actionsOf, ageNote, askAfterRenew, nextExpiry, pastDue } from './fresh'
import type { Action, Card, Input } from './types'

const run = (id: string, label = 'Accept', expiresAt: string | null = null): Action => ({ id, label, style: 'PRIMARY', icon: null, do: { type: 'RUN' }, expiresAt })
const number: Input = { type: 'NUMBER', unit: 'COUNT', currency: null, scale: 0, min: '0', max: '9', suffix: null, rows: [] }
const AT = '2026-12-31T10:00:00.000Z'
const now = Date.parse(AT)

test('a button runs out at its time, one without a time never does', () => {
  assert.equal(pastDue(run('a', 'Accept', AT), now), true)
  assert.equal(pastDue(run('a', 'Accept', AT), now - 1), false)
  assert.equal(pastDue(run('a'), now), false)
})

test('every button of a card is found', () => {
  const item = { id: 'i', imageUrl: null, icon: null, initials: null, eyebrow: null, title: 't', subtitle: null, lines: [], amount: null, oldAmount: null, amountNote: null, status: null, notice: null, tags: [], selected: false, disabled: false, actions: [run('item')] }
  const items: Card = { type: 'ITEMS', cardId: 'c', rev: 1, kind: 'ORDER', title: null, note: null, layout: 'LIST', items: [item], selection: { mode: 'ONE', min: 1, max: 1, submit: run('pick') }, footer: [run('foot')] }
  assert.deepEqual(actionsOf(items).map((a) => a.id), ['item', 'foot', 'pick'])
  const question: Card = { type: 'QUESTION', cardId: 'q', rev: 1, about: null, step: null, answered: null, choices: [run('yes')], input: { accepts: number, submit: run('send') } }
  assert.deepEqual(actionsOf(question).map((a) => a.id), ['yes', 'send'])
})

test('the note says to tap again after a renewal, else that things may have changed', () => {
  const actions = [run('old', 'Accept', AT), run('new', 'Accept')]
  assert.equal(ageNote(actions, 'new', () => true), 'Up to date. Tap again to accept.')
  assert.equal(ageNote([run('new', 'Save price')], 'new', () => false), 'Up to date. Tap again to confirm.')
  assert.equal(ageNote(actions, null, (a) => a.id === 'old'), 'Prices and stock may have changed.')
  assert.equal(ageNote(actions, null, () => false), null)
})

test('the next time to draw again is the soonest one still ahead', () => {
  const later = '2026-12-31T10:05:00.000Z'
  assert.equal(nextExpiry([run('a', 'x', later), run('b', 'x', AT), run('c')], now - 1000), now)
  assert.equal(nextExpiry([run('a', 'x', AT)], now), null)
})

test('an open sheet asks with the fresh words, keeps its own input, or closes', () => {
  const ask: Action = { ...run('a'), do: { type: 'INPUT', input: number } }
  const confirm: Action = { ...run('b'), do: { type: 'CONFIRM', title: 't', body: 'b', yes: 'y', no: 'n', input: null } }
  assert.equal(askAfterRenew(ask, { ...ask, id: 'a2' })?.id, 'a2')
  assert.deepEqual(askAfterRenew(ask, run('a2')), { ...run('a2'), do: ask.do })
  assert.equal(askAfterRenew(confirm, run('b2')), null)
})
