# pokemew Japan — catalog

Public price list for buyers, hosted with GitHub Pages (Settings → Pages → Deploy from branch `main`, folder `/`).

Live site: https://mentuyu56.github.io/pokemew-japan/

## Prices (updated once a day)

The page reads `data/prices.json`, which is served from this site, so it also works where Google is blocked.
The GitHub Action `.github/workflows/update-prices.yml` refreshes that file every day at 08:43 Japan time:
it reads the public Google Sheet (`CONFIG.SHEET_ID` in `index.html`) and the USD/EUR exchange rates,
commits the file if anything changed, and asks GitHub Pages to rebuild.

- Update now: GitHub → Actions → "Update prices" → Run workflow.
- Locally: `node scripts/update-prices.mjs`
- If `data/prices.json` is missing, the page falls back to reading the sheet live.
- Only these sheet columns are published: `sku, name_en, name_jp, set_code, brand, price_jpy, release_date,
  image_url, price_date, stock, type`.
- Optional `stock` column: `Sold out` (button disabled), `Few left` (badge); blank = normal.
- If the newest `price_date` is more than 48 hours old, prices are hidden and buyers see "Price on request".

## Images and weights

`data/images.json` and `data/weights.json` are keyed by SKU (the English name is used for rows without a SKU),
so renaming a product in the sheet does not lose its picture or weight. Images are 400 px WebP.
