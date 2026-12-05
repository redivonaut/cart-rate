// Cart Rate background service worker — price drop notifications.

var ALERT_PREFIX = 'price-drop-';
var MAX_TARGETS = 50;

function rememberTarget(notificationId, url, done) {
  chrome.storage.local.get('alertTargets', function (result) {
    var targets = result.alertTargets || {};
    targets[notificationId] = url || '';
    var keys = Object.keys(targets);
    if (keys.length > MAX_TARGETS) {
      keys.slice(0, keys.length - MAX_TARGETS).forEach(function (key) {
        delete targets[key];
      });
    }
    chrome.storage.local.set({ alertTargets: targets }, done);
  });
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || message.type !== 'PRICE_DROP_ALERT') {
    sendResponse({ ok: false });
    return;
  }

  var notificationId = ALERT_PREFIX + Date.now() + '-' + Math.floor(Math.random() * 1000);

  rememberTarget(notificationId, message.url, function () {
    chrome.notifications.create(notificationId, {
      type: 'basic',
      // Required: must resolve to a resource inside the extension.
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: message.title || 'Cart Rate price drop',
      message: message.message || '',
      priority: 2
    }, function () {
      // Surface failures in the service worker console instead of throwing.
      if (chrome.runtime.lastError) {
        console.warn('Cart Rate: notification failed:', chrome.runtime.lastError.message);
      }
    });
  });

  sendResponse({ ok: true });
});

chrome.notifications.onClicked.addListener(function (notificationId) {
  chrome.notifications.clear(notificationId);
  chrome.storage.local.get('alertTargets', function (result) {
    var url = (result.alertTargets || {})[notificationId];
    if (url && /^https?:\/\//i.test(url)) {
      chrome.tabs.create({ url: url });
    }
  });
});

chrome.runtime.onInstalled.addListener(function () {
  // Nothing to migrate yet; keeps the worker warm on install/update.
  chrome.storage.local.get('alertTargets', function (result) {
    if (!result.alertTargets) chrome.storage.local.set({ alertTargets: {} });
  });
});
