document.addEventListener('DOMContentLoaded', () => {
  render();
  document.getElementById('save-btn').addEventListener('click', saveCurrentProduct);
  document.getElementById('export-btn').addEventListener('click', exportProducts);
  document.getElementById('import-btn').addEventListener('click', () => {
    document.getElementById('import-file').click();
  });
  document.getElementById('import-file').addEventListener('change', importProducts);
  chrome.storage.local.get('confirmedMappings', (result) => {
    window.confirmedMappings = result.confirmedMappings || {};
  });
});

function render() {
  chrome.storage.local.get('products', (result) => {
    const products = (result.products || []).slice().reverse();
    const countEl = document.getElementById('saved-count');
    if (countEl) countEl.textContent = products.length;
    const container = document.getElementById('product-list');
    container.innerHTML = '';

    if (products.length === 0) {
      container.innerHTML = '<div class="empty">No products saved yet.</div>';
      return;
    }

    products.forEach(p => {
      const div = document.createElement('div');
      div.className = 'product-item';
      const delBtn = document.createElement('button');
      delBtn.className = 'delete-btn';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', (e) => { e.stopPropagation(); deleteProduct(p.id); });

      const nameDiv = document.createElement('div');
      nameDiv.className = 'product-name';
      nameDiv.textContent = escapeHtml(p.name);
      nameDiv.style.cursor = 'pointer';
      nameDiv.addEventListener('click', () => toggleHistory(p.name, div));

      const metaDiv = document.createElement('div');
      metaDiv.className = 'product-meta';
      const sourceTag = p.source === 'manual' ? ' <span class="source-tag">manual</span>' : '';
      metaDiv.innerHTML = `${p.store} &bull; $${p.price} &bull; $${p.unitPrice?.toFixed(2)}/100g &bull; ${new Date(p.timestamp).toLocaleDateString()}${sourceTag}`;
      div.appendChild(delBtn);
      div.appendChild(nameDiv);
      div.appendChild(metaDiv);

      const historyDiv = document.createElement('div');
      historyDiv.className = 'price-history';
      historyDiv.style.display = 'none';
      div.appendChild(historyDiv);

      container.appendChild(div);
    });
  });
}

function toggleHistory(name, containerDiv) {
  const historyDiv = containerDiv.querySelector('.price-history');
  if (historyDiv.style.display === 'block') {
    historyDiv.style.display = 'none';
    return;
  }
  chrome.storage.local.get('products', (result) => {
    const all = (result.products || []).filter(p => namesMatch(p.name, name));
    all.sort((a, b) => b.timestamp - a.timestamp);

    const cheapest = all.reduce((min, p) => (p.unitPrice < min.unitPrice ? p : min), all[0]);

    let html = '<div class="history-header">Price history</div>';
    html += '<div class="history-cheapest">Cheapest: ' + cheapest.store + ' $' + cheapest.unitPrice.toFixed(2) + '/100g</div>';
    html += '<div class="history-list">';
    all.forEach(p => {
      const sourceTag = p.source === 'manual' ? ' <span class="source-tag">manual</span>' : '';
      const confirmBtn = !p.id ? '' : ' <button class="confirm-btn" data-name1="'+escapeHtml(name)+'" data-name2="'+escapeHtml(p.name)+'" data-store1="'+escapeHtml(p.store)+'">Confirm match</button>';
      html += '<div class="history-item">' +
        '<span class="history-store">' + escapeHtml(p.store) + sourceTag + '</span>' +
        '<span class="history-price">$' + p.price + ' ($' + p.unitPrice.toFixed(2) + '/100g)</span>' +
        '<span class="history-date">' + new Date(p.timestamp).toLocaleDateString() + '</span>' +
        confirmBtn +
        '</div>';
    });
    // Build price trend chart (SVG)
    const chartWidth = 260;
    const chartHeight = 100;
    const prices = all.map(p => p.unitPrice);
    const minPrice = Math.min(...prices) * 0.95;
    const maxPrice = Math.max(...prices) * 1.05;
    const range = maxPrice - minPrice || 1;

    let svg = '<svg width="' + chartWidth + '" height="' + chartHeight + '" style="margin-top:8px; display:block;">';
    svg += '<line x1="20" y1="' + (chartHeight - 25) + '" x2="' + (chartWidth - 10) + '" y2="' + (chartHeight - 25) + '" stroke="#999" stroke-width="1"/>';
    svg += '<text x="5" y="' + (chartHeight - 20) + '" font-size="9" fill="#888">' + minPrice.toFixed(2) + '</text>';
    svg += '<text x="5" y="15" font-size="9" fill="#888">' + maxPrice.toFixed(2) + '</text>';

    // Draw line connecting all points
    let path = '';
    all.forEach((p, i) => {
      const x = 20 + (i / (all.length - 1 || 1)) * (chartWidth - 30);
      const y = chartHeight - 25 - ((p.unitPrice - minPrice) / range) * (chartHeight - 40);
      if (i === 0) {
        path += 'M ' + x + ' ' + y;
      } else {
        path += ' L ' + x + ' ' + y;
      }
      // Dot
      svg += '<circle cx="' + x + '" cy="' + y + '" r="3" fill="#005ba8"/>';
    });
    if (path) {
      svg += '<path d="' + path + '" fill="none" stroke="#005ba8" stroke-width="2"/>';
    }
    svg += '</svg>';

    html += '<div class="history-chart">' + svg + '</div>';
    historyDiv.innerHTML = html;
    historyDiv.style.display = 'block';

    // Wire up confirm-match buttons
    historyDiv.querySelectorAll('.confirm-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const name1 = btn.dataset.name1;
        const name2 = btn.dataset.name2;
        confirmMatch(name1, name2);
        btn.textContent = 'Confirmed ✓';
        btn.disabled = true;
      });
    });
  });
}

function confirmMatch(name1, name2) {
  chrome.storage.local.get('confirmedMappings', (result) => {
    const mappings = result.confirmedMappings || {};
    const key1 = name1.toLowerCase();
    const key2 = name2.toLowerCase();
    mappings[key1] = key2;
    mappings[key2] = key1;
    chrome.storage.local.set({ confirmedMappings: mappings }, () => {
      window.confirmedMappings = mappings;
      // Re-render to refresh any open history panels
      render();
    });
  });
}

function exportProducts() {
  chrome.storage.local.get('products', (result) => {
    const products = result.products || [];
    const data = {
      products: products,
      exportedAt: new Date().toISOString(),
      version: '0.7.0'
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cart-rate-products.json';
    a.click();
    URL.revokeObjectURL(url);
  });
}

function importProducts(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.products || !Array.isArray(data.products)) {
        document.getElementById('import-status').textContent = 'Invalid file format.';
        setTimeout(() => { document.getElementById('import-status').textContent = ''; }, 3000);
        return;
      }
      chrome.storage.local.set({ products: data.products }, () => {
        document.getElementById('import-status').textContent = 'Imported ' + data.products.length + ' products.';
        setTimeout(() => { document.getElementById('import-status').textContent = ''; }, 3000);
        render();
      });
    } catch (err) {
      document.getElementById('import-status').textContent = 'Error reading file.';
      setTimeout(() => { document.getElementById('import-status').textContent = ''; }, 3000);
    }
  };
  reader.readAsText(file);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.innerText = text;
  return div.innerHTML;
}

window.deleteProduct = (id) => {
  if (!confirm('Delete this saved price?')) return;
  chrome.storage.local.get('products', (result) => {
    const products = (result.products || []).filter(p => p.id !== id);
    chrome.storage.local.set({ products }, render);
  });
};

function saveCurrentProduct() {
  const status = document.getElementById('save-status');
  status.textContent = 'Saving...';

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab) {
      status.textContent = 'No active tab.';
      return;
    }

    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractProductData
    }, (results) => {
      if (!results || !results[0] || !results[0].result) {
        status.textContent = 'Could not extract product data.';
        return;
      }

      const data = results[0].result;
      if (!data || !data.price || !data.grams || !data.name) {
        status.textContent = 'Could not find price/size on this page.';
        return;
      }

      chrome.storage.local.get('products', (result) => {
        const products = result.products || [];
        const filtered = products.filter(p => {
          return !(p.store === data.store && namesMatch(p.name, data.name));
        });
        data.source = 'manual';
        filtered.push(data);
        chrome.storage.local.set({ products: filtered.slice(-200) }, () => {
          status.textContent = 'Saved: ' + data.name;
          setTimeout(() => { status.textContent = ''; }, 3000);
          render();
        });
      });
    });
  });
}

function extractProductData() {
  const getPrice = () => {
    const sel = [
      '.selling-price-list__item__price--sale__value',
      '.price__value',
      '.selling-price-list__item__price',
      '.price-characteristic',
      '.price__current',
      '[itemprop="price"]',
      '.product-price'
    ];
    let el = null;
    for (let i = 0; i < sel.length; i++) {
      el = document.querySelector(sel[i]);
      if (el) break;
    }
    if (!el) return null;
    if (el.classList.contains('price-characteristic')) {
      const parent = el.parentElement;
      const mantissa = parent ? parent.querySelector('.price-mantissa') : null;
      const cents = mantissa ? mantissa.innerText.replace(/[^0-9]/g, '') : '';
      return parseFloat(el.innerText + (cents ? '.' + cents : '')) || null;
    }
    const text = el.innerText || el.getAttribute('content') || '';
    const m = text.match(/(\d+(?:\.\d+)?)/);
    return m ? parseFloat(m[1]) : null;
  };

  const getSizeGrams = () => {
    const sel = [
      '.product-name__item--package-size',
      '[data-testid="package-size"]',
      '.package-size',
      '.package-amount'
    ];
    let el = null;
    for (let i = 0; i < sel.length; i++) {
      el = document.querySelector(sel[i]);
      if (el) break;
    }
    const re = /(\d+(?:\.\d+)?)\s*(g|kg)\b/i;
    if (el) {
      const match = el.innerText.match(re);
      if (match) {
        const val = parseFloat(match[1]);
        return match[2].toLowerCase() === 'kg' ? val * 1000 : val;
      }
    }
    // Fallback: package weight printed in the product title
    const h1 = document.querySelector('h1');
    if (h1) {
      const match = h1.innerText.match(re);
      if (match) {
        const val = parseFloat(match[1]);
        return match[2].toLowerCase() === 'kg' ? val * 1000 : val;
      }
    }
    return null;
  };

  const getStore = () => {
    const host = window.location.hostname;
    if (host.includes('atlanticsuperstore')) return 'Atlantic Superstore';
    if (host.includes('realcanadiansuperstore')) return 'Real Canadian Superstore';
    if (host.includes('nofrills')) return 'No Frills';
    if (host.includes('loblaws')) return 'Loblaws';
    if (host.includes('sobeys')) return 'Sobeys';
    if (host.includes('walmart')) return 'Walmart';
    return host;
  };

  const getProductName = () => {
    const h1 = document.querySelector('h1');
    return h1 ? h1.innerText.trim() : '';
  };

  const price = getPrice();
  const grams = getSizeGrams();
  const name = getProductName();
  const store = getStore();
  const url = window.location.href;

  if (!price || !grams || !name) return null;

  const unitPrice = (price / grams) * 100;

  return {
    id: Date.now() + Math.random(),
    name,
    price,
    grams,
    store,
    url,
    unitPrice,
    timestamp: Date.now()
  };
}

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
