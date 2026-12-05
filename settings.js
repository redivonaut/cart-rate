/* Cart Rate settings page */

var C = CartRateCommon;

function renderStoreToggles() {
  var grid = document.getElementById('store-grid');
  grid.textContent = '';

  Object.keys(C.STORE_NAMES).forEach(function (key) {
    var row = document.createElement('div');
    row.className = 'store-row';

    var input = document.createElement('input');
    input.type = 'checkbox';
    input.id = 'store_' + key;
    input.checked = true;

    var label = document.createElement('label');
    label.setAttribute('for', 'store_' + key);
    label.textContent = C.STORE_NAMES[key];

    row.appendChild(input);
    row.appendChild(label);
    grid.appendChild(row);
  });
}

function loadSettings() {
  chrome.storage.local.get('settings', function (result) {
    var stored = result.settings || {};
    var stores = Object.assign({}, C.DEFAULT_SETTINGS.stores, stored.stores || {});

    Object.keys(C.STORE_NAMES).forEach(function (key) {
      var el = document.getElementById('store_' + key);
      if (el) el.checked = stores[key] !== false;
    });

    document.getElementById('threshold').value =
      typeof stored.threshold === 'number' ? stored.threshold : C.DEFAULT_SETTINGS.threshold;
    document.getElementById('unit').value = stored.unit || C.DEFAULT_SETTINGS.unit;
    document.getElementById('autosave').checked = stored.autosave !== false;
  });
}

function saveSettings() {
  var stores = {};
  Object.keys(C.STORE_NAMES).forEach(function (key) {
    stores[key] = document.getElementById('store_' + key).checked;
  });

  var settings = {
    stores: stores,
    threshold: parseInt(document.getElementById('threshold').value, 10) || 0,
    unit: document.getElementById('unit').value,
    autosave: document.getElementById('autosave').checked
  };

  chrome.storage.local.set({ settings: settings }, function () {
    var msg = document.getElementById('saved-msg');
    msg.style.visibility = 'visible';
    setTimeout(function () { msg.style.visibility = 'hidden'; }, 2000);
  });
}

document.addEventListener('DOMContentLoaded', function () {
  renderStoreToggles();
  loadSettings();
  document.getElementById('save-btn').addEventListener('click', saveSettings);
});
