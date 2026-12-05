/* Cart Rate unit tests — run with: node tests/matching.test.js */

const assert = require('assert');
const C = require('../common.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('ok - ' + name);
}

test('normalizeName strips punctuation and collapses spaces', () => {
  assert.strictEqual(
    C.normalizeName("Kellogg's  Rice Krispies, 440 g!"),
    'kelloggs rice krispies 440 g'
  );
});

test('namesMatch is exact after normalization', () => {
  assert.strictEqual(C.namesMatch('Cheerios', 'cheerios!'), true);
  assert.strictEqual(C.namesMatch('', 'cheerios'), false);
});

test('namesMatch honours confirmed mappings keyed by normalized name', () => {
  const a = C.normalizeName("Kellogg's Rice Krispies Cereal, 440 g");
  const b = C.normalizeName('Rice Krispies Family Size 440g');
  const mappings = {};
  mappings[a] = b;
  mappings[b] = a;
  // Without the mapping the pair is unrelated; with it, they match.
  assert.strictEqual(C.namesMatch(a, b, {}), false);
  assert.strictEqual(C.namesMatch(a, b, mappings), true);
});

test('namesMatch links same brand with contained core name', () => {
  assert.strictEqual(
    C.namesMatch('PC Blue Menu Chicken Broth 900 ml', 'PC Blue Menu Chicken Broth'),
    true
  );
});

test('namesMatch rejects different products', () => {
  assert.strictEqual(C.namesMatch('Bananas', 'AA Batteries 4 pack'), false);
});

test('per100g converts grams and kilograms', () => {
  assert.strictEqual(C.per100g(6, 500), 1.2);
  assert.strictEqual(C.per100g(6, 0.5), 1200);
  assert.ok(Math.abs(C.per100g(7, 500) - 1.4) < 1e-9);
  assert.strictEqual(C.per100g(3, 0), null);
});

test('toDisplayUnit respects each / 100g / 1kg', () => {
  const record = { price: 4.99, unitPrice: 1.0 };
  assert.strictEqual(C.toDisplayUnit(record, '100g'), 1.0);
  assert.strictEqual(C.toDisplayUnit(record, '1kg'), 10.0);
  assert.strictEqual(C.toDisplayUnit(record, 'each'), 4.99);
});

test('formatUnitPrice labels the unit', () => {
  assert.strictEqual(C.formatUnitPrice(1.2, '100g'), '$1.20/100g');
  assert.strictEqual(C.formatUnitPrice(12, '1kg'), '$12.00/kg');
  assert.strictEqual(C.formatUnitPrice(4.99, 'each'), '$4.99 ea');
});

test('appendSnapshot skips unchanged prices within a day', () => {
  const now = 1000;
  let history = C.appendSnapshot([], { price: 6, grams: 500, unitPrice: 1.2 }, now);
  assert.strictEqual(history.length, 1);
  history = C.appendSnapshot(history, { price: 6, grams: 500, unitPrice: 1.2 }, now + 1000);
  assert.strictEqual(history.length, 1);
});

test('appendSnapshot records changes and daily refreshes', () => {
  const now = Date.now();
  let history = C.appendSnapshot([], { price: 6, grams: 500, unitPrice: 1.2 }, now);
  history = C.appendSnapshot(history, { price: 5, grams: 500, unitPrice: 1.0 }, now + 1000);
  assert.strictEqual(history.length, 2);
  history = C.appendSnapshot(history, { price: 5, grams: 500, unitPrice: 1.0 }, now + C.DAY_MS + 2000);
  assert.strictEqual(history.length, 3);
});

test('appendSnapshot caps history length', () => {
  let history = [];
  for (let i = 0; i < C.MAX_HISTORY + 20; i++) {
    history = C.appendSnapshot(history, { price: 10, grams: 100, unitPrice: i + 1 }, i * 1000);
  }
  assert.strictEqual(history.length, C.MAX_HISTORY);
});

test('getHistory synthesises a snapshot for legacy rows', () => {
  const legacy = { price: 6, grams: 500, unitPrice: 1.2, timestamp: 42 };
  const history = C.getHistory(legacy);
  assert.strictEqual(history.length, 1);
  assert.strictEqual(history[0].unitPrice, 1.2);
  assert.strictEqual(history[0].timestamp, 42);
});

test('lowestUnitPrice finds the historical low', () => {
  assert.strictEqual(C.lowestUnitPrice([{ unitPrice: 1.4 }, { unitPrice: 1.1 }]), 1.1);
  assert.strictEqual(C.lowestUnitPrice([]), null);
});

test('store lookup maps hosts and names', () => {
  assert.strictEqual(C.getStoreKeyFromHost('www.nofrills.ca'), 'nofrills');
  assert.strictEqual(C.getStoreKeyFromHost('www.shoppersdrugmart.ca'), 'shoppersdrugmart');
  assert.strictEqual(C.getStoreFromHost('www.saveonfoods.ca'), 'Save-On-Foods');
  assert.strictEqual(C.getStoreKeyFromName('Shoppers Drug Mart'), 'shoppersdrugmart');
  assert.strictEqual(C.getStoreKeyFromHost('example.com'), null);
});

test('default settings cover all stores', () => {
  assert.strictEqual(Object.keys(C.DEFAULT_SETTINGS.stores).length, Object.keys(C.STORE_NAMES).length);
  assert.strictEqual(C.DEFAULT_SETTINGS.unit, '100g');
});

console.log('\n' + passed + ' tests passed');
