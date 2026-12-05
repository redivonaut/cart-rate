(function() {
  'use strict';

  const BADGE_STYLE = 'background:#005ba8;color:#fff;padding:2px 6px;border-radius:4px;font-size:0.8rem;font-weight:700;margin-left:8px;white-space:nowrap;';
  const COMPARE_BADGE_STYLE = 'background:#d90429;color:#fff;padding:4px 8px;border-radius:4px;font-size:0.75rem;font-weight:700;margin-left:8px;cursor:pointer;white-space:nowrap;';

  /* Selectors used across the 6 Canadian grocery domains:
   * Loblaw stack (Loblaws, Real Canadian Superstore, No Frills, Atlantic Superstore)
   * Walmart.ca (.price-characteristic + .price-mantissa)
   * Sobeys.ca */
  const PRICE_SELECTORS = [
    '.selling-price-list__item__price--sale__value', // Loblaw stack: sale price
    '.price__value',                                 // Loblaw stack: current price
    '.selling-price-list__item__price',              // Loblaw stack: generic
    '.price-characteristic',                         // Walmart: dollars part
    '.price__current',
    '[itemprop="price"]',
    '.product-price'
  ];

  const SIZE_SELECTORS = [
    '.product-name__item--package-size',             // Loblaw stack
    '[data-testid="package-size"]',
    '.package-size',
    '.package-amount'
  ];

  const WEIGHT_RE = /(\d+(?:\.\d+)?)\s*(g|kg)\b/i;

  function firstEl(selectors) {
    for (let i = 0; i < selectors.length; i++) {
      const el = document.querySelector(selectors[i]);
      if (el) return el;
    }
    return null;
  }

  function parseMoney(text) {
    const m = String(text).match(/(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : null;
  }

  function toGrams(match) {
    const val = parseFloat(match[1]);
    return match[2].toLowerCase() === 'kg' ? val * 1000 : val;
  }

  function getPrice() {
    const el = firstEl(PRICE_SELECTORS);
    if (!el) return null;
    // Walmart splits dollars/cents across two spans
    if (el.classList.contains('price-characteristic')) {
      const parent = el.parentElement;
      const mantissa = parent ? parent.querySelector('.price-mantissa') : null;
      const cents = mantissa ? mantissa.innerText.replace(/[^0-9]/g, '') : '';
      return parseFloat(el.innerText + (cents ? '.' + cents : '')) || null;
    }
    const text = el.innerText || el.getAttribute('content') || '';
    return parseMoney(text);
  }

  function getSizeGrams() {
    const sizeEl = firstEl(SIZE_SELECTORS);
    if (sizeEl) {
      const match = sizeEl.innerText.match(WEIGHT_RE);
      if (match) return toGrams(match);
    }
    // Fallback: package weight printed in the product title
    const h1 = document.querySelector('h1');
    if (h1) {
      const match = h1.innerText.match(WEIGHT_RE);
      if (match) return toGrams(match);
    }
    // Fallback: first weight mention anywhere on the page
    const bodyMatch = document.body.innerText.match(WEIGHT_RE);
    if (bodyMatch) return toGrams(bodyMatch);
    return null;
  }

  function getStore() {
    const host = window.location.hostname;
    if (host.includes('atlanticsuperstore')) return 'Atlantic Superstore';
    if (host.includes('realcanadiansuperstore')) return 'Real Canadian Superstore';
    if (host.includes('nofrills')) return 'No Frills';
    if (host.includes('loblaws')) return 'Loblaws';
    if (host.includes('sobeys')) return 'Sobeys';
    if (host.includes('walmart')) return 'Walmart';
    if (host.includes('saveonfoods')) return 'Save-On-Foods';
    if (host.includes('freshco')) return 'FreshCo';
    if (host.includes('foodbasics')) return 'Food Basics';
    if (host.includes('shoppersdrugmart')) return "Shoppers Drug Mart";
    if (host.includes('costco')) return 'Costco';
    return host;
  }

  function getStoreKey() {
    const host = window.location.hostname;
    if (host.includes('atlanticsuperstore')) return 'atlanticsuperstore';
    if (host.includes('realcanadiansuperstore')) return 'realcanadiansuperstore';
    if (host.includes('nofrills')) return 'nofrills';
    if (host.includes('loblaws')) return 'loblaws';
    if (host.includes('sobeys')) return 'sobeys';
    if (host.includes('walmart')) return 'walmart';
    if (host.includes('saveonfoods')) return 'saveonfoods';
    if (host.includes('freshco')) return 'freshco';
    if (host.includes('foodbasics')) return 'foodbasics';
    if (host.includes('shoppersdrugmart')) return 'shoppersdrugmart';
    if (host.includes('costco')) return 'costco';
    return null;
  }

  function getProductName() {
    const h1 = document.querySelector('h1');
    return h1 ? h1.innerText.trim() : '';
  }

  function normalizeName(name) {
    return name.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  }

  function getNameKey(name) {
    return normalizeName(name).slice(0, 30);
  }

  // Levenshtein distance for fuzzy name similarity
  function levenshtein(a, b) {
    const matrix = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j] + 1);
        }
      }
    }
    return matrix[b.length][a.length];
  }

  function similarity(a, b) {
    const dist = levenshtein(a, b);
    const maxLen = Math.max(a.length, b.length);
    return maxLen === 0 ? 1 : 1 - dist / maxLen;
  }

  function namesMatch(nameA, nameB) {
    const norm = (n) => n.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
    const a = norm(nameA);
    const b = norm(nameB);
    if (a === b) return true;

    // Check user-confirmed name mappings first
    if (window.confirmedMappings) {
      const keyA = a.toLowerCase();
      const keyB = b.toLowerCase();
      if (window.confirmedMappings[keyA] === keyB || window.confirmedMappings[keyB] === keyA) return true;
    }

    // Brand-aware matching
    const aTokens = a.split('\s+');
    const bTokens = b.split('\s+');
    const aBrand = aTokens.slice(0, 2).join(' ');
    const bBrand = bTokens.slice(0, 2).join(' ');
    const aCore = aTokens.slice(2).join(' ');
    const bCore = bTokens.slice(2).join(' ');
    if (aBrand && bBrand && aBrand === bBrand && aCore && bCore) {
      const short = aCore.length < bCore.length ? aCore : bCore;
      const long = aCore.length < bCore.length ? bCore : aCore;
      if (short.length >= 3 && long.includes(short)) return true;
      // Fuzzy match on core product name when brands match
      if (similarity(aCore, bCore) > 0.75) return true;
    }

    // Full-string fuzzy match as fallback
    if (similarity(a, b) > 0.80) return true;

    const keyA = a.slice(0, 30);
    const keyB = b.slice(0, 30);
    if (keyA === keyB) return true;
    if (keyA.length > 10 && keyB.length > 10) {
      return keyA.includes(keyB.slice(0, 15)) || keyB.includes(keyA.slice(0, 15));
    }
    return false;
  }

  // Settings state (loaded from chrome.storage.local)
  let settings = {
    stores: {
      atlanticsuperstore: true,
      realcanadiansuperstore: true,
      nofrills: true,
      loblaws: true,
      sobeys: true,
      walmart: true,
      saveonfoods: true,
      freshco: true,
      foodbasics: true,
      shoppersdrugmart: true,
      costco: true
    },
    threshold: 5,
    unit: '100g',
    autosave: true
  };

  function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.local.get('settings', (result) => {
        if (result.settings) {
          settings = { ...settings, ...result.settings };
          if (result.settings.stores) {
            settings.stores = { ...settings.stores, ...result.settings.stores };
          }
        }
        resolve();
      });
    });
  }

  function unitMultiplier(unit) {
    if (unit === '100g') return 100;
    if (unit === '1kg') return 1000;
    if (unit === 'each') return 1;
    return 100;
  }

  function formatUnitPrice(unitPrice, unit) {
    if (unit === 'each') return '$' + unitPrice.toFixed(2);
    const label = unit === '1kg' ? '/kg' : '/100g';
    return '$' + unitPrice.toFixed(2) + label;
  }

  function getStoreKeyFromName(storeName) {
    const map = {
      'Atlantic Superstore': 'atlanticsuperstore',
      'Real Canadian Superstore': 'realcanadiansuperstore',
      'No Frills': 'nofrills',
      'Loblaws': 'loblaws',
      'Sobeys': 'sobeys',
      'Walmart': 'walmart',
      'Save-On-Foods': 'saveonfoods',
      'FreshCo': 'freshco',
      'Food Basics': 'foodbasics',
      "Shoppers Drug Mart": 'shoppersdrugmart',
      'Costco': 'costco'
    };
    return map[storeName] || null;
  }

  let notificationIdCounter = 0;

  function checkNewLowPrice(name, price, grams, store, unitPrice) {
    chrome.storage.local.get('products', (result) => {
      const products = result.products || [];
      // Find previous lowest price for this product+store (excluding current)
      const previousPrices = products.filter(p =>
        p.store === store && namesMatch(p.name, name)
      );
      if (previousPrices.length === 0) return; // no previous data

      const prevLowest = Math.min(...previousPrices.map(p => p.unitPrice));
      if (unitPrice < prevLowest) {
        const savingsPct = ((prevLowest - unitPrice) / prevLowest * 100).toFixed(0);
        notificationIdCounter++;
        const notificationId = 'price-drop-' + notificationIdCounter;
        chrome.runtime.sendMessage({
          type: 'PRICE_DROP_ALERT',
          notificationId: notificationId,
          title: name + ' is now $' + unitPrice.toFixed(2) + '/100g at ' + store +
                 ' (' + savingsPct + '% lower than previous low of $' + prevLowest.toFixed(2) + '/100g)'
        }, (response) => {
          // Notification sent
        });
      }
    });
  }

  function saveProduct(name, price, grams, store, url, unitPrice) {
    const product = {
      id: Date.now() + Math.random(),
      name,
      price,
      grams,
      store,
      url,
      unitPrice,
      timestamp: Date.now(),
      source: 'auto'
    };

    chrome.storage.local.get('products', (result) => {
      const products = result.products || [];
      const existingIdx = products.findIndex(p => {
        return p.store === store && namesMatch(p.name, name);
      });
      if (existingIdx >= 0) {
        products[existingIdx] = { ...products[existingIdx], price, grams, url, unitPrice, timestamp: Date.now() };
      } else {
        products.push(product);
      }
      chrome.storage.local.set({ products: products.slice(-200) });
    });
  }

  function findComparisons(currentName, currentStore, currentUnitPrice, callback) {
    chrome.storage.local.get('products', (result) => {
      const products = result.products || [];
      const matches = products.filter(p => {
        if (p.store === currentStore) return false;
        if (!settings.stores || !settings.stores[getStoreKeyFromName(p.store)]) return false;
        return namesMatch(p.name, currentName);
      });
      callback(matches);
    });
  }

  function showComparisonBadge(matches, currentUnitPrice, currentName) {
    const existing = document.querySelector('.unit-compare-badge');
    if (existing) existing.remove();

    const threshold = settings.threshold || 0;
    const filtered = matches.filter(m => {
      if (!currentUnitPrice || !m.unitPrice) return true;
      const diffPct = Math.abs((currentUnitPrice - m.unitPrice) / currentUnitPrice * 100);
      return diffPct >= threshold;
    });

    if (filtered.length === 0) return;

    const badge = document.createElement('span');
    badge.className = 'unit-compare-badge';
    badge.style.cssText = COMPARE_BADGE_STYLE;

    const parts = filtered.slice(0, 3).map(m => {
      const savings = currentUnitPrice && m.unitPrice
        ? ((currentUnitPrice - m.unitPrice) / currentUnitPrice * 100).toFixed(0)
        : '';
      const label = settings.unit === 'each' ? m.unitPrice.toFixed(2) : m.unitPrice.toFixed(2) + (settings.unit === '1kg' ? '/kg' : '/100g');
      return m.store + ' $' + label + (savings ? ' (' + savings + '% lower)' : '');
    });

    badge.innerHTML = 'Compare: ' + parts.join(' | ');
    badge.title = 'Click to see all saved prices for this product';

    badge.onclick = () => {
      chrome.storage.local.get('products', (result) => {
        const products = result.products || [];
        const all = products.filter(p => namesMatch(p.name, currentName));
        all.sort((a, b) => b.timestamp - a.timestamp);

        let msg = 'Price history:\n';
        all.forEach(p => {
          msg += p.store + ': $' + p.price + ' ($' + p.unitPrice.toFixed(2) + '/100g) - ' + new Date(p.timestamp).toLocaleDateString() + '\n';
        });
        alert(msg);
      });
    };

    const priceEl = firstEl(PRICE_SELECTORS);
    if (priceEl) {
      priceEl.parentElement?.appendChild(badge);
    }
  }

  function hasExistingUnitPrice() {
    return document.body.innerText.includes('/ 100g') || document.body.innerText.includes('/100g') || document.body.innerText.includes('/ kg') || document.body.innerText.includes('/kg');
  }

  let injected = false;

  async function run() {
    if (injected) return true;

    const storeKey = getStoreKey();
    if (storeKey && settings.stores && settings.stores[storeKey] === false) {
      return true;
    }

    const price = getPrice();
    const grams = getSizeGrams();
    const name = getProductName();
    const store = getStore();
    const url = window.location.href;

    if (!price || !grams || !name) return false; // page not hydrated yet; keep polling

    const mult = unitMultiplier(settings.unit);
    const unitPrice = (price / grams) * mult;

    if (settings.autosave) {
      saveProduct(name, price, grams, store, url, unitPrice);
      checkNewLowPrice(name, price, grams, store, unitPrice);
    }

    findComparisons(name, store, unitPrice, (matches) => {
      if (matches.length > 0) showComparisonBadge(matches, unitPrice, name);
    });

    if (!hasExistingUnitPrice()) {
      const priceEl = firstEl(PRICE_SELECTORS);
      if (priceEl && !priceEl.dataset.unitBadge) {
        const badge = document.createElement('span');
        badge.textContent = formatUnitPrice(unitPrice, settings.unit);
        badge.style.cssText = BADGE_STYLE;
        priceEl.dataset.unitBadge = '1';
        priceEl.parentElement?.appendChild(badge);
      }
    }

    injected = true;
    return true;
  }

  function start() {
    if (run()) return;
    // Grocery product pages hydrate client-side: retry for ~20s so the badge
    // appears once the price/size elements exist.
    let attempts = 0;
    const timer = setInterval(() => {
      if (run() || ++attempts >= 20) clearInterval(timer);
    }, 1000);
  }

  loadSettings().then(() => {
    chrome.storage.local.get('confirmedMappings', (result) => {
      window.confirmedMappings = result.confirmedMappings || {};
      start();
    });
  });

  // Re-run on SPA navigation (URL change) and keep trying while hydrating.
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      injected = false;
      loadSettings().then(() => {
    chrome.storage.local.get('confirmedMappings', (result) => {
      window.confirmedMappings = result.confirmedMappings || {};
      start();
    });
  });
    } else if (!injected) {
      loadSettings().then(() => {
    chrome.storage.local.get('confirmedMappings', (result) => {
      window.confirmedMappings = result.confirmedMappings || {};
      start();
    });
  });
    }
  }).observe(document, { subtree: true, childList: true });
})();
