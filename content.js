(function () {
  'use strict';

  var C = CartRateCommon;

  var BADGE_CLASS = 'cart-rate-badge';
  var COMPARE_CLASS = 'cart-rate-compare';
  var BADGE_STYLE = 'background:#005ba8;color:#fff;padding:2px 6px;border-radius:4px;font-size:0.8rem;font-weight:700;margin-left:8px;white-space:nowrap;';
  var COMPARE_STYLE = 'background:#d90429;color:#fff;padding:4px 8px;border-radius:4px;font-size:0.75rem;font-weight:700;margin-left:8px;cursor:pointer;white-space:nowrap;';

  /* Selectors for the supported Canadian grocers.
   * Loblaw stack (Loblaws, Real Canadian Superstore, No Frills, Atlantic
   * Superstore), Walmart.ca (.price-characteristic + .price-mantissa),
   * Sobeys, plus generic schema.org / meta fallbacks for the other banners. */
  var PRICE_SELECTORS = [
    '.selling-price-list__item__price--sale__value',
    '.price__value',
    '.selling-price-list__item__price',
    '.price-characteristic',
    '.price__current',
    '[itemprop="price"]',
    '.product-price'
  ];

  var SIZE_SELECTORS = [
    '.product-name__item--package-size',
    '[data-testid="package-size"]',
    '.package-size',
    '.package-amount',
    '[itemprop="weight"]'
  ];

  var WEIGHT_RE = /(\d+(?:\.\d+)?)\s*(kg|g)\b/i;
  var PRODUCT_PATH_RE = /\/(p|ip|product|products)\//i;
  var EXISTING_UNIT_RE = /\$\s*\d+(?:[.,]\d+)?\s*\/\s*(?:100\s*g|kg|100\s*ml|ml|lb|ea|each)/i;

  var settings = null;
  var confirmedMappings = {};
  var injected = false;
  var retryTimer = null;
  var runTimer = null;
  var lastUrl = location.href;

  function firstEl(selectors) {
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el) return el;
    }
    return null;
  }

  function parseMoney(text) {
    var m = String(text).match(/(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : null;
  }

  function toGrams(match) {
    var val = parseFloat(match[1]);
    return match[2].toLowerCase() === 'kg' ? val * 1000 : val;
  }

  /** Product data from schema.org JSON-LD — the most portable signal we have. */
  function readJsonLd() {
    var scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < scripts.length; i++) {
      var parsed;
      try {
        parsed = JSON.parse(scripts[i].textContent);
      } catch (e) {
        continue;
      }
      var nodes = Array.isArray(parsed) ? parsed : (parsed && parsed['@graph']) ? parsed['@graph'] : [parsed];
      for (var j = 0; j < nodes.length; j++) {
        var node = nodes[j];
        if (!node) continue;
        var types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
        if (types.indexOf('Product') === -1) continue;
        var offers = Array.isArray(node.offers) ? node.offers[0] : node.offers;
        var rawPrice = offers ? (offers.price != null ? offers.price : offers.lowPrice) : null;
        var price = rawPrice != null ? parseFloat(rawPrice) : NaN;
        var sizeText = [node.size, node.weight, node.name].filter(Boolean).join(' ');
        var match = String(sizeText).match(WEIGHT_RE);
        return {
          name: typeof node.name === 'string' ? node.name : '',
          price: isFinite(price) ? price : null,
          grams: match ? toGrams(match) : null
        };
      }
    }
    return null;
  }

  function extractProduct() {
    var ld = readJsonLd();

    var h1 = document.querySelector('h1');
    var pageName = h1 ? h1.innerText.trim() : '';
    // JSON-LD frequently lists recommended products too — only trust it when it
    // describes the product this page is actually showing.
    var ldMatchesPage = !!(ld && ld.name && pageName &&
      C.similarity(C.normalizeName(ld.name), C.normalizeName(pageName)) > 0.6);
    var ldUsable = !!ld && (!pageName || ldMatchesPage);

    var priceEl = firstEl(PRICE_SELECTORS);
    var price = null;
    if (priceEl) {
      if (priceEl.classList.contains('price-characteristic')) {
        // Walmart splits dollars and cents across two spans.
        var parent = priceEl.parentElement;
        var mantissa = parent ? parent.querySelector('.price-mantissa') : null;
        var cents = mantissa ? mantissa.innerText.replace(/[^0-9]/g, '') : '';
        price = parseFloat(priceEl.innerText + (cents ? '.' + cents : ''));
        if (!isFinite(price)) price = null;
      } else {
        price = parseMoney(priceEl.innerText || priceEl.getAttribute('content') || '');
      }
    }
    if (price === null && ldUsable && ld.price !== null) price = ld.price;

    var grams = null;
    var sizeEl = firstEl(SIZE_SELECTORS);
    if (sizeEl) {
      var sizeMatch = sizeEl.innerText.match(WEIGHT_RE);
      if (sizeMatch) grams = toGrams(sizeMatch);
    }
    if (grams === null && h1) {
      var titleMatch = h1.innerText.match(WEIGHT_RE);
      if (titleMatch) grams = toGrams(titleMatch);
    }
    if (grams === null && ldUsable && ld.grams) grams = ld.grams;

    var name = pageName;
    if (!name && ld) name = ld.name;
    if (!name) name = document.title.replace(/\s*[|\u2013-]\s*.*$/, '').trim();

    return { priceEl: priceEl, price: price, grams: grams, name: name, ld: ld, ldUsable: ldUsable };
  }

  /**
   * Only act on product detail pages. Category and home pages carry prices and
   * stray weights too, and saving those produced bogus products.
   */
  function isProductPage(ld, name) {
    if (PRODUCT_PATH_RE.test(location.pathname)) return true;
    if (!ld || ld.price === null || !ld.name || !name) return false;
    return C.similarity(C.normalizeName(ld.name), C.normalizeName(name)) > 0.6;
  }

  function loadSettings() {
    return new Promise(function (resolve) {
      chrome.storage.local.get(['settings', 'confirmedMappings'], function (result) {
        var stored = result.settings || {};
        settings = {
          stores: Object.assign({}, C.DEFAULT_SETTINGS.stores, stored.stores || {}),
          threshold: typeof stored.threshold === 'number' ? stored.threshold : C.DEFAULT_SETTINGS.threshold,
          unit: stored.unit || C.DEFAULT_SETTINGS.unit,
          autosave: stored.autosave !== false
        };
        confirmedMappings = result.confirmedMappings || {};
        resolve();
      });
    });
  }

  function clearBadges() {
    var nodes = document.querySelectorAll('.' + BADGE_CLASS + ', .' + COMPARE_CLASS);
    for (var i = 0; i < nodes.length; i++) nodes[i].remove();
  }

  /**
   * Record a visit: update the latest row for (store, product) and append a
   * real price snapshot. Notifies when this visit beats the historical low.
   * A single storage read keeps the low-price comparison race-free.
   */
  function recordVisit(name, price, grams, store, url, unitPrice, source) {
    chrome.storage.local.get('products', function (result) {
      var products = result.products || [];
      var idx = -1;
      for (var i = 0; i < products.length; i++) {
        if (products[i].store === store && C.namesMatch(products[i].name, name, confirmedMappings)) {
          idx = i;
          break;
        }
      }

      var now = Date.now();
      var prevLow = null;
      var entry;

      if (idx >= 0) {
        entry = products[idx];
        var history = C.getHistory(entry);
        prevLow = C.lowestUnitPrice(history);
        history = C.appendSnapshot(history, { price: price, grams: grams, unitPrice: unitPrice }, now);
        products[idx] = Object.assign({}, entry, {
          name: name,
          price: price,
          grams: grams,
          url: url,
          unitPrice: unitPrice,
          timestamp: now,
          history: history
        });
      } else {
        products.push({
          id: now + Math.random(),
          name: name,
          price: price,
          grams: grams,
          store: store,
          url: url,
          unitPrice: unitPrice,
          timestamp: now,
          source: source || 'auto',
          history: [{ price: price, grams: grams, unitPrice: unitPrice, timestamp: now }]
        });
      }

      chrome.storage.local.set({ products: products.slice(-200) }, function () {
        if (prevLow !== null && unitPrice < prevLow - 1e-6) {
          notifyPriceDrop(name, store, unitPrice, prevLow, url);
        }
      });
    });
  }

  function notifyPriceDrop(name, store, unitPrice, prevLow, url) {
    var pct = Math.round(((prevLow - unitPrice) / prevLow) * 100);
    chrome.runtime.sendMessage({
      type: 'PRICE_DROP_ALERT',
      title: 'Price drop: ' + name,
      message: C.formatUnitPrice(unitPrice, settings.unit) + ' at ' + store +
        ' \u2014 ' + pct + '% below the previous low of ' +
        C.formatUnitPrice(prevLow, settings.unit),
      url: url
    }, function () {
      // No receiver (e.g. extension reloaded) — nothing to do.
      void chrome.runtime.lastError;
    });
  }

  function findComparisons(currentName, currentStore, callback) {
    chrome.storage.local.get('products', function (result) {
      var products = result.products || [];
      var latestByStore = {};
      products.forEach(function (p) {
        if (p.store === currentStore) return;
        var storeKey = C.getStoreKeyFromName(p.store);
        if (storeKey && settings.stores[storeKey] === false) return;
        if (!C.namesMatch(p.name, currentName, confirmedMappings)) return;
        var prev = latestByStore[p.store];
        if (!prev || (p.timestamp || 0) > (prev.timestamp || 0)) latestByStore[p.store] = p;
      });
      callback(Object.keys(latestByStore).map(function (key) { return latestByStore[key]; }));
    });
  }

  function showComparisonBadge(matches, currentPrice, currentUnitPrice, currentName) {
    var existing = document.querySelector('.' + COMPARE_CLASS);
    if (existing) existing.remove();

    var currentValue = C.toDisplayUnit({ price: currentPrice, unitPrice: currentUnitPrice }, settings.unit);
    if (!currentValue) return;

    var threshold = typeof settings.threshold === 'number' ? settings.threshold : 0;
    var rows = [];

    matches.forEach(function (m) {
      var value = C.toDisplayUnit(m, settings.unit);
      if (!value) return;
      var diffPct = ((currentValue - value) / currentValue) * 100;
      if (Math.abs(diffPct) < threshold) return;
      rows.push({ store: m.store, value: value, diffPct: diffPct });
    });

    if (rows.length === 0) return;
    rows.sort(function (a, b) { return a.value - b.value; });

    var parts = rows.slice(0, 3).map(function (row) {
      var pct = Math.abs(Math.round(row.diffPct));
      var relation = row.diffPct > 0 ? pct + '% cheaper' : pct + '% pricier';
      return row.store + ' ' + C.formatUnitPrice(row.value, settings.unit) + ' (' + relation + ')';
    });

    var badge = document.createElement('span');
    badge.className = COMPARE_CLASS;
    badge.style.cssText = COMPARE_STYLE;
    badge.textContent = 'Compare: ' + parts.join(' | ');
    badge.title = 'Click for the full price history';
    badge.addEventListener('click', function () { showHistoryAlert(currentName); });

    var priceEl = firstEl(PRICE_SELECTORS);
    if (priceEl && priceEl.parentElement) priceEl.parentElement.appendChild(badge);
  }

  function showHistoryAlert(currentName) {
    chrome.storage.local.get('products', function (result) {
      var products = (result.products || []).filter(function (p) {
        return C.namesMatch(p.name, currentName, confirmedMappings);
      });
      var points = [];
      products.forEach(function (p) {
        C.getHistory(p).forEach(function (snap) {
          points.push({ store: p.store, price: snap.price, unitPrice: snap.unitPrice, timestamp: snap.timestamp });
        });
      });
      if (!points.length) return;
      points.sort(function (a, b) { return a.timestamp - b.timestamp; });

      var lines = points.map(function (pt) {
        return pt.store + ': $' + Number(pt.price).toFixed(2) + ' (' +
          C.formatUnitPrice(C.toDisplayUnit(pt, settings.unit), settings.unit) + ') \u2014 ' +
          new Date(pt.timestamp).toLocaleDateString();
      });
      alert('Price history:\n' + lines.join('\n'));
    });
  }

  function hasExistingUnitPrice(priceEl) {
    var scope = (priceEl.closest && priceEl.closest('main')) || priceEl.parentElement;
    if (!scope) return false;
    return EXISTING_UNIT_RE.test(scope.innerText || '');
  }

  function injectUnitBadge(priceEl, price, unitPrice) {
    if (!priceEl || hasExistingUnitPrice(priceEl)) return;
    var host = priceEl.parentElement;
    if (!host) return;
    var existing = host.querySelector('.' + BADGE_CLASS);
    if (existing) existing.remove();

    var badge = document.createElement('span');
    badge.className = BADGE_CLASS;
    badge.style.cssText = BADGE_STYLE;
    badge.title = 'Cart Rate unit price';
    badge.textContent = C.formatUnitPrice(
      C.toDisplayUnit({ price: price, unitPrice: unitPrice }, settings.unit),
      settings.unit
    );
    host.appendChild(badge);
  }

  async function run() {
    if (injected) return true;
    if (!settings) await loadSettings();

    var storeKey = C.getStoreKeyFromHost(location.hostname);
    if (storeKey && settings.stores[storeKey] === false) {
      injected = true;
      return true;
    }

    var data = extractProduct();
    if (!isProductPage(data.ld, data.name)) {
      injected = true;
      return true;
    }
    if (data.price === null || !data.grams || !data.name) return false;

    var unitPrice = C.per100g(data.price, data.grams);
    if (unitPrice === null) return false;

    var store = C.getStoreFromHost(location.hostname);
    var url = location.href;

    if (settings.autosave) {
      recordVisit(data.name, data.price, data.grams, store, url, unitPrice, 'auto');
    }

    findComparisons(data.name, store, function (matches) {
      if (matches.length > 0) {
        showComparisonBadge(matches, data.price, unitPrice, data.name);
      }
    });

    injectUnitBadge(data.priceEl, data.price, unitPrice);

    injected = true;
    return true;
  }

  function scheduleRetry() {
    if (retryTimer || injected) return;
    var attempts = 0;
    retryTimer = setInterval(function () {
      attempts++;
      run().then(function (done) {
        if ((done || attempts >= 20) && retryTimer) {
          clearInterval(retryTimer);
          retryTimer = null;
        }
      });
    }, 1000);
  }

  function start() {
    run().then(function (done) {
      if (!done) scheduleRetry();
    });
  }

  // Debounced re-run for SPA navigation and client-side hydration.
  function scheduleRun() {
    if (runTimer) return;
    runTimer = setTimeout(function () {
      runTimer = null;
      start();
    }, 250);
  }

  loadSettings().then(start);

  new MutationObserver(function () {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      injected = false;
      clearBadges();
    }
    if (!injected) scheduleRun();
  }).observe(document, { subtree: true, childList: true });
})();
