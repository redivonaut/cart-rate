/* Cart Rate popup */

var C = CartRateCommon;
var settings = JSON.parse(JSON.stringify(C.DEFAULT_SETTINGS));
var confirmedMappings = {};

document.addEventListener('DOMContentLoaded', function () {
  loadState().then(function () {
    renderStoreList();
    render();
    document.getElementById('save-btn').addEventListener('click', saveCurrentProduct);
    document.getElementById('export-btn').addEventListener('click', exportProducts);
    document.getElementById('import-btn').addEventListener('click', function () {
      document.getElementById('import-file').click();
    });
    document.getElementById('import-file').addEventListener('change', importProducts);
  });
});

function loadState() {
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

function renderStoreList() {
  var container = document.getElementById('stores');
  container.textContent = '';
  Object.keys(C.STORE_NAMES).forEach(function (key) {
    var row = document.createElement('div');
    row.className = 'store';
    row.textContent = C.STORE_NAMES[key] + ' ';
    var state = document.createElement('span');
    var enabled = settings.stores[key] !== false;
    state.className = enabled ? 'on' : 'off';
    state.textContent = enabled ? 'ON' : 'OFF';
    row.appendChild(state);
    container.appendChild(row);
  });

  var saved = document.createElement('div');
  saved.className = 'store saved-total';
  saved.textContent = 'Saved: ';
  var count = document.createElement('span');
  count.id = 'saved-count';
  count.textContent = '0';
  saved.appendChild(count);
  container.appendChild(saved);
}

function render() {
  chrome.storage.local.get('products', function (result) {
    var products = (result.products || []).slice().sort(function (a, b) {
      return (b.timestamp || 0) - (a.timestamp || 0);
    });

    var countEl = document.getElementById('saved-count');
    if (countEl) countEl.textContent = products.length;

    var container = document.getElementById('product-list');
    container.textContent = '';

    if (products.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No products saved yet.';
      container.appendChild(empty);
      return;
    }

    products.forEach(function (p) {
      var div = document.createElement('div');
      div.className = 'product-item';

      var delBtn = document.createElement('button');
      delBtn.className = 'delete-btn';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        deleteProduct(p.id);
      });

      var nameDiv = document.createElement('div');
      nameDiv.className = 'product-name';
      nameDiv.textContent = p.name;
      nameDiv.style.cursor = 'pointer';
      nameDiv.addEventListener('click', function () { toggleHistory(p.name, div); });

      var metaDiv = document.createElement('div');
      metaDiv.className = 'product-meta';
      metaDiv.textContent = p.store + ' \u2022 $' + Number(p.price).toFixed(2) + ' \u2022 ' +
        C.formatUnitPrice(C.toDisplayUnit(p, settings.unit), settings.unit) + ' \u2022 ' +
        new Date(p.timestamp).toLocaleDateString();
      if (p.source === 'manual') {
        var tag = document.createElement('span');
        tag.className = 'source-tag';
        tag.textContent = 'manual';
        metaDiv.appendChild(tag);
      }

      div.appendChild(delBtn);
      div.appendChild(nameDiv);
      div.appendChild(metaDiv);

      var historyDiv = document.createElement('div');
      historyDiv.className = 'price-history';
      historyDiv.style.display = 'none';
      div.appendChild(historyDiv);

      container.appendChild(div);
    });
  });
}

function toggleHistory(name, containerDiv) {
  var historyDiv = containerDiv.querySelector('.price-history');
  if (historyDiv.style.display === 'block') {
    historyDiv.style.display = 'none';
    return;
  }

  chrome.storage.local.get('products', function (result) {
    var matches = (result.products || []).filter(function (p) {
      return C.namesMatch(p.name, name, confirmedMappings);
    });

    // Flatten every saved snapshot into one real time series.
    var points = [];
    matches.forEach(function (p) {
      C.getHistory(p).forEach(function (snap) {
        points.push({
          store: p.store,
          name: p.name,
          price: snap.price,
          grams: snap.grams,
          unitPrice: snap.unitPrice,
          timestamp: snap.timestamp
        });
      });
    });

    if (points.length === 0) {
      historyDiv.textContent = '';
      var none = document.createElement('div');
      none.className = 'history-empty';
      none.textContent = 'No saved prices yet.';
      historyDiv.appendChild(none);
      historyDiv.style.display = 'block';
      return;
    }

    points.sort(function (a, b) { return a.timestamp - b.timestamp; });

    var values = points.map(function (pt) {
      return C.toDisplayUnit(pt, settings.unit);
    });
    var cheapestIndex = values.indexOf(Math.min.apply(null, values));
    var cheapest = points[cheapestIndex];

    var html = '<div class="history-header">Price history</div>';
    html += '<div class="history-cheapest">Cheapest: ' + escapeHtml(cheapest.store) + ' ' +
      C.formatUnitPrice(values[cheapestIndex], settings.unit) + '</div>';
    html += '<div class="history-list">';

    // Newest first for the readable list.
    for (var i = points.length - 1; i >= 0; i--) {
      var pt = points[i];
      var sourceTag = '';
      var confirmBtn = '';
      if (C.normalizeName(pt.name) !== C.normalizeName(name)) {
        confirmBtn = ' <button class="confirm-btn" data-name1="' + escapeHtml(name) +
          '" data-name2="' + escapeHtml(pt.name) + '">Confirm match</button>';
      }
      html += '<div class="history-item">' +
        '<span class="history-store">' + escapeHtml(pt.store) + sourceTag + '</span>' +
        '<span class="history-price">$' + Number(pt.price).toFixed(2) + ' (' +
          C.formatUnitPrice(values[i], settings.unit) + ')</span>' +
        '<span class="history-date">' + new Date(pt.timestamp).toLocaleDateString() + '</span>' +
        confirmBtn +
        '</div>';
    }
    html += '</div>';

    // Trend chart over the chronological series (only meaningful with 2+ points).
    if (points.length >= 2) {
      html += '<div class="history-chart">' + buildChart(values) + '</div>';
    }

    historyDiv.innerHTML = html;
    historyDiv.style.display = 'block';

    historyDiv.querySelectorAll('.confirm-btn').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        confirmMatch(btn.dataset.name1, btn.dataset.name2);
        btn.textContent = 'Confirmed \u2713';
        btn.disabled = true;
      });
    });
  });
}

function buildChart(values) {
  var width = 280;
  var height = 110;
  var padLeft = 34;
  var padRight = 10;
  var padTop = 12;
  var padBottom = 22;

  var min = Math.min.apply(null, values);
  var max = Math.max.apply(null, values);
  var span = max - min || Math.max(max * 0.1, 0.01);
  var lo = Math.max(0, min - span * 0.1);
  var hi = max + span * 0.1;
  var range = hi - lo || 1;

  var plotW = width - padLeft - padRight;
  var plotH = height - padTop - padBottom;
  var baseline = padTop + plotH;

  var svg = '<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Unit price trend">';
  svg += '<line x1="' + padLeft + '" y1="' + baseline + '" x2="' + (width - padRight) +
    '" y2="' + baseline + '" stroke="currentColor" stroke-opacity="0.35" stroke-width="1"/>';
  svg += '<text x="2" y="' + (padTop + 4) + '" font-size="9" fill="currentColor">$' + hi.toFixed(2) + '</text>';
  svg += '<text x="2" y="' + (baseline + 3) + '" font-size="9" fill="currentColor">$' + lo.toFixed(2) + '</text>';

  var path = '';
  for (var i = 0; i < values.length; i++) {
    var x = padLeft + (values.length === 1 ? plotW / 2 : (i / (values.length - 1)) * plotW);
    var y = baseline - ((values[i] - lo) / range) * plotH;
    path += (i === 0 ? 'M ' : ' L ') + x.toFixed(1) + ' ' + y.toFixed(1);
    svg += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) +
      '" r="2.5" fill="#005ba8"/>';
  }
  svg += '<path d="' + path + '" fill="none" stroke="#005ba8" stroke-width="2"/>';
  svg += '</svg>';
  return svg;
}

function confirmMatch(name1, name2) {
  var key1 = C.normalizeName(name1);
  var key2 = C.normalizeName(name2);
  if (!key1 || !key2 || key1 === key2) return;

  chrome.storage.local.get('confirmedMappings', function (result) {
    var mappings = result.confirmedMappings || {};
    mappings[key1] = key2;
    mappings[key2] = key1;
    chrome.storage.local.set({ confirmedMappings: mappings }, function () {
      confirmedMappings = mappings;
      render();
    });
  });
}

function exportProducts() {
  chrome.storage.local.get('products', function (result) {
    var data = {
      products: result.products || [],
      exportedAt: new Date().toISOString(),
      version: chrome.runtime.getManifest().version
    };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'cart-rate-products.json';
    a.click();
    URL.revokeObjectURL(url);
  });
}

function importProducts(event) {
  var file = event.target.files[0];
  if (!file) return;
  var status = document.getElementById('import-status');
  var reader = new FileReader();

  reader.onload = function (e) {
    var data;
    try {
      data = JSON.parse(e.target.result);
    } catch (err) {
      status.textContent = 'Error reading file.';
      setTimeout(function () { status.textContent = ''; }, 3000);
      return;
    }

    if (!data || !Array.isArray(data.products)) {
      status.textContent = 'Invalid file format.';
      setTimeout(function () { status.textContent = ''; }, 3000);
      return;
    }

    // Accept only entries we can actually render.
    var cleaned = data.products.filter(function (p) {
      return p && typeof p.name === 'string' && typeof p.store === 'string' &&
        isFinite(Number(p.price)) && isFinite(Number(p.unitPrice));
    }).map(function (p) {
      var entry = {
        id: p.id != null ? p.id : Date.now() + Math.random(),
        name: p.name,
        price: Number(p.price),
        grams: Number(p.grams) || 0,
        store: p.store,
        url: typeof p.url === 'string' ? p.url : '',
        unitPrice: Number(p.unitPrice),
        timestamp: Number(p.timestamp) || Date.now(),
        source: p.source === 'manual' ? 'manual' : 'auto'
      };
      entry.history = C.getHistory({ history: p.history, price: entry.price, grams: entry.grams, unitPrice: entry.unitPrice, timestamp: entry.timestamp });
      return entry;
    });

    chrome.storage.local.set({ products: cleaned.slice(-200) }, function () {
      status.textContent = 'Imported ' + cleaned.length + ' products.';
      setTimeout(function () { status.textContent = ''; }, 3000);
      render();
    });
  };

  reader.readAsText(file);
  event.target.value = '';
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function deleteProduct(id) {
  if (!confirm('Delete this saved price?')) return;
  chrome.storage.local.get('products', function (result) {
    var products = (result.products || []).filter(function (p) { return p.id !== id; });
    chrome.storage.local.set({ products: products }, render);
  });
}

function saveCurrentProduct() {
  var status = document.getElementById('save-status');
  status.textContent = 'Saving...';

  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    var tab = tabs[0];
    if (!tab) {
      status.textContent = 'No active tab.';
      return;
    }

    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractProductData
    }, function (results) {
      if (!results || !results[0] || !results[0].result) {
        status.textContent = 'Could not extract product data.';
        return;
      }

      var data = results[0].result;
      if (!data || !data.price || !data.grams || !data.name) {
        status.textContent = 'Could not find price/size on this page.';
        return;
      }

      chrome.storage.local.get('products', function (result) {
        var products = result.products || [];
        var now = Date.now();
        var idx = -1;
        for (var i = 0; i < products.length; i++) {
          if (products[i].store === data.store &&
              C.namesMatch(products[i].name, data.name, confirmedMappings)) {
            idx = i;
            break;
          }
        }

        var snapshot = { price: data.price, grams: data.grams, unitPrice: data.unitPrice };
        if (idx >= 0) {
          var entry = products[idx];
          var history = C.appendSnapshot(C.getHistory(entry), snapshot, now);
          products[idx] = Object.assign({}, entry, {
            name: data.name,
            price: data.price,
            grams: data.grams,
            url: data.url,
            unitPrice: data.unitPrice,
            timestamp: now,
            source: 'manual',
            history: history
          });
        } else {
          var newHistory = C.appendSnapshot([], snapshot, now);
          products.push({
            id: now + Math.random(),
            name: data.name,
            price: data.price,
            grams: data.grams,
            store: data.store,
            url: data.url,
            unitPrice: data.unitPrice,
            timestamp: now,
            source: 'manual',
            history: newHistory
          });
        }

        chrome.storage.local.set({ products: products.slice(-200) }, function () {
          status.textContent = 'Saved: ' + data.name;
          setTimeout(function () { status.textContent = ''; }, 3000);
          render();
        });
      });
    });
  });
}

/* Runs in the page context via chrome.scripting — must be self-contained. */
function extractProductData() {
  var WEIGHT_RE = /(\d+(?:\.\d+)?)\s*(kg|g)\b/i;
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

  function toGrams(match) {
    var val = parseFloat(match[1]);
    return match[2].toLowerCase() === 'kg' ? val * 1000 : val;
  }

  function parseMoney(text) {
    var m = String(text).match(/(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : null;
  }

  function firstEl(selectors) {
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el) return el;
    }
    return null;
  }

  var ld = null;
  var scripts = document.querySelectorAll('script[type="application/ld+json"]');
  for (var s = 0; s < scripts.length && !ld; s++) {
    var parsed;
    try {
      parsed = JSON.parse(scripts[s].textContent);
    } catch (e) {
      continue;
    }
    var nodes = Array.isArray(parsed) ? parsed : (parsed && parsed['@graph']) ? parsed['@graph'] : [parsed];
    for (var n = 0; n < nodes.length; n++) {
      var node = nodes[n];
      if (!node) continue;
      var types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
      if (types.indexOf('Product') === -1) continue;
      var offers = Array.isArray(node.offers) ? node.offers[0] : node.offers;
      var rawPrice = offers ? (offers.price != null ? offers.price : offers.lowPrice) : null;
      var price = rawPrice != null ? parseFloat(rawPrice) : NaN;
      var sizeText = [node.size, node.weight, node.name].filter(Boolean).join(' ');
      var match = String(sizeText).match(WEIGHT_RE);
      ld = {
        name: typeof node.name === 'string' ? node.name : '',
        price: isFinite(price) ? price : null,
        grams: match ? toGrams(match) : null
      };
    }
  }

  var priceEl = firstEl(PRICE_SELECTORS);
  var price = null;
  if (priceEl) {
    if (priceEl.classList.contains('price-characteristic')) {
      var parent = priceEl.parentElement;
      var mantissa = parent ? parent.querySelector('.price-mantissa') : null;
      var cents = mantissa ? mantissa.innerText.replace(/[^0-9]/g, '') : '';
      price = parseFloat(priceEl.innerText + (cents ? '.' + cents : ''));
      if (!isFinite(price)) price = null;
    } else {
      price = parseMoney(priceEl.innerText || priceEl.getAttribute('content') || '');
    }
  }

  var h1 = document.querySelector('h1');
  var pageName = h1 ? h1.innerText.trim() : '';
  function normalize(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  }
  // JSON-LD may describe a recommended product rather than this page's item.
  var ldUsable = !!ld && (!pageName || normalize(ld.name) === normalize(pageName));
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

  var host = window.location.hostname;
  var store = host;
  if (host.indexOf('atlanticsuperstore') !== -1) store = 'Atlantic Superstore';
  else if (host.indexOf('realcanadiansuperstore') !== -1) store = 'Real Canadian Superstore';
  else if (host.indexOf('nofrills') !== -1) store = 'No Frills';
  else if (host.indexOf('loblaws') !== -1) store = 'Loblaws';
  else if (host.indexOf('sobeys') !== -1) store = 'Sobeys';
  else if (host.indexOf('walmart') !== -1) store = 'Walmart';
  else if (host.indexOf('saveonfoods') !== -1) store = 'Save-On-Foods';
  else if (host.indexOf('freshco') !== -1) store = 'FreshCo';
  else if (host.indexOf('foodbasics') !== -1) store = 'Food Basics';
  else if (host.indexOf('shoppersdrugmart') !== -1) store = 'Shoppers Drug Mart';
  else if (host.indexOf('costco') !== -1) store = 'Costco';

  if (!price || !grams || !name) return null;

  return {
    name: name,
    price: price,
    grams: grams,
    store: store,
    url: window.location.href,
    unitPrice: (price / grams) * 100
  };
}
