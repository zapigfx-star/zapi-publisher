// Trial reel z novinky: den po vydání karuselu udělá ze slidů video 9:16 a vydá ho jako trial reel.
// Trial reel vidí nejdřív jen lidé, kteří @zapidesign.cz nesledují. Když funguje, Instagram ho sám přesune na profil
// (graduation_strategy SS_PERFORMANCE). Max 1 reel denně, jen novinky vydané před 1–3 dny, od 12:00 pražského času.
// DRY_RUN=1 jen vyrenderuje reel.mp4 a nic nevydá. REEL_DIR=vydano/<slozka> vynutí konkrétní příspěvek (jen pro zkoušku).
// Výsledek: vydano/<slozka>/reel.txt (čas a ID), při chybě reel-chyba.txt a už se nezkouší znovu.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const { DRY_RUN, REEL_DIR } = process.env;
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const IG_TOKEN = String(process.env.IG_TOKEN || '').replace(/^\s*(bearer\s+)?["']?|["']?\s*$/gi, '').replace(/\s+/g, '');
const FB = IG_TOKEN.startsWith('EAA'), VER = 'v23.0';
const API = FB ? `https://graph.facebook.com/${VER}` : `https://graph.instagram.com/${VER}`;
const IG = process.env.IG_USER_ID || '17841403648545607'; // @zapidesign.cz
const NOVINKA = /_p-(\d{4}-\d{2}-\d{2}-|novinky)/; // novinky z plánu: p-<datum>-<téma> a p-novinky (ne p-s-* ani p-x-*)

const fmt = d => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
const praha = fmt(new Date()), today = praha.slice(0, 10), now = praha.slice(11, 16);
const dayDiff = iso => Math.round((Date.parse(today) - Date.parse(fmt(new Date(iso)).slice(0, 10))) / 864e5);

function pick() {
  if (REEL_DIR) return REEL_DIR;
  if (now < '12:00') return null;
  const all = fs.existsSync('vydano') ? fs.readdirSync('vydano').map(d => `vydano/${d}`) : [];
  if (all.some(p => fs.existsSync(`${p}/reel.txt`) && fmt(new Date(fs.readFileSync(`${p}/reel.txt`, 'utf8').split(' ')[0])).slice(0, 10) === today)) { console.log('Dnes uz trial reel vysel.'); return null; }
  const c = all.filter(p => NOVINKA.test(p) && fs.existsSync(`${p}/vydano.txt`) && !fs.existsSync(`${p}/reel.txt`) && !fs.existsSync(`${p}/reel-chyba.txt`))
    .map(p => ({ p, t: fs.readFileSync(`${p}/vydano.txt`, 'utf8').split(' ')[0] }))
    .filter(x => { const k = dayDiff(x.t); return k >= 1 && k <= 3; })
    .sort((a, b) => b.t.localeCompare(a.t)); // nejčerstvější novinka první
  return c[0]?.p || null;
}

// Video: slide 4:5 uprostřed, pod ním rozmazaná a ztmavená kopie přes celé 9:16, přechod jako swipe karuselu.
function render(p, out) {
  const imgs = fs.readdirSync(p).filter(f => f.endsWith('.jpg')).sort();
  if (!imgs.length) throw Error(`${p}: zadne obrazky`);
  const D = 2.6, X = 0.4, FIRST = 3.2; // první slide (hook) déle
  const dur = imgs.map((_, i) => (i === 0 ? FIRST : D));
  const args = ['-y', '-loglevel', 'error'];
  imgs.forEach((f, i) => args.push('-loop', '1', '-framerate', '30', '-t', String(dur[i]), '-i', `${p}/${f}`));
  const total = dur.reduce((a, b) => a + b, 0) - X * (imgs.length - 1);
  args.push('-f', 'lavfi', '-t', total.toFixed(2), '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000');
  let fc = imgs.map((_, i) =>
    `[${i}:v]split[a${i}][b${i}];[a${i}]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=40:2,eq=brightness=-0.18[bg${i}];` +
    `[b${i}]scale=1080:-2[fg${i}];[bg${i}][fg${i}]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[s${i}]`).join(';');
  let last = 's0', off = 0;
  for (let i = 1; i < imgs.length; i++) {
    off += dur[i - 1] - X;
    fc += `;[${last}][s${i}]xfade=transition=slideleft:duration=${X}:offset=${off.toFixed(2)}[x${i}]`;
    last = `x${i}`;
  }
  args.push('-filter_complex', fc, '-map', `[${last}]`, '-map', `${imgs.length}:a`,
    '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', '30', '-b:v', '6M', '-maxrate', '8M', '-bufsize', '12M',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out);
  execFileSync(FFMPEG, args, { stdio: 'inherit' });
  console.log('Video', out, (fs.statSync(out).size / 1e6).toFixed(1), 'MB,', total.toFixed(1), 's,', imgs.length, 'slidu');
}

const wait = ms => new Promise(r => setTimeout(r, ms));
const call = async (path, params = {}, method = 'GET') => {
  const q = new URLSearchParams({ ...params, access_token: IG_TOKEN });
  const r = await fetch(`${API}/${path}${method === 'GET' ? '?' + q : ''}`, method === 'GET' ? {} : { method, body: q });
  const j = await r.json();
  if (!r.ok || j.error) throw Error(`${path}: ${j.error?.message || r.status}`);
  return j;
};

const p = pick();
if (!p) { console.log('Trial reel: nic k vydani ted.'); process.exit(0); }
console.log('Trial reel z', p);
const out = 'reel.mp4';
render(p, out);
const cap = fs.readFileSync(`${p}/popisek.txt`, 'utf8').trim();
if (DRY_RUN) { console.log('ZKOUSKA, nic se nevydava.\n' + cap); process.exit(0); }

try {
  // Kontejner s nahráním souboru přímo (resumable upload), video není potřeba nikde hostovat.
  const c = await call(`${IG}/media`, { media_type: 'REELS', upload_type: 'resumable', caption: cap, trial_params: JSON.stringify({ graduation_strategy: 'SS_PERFORMANCE' }) }, 'POST');
  const buf = fs.readFileSync(out);
  const up = await fetch(c.uri || `https://rupload.facebook.com/ig-api-upload/${VER}/${c.id}`, { method: 'POST', headers: { Authorization: `OAuth ${IG_TOKEN}`, offset: '0', file_size: String(buf.length) }, body: buf });
  const uj = await up.json().catch(() => ({}));
  if (!up.ok || uj.success === false || uj.error) throw Error(`nahrani videa: ${uj.error?.message || uj.debug_info?.message || up.status}`);
  for (let i = 0; ; i++) {
    const { status_code: s, status } = await call(c.id, { fields: 'status_code,status' });
    if (s === 'FINISHED') break;
    if (s === 'ERROR' || s === 'EXPIRED' || i >= 40) throw Error(`kontejner ${c.id}: ${s} ${status || ''}`);
    await wait(15000);
  }
  const { id } = await call(`${IG}/media_publish`, { creation_id: c.id }, 'POST');
  fs.writeFileSync(`${p}/reel.txt`, `${new Date().toISOString()} ${id} trial SS_PERFORMANCE`);
  console.log('TRIAL REEL VYDAN', p, id);
} catch (e) {
  // Žádný náhradní běžný reel: ten by šel sledujícím a zdvojil karusel. Chyba se zapíše a už se nezkouší znovu.
  fs.writeFileSync(`${p}/reel-chyba.txt`, `${new Date().toISOString()} ${e.message}`);
  console.error('TRIAL REEL SELHAL:', e.message);
  process.exit(1);
}
