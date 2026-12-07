# Cart Rate

Browser extension that shows unit prices on Canadian grocery product pages, remembers
the prices you see, and tells you when another store is cheaper.

## What it does

- **Unit price badge** — adds a `$X.XX/100g` badge next to the price (skipped when the
  retailer already shows a unit price itself)
- **Automatic price tracking** — visiting a product page records a price snapshot, so you
  build a history without doing anything
- **Cross-store comparison** — a red badge shows what the same product costs at the other
  stores you have visited, and whether that is cheaper or pricier
- **Price history and trend chart** — click a product in the popup to see every recorded
  price, the cheapest store, and an SVG trend chart over time
- **Price drop notifications** — a browser notification when a product hits a new low
- **Settings** — choose which stores to compare, the minimum difference worth flagging,
  the display unit ($/100g, $/kg, $/each) and whether to record prices automatically
- **Export / import** — back up or restore your price history as JSON
- **Dark mode** — popup and settings follow the system theme

Prices are always stored **per 100 g**; the unit setting only changes what is displayed,
so switching units never reinterprets old data.

## Supported stores

| Store | Extraction |
|-------|------------|
| Atlantic Superstore | Loblaw DOM selectors |
| Real Canadian Superstore | Loblaw DOM selectors |
| No Frills | Loblaw DOM selectors |
| Loblaws | Loblaw DOM selectors |
| Sobeys | DOM selectors + JSON-LD |
| Walmart.ca | `.price-characteristic` / `.price-mantissa` + JSON-LD |
| Save-On-Foods | best effort (JSON-LD / schema.org) |
| FreshCo | best effort (JSON-LD / schema.org) |
| Food Basics | best effort (JSON-LD / schema.org) |
| Shoppers Drug Mart | best effort (JSON-LD / schema.org) |
| Costco | best effort (JSON-LD / schema.org) |

All stores fall back to schema.org `Product` JSON-LD, so sites that publish structured
data work even when their DOM classes change. The Loblaw and Walmart selectors are the
only ones verified against real markup so far — the rest are best effort.

## Install (developer mode)

1. Clone or download this repo
2. Open `brave://extensions/` (Brave) or `chrome://extensions/` (Chrome)
3. Enable **Developer mode** (toggle top right)
4. Click **Load unpacked** → select this folder
5. Make sure **Cart Rate** is turned on
6. On a grocery product page, click the lion/shield icon → turn **Shields off** for that
   site → reload

## Usage

- **Product page** — the blue unit-price badge appears next to the price. The red compare
  badge appears when a saved price from another store differs by more than your threshold.
- **Popup** — lists saved products with store, shelf price, unit price and date. Click a
  product name to expand its full price history and trend chart.
- **Confirm match** — when two stores name the same product differently, click *Confirm
  match* on a history row; the pairing is remembered and used for future comparisons.
- **Delete** — removes a saved product together with its history.

## Development

```bash
node tests/matching.test.js     # unit tests for matching + unit-price math
node --check content.js         # syntax check any script
python3 tools/make_icons.py     # regenerate icons/*.png
python3 tools/package.py        # build store zips in dist/ (chrome + firefox)
python3 tools/make_store_assets.py  # regenerate placeholder store screenshots
```

Project layout:

```
common.js     shared matching, unit math, defaults (content script + popup + settings)
content.js    page badges, price recording, comparisons
popup.js      saved products, history view, export/import
settings.js   options page
background.js service worker: price drop notifications
```

## Privacy

Everything lives in `chrome.storage.local` on your machine. No network requests, no
analytics, no account. Export/import is a local JSON file you control.

## Roadmap

See [issue #1](https://github.com/redivonaut/cart-rate/issues/1).

## Publishing

See [PUBLISHING.md](PUBLISHING.md) for store fees, the prepared store packages
(`dist/*.zip`), listing copy, and submission checklists for the Chrome Web
Store, Edge Add-ons, and Firefox AMO. Privacy policy:
[PRIVACY.md](PRIVACY.md).

## License

MIT — see [LICENSE](LICENSE).
