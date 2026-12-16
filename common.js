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

  // Parse sizes from the original lower-cased name so decimal points and
  // percent signs survive. Converted values are rounded to whole grams,
  // millilitres, or counts and compared exactly.
  var SIZE_RE = /(^|[^a-z0-9.])(\d+(?:\.\d+)?)\s*-?\s*(fl\.?\s*oz|fluid\s+ounces?|millilit(?:er|re)s?|kilograms?|pounds?|ounces?|packs?|counts?|lit(?:er|re)s?|grams?|ml|kg|lbs?|pk|ct|oz|l|g)(?![a-z])/;

  // Small explicit variant allowlist; unknown words remain part of the core.
  var VARIANT_DEFS = [
    { phrase: 'extra virgin', family: 'style', value: 'extra-virgin' },
    { phrase: 'gluten free', family: 'diet', value: 'gluten-free' },
    { phrase: 'unsweetened', family: 'sweetener', value: 'unsweetened' },
    { phrase: 'sweetened', family: 'sweetener', value: 'sweetened' },
    { phrase: 'unsalted', family: 'salt', value: 'unsalted' },
    { phrase: 'salted', family: 'salt', value: 'salted' },
    { phrase: 'original', family: 'style', value: 'original' },
    { phrase: 'regular', family: 'diet', value: 'regular' },
    { phrase: 'whole', family: 'fat', value: 'whole' },
    { phrase: 'skim', family: 'fat', value: 'skim' }
  ];

  function sizeUnitInfo(unit) {
    var u = String(unit || '').replace(/\./g, '').replace(/\s+/g, ' ').trim();
    if (u === 'fl oz' || u === 'fluid ounce' || u === 'fluid ounces') {
      return { dimension: 'volume', factor: 29.5735295625 };
    }
    if (u === 'ml' || u === 'milliliter' || u === 'milliliters' ||
        u === 'millilitre' || u === 'millilitres') {
      return { dimension: 'volume', factor: 1 };
    }
    if (u === 'l' || u === 'liter' || u === 'liters' || u === 'litre' || u === 'litres') {
      return { dimension: 'volume', factor: 1000 };
    }
    if (u === 'kg' || u === 'kilogram' || u === 'kilograms') {
      return { dimension: 'mass', factor: 1000 };
    }
    if (u === 'g' || u === 'gram' || u === 'grams') {
      return { dimension: 'mass', factor: 1 };
    }
    if (u === 'oz' || u === 'ounce' || u === 'ounces') {
      return { dimension: 'mass', factor: 28.349523125 };
    }
    if (u === 'lb' || u === 'lbs' || u === 'pound' || u === 'pounds') {
      return { dimension: 'mass', factor: 453.59237 };
    }
    if (u === 'pack' || u === 'packs' || u === 'pk' || u === 'ct' ||
        u === 'count' || u === 'counts') {
      return { dimension: 'count', factor: 1 };
    }
    return null;
  }

  function parseSize(text) {
    var match = SIZE_RE.exec(text);
    if (!match) return null;
    var info = sizeUnitInfo(match[3]);
    if (!info) return null;
    var amount = parseFloat(match[2]);
    if (!isFinite(amount) || amount <= 0) return null;
    var value = Math.round(amount * info.factor);
    if (!value) return null;
    return {
      dimension: info.dimension,
      value: value,
      start: match.index + match[1].length,
      end: match.index + match[0].length
    };
  }

  function addVariant(variants, family, value) {
    if (!variants[family]) variants[family] = [];
    if (variants[family].indexOf(value) === -1) variants[family].push(value);
  }

  function parseVariants(text) {
    var working = String(text || '');
    var variants = {};
    var i;
    for (i = 0; i < VARIANT_DEFS.length; i++) {
      (function (def) {
        var phrasePattern = def.phrase
          .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          .replace(/\s+/g, '[\\s-]+');
        var re = new RegExp('(^|[^a-z0-9])' + phrasePattern + '(?![a-z0-9])', 'g');
        working = working.replace(re, function (match, prefix) {
          addVariant(variants, def.family, def.value);
          return prefix + ' ';
        });
      })(VARIANT_DEFS[i]);
    }
    var percentRe = /(^|[^a-z0-9.])(\d+(?:\.\d+)?)\s*%/g;
    working = working.replace(percentRe, function (match, prefix, raw) {
      addVariant(variants, 'percent', String(Number(raw)) + '%');
      return prefix + ' ';
    });
    return { variants: variants, cleaned: working };
  }

  function parseProduct(name) {
    var lower = String(name || '').toLowerCase();
    var parsedSize = parseSize(lower);
    var working = lower;
    if (parsedSize) {
      working = working.slice(0, parsedSize.start) + ' ' + working.slice(parsedSize.end);
    }
    var parsedVariants = parseVariants(working);
    return {
      size: parsedSize ? { dimension: parsedSize.dimension, value: parsedSize.value } : null,
      variants: parsedVariants.variants,
      base: normalizeName(parsedVariants.cleaned)
    };
  }

  function variantsConflict(a, b) {
    var families = Object.keys(a);
    for (var i = 0; i < families.length; i++) {
      var family = families[i];
      if (!Object.prototype.hasOwnProperty.call(b, family)) continue;
      if (a[family].slice().sort().join('|') !== b[family].slice().sort().join('|')) {
        return true;
      }
    }
    return false;
  }

  // A fat percentage and a package size are different numeric dimensions.
  // Do not strip both and accidentally treat the remaining product names as
  // identical when one side declares a percentage and the other a size.
  function crossDimensionNumericConflict(a, b) {
    var aPercent = Object.prototype.hasOwnProperty.call(a.variants, 'percent');
    var bPercent = Object.prototype.hasOwnProperty.call(b.variants, 'percent');
    return !!((aPercent && !bPercent && b.size) ||
      (bPercent && !aPercent && a.size));
  }

  function fuzzyNamesMatch(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;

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

    var parsedA = parseProduct(nameA);
    var parsedB = parseProduct(nameB);

    if (parsedA.size && parsedB.size) {
      if (parsedA.size.dimension !== parsedB.size.dimension ||
          parsedA.size.value !== parsedB.size.value) {
        return false;
      }
    }
    if (variantsConflict(parsedA.variants, parsedB.variants)) return false;
    if (crossDimensionNumericConflict(parsedA, parsedB)) return false;

    // Prefer the size/variant-stripped names, but keep the legacy fuzzy check
    // for otherwise compatible products whose names only differ by extra text.
    return fuzzyNamesMatch(parsedA.base, parsedB.base) || fuzzyNamesMatch(a, b);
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
