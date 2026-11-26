// Vydá nejstarší schválený příspěvek z queue/<slozka>/ (01.jpg ..., popisek.txt, schvaleno.txt) na Instagram.
// Bez schvaleno.txt se nevydá nic. DRY_RUN=1 nic neodešle. Token je jen v GitHub Secrets (IG_TOKEN).
import fs from 'node:fs';
const { IG_TOKEN, RAW_BASE, DRY_RUN } = process.env, API = 'https://graph.instagram.com/v23.0';
const wait = ms => new Promise(r => setTimeout(r, ms));
const call = async (path, params = {}, method = 'GET') => {
  const q = new URLSearchParams({ ...params, access_token: IG_TOKEN });
  const r = await fetch(`${API}/${path}${method === 'GET' ? '?' + q : ''}`, method === 'GET' ? {} : { method, body: q });
  const j = await r.json();
  if (!r.ok || j.error) throw Error(`${path}: ${j.error?.message || r.status}`);
  return j;
};
const ready = async id => {
  for (let i = 0; i < 20; i++) {
    const { status_code: s } = await call(id, { fields: 'status_code' });
    if (s === 'FINISHED') return;
    if (s === 'ERROR' || s === 'EXPIRED') throw Error(`kontejner ${id}: ${s}`);
    await wait(15000);
  }
  throw Error(`kontejner ${id}: nestihl se připravit`);
};

const today = new Date().toISOString().slice(0, 10);
const dir = fs.existsSync('queue') ? fs.readdirSync('queue').sort().find(d => {
  const p = `queue/${d}`;
  return fs.existsSync(`${p}/schvaleno.txt`) && !fs.existsSync(`${p}/vydavam.txt`) && d.slice(0, 10) === today;
}) : null;
if (!dir) { console.log('Nic schváleného k vydání.'); process.exit(0); }

const p = `queue/${dir}`, cap = fs.readFileSync(`${p}/popisek.txt`, 'utf8').trim();
const imgs = fs.readdirSync(p).filter(f => f.endsWith('.jpg')).sort();
if (!imgs.length || imgs.length > 20) throw Error(`${dir}: ${imgs.length} obrázků, povoleno 1 až 20`);
if (cap.length > 2200) throw Error(`${dir}: popisek má ${cap.length} znaků, limit je 2200`);
const urls = imgs.map(f => `${RAW_BASE}/${p}/${encodeURIComponent(f)}`);
if (DRY_RUN) { console.log('ZKOUŠKA', dir, urls, '\n' + cap); process.exit(0); }

// Značka předem: kdyby běh spadl uprostřed, příspěvek se nevydá dvakrát.
fs.writeFileSync(`${p}/vydavam.txt`, new Date().toISOString());
const me = (await call('me', { fields: 'user_id,username' }));
let creation;
if (urls.length === 1) creation = (await call(`${me.user_id}/media`, { image_url: urls[0], caption: cap }, 'POST')).id;
else {
  const kids = [];
  for (const u of urls) { const { id } = await call(`${me.user_id}/media`, { image_url: u, is_carousel_item: 'true' }, 'POST'); await ready(id); kids.push(id); }
  creation = (await call(`${me.user_id}/media`, { media_type: 'CAROUSEL', children: kids.join(','), caption: cap }, 'POST')).id;
}
await ready(creation);
const { id } = await call(`${me.user_id}/media_publish`, { creation_id: creation }, 'POST');
fs.mkdirSync('vydano', { recursive: true });
fs.renameSync(p, `vydano/${dir}`);
fs.writeFileSync(`vydano/${dir}/vydano.txt`, `${new Date().toISOString()} ${id}`);
console.log('VYDÁNO', dir, id);
