// ASAH sync v2 - Vercel Serverless Function + Upstash Redis (REST). Tanpa dependensi.
// Env: KV_REST_API_URL + KV_REST_API_TOKEN (atau UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN).
// Tiap kode sinkron punya data sendiri (id = SHA-256 kode, dihitung di browser).
//   hash asah:v2:<id>    field: <jalur item> = {at, rev, o, v | del}, plus "#rev"
//   zset asah:v2:<id>:z  member = jalur item, skor = nomor revisi
// Konflik: per item, waktu ubah ("at") terbaru menang.
// Data lama (kunci asah:data) tidak disentuh.
const crypto = require('crypto');

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const PAGE = 400, PAGE_BYTES = 3000000, MAX_PUSH = 500, MAX_ITEM = 900000;

async function redis(cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || 'redis error');
  return j.result;
}

// Bandingkan dan tulis secara atomik, supaya dua perangkat yang mengirim bersamaan tidak saling melompati.
const WRITE = `
local rejected = {}
for i = 1, #ARGV, 3 do
  local key, at, body = ARGV[i], tonumber(ARGV[i+1]), ARGV[i+2]
  local old = redis.call('HGET', KEYS[1], key)
  if old and cjson.decode(old).at > at then
    table.insert(rejected, key)
  else
    local rev = redis.call('HINCRBY', KEYS[1], '#rev', 1)
    redis.call('HSET', KEYS[1], key, '{"rev":' .. rev .. ',' .. string.sub(body, 2))
    redis.call('ZADD', KEYS[2], rev, key)
  end
end
return rejected`;

const sha = s => crypto.createHash('sha256').update(String(s)).digest();

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN) return res.status(500).json({ error: 'Server is not configured (Redis env vars missing).' });

  // Cadangan untuk "Forgot PIN": passcode lama ASAH_PASSCODE (kalau masih ada di Vercel).
  if (req.method === 'GET') {
    const given = req.headers['x-passcode'], real = process.env.ASAH_PASSCODE;
    if (given === undefined) return res.status(200).json({ ok: true });
    if (real && crypto.timingSafeEqual(sha(given), sha(real))) return res.status(200).json({ ok: true });
    await new Promise(r => setTimeout(r, 500));
    return res.status(401).json({ error: 'Wrong passcode.' });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (typeof body.id !== 'string' || !/^[a-f0-9]{64}$/.test(body.id)) return res.status(400).json({ error: 'Invalid sync ID.' });
    const H = 'asah:v2:' + body.id, Z = H + ':z';
    const since = Number.isFinite(body.rev) && body.rev > 0 ? Math.floor(body.rev) : 0;

    const args = [], accepted = new Set();
    for (const it of (Array.isArray(body.push) ? body.push : []).slice(0, MAX_PUSH)) {
      if (!it || typeof it.k !== 'string' || it.k[0] !== '[' || !Number.isFinite(it.at)) continue;
      const data = { at: it.at, o: Number(it.o) || 0 };
      if (it.del) data.del = 1; else data.v = it.v === undefined ? null : it.v;
      const str = JSON.stringify(data);
      if (str.length > MAX_ITEM) continue;
      args.push(it.k, String(it.at), str);
      accepted.add(it.k);
    }
    const rejected = args.length ? (await redis(['EVAL', WRITE, '2', H, Z, ...args])) || [] : [];
    rejected.forEach(k => accepted.delete(k));

    const rev = Number(await redis(['HGET', H, '#rev'])) || 0;
    const out = { rev, more: false, items: [] };
    let bytes = 0;
    const take = (k, raw) => { if (raw) { bytes += raw.length; const o = JSON.parse(raw); out.items.push({ k, at: o.at, o: o.o, v: o.v, del: o.del }); } };

    if (rejected.length) (await redis(['HMGET', H, ...rejected])).forEach((raw, i) => take(rejected[i], raw));
    if (rev > since) {
      const z = await redis(['ZRANGEBYSCORE', Z, '(' + since, String(rev), 'WITHSCORES', 'LIMIT', '0', String(PAGE)]);
      const rows = [];
      for (let i = 0; i < z.length; i += 2) rows.push([z[i], Number(z[i + 1])]);
      const vals = rows.length ? await redis(['HMGET', H, ...rows.map(r => r[0])]) : [];
      for (let i = 0; i < rows.length; i++) {
        if (bytes > PAGE_BYTES) { out.rev = rows[i - 1][1]; out.more = true; break; }
        if (!accepted.has(rows[i][0])) take(rows[i][0], vals[i]);
      }
      if (!out.more && rows.length >= PAGE) { out.rev = rows[rows.length - 1][1]; out.more = true; }
    }
    return res.status(200).json(out);
  } catch (e) {
    return res.status(500).json({ error: 'Sync server error: ' + e.message });
  }
};
