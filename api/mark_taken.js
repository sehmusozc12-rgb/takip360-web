// Vercel Serverless Function: POST /api/mark_taken
// MIT App Inventor (EczaAsistani) veya Web panelinden ilaci alindi olarak isaretlemek icin.

const memoryStore = globalThis.__takip360Store || (globalThis.__takip360Store = {});

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  const patientKey = (body.tcNo || body.patientKey || '').toString().trim();
  const medId = (body.id || '').toString().trim();
  const alindi = body.alindi !== undefined ? Boolean(body.alindi) : true;

  if (!patientKey || !medId) {
    return res.status(400).json({ ok: false, error: 'tcNo/patientKey ve id gerekli' });
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;

  if (url && key) {
    const cleanUrl = url.replace(/\/$/, '');
    const getRes = await fetch(`${cleanUrl}/rest/v1/patients?tc_no=eq.${encodeURIComponent(patientKey)}&select=*`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    const rows = await getRes.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Hasta bulunamadi' });
    }
    const data = JSON.parse(rows[0].data_json || '{"ilaclar":[]}');
    data.ilaclar = (data.ilaclar || []).map((m) =>
      m.id === medId ? { ...m, alindi, alindiZamani: alindi ? Date.now() : 0 } : m
    );
    await fetch(`${cleanUrl}/rest/v1/patients?tc_no=eq.${encodeURIComponent(patientKey)}`, {
      method: 'PATCH',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data_json: JSON.stringify(data) }),
    });
    return res.status(200).json({ ok: true, changed: true });
  }

  const record = memoryStore[patientKey];
  if (!record) return res.status(404).json({ ok: false, error: 'Hasta bulunamadi' });
  record.ilaclar = (record.ilaclar || []).map((m) =>
    m.id === medId ? { ...m, alindi, alindiZamani: alindi ? Date.now() : 0 } : m
  );
  return res.status(200).json({ ok: true, changed: true });
}
