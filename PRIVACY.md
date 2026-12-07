# Privacy Policy — Cart Rate

**Effective date:** December 7, 2026

Cart Rate is a browser extension that shows unit prices (such as $/100g) on
Canadian grocery product pages, records prices you view locally, and compares
them across stores.

## What stays on your device

Cart Rate stores the following information **only in `chrome.storage.local`
on your own browser**:

- Product details read from grocery product pages you visit: product name,
  store, shelf price, package weight, calculated unit price, page URL, and
  the date/time the price was seen.
- Price-history snapshots for saved products (up to 200 products, up to 60
  snapshots per product).
- Your settings: which stores to compare, the comparison threshold, the
  display unit, and whether automatic recording is on.
- Product-name pairs you confirm as matches across stores.
- Temporary links used to open a product page when you click a price-drop
  notification.

Automatic recording happens only on supported grocery product pages and only
when the "Record prices automatically" setting is on. You can turn it off and
use the popup's **Save current product** button instead, delete any saved
product from the popup, or uninstall the extension to remove all stored data.

## What Cart Rate does not do

- It makes **no network requests** and sends no data to the developer or to
  any third party.
- It has **no accounts, analytics, advertising, or tracking**.
- It collects **no personal identifiers** (no name, email address, payment
  information, or credentials).
- It runs no remotely hosted code. All code ships inside the extension.

## Permissions

- **Storage** — saves the local data described above.
- **Notifications** — shows a local notification when a saved product reaches
  a new low unit price.
- **`scripting` / `activeTab`** — used only when you click **Save current
  product** in the popup, to read the price and size from the active tab.
- **Host permissions (11 Canadian grocer sites)** — lets the extension show
  unit-price badges and comparisons on those product pages, and nowhere else.

## Export and import

**Export** downloads your locally saved price history as a JSON file that you
control. **Import** reads a JSON file you select on your device. Neither
operation transmits data anywhere.

## Contact

Questions about this policy or the extension: open an issue at
<https://github.com/redivonaut/cart-rate/issues>.

Changes to this policy will be posted at this URL before they take effect.
