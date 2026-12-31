import test from 'node:test'
import assert from 'node:assert/strict'
import { askedBefore, nextText, NO_TURNS, turnLost, turnNews, turnStopping, turnWrote } from './turn'
import type { TurnNews } from './types'

const news = (extra: Partial<TurnNews> = {}): TurnNews => ({ chatId: 'c1', messageId: 'm1', state: 'WORKING', text: 'Checking your orders', canStop: true, canRetry: false, ...extra })

test('a turn keeps when it started, and takes each step’s words', () => {
  const first = turnNews(NO_TURNS, news(), 1000)
  const next = turnNews(first, news({ text: null }), 5000)
  assert.equal(next.running?.words, 'Checking your orders')
  assert.equal(next.running?.since, 1000)
  assert.equal(next.running?.heardAt, 5000)
  assert.equal(turnNews(NO_TURNS, news({ text: null }), 0).running?.words, 'Working on it')
})

test('the end clears the working line and says how it ended; late news is ignored', () => {
  const running = turnNews(NO_TURNS, news(), 1000)
  const failed = turnNews(running, news({ state: 'FAILED', canRetry: true }), 2000)
  assert.equal(failed.running, null)
  assert.deepEqual(failed.ended.m1, { state: 'FAILED', canRetry: true })
  assert.equal(turnNews(failed, news(), 3000).running, null)
})

test('the end of another answer leaves the running one', () => {
  const running = turnNews(NO_TURNS, news({ messageId: 'm2' }), 1000)
  assert.equal(turnNews(running, news({ state: 'DONE' }), 2000).running?.messageId, 'm2')
})

test('writing, stopping and losing a turn', () => {
  const running = turnNews(NO_TURNS, news(), 1000)
  assert.equal(turnWrote(running, 'm1', 4000).running?.atWork, false)
  assert.equal(turnWrote(running, 'm1', 4000).running?.heardAt, 4000)
  assert.equal(turnWrote(running, 'other', 4000), running)
  assert.equal(turnStopping(running, 'm1', true).running?.stopping, true)
  assert.equal(turnLost(running).running, null)
  assert.equal(turnLost(NO_TURNS), NO_TURNS)
})

test('a longer delta adds, a new round starts over, a late one is ignored', () => {
  assert.equal(nextText(undefined, 'I'), 'I')
  assert.equal(nextText('I will', 'I will check'), 'I will check')
  assert.equal(nextText('I will check your orders first', 'You sold'), 'You sold')
  assert.equal(nextText('You sold 14 items', 'You sold'), 'You sold 14 items')
})

test('what was asked is the person’s last words before the answer, never a file', () => {
  const thread = [
    { id: 'a', direction: 'INBOUND', content: 'sales?' },
    { id: 'b', direction: 'OUTBOUND', content: 'One moment' },
    { id: 'c', direction: 'OUTBOUND', content: "I couldn't answer that." },
    { id: 'd', direction: 'INBOUND', content: 'see this', file: 'https://x/y.png' },
    { id: 'e', direction: 'OUTBOUND', content: 'No' },
  ]
  assert.equal(askedBefore(thread, 'c'), 'sales?')
  assert.equal(askedBefore(thread, 'e'), null)
  assert.equal(askedBefore(thread, 'gone'), null)
})
