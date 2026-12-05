/* Cart Rate shared helpers.
 *
 * Loaded as a content script (manifest) and as a plain <script> in the popup
 * and settings pages. Keeping matching, unit math and defaults in one place
 * means the content script and the popup can never drift apart again.
 */
var CartRateCommon = (function () {
  'use strict';

  var DAY_MS = 24 * 60 * 60 * 1000;
  var MAX_HISTORY = 60;

  var STORE_NAMES = {
    atlanticsuperstore: 'Atlantic Superstore',
    realcanadiansuperstore: 'Real Canadian Superstore',
    nofrills: 'No Frills',
    loblaws: 'Loblaws',
    sobeys: 'Sobeys',
    walmart: 'Walmart',
    saveonfoods: 'Save-On-Foods',
    freshco: 'FreshCo',
    foodbasics: 'Food Basics',
    shoppersdrugmart: 'Shoppers Drug Mart',
    costco: 'Costco'
  };

  var DEFAULT_SETTINGS = {
    stores: {},
    threshold: 5,
    unit: '100g',
    autosave: true
  };
  Object.keys(STORE_NAMES).forEach(function (key) {
    DEFAULT_SETTINGS.stores[key] = true;
  });

  // Host fragment -> store key. More specific fragments come first.
  var HOST_KEYS = [
    ['atlanticsuperstore', 'atlanticsuperstore'],
    ['realcanadiansuperstore', 'realcanadiansuperstore'],
    ['shoppersdrugmart', 'shoppersdrugmart'],
    ['saveonfoods', 'saveonfoods'],
    ['foodbasics', 'foodbasics'],
    ['nofrills', 'nofrills'],
    ['loblaws', 'loblaws'],
    ['sobeys', 'sobeys'],
    ['walmart', 'walmart'],
    ['freshco', 'freshco'],
    ['costco', 'costco']
  ];

  function getStoreKeyFromHost(host) {
    var h = String(host || '').toLowerCase();
    for (var i = 0; i < HOST_KEYS.length; i++) {
      if (h.indexOf(HOST_KEYS[i][0]) !== -1) return HOST_KEYS[i][1];
    }
    return null;
  }

  function getStoreKeyFromName(storeName) {
    var keys = Object.keys(STORE_NAMES);
    for (var i = 0; i < keys.length; i++) {
      if (STORE_NAMES[keys[i]] === storeName) return keys[i];
    }
    return null;
  }

  function getStoreFromHost(host) {
    var key = getStoreKeyFromHost(host);
    return key ? STORE_NAMES[key] : String(host || '');
  }

  function normalizeName(name) {
    return String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function levenshtein(a, b) {
    var matrix = [];
    var i;
    var j;
    for (i = 0; i <= b.length; i++) matrix[i] = [i];
    for (j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (i = 1; i <= b.length; i++) {
      for (j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    return matrix[b.length][a.length];
  }

  function similarity(a, b) {
    var maxLen = Math.max(a.length, b.length);
    if (maxLen === 0) return 1;
    return 1 - levenshtein(a, b) / maxLen;
  }

  /**
   * Do two product names refer to the same item?
   * `confirmedMappings` maps normalized name -> normalized name and is checked
   * first, so a user's "Confirm match" always wins.
   */
  function namesMatch(nameA, nameB, confirmedMappings) {
    var a = normalizeName(nameA);
    var b = normalizeName(nameB);
    if (!a || !b) return false;
    if (a === b) return true;

    if (confirmedMappings && (confirmedMappings[a] === b || confirmedMappings[b] === a)) return true;

    var aTokens = a.split(' ');
    var bTokens = b.split(' ');
    var aBrand = aTokens.slice(0, 2).join(' ');
    var bBrand = bTokens.slice(0, 2).join(' ');
    var aCore = aTokens.slice(2).join(' ');
    var bCore = bTokens.slice(2).join(' ');

    if (aBrand && bBrand && aBrand === bBrand && aCore && bCore) {
      var short = aCore.length < bCore.length ? aCore : bCore;
      var long = aCore.length < bCore.length ? bCore : aCore;
      if (short.length >= 3 && long.indexOf(short) !== -1) return true;
      if (similarity(aCore, bCore) > 0.75) return true;
    }

    if (similarity(a, b) > 0.8) return true;

    var keyA = a.slice(0, 30);
    var keyB = b.slice(0, 30);
    if (keyA === keyB) return true;
    if (keyA.length > 10 && keyB.length > 10) {
      return keyA.indexOf(keyB.slice(0, 15)) !== -1 || keyB.indexOf(keyA.slice(0, 15)) !== -1;
    }
    return false;
  }

  // Stored unitPrice is ALWAYS per 100 g. The `unit` setting only affects display,
  // so switching units never reinterprets old rows.
  function per100g(price, grams) {
    if (!isFinite(price) || !isFinite(grams) || grams <= 0) return null;
    return (price / grams) * 100;
  }

  /** Value shown/compared for a saved record under the current unit setting. */
  function toDisplayUnit(record, unit) {
    if (!record) return 0;
    if (unit === 'each') return Number(record.price) || 0;
    if (unit === '1kg') return (Number(record.unitPrice) || 0) * 10;
    return Number(record.unitPrice) || 0;
  }

  function formatUnitPrice(value, unit) {
    var n = Number(value) || 0;
    if (unit === 'each') return '$' + n.toFixed(2) + ' ea';
    if (unit === '1kg') return '$' + n.toFixed(2) + '/kg';
    return '$' + n.toFixed(2) + '/100g';
  }

  /** Snapshots for a saved product, synthesising one for legacy rows. */
  function getHistory(entry) {
    if (entry && Array.isArray(entry.history) && entry.history.length) {
      return entry.history.slice();
    }
    if (entry && typeof entry.unitPrice === 'number') {
      return [{
        price: entry.price,
        grams: entry.grams,
        unitPrice: entry.unitPrice,
        timestamp: entry.timestamp || Date.now()
      }];
    }
    return [];
  }

  /**
   * Append a price snapshot, skipping duplicates: a new point is recorded only
   * when the unit price changed or the last point is more than a day old.
   */
  function appendSnapshot(history, snapshot, now) {
    var list = Array.isArray(history) ? history.slice() : [];
    var last = list[list.length - 1];
    var ts = now || snapshot.timestamp || Date.now();
    var changed = !last || Math.abs((last.unitPrice || 0) - snapshot.unitPrice) > 1e-6;
    var dayPassed = !last || ts - (last.timestamp || 0) > DAY_MS;
    if (changed || dayPassed) {
      list.push({
        price: snapshot.price,
        grams: snapshot.grams,
        unitPrice: snapshot.unitPrice,
        timestamp: ts
      });
    }
    return list.slice(-MAX_HISTORY);
  }

  function lowestUnitPrice(history) {
    var low = null;
    (history || []).forEach(function (snap) {
      if (typeof snap.unitPrice !== 'number') return;
      if (low === null || snap.unitPrice < low) low = snap.unitPrice;
    });
    return low;
  }

  var api = {
    DAY_MS: DAY_MS,
    MAX_HISTORY: MAX_HISTORY,
    STORE_NAMES: STORE_NAMES,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    getStoreKeyFromHost: getStoreKeyFromHost,
    getStoreKeyFromName: getStoreKeyFromName,
    getStoreFromHost: getStoreFromHost,
    normalizeName: normalizeName,
    levenshtein: levenshtein,
    similarity: similarity,
    namesMatch: namesMatch,
    per100g: per100g,
    toDisplayUnit: toDisplayUnit,
    formatUnitPrice: formatUnitPrice,
    getHistory: getHistory,
    appendSnapshot: appendSnapshot,
    lowestUnitPrice: lowestUnitPrice
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
