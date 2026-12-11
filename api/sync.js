// Vercel serverless function: simpan/ambil data ASAH di Upstash Redis.
// Token Redis hanya ada di server (environment variable), tidak pernah ke browser.
const crypto = require('crypto');

const DATA_KEY = 'asah:data'; // awalan "asah:" supaya tidak bentrok dengan app lain
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify(cmd)
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || 'redis error');
  return j.result;
}

const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const passOk = given => {
  const real = process.env.ASAH_PASSCODE;
  return !!real && !!given && crypto.timingSafeEqual(sha(given), sha(real));
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN || !process.env.ASAH_PASSCODE) {
    return res.status(500).json({ error: 'Server belum dikonfigurasi (env var).' });
  }
  if (!passOk(req.headers['x-passcode'])) {
    await new Promise(r => setTimeout(r, 500));
    return res.status(401).json({ error: 'Passcode salah.' });
  }
  try {
    const raw = await redis(['GET', DATA_KEY]);
    const cur = raw ? JSON.parse(raw) : null;

    if (req.method === 'GET') {
      return res.status(200).json(cur ? { exists: true, ...cur } : { exists: false });
    }
    if (req.method === 'PUT') {
      const { db, updatedAt } = req.body || {};
      if (!db || typeof updatedAt !== 'number') return res.status(400).json({ error: 'Data tidak valid.' });
      // Jangan timpa data yang lebih baru di server
      if (cur && cur.updatedAt > updatedAt) return res.status(409).json({ stale: true, ...cur });
      await redis(['SET', DATA_KEY, JSON.stringify({ updatedAt, db })]);
      return res.status(200).json({ ok: true, updatedAt });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: 'Server error: ' + e.message });
  }
};
