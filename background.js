// Background service worker for Cart Rate
// Handles price drop notifications

chrome.notifications.onClicked.addListener((notificationId) => {
  // Open a new tab when notification is clicked
  chrome.tabs.create({ url: 'https://github.com/redivonaut/cart-rate' });
});

// Listen for price drop alerts from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'PRICE_DROP_ALERT') {
    chrome.notifications.create(message.notificationId, {
      type: 'basic',
      iconUrl: '',
      title: '💰 Price Drop Alert!',
      message: message.title,
      priority: 2
    });
  }
  sendResponse({ ok: true });
});
