// Vydá nejstarší schválený příspěvek z queue/<slozka>/ (01.jpg ..., popisek.txt, schvaleno.txt) na Instagram.
// Bez schvaleno.txt se nevydá nic. DRY_RUN=1 nic neodešle. Token je jen v GitHub Secrets (IG_TOKEN).
import fs from 'node:fs';
const { IG_USER_ID, RAW_BASE, DRY_RUN } = process.env;
const IG_TOKEN = String(process.env.IG_TOKEN || '').replace(/^\s*(bearer\s+)?["']?|["']?\s*$/gi, '').replace(/\s+/g, '');
if (DRY_RUN) console.log('Token: delka', IG_TOKEN.length, 'zacina', IG_TOKEN.slice(0, 3) || '(prazdny)');
// Token z Facebook prihlaseni (EAA...) jde pres graph.facebook.com, token z Instagram prihlaseni (IGAA...) pres graph.instagram.com.
const FB = String(IG_TOKEN || '').startsWith('EAA'), API = FB ? 'https://graph.facebook.com/v23.0' : 'https://graph.instagram.com/v23.0';
const ZAPI_IG = '17841403648545607'; // @zapidesign.cz, ID z Meta for Developers
async function igUser() {
  const id = IG_USER_ID || ZAPI_IG;
  try { const u = await call(id, { fields: 'id,username' }); console.log('Ucet:', u.username, u.id); return u.id; }
  catch (e) { console.log('Primy pristup k uctu', id, 'nejde:', e.message); }
  if (!FB) return (await call('me', { fields: 'user_id' })).user_id;
  const tryGet = async (path, fields, pick) => { try { const r = await call(path, { fields }); const a = pick(r).filter(Boolean); if (DRY_RUN) console.log('Hledani', path, '->', a.map(x => x.username || x.id).join(', ') || 'nic'); return a; } catch (e) { if (DRY_RUN) console.log('Hledani', path, '-> chyba:', e.message); return []; } };
  const all = [
    ...await tryGet('me/accounts', 'instagram_business_account{id,username}', r => (r.data || []).map(p => p.instagram_business_account)),
    ...await tryGet('me/instagram_accounts', 'id,username', r => r.data || []),
    ...await tryGet('me/businesses', 'owned_instagram_accounts{id,username},instagram_business_accounts{id,username}', r => (r.data || []).flatMap(b => [...(b.owned_instagram_accounts?.data || []), ...(b.instagram_business_accounts?.data || [])])),
  ];
  const z = all.find(x => x.username === 'zapidesign.cz') || all[0];
  if (!z) throw Error('Token nevidi zadny instagramovy ucet. Pridej IG_USER_ID do Secrets.');
  console.log('Ucet:', z.username || '', z.id); return z.id;
}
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

// Datum a cas v Praze. Prispevek vyjde v den sveho data od casu v cas.txt (vychozi 17:45) do pulnoci.
// Pozdeji uz se nevyda sam: propadly prispevek musi Jiri preplanovat. FORCE=1 (push vydat-ted.txt) vydava hned.
const praha = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
const today = praha.slice(0, 10), now = praha.slice(11, 16);
console.log('Praha:', today, now);
const dir = fs.existsSync('queue') ? fs.readdirSync('queue').sort().find(d => {
  const p = `queue/${d}`;
  if (!fs.existsSync(`${p}/schvaleno.txt`) || fs.existsSync(`${p}/vydavam.txt`) || d.slice(0, 10) !== today) return false;
  const cas = fs.existsSync(`${p}/cas.txt`) ? fs.readFileSync(`${p}/cas.txt`, 'utf8').trim() : '17:45';
  return process.env.FORCE || now >= cas;
}) : null;
if (!dir) { if (DRY_RUN && IG_TOKEN) console.log('ZKOUŠKA tokenu, ucet', await igUser()); console.log('Nic k vydání teď.'); process.exit(0); }

const p = `queue/${dir}`, cap = fs.readFileSync(`${p}/popisek.txt`, 'utf8').trim();
const imgs = fs.readdirSync(p).filter(f => f.endsWith('.jpg')).sort();
if (!imgs.length || imgs.length > 20) throw Error(`${dir}: ${imgs.length} obrázků, povoleno 1 až 20`);
if (cap.length > 2200) throw Error(`${dir}: popisek má ${cap.length} znaků, limit je 2200`);
const urls = imgs.map(f => `${RAW_BASE}/${p}/${encodeURIComponent(f)}`);
if (DRY_RUN) { console.log('ALT', fs.existsSync(`${p}/alt.txt`) ? fs.readFileSync(`${p}/alt.txt`, 'utf8') : '(zadny)'); console.log('ZKOUŠKA', dir, 'ucet', await igUser(), urls, '\n' + cap); process.exit(0); }

const me = { user_id: await igUser() };
// Pojistka proti dvojimu vydani: stejny popisek uz na profilu je -> jen presunout do vydano.
const recent = (await call(`${me.user_id}/media`, { fields: 'id,caption', limit: '10' })).data || [];
const dup = recent.find(m => (m.caption || '').trim() === cap);
if (dup) { fs.mkdirSync('vydano', { recursive: true }); fs.renameSync(p, `vydano/${dir}`); fs.writeFileSync(`vydano/${dir}/vydano.txt`, `${new Date().toISOString()} ${dup.id} (uz byl na profilu)`); console.log('UZ VYDÁNO DRIV', dir, dup.id); process.exit(0); }
// Značka předem: kdyby běh spadl uprostřed, příspěvek se nevydá dvakrát.
fs.writeFileSync(`${p}/vydavam.txt`, new Date().toISOString());
// Alt text (alt.txt, radek na obrazek) pomaha Instagramu zaradit obsah a dohledat ho ve vyhledavani.
const alts = fs.existsSync(`${p}/alt.txt`) ? fs.readFileSync(`${p}/alt.txt`, 'utf8').split(/\r?\n/).map(s => s.trim()) : [];
let altOk = true;
const media = async (params, i) => {
  if (altOk && alts[i]) {
    try { return await call(`${me.user_id}/media`, { ...params, alt_text: alts[i] }, 'POST'); }
    catch (e) { if (!/alt/i.test(e.message)) throw e; altOk = false; console.log('POZOR: Instagram alt text odmitl, vydavam bez nej:', e.message); }
  }
  return call(`${me.user_id}/media`, params, 'POST');
};
let creation;
if (urls.length === 1) creation = (await media({ image_url: urls[0], caption: cap }, 0)).id;
else {
  const kids = [];
  for (const [i, u] of urls.entries()) { const { id } = await media({ image_url: u, is_carousel_item: 'true' }, i); await ready(id); kids.push(id); }
  creation = (await call(`${me.user_id}/media`, { media_type: 'CAROUSEL', children: kids.join(','), caption: cap }, 'POST')).id;
}
await ready(creation);
const { id } = await call(`${me.user_id}/media_publish`, { creation_id: creation }, 'POST');
fs.mkdirSync('vydano', { recursive: true });
fs.renameSync(p, `vydano/${dir}`);
fs.writeFileSync(`vydano/${dir}/vydano.txt`, `${new Date().toISOString()} ${id}`);
console.log('VYDÁNO', dir, id);
