import test from 'node:test'
import assert from 'node:assert/strict'
import { checkRange, compareWhole, groupThousands, pressKey, scaledToTyped, typedComma, typedToScaled } from './numbers'

test('typed text becomes a whole-number string at the scale', () => {
  assert.equal(typedToScaled('2500', 2), '250000')
  assert.equal(typedToScaled('2500.5', 2), '250050')
  assert.equal(typedToScaled('0.6', 3), '600')
  assert.equal(typedToScaled('600', 0), '600')
  assert.equal(typedToScaled('007', 0), '7')
  assert.equal(typedToScaled('2.', 2), '200')
  assert.equal(typedToScaled('.5', 1), '5')
})

test('too many decimals, or no number, is refused', () => {
  assert.equal(typedToScaled('1.234', 2), null)
  assert.equal(typedToScaled('', 2), null)
  assert.equal(typedToScaled('.', 2), null)
  assert.equal(typedToScaled('1e5', 2), null)
  assert.equal(typedToScaled('-3', 2), null)
  assert.equal(typedToScaled('1.5', 0), null)
})

test('scaledToTyped is the reverse and drops trailing zeros', () => {
  assert.equal(scaledToTyped('250000', 2), '2500')
  assert.equal(scaledToTyped('250050', 2), '2500.5')
  assert.equal(scaledToTyped('600', 3), '0.6')
  assert.equal(scaledToTyped('5', 2), '0.05')
  assert.equal(scaledToTyped('0', 2), '0')
  assert.equal(scaledToTyped('42', 0), '42')
})

test('typed and scaled round-trip, with no float in between', () => {
  for (const typed of ['0.001', '12345678901234.5', '999999999999.99']) {
    const scale = typed.split('.')[1]?.length ?? 0
    const scaled = typedToScaled(typed, scale)
    assert.ok(scaled)
    assert.equal(scaledToTyped(scaled as string, scale), typed)
  }
})

test('compareWhole orders by length, then by digits', () => {
  assert.equal(compareWhole('9', '10'), -1)
  assert.equal(compareWhole('100', '99'), 1)
  assert.equal(compareWhole('0042', '42'), 0)
  assert.equal(compareWhole('123456789012345678', '123456789012345679'), -1)
})

test('range check against min and max', () => {
  assert.equal(checkRange(null, '1', '10'), 'EMPTY')
  assert.equal(checkRange('0', '1', '10'), 'LOW')
  assert.equal(checkRange('11', '1', '10'), 'HIGH')
  assert.equal(checkRange('10', '1', '10'), 'OK')
})

test('pad keys: one dot, decimals limited, no leading zeros', () => {
  assert.equal(pressKey('', '.', 2, 9), '0.')
  assert.equal(pressKey('1.5', '.', 2, 9), '1.5')
  assert.equal(pressKey('1.55', '5', 2, 9), '1.55')
  assert.equal(pressKey('0', '5', 2, 9), '5')
  assert.equal(pressKey('0', '0', 2, 9), '0')
  assert.equal(pressKey('12', '.', 0, 9), '12')
  assert.equal(pressKey('123', '4', 0, 3), '123')
  assert.equal(pressKey('12', 'back', 0, 9), '1')
  assert.equal(pressKey('1', 'x', 0, 9), '1')
})

test('thousands grouping keeps the typed fraction', () => {
  assert.equal(groupThousands('1234567.5'), '1,234,567.5')
  assert.equal(groupThousands('999'), '999')
  assert.equal(groupThousands('1000.'), '1,000.')
})

test('a comma typed on a phone keyboard is the decimal point, never dropped', () => {
  assert.equal(typedComma('2', '2,'), '2.')
  assert.equal(typedComma('1,000', '1,000,'), '1,000.')
  assert.equal(typedComma('', ','), '.')
  assert.equal(typedComma('25', '2,5'), '2.5')
  // A digit, a deletion and our own grouping are left as they are.
  assert.equal(typedComma('1,000', '1,0005'), '1,0005')
  assert.equal(typedComma('1,000', '1,00'), '1,00')
})
