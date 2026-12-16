/* Cart Rate unit tests — run with: node tests/matching.test.js */

const assert = require('assert');
const C = require('../common.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('ok - ' + name);
}

function assertMatchBothWays(a, b, expected, mappings) {
  assert.strictEqual(C.namesMatch(a, b, mappings), expected, a + ' vs ' + b);
  assert.strictEqual(C.namesMatch(b, a, mappings), expected, b + ' vs ' + a);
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
  assertMatchBothWays('PC Blue Menu Chicken Broth 900 ml', 'PC Blue Menu Chicken Broth', true);
});

test('namesMatch stays permissive when only one side declares a variant', () => {
  assertMatchBothWays('Oat Milk Unsweetened 1 L', 'Oat Milk 1 L', true);
  assertMatchBothWays('Dairyland Milk 2%', 'Dairyland Milk', true);
  assertMatchBothWays('Dairyland Milk 2% 2 L', 'Dairyland Milk 2%', true);
});

test('namesMatch rejects different products', () => {
  assertMatchBothWays('Bananas', 'AA Batteries 4 pack', false);
});

test('namesMatch rejects different package sizes', () => {
  [
    ['Kirkland Signature Whole Milk 2 L', 'Kirkland Signature Whole Milk 4 L'],
    ["Kellogg's Corn Flakes 375 g", "Kellogg's Corn Flakes 750 g"],
    ["President's Choice White Bread 570 g", "President's Choice White Bread 227 g"],
    ['Eggs 6 pack', 'Eggs 12 pack'],
    ['Spring Water 500 ml', 'Spring Water 500 g']
  ].forEach(([a, b]) => assertMatchBothWays(a, b, false));
});

test('namesMatch normalizes equivalent package sizes to whole base units', () => {
  assertMatchBothWays('Spring Water 500 ml', 'Spring Water 0.5 L', true);
  assertMatchBothWays('All-Purpose Flour 1 lb', 'All-Purpose Flour 454 g', true);
  assertMatchBothWays('All-Purpose Flour 8 oz', 'All-Purpose Flour 227 g', true);
  assertMatchBothWays('All-Purpose Flour 8 oz', 'All-Purpose Flour 228 g', false);
  assertMatchBothWays('Eggs 6 pack', 'Eggs 6 ct', true);
});

test('namesMatch rejects known conflicting variants', () => {
  assertMatchBothWays(
    'Kirkland Signature Whole Milk 2 L',
    'Kirkland Signature Skim Milk 2 L',
    false
  );
  assertMatchBothWays('Corn Flakes Regular 500 g', 'Corn Flakes Gluten-Free 500 g', false);
  assertMatchBothWays('Olive Oil Original 1 L', 'Olive Oil Extra Virgin 1 L', false);
  assertMatchBothWays('Coffee Unsweetened 340 g', 'Coffee Sweetened 340 g', false);
});

test('namesMatch accepts compatible sizes and matching variants', () => {
  assertMatchBothWays(
    'Kirkland Signature Whole Milk 2 L',
    'Kirkland Signature Whole Milk 2000 ml',
    true
  );
  assertMatchBothWays('Olive Oil Extra Virgin 1 L', 'Olive Oil Extra-Virgin 1000 ml', true);
});

test('namesMatch does not confuse fat percentages with package sizes', () => {
  assertMatchBothWays('Dairyland Milk 2%', 'Dairyland Milk 2 L', false);
  assertMatchBothWays('Dairyland Milk 2% 2 L', 'Dairyland Milk 2 L', false);
  assertMatchBothWays('Dairyland Milk 2% 4 L', 'Dairyland Milk 2 L', false);
  assertMatchBothWays('Dairyland Milk 2% 2 L', 'Dairyland Milk 1% 2 L', false);
  assertMatchBothWays('Dairyland Milk 2% 2 L', 'Dairyland Milk 2% 2000 ml', true);
});

test('namesMatch lets confirmed mappings override size and variant checks', () => {
  const small = 'Kirkland Signature Whole Milk 2 L';
  const large = 'Kirkland Signature Whole Milk 4 L';
  const crossSize = {};
  crossSize[C.normalizeName(small)] = C.normalizeName(large);
  crossSize[C.normalizeName(large)] = C.normalizeName(small);
  assertMatchBothWays(small, large, false);
  assertMatchBothWays(small, large, true, crossSize);

  const whole = 'Kirkland Signature Whole Milk 2 L';
  const skim = 'Kirkland Signature Skim Milk 2 L';
  const crossVariant = {};
  crossVariant[C.normalizeName(whole)] = C.normalizeName(skim);
  crossVariant[C.normalizeName(skim)] = C.normalizeName(whole);
  assertMatchBothWays(whole, skim, true, crossVariant);
});

test('namesMatch preserves fuzzy matching for otherwise compatible products', () => {
  assertMatchBothWays('Cheerios 500 g', 'Cheerios 500 g Family Size', true);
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
