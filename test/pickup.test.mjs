import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePickup, isReady } from '../src/pickup.mjs';

const basePickup = {
  start: '09:00',
  end: '10:00',
  collected: false,
};

test('validatePickup accepts valid pickups', () => {
  assert.doesNotThrow(() => validatePickup({ ...basePickup }));
  assert.doesNotThrow(() => validatePickup({ ...basePickup, collected: true }));
  assert.doesNotThrow(() =>
    validatePickup({ start: '00:00', end: '23:59', collected: false }),
  );
});

test('validatePickup accepts valid backup windows', () => {
  assert.doesNotThrow(() =>
    validatePickup({ ...basePickup, backupStart: '10:00', backupEnd: '11:00' }),
  );
  assert.doesNotThrow(() =>
    validatePickup({ ...basePickup, backupStart: '11:00', backupEnd: '12:00' }),
  );
});

test('validatePickup rejects non-object pickups', () => {
  for (const invalid of [null, undefined, [], '09:00', 42, true, () => {}]) {
    assert.throws(() => validatePickup(invalid), TypeError);
  }
});

test('validatePickup rejects missing required fields', () => {
  assert.throws(() => validatePickup({ end: '10:00', collected: false }), TypeError);
  assert.throws(() => validatePickup({ start: '09:00', collected: false }), TypeError);
  assert.throws(() => validatePickup({ start: '09:00', end: '10:00' }), TypeError);
});

test('validatePickup rejects invalid time formats', () => {
  for (const invalidTime of [
    '9:00',
    '09:0',
    '24:00',
    '23:60',
    '09:00:00',
    ' 09:00',
    '09:00 ',
    '0900',
    '09:00 PM',
    '09.00',
    '',
    900,
    null,
  ]) {
    assert.throws(() => validatePickup({ ...basePickup, start: invalidTime }), TypeError);
    assert.throws(() => validatePickup({ ...basePickup, end: invalidTime }), TypeError);
  }
});

test('validatePickup requires end after start', () => {
  assert.throws(
    () => validatePickup({ start: '10:00', end: '10:00', collected: false }),
    TypeError,
  );
  assert.throws(
    () => validatePickup({ start: '11:00', end: '10:00', collected: false }),
    TypeError,
  );
});

test('validatePickup requires collected to be boolean', () => {
  for (const collected of [undefined, null, 0, 1, 'false', 'true', {}]) {
    assert.throws(() => validatePickup({ ...basePickup, collected }), TypeError);
  }
});

test('validatePickup rejects extra keys', () => {
  assert.throws(
    () => validatePickup({ ...basePickup, note: 'leave at door' }),
    TypeError,
  );
});

test('validatePickup requires backup fields in pairs', () => {
  assert.throws(
    () => validatePickup({ ...basePickup, backupStart: '10:00' }),
    TypeError,
  );
  assert.throws(
    () => validatePickup({ ...basePickup, backupEnd: '11:00' }),
    TypeError,
  );
});

test('validatePickup validates backup windows', () => {
  assert.throws(
    () => validatePickup({ ...basePickup, backupStart: '09:30', backupEnd: '11:00' }),
    TypeError,
  );
  assert.throws(
    () => validatePickup({ ...basePickup, backupStart: '10:00', backupEnd: '10:00' }),
    TypeError,
  );
  assert.throws(
    () => validatePickup({ ...basePickup, backupStart: '10:30', backupEnd: '10:00' }),
    TypeError,
  );
  assert.throws(
    () => validatePickup({ ...basePickup, backupStart: '10:00', backupEnd: '24:00' }),
    TypeError,
  );
});

test('isReady respects the available flag and pickup collection state', () => {
  assert.equal(isReady({ available: true }), true);
  assert.equal(isReady({ available: false }), false);
  assert.equal(
    isReady({ available: true, pickup: { ...basePickup, collected: false } }),
    false,
  );
  assert.equal(
    isReady({ available: true, pickup: { ...basePickup, collected: true } }),
    true,
  );
  assert.equal(
    isReady({ available: false, pickup: { ...basePickup, collected: true } }),
    false,
  );
});

test('isReady is false without an available item', () => {
  assert.equal(isReady({}), false);
  assert.equal(isReady(null), false);
  assert.equal(isReady(undefined), false);
});

import {match,sample} from '../src/market.mjs'
import {act,draft} from '../src/reservations.mjs'

test('pending donor furniture stays out of matches and shared offers until collected',()=>{
  const s=sample()
  const desk=s.items.find(d=>d.id==='D2')
  desk.pickup={...basePickup,backupStart:'11:00',backupEnd:'12:00'}
  const ready=()=>match(s).matches.some(m=>m.item.id===desk.id)
  assert.equal(ready(),false)
  const snapshot=draft(s)
  assert.ok(snapshot.items.every(d=>!Object.hasOwn(d,'pickup')))
  desk.pickup.collected=true
  assert.equal(ready(),true)
  act(snapshot,'owner','reserve')
  assert.ok(!snapshot.offers.some(o=>o.items.some(d=>d.id===desk.id)))
  const fresh=draft(s)
  act(fresh,'owner','reserve')
  assert.ok(fresh.offers.some(o=>o.items.some(d=>d.id===desk.id)))
  desk.available=false
  assert.equal(ready(),false)
})

test('market rejects malformed pickup data before matching or reserving',()=>{
  const s=sample()
  for(const pickup of [null,{...basePickup,end:'08:00'},{...basePickup,backupStart:'12:00'}]){
    s.items[0].pickup=pickup
    assert.throws(()=>match(s),TypeError)
    assert.throws(()=>draft(s),TypeError)
  }
})
