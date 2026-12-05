const DEFAULT_SETTINGS = {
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
  chrome.storage.local.get('settings', (result) => {
    const s = result.settings || DEFAULT_SETTINGS;

    // Store toggles
    Object.keys(s.stores).forEach(key => {
      const el = document.getElementById('store_' + key);
      if (el) el.checked = s.stores[key];
    });

    // Threshold
    document.getElementById('threshold').value = s.threshold;

    // Unit
    document.getElementById('unit').value = s.unit;

    // Auto-save
    document.getElementById('autosave').checked = s.autosave;
  });
}

function saveSettings() {
  const stores = {};
  ['atlanticsuperstore', 'realcanadiansuperstore', 'nofrills', 'loblaws', 'sobeys', 'walmart', 'saveonfoods', 'freshco', 'foodbasics', 'shoppersdrugmart', 'costco'].forEach(key => {
    stores[key] = document.getElementById('store_' + key).checked;
  });

  const settings = {
    stores,
    threshold: parseInt(document.getElementById('threshold').value, 10) || 0,
    unit: document.getElementById('unit').value,
    autosave: document.getElementById('autosave').checked
  };

  chrome.storage.local.set({ settings }, () => {
    const msg = document.getElementById('saved-msg');
    msg.style.display = 'block';
    setTimeout(() => { msg.style.display = 'none'; }, 2000);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  document.getElementById('save-btn').addEventListener('click', saveSettings);
});