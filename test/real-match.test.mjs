import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankOffers } from '../src/real-match.mjs';

const need = {
  owner: 'buyer-1',
  kind: '  Desk ',
  city: '  Austin ',
  width: 120,
  depth: 60,
  budget: 20000,
};

function offer(overrides) {
  return {
    id: 'offer',
    owner: 'seller',
    kind: 'desk',
    city: 'austin',
    width: 100,
    depth: 50,
    price: 10000,
    status: 'available',
    ...overrides,
  };
}

test('filters, normalizes, and ranks matching offers', () => {
  const offers = [
    offer({ id: 'b', owner: 'seller-b', price: 15000 }),
    offer({ id: 'a', owner: 'seller-a', kind: ' DESK ', city: ' AUSTIN ', price: 15000 }),
    offer({ id: 'cheap', owner: 'seller-c', width: 80, depth: 40, price: 9000 }),
    offer({ id: 'big', owner: 'seller-d', width: 120, depth: 60, price: 18000 }),
    offer({ id: 'own', owner: 'buyer-1', price: 1 }),
    offer({ id: 'reserved', owner: 'seller-e', price: 1, status: 'reserved' }),
    offer({ id: 'sold', owner: 'seller-f', price: 1, status: 'sold' }),
    offer({ id: 'too-wide', owner: 'seller-g', width: 121, price: 1 }),
    offer({ id: 'too-deep', owner: 'seller-h', depth: 61, price: 1 }),
    offer({ id: 'too-pricey', owner: 'seller-i', price: 20001 }),
    offer({ id: 'wrong-city', owner: 'seller-j', city: 'dallas', price: 1 }),
    offer({ id: 'wrong-kind', owner: 'seller-k', kind: 'chair', price: 1 }),
  ];

  assert.deepEqual(
    rankOffers(offers, need).map((item) => item.id),
    ['cheap', 'a', 'b', 'big'],
  );
});

test('prefers larger footprint when price ties', () => {
  const offers = [
    offer({ id: 'small', owner: 'seller-a', width: 80, depth: 40, price: 5000 }),
    offer({ id: 'large', owner: 'seller-b', width: 120, depth: 60, price: 5000 }),
    offer({ id: 'medium', owner: 'seller-c', width: 100, depth: 50, price: 5000 }),
  ];

  assert.deepEqual(
    rankOffers(offers, need).map((item) => item.id),
    ['large', 'medium', 'small'],
  );
});

test('uses id as the final stable tie-breaker', () => {
  const offers = [
    offer({ id: 'z', owner: 'seller-a' }),
    offer({ id: 'a', owner: 'seller-b' }),
    offer({ id: 'm', owner: 'seller-c' }),
  ];

  assert.deepEqual(
    rankOffers(offers, need).map((item) => item.id),
    ['a', 'm', 'z'],
  );
});

test('allows offers exactly at the width, depth, and budget limits', () => {
  const exact = offer({
    id: 'exact',
    owner: 'seller-a',
    width: 120,
    depth: 60,
    price: 20000,
  });

  const result = rankOffers([exact], need);
  assert.deepEqual(result, [exact]);
});

test('skips invalid or missing offer data and returns no matches for invalid needs', () => {
  const offers = [
    null,
    offer({ id: 'missing-status', owner: 'seller-a', status: undefined }),
    offer({ id: 'non-integer-width', owner: 'seller-b', width: 100.5 }),
    offer({ id: 'zero-depth', owner: 'seller-c', depth: 0 }),
    offer({ id: 'negative-price', owner: 'seller-d', price: -1 }),
    offer({ id: 'missing-owner', owner: undefined }),
    offer({ id: 'good', owner: 'seller-e' }),
  ];

  assert.deepEqual(
    rankOffers(offers, need).map((item) => item.id),
    ['good'],
  );
  assert.deepEqual(rankOffers(offers, { ...need, width: 0 }), []);
  assert.deepEqual(rankOffers(offers, { ...need, budget: 10.5 }), []);
  assert.deepEqual(rankOffers(null, need), []);
});

test('does not mutate the offers array or the need object', () => {
  const offers = [
    offer({ id: 'b', owner: 'seller-b' }),
    offer({ id: 'a', owner: 'seller-a' }),
  ];
  const needCopy = { ...need };
  const offersSnapshot = offers.map((item) => ({ ...item }));

  const result = rankOffers(offers, needCopy);

  assert.notStrictEqual(result, offers);
  assert.deepEqual(offers, offersSnapshot);
  assert.deepEqual(needCopy, need);
  assert.deepEqual(result.map((item) => item.id), ['a', 'b']);
});
