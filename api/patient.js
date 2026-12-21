// Vercel Serverless Function: GET & POST /api/patient
// Kalici veri icin Vercel Environment Variables'a SUPABASE_URL ve SUPABASE_ANON_KEY ekleyin.
// Eklenmezse gecici bellek (in-memory) kullanilir.

const memoryStore = globalThis.__takip360Store || (globalThis.__takip360Store = {});

async function supabaseFetch(path, options = {}) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.headers || {}),
    },
  });
  return res.json();
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const tcNo = (req.query.tcNo || req.body?.tcNo || '').toString().trim();
  const patientKey = (req.query.patientKey || req.body?.patientKey || tcNo).toString().trim();
  if (!patientKey) {
    return res.status(400).json({ ok: false, error: 'tcNo veya patientKey gerekli' });
  }

  if (req.method === 'GET') {
    if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
      const rows = await supabaseFetch(`patients?tc_no=eq.${encodeURIComponent(patientKey)}&select=*`);
      if (Array.isArray(rows) && rows.length > 0) {
        return res.status(200).json(JSON.parse(rows[0].data_json || '{}'));
      }
      return res.status(200).json({ tcNo: patientKey, ilaclar: [] });
    }
    return res.status(200).json(memoryStore[patientKey] || { tcNo: patientKey, ilaclar: [] });
  }

  if (req.method === 'POST' || req.method === 'PUT') {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const patientName = payload.hastaAdi || payload.patientName || '';

    if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
      const existing = await supabaseFetch(`patients?tc_no=eq.${encodeURIComponent(patientKey)}&select=id`);
      const row = {
        tc_no: patientKey,
        patient_name: patientName,
        data_json: JSON.stringify(payload),
      };
      if (Array.isArray(existing) && existing.length > 0) {
        await supabaseFetch(`patients?tc_no=eq.${encodeURIComponent(patientKey)}`, {
          method: 'PATCH',
          body: JSON.stringify(row),
        });
      } else {
        await supabaseFetch('patients', {
          method: 'POST',
          body: JSON.stringify(row),
        });
      }
      return res.status(200).json({ ok: true, patientKey });
    }

    memoryStore[patientKey] = payload;
    return res.status(200).json({ ok: true, patientKey });
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
