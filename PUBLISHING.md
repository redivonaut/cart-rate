# Publishing Cart Rate to extension stores

Everything needed to submit is prepared in this repo. You only have to do the
parts that require **your** accounts.

## Do I have to pay?

| Store | Developer fee |
|---|---|
| **Chrome Web Store** | **$5 USD, one-time per developer account** (not per extension, no renewal). Paid at <https://chromewebstore.google.com/devconsole> the first time you register. The email you register with **cannot be changed later** — use an address you check regularly. |
| Microsoft Edge Add-ons | Free — Microsoft Partner Center account (any Microsoft account), no registration fee. |
| Firefox AMO | Free — Mozilla account, no fee. |
| Brave Web Store | Submits the same Chromium package; no developer fee advertised — verify in the portal at submission time. Treat as optional after Chrome/Edge. |

So: **Edge and Firefox can go live today for $0.** Chrome costs $5 once.
Until a store listing exists, users must use "Load unpacked" (see README).

## What is prepared

| File | What it is |
|---|---|
| `dist/cart-rate-v1.2.0-chrome.zip` | Upload this to Chrome Web Store / Edge / Brave. `manifest.json` is at the zip root, only runtime files included. Rebuild anytime with `python tools/package.py`. |
| `dist/cart-rate-v1.2.0-firefox.zip` | Same extension for Firefox AMO (MV3 `background.scripts` variant; Chrome needs `service_worker`). |
| `store-assets/screenshot-1-product-page.png` | 1280×800 placeholder: product page with unit-price + compare badges. |
| `store-assets/screenshot-2-popup-history.png` | 1280×800 placeholder: popup with expanded price history + trend chart. |
| `store-assets/screenshot-3-settings.png` | 1280×800 placeholder: settings page. |
| `store-assets/promo-tile-440x280.png` | Small promo tile (optional). |
| `store-assets/icon-300x300.png` | 300×300 logo (Edge recommends 300×300; the bundled 128px icon also works). |
| `docs/privacy/index.html` | Privacy policy page (source is `PRIVACY.md`). Live URL once GitHub Pages is enabled — see step 2 below. |
| `tools/package.py` | Rebuilds both zips (`python tools/package.py`) and validates the manifest. |
| `tools/make_store_assets.py` | Regenerates the placeholder assets (`python tools/make_store_assets.py`, needs Edge/Chrome + Pillow). |

> The screenshots are **illustrative placeholders** generated from mock pages
> (`tools/store-assets-src/`) with the real badge colours and popup/settings
> layout. If you can, replace them with real captures before submitting:
> load the unpacked extension, open a Loblaw or Walmart product page at
> 1280×800, and screenshot the badges and popup. Stores prefer real UI.

## Order of operations (do these in order)

1. **Merge this branch** (`publish/store-prep` PR) into `master`.
2. **Enable GitHub Pages** so the privacy URL is live:
   repo *Settings → Pages → Build and deployment → Deploy from a branch →
   `master` / `/docs` → Save*. Wait a few minutes, then verify
   <https://redivonaut.github.io/cart-rate/privacy/> loads with HTTP 200.
   (Stores reject submissions whose privacy URL 404s — do not submit before this.)
3. **Smoke-test the exact zip you will upload**: unzip
   `dist/cart-rate-v1.2.0-chrome.zip` to a temp folder, `chrome://extensions`
   → Developer mode → Load unpacked → that folder. Open a supported grocery
   product page and confirm the blue badge appears, then open the popup.
4. **Optional:** replace placeholder screenshots with real captures (above).
5. **Submit** to each store below, copying from the blocks in this file.
6. After approval, update the README install section with the store links
   and comment on issue #6.

For every *update* after the first submission: bump `"version"` in
`manifest.json`, rerun `python tools/package.py`, upload the new zip. The
version must always increase.

---

## Chrome Web Store (issue #6)

1. Go to <https://chromewebstore.google.com/devconsole>, sign in with the
   Google account you want forever, agree to the developer agreement, and
   pay the **$5 one-time fee**.
2. **New item** → upload `dist/cart-rate-v1.2.0-chrome.zip`.
3. Fill in the listing using the copy-paste blocks below. Category:
   **Shopping**. Language: English. Visibility: Public.
4. Privacy tab: paste the permission justifications, remote code **No**,
   privacy policy URL `https://redivonaut.github.io/cart-rate/privacy/`,
   and tick the limited-use certifications (true for Cart Rate: data is
   never sold, shared, or used for advertising/creditworthiness — it never
   leaves the device at all).
5. Submit for review. Review typically takes a few days; the reviewer email
   is the account email from step 1.

### Summary (paste into "Summary", 132 chars max)

```
Unit prices and cross-store price history for Canadian grocery product pages
```

### Detailed description (paste into "Description")

```
Cart Rate shows the real unit price on Canadian grocery product pages, remembers the prices you see, and tells you when another store is cheaper for the same product.

FEATURES
• Unit price badge — a $X.XX/100g badge next to the shelf price (skipped when the retailer already shows a unit price), displayed in $/100g, $/kg, or $/each per your setting
• Automatic price tracking — visiting a product page records a price snapshot, building a history with no action needed (can be turned off in Settings)
• Cross-store comparison — a red badge shows what the same product costs at other stores you have visited, and whether it is cheaper or pricier
• Price history and trend chart — click a saved product in the popup to see every recorded price, the cheapest store, and a trend chart over time
• Price drop notifications — a browser notification when a product hits a new low unit price
• Settings — choose which stores to compare, the minimum difference worth flagging, the display unit, and whether to record prices automatically
• Export / import — back up or restore your price history as JSON
• Dark mode — the popup and settings follow your system theme

Prices are always stored per 100 g; the unit setting only changes what is displayed, so switching units never reinterprets old data.

SUPPORTED STORES
Atlantic Superstore, Real Canadian Superstore, No Frills, Loblaws, Sobeys, Walmart.ca, Save-On-Foods, FreshCo, Food Basics, Shoppers Drug Mart, and Costco. The Loblaw and Walmart extraction is verified against live pages; the remaining stores use best-effort DOM and schema.org structured-data extraction.

PRIVACY
Everything lives in chrome.storage.local on your machine. No network requests, no analytics, no account. Your price history is never transmitted anywhere; export/import is a local JSON file you control.

Cart Rate is open source under the MIT license: https://github.com/redivonaut/cart-rate
```

### Single purpose (paste into "Single purpose")

```
Cart Rate shows unit prices on Canadian grocery product pages, records prices locally in the browser, and compares them across stores so shoppers can spot cheaper options and price drops.
```

### Permission justifications (paste per permission)

```
storage: Saves the user's price history, settings, and confirmed product matches locally in chrome.storage.local. Nothing is transmitted off the device.

notifications: Shows a local browser notification when a saved product reaches a new lowest unit price at a store the user visited.

scripting: Used only when the user clicks "Save current product" in the popup, to run a self-contained extraction function (extractProductData in popup.js) on the active tab that reads the visible price, size, and product name. No remote code is downloaded or executed; all code ships in the extension package.

activeTab: Grants temporary access to the active tab so the "Save current product" action above can read the product data from the page the user is currently viewing. Access is only requested in response to that user action.

host_permissions (11 Canadian grocer domains): The content script must run on grocery product pages to display unit-price badges and cross-store comparisons, and to record price snapshots when automatic recording is on. The extension runs nowhere else.
```

### Remote code

Select **No** — all JavaScript ships inside the extension package; there are
no network requests, no `eval`, and no remotely hosted code.

### Homepage / support URLs

- Homepage: `https://github.com/redivonaut/cart-rate`
- Support: `https://github.com/redivonaut/cart-rate/issues`

### Notes for the reviewer (paste into "Testing instructions" / notes)

```
Cart Rate works on Canadian grocery product pages. To test:
1. Install the extension and open the popup on any tab (shows "No products saved yet" until a product is saved).
2. Visit a product page at one of: loblaws.ca, realcanadiansuperstore.ca, nofrills.ca, atlanticsuperstore.ca, walmart.ca, sobeys.ca, saveonfoods.ca, freshco.ca, foodbasics.ca, shoppersdrugmart.ca, costco.ca (search for a packaged food with a weight, e.g. "pasta 900 g").
3. A blue badge (e.g. $0.39/100g) appears next to the price, and the visit is recorded automatically (Settings can disable this). If no badge appears, the product size could not be extracted from that page — try a different product.
4. Click the Cart Rate toolbar icon: the saved product is listed. Click its name to see the full price history and trend chart. "Save current product" in the popup manually saves the current tab.
5. Settings (gear in the popup footer) toggles stores, threshold, display unit, and automatic recording.
In Brave, also turn Shields off for the grocery site and reload (site fingerprinting protection can block content scripts). No account or login is needed anywhere; all data is stored locally (chrome.storage.local) and no network requests are made.
```

## Microsoft Edge Add-ons (free)

1. <https://partner.microsoft.com/dashboard/microsoftedge> → create a
   developer account (free) → **Create new extension** → upload the
   **Chrome zip**.
2. Properties: category **Shopping**, website
   `https://github.com/redivonaut/cart-rate`, support
   `https://github.com/redivonaut/cart-rate/issues`.
3. Privacy: reuse the single-purpose text and permission justifications
   above; remote code **No**; privacy policy URL as above.
4. Store listing (en-US): name `Cart Rate`, description = the detailed
   description above (Edge requires 250–10,000 chars), logo
   `store-assets/icon-300x300.png`, promo tile
   `store-assets/promo-tile-440x280.png` (optional), screenshots from
   `store-assets/` (1280×800).
5. Certification notes: reuse the reviewer notes above. Publish.

## Firefox AMO (free)

1. <https://addons.mozilla.org> → sign in with a Mozilla account →
   **Submit a New Add-on** → upload
   `dist/cart-rate-v1.2.0-firefox.zip` (not the Chrome zip — Firefox MV3
   needs `background.scripts`).
2. Listing: name `Cart Rate`, summary + description from the blocks above,
   privacy policy URL as above, support/homepage = GitHub repo / issues.
   Note: the Gecko add-on ID in the manifest
   (`cart-rate@redivonaut.github.io`) is permanent once published — keep it.
3. AMO may ask for source: the source is this GitHub repo at the released
   tag; there is no build step beyond `python tools/package.py`
   (documented in the repo root `tools/package.py` docstring if asked).
4. Submit for review.

## Brave Web Store (optional, after Chrome)

Submit the same Chrome zip through Brave's webstore portal and reuse the
Chrome listing copy. Brave-specific review quirk: Brave Shields can block
content scripts on grocery sites — the reviewer notes above already cover
turning Shields off.
