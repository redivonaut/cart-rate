# Cart Rate

Browser extension that shows unit prices ($/100g) on Canadian grocery product pages and compares prices across stores.

## What it does

- Injects a **unit price badge** ($/100g) next to the price on grocery product pages
- Lets you **save products** via the extension popup
- Shows a **compare badge** when the same product was saved at another store (e.g., "Atlantic Superstore $1.40/100g (−17% lower)")
- Tracks price history per store so you can see where each product is cheapest

## Supported stores

- Atlantic Superstore
- Real Canadian Superstore
- No Frills
- Loblaws
- Sobeys
- Walmart.ca

## Install (developer mode)

1. Clone or download this repo
2. Open `brave://extensions/` (Brave) or `chrome://extensions/` (Chrome)
3. Enable **Developer mode** (toggle top right)
4. Click **Load unpacked** → select this folder
5. Make sure **Cart Rate** is turned on
6. On a grocery product page, click the lion/shield icon → turn **Shields off** for that site → reload
7. Look for the blue `$X.XX / 100g` badge near the price

## Usage

- **Save current product** — click in the popup while on a product page to record its price and unit price
- **Compare badge** — appears automatically when you visit the same product at a different store
- **Saved list** — the popup shows all saved products with store, price, unit price, and date; click Delete to remove one

## Roadmap

See [Roadmap](https://github.com/redivonaut/cart-rate/issues/1) for planned features.

## License

MIT