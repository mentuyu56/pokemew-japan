// Daily price snapshot: reads the public Google Sheet and exchange rates,
// writes data/prices.json for the catalog page. Run by .github/workflows/update-prices.yml.
// Usage: node scripts/update-prices.mjs   (Node 18+, no dependencies)
import { readFile, writeFile } from 'node:fs/promises';

const OUT = new URL('../data/prices.json', import.meta.url);
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const SHEET_ID = (html.match(/SHEET_ID:\s*'([^']+)'/) || [])[1];
if (!SHEET_ID) throw new Error('SHEET_ID not found in index.html');

// Only these columns are published (anything else in the sheet stays private).
const KEEP = ['sku', 'name_en', 'name_jp', 'set_code', 'brand', 'price_jpy', 'release_date', 'image_url', 'price_date', 'stock', 'type'];

const pad = n => String(n).padStart(2, '0');
function cellVal(c) {
  if (!c || c.v == null) return '';
  const v = c.v;
  if (typeof v === 'string') {
    const m = v.match(/^Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+))?/);
    if (m) {
      const d = m[1] + '-' + pad(+m[2] + 1) + '-' + pad(m[3]);
      return m[4] != null ? d + ' ' + pad(m[4]) + ':' + pad(m[5]) : d;
    }
    return v.trim();
  }
  return v;
}

async function getText(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.text();
    } catch (e) {
      if (i >= tries) throw new Error(url + ': ' + e.message);
      await new Promise(res => setTimeout(res, 3000 * i));
    }
  }
}

const raw = await getText('https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/gviz/tq?headers=1&tqx=out:json');
const resp = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
if (resp.status === 'error') throw new Error('sheet error: ' + JSON.stringify(resp.errors));
const cols = resp.table.cols.map(c => (c.label || '').trim().toLowerCase());
const products = resp.table.rows.map(r => {
  const o = {};
  cols.forEach((k, i) => { if (KEEP.includes(k)) o[k] = cellVal(r.c[i]); });
  return o;
}).filter(o => (o.name_en || o.name_jp) && Number(o.price_jpy) > 0);
if (products.length < 10) throw new Error('only ' + products.length + ' products in the sheet — not overwriting');

let rates = null;
try {
  const j = JSON.parse(await getText('https://open.er-api.com/v6/latest/JPY'));
  if (j.rates && j.rates.USD && j.rates.EUR) {
    rates = { USD: +(1 / j.rates.USD).toFixed(3), EUR: +(1 / j.rates.EUR).toFixed(3),
      date: new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10) };
  }
} catch (e) { console.warn('rates skipped:', e.message); }
if (!rates) {
  try { rates = JSON.parse(await readFile(OUT, 'utf8')).rates || null; } catch {}
}

// Never replace newer prices with an older sheet (e.g. if the price list was not re-run).
const newest = list => list.map(p => String(p.price_date || '')).sort().pop() || '';
try {
  const prev = JSON.parse(await readFile(OUT, 'utf8'));
  if (newest(products) < newest(prev.products || [])) {
    console.log('sheet prices (' + newest(products) + ') are older than data/prices.json (' + newest(prev.products) + ') — kept');
    process.exit(0);
  }
} catch {}

const out = { fetched: new Date().toISOString(), rates, products };
// one product per line keeps daily git diffs readable
const body = '{\n"fetched": ' + JSON.stringify(out.fetched) + ',\n"rates": ' + JSON.stringify(rates) +
  ',\n"products": [\n' + products.map(p => JSON.stringify(p)).join(',\n') + '\n]\n}\n';
JSON.parse(body);
await writeFile(OUT, body);
console.log('wrote', products.length, 'products; rates', JSON.stringify(rates));
