export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let SUPABASE_URL = String(process.env.SUPABASE_URL || 'https://mpnwlxcgkewfuxjsyipw.supabase.co').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(SUPABASE_URL)) {
    SUPABASE_URL = 'https://' + SUPABASE_URL;
  }
  const SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!SERVICE_KEY) {
    return res.status(500).json({ error: 'সার্ভারে SUPABASE_SERVICE_ROLE_KEY সেট করা নেই।' });
  }

  try {
    const q = String((req.body && req.body.query) || '').trim();
    if (!q || q.length < 4 || q.length > 60) {
      return res.status(400).json({ error: 'সঠিক মোবাইল নম্বর বা কুপন কোড লিখুন।' });
    }
    // Disallow PostgREST filter injection characters
    if (/[(),;*%]/.test(q)) {
      return res.status(400).json({ error: 'অবৈধ অক্ষর ব্যবহার করা হয়েছে।' });
    }

    const sbHeaders = {
      apikey: SERVICE_KEY,
      'Content-Type': 'application/json'
    };
    if (SERVICE_KEY.startsWith('eyJ')) {
      sbHeaders.Authorization = `Bearer ${SERVICE_KEY}`;
    }

    const orFilter = `phone.eq.${encodeURIComponent(q)},whatsapp.eq.${encodeURIComponent(q)},coupon_code.ilike.${encodeURIComponent(q)}`;
    const url = `${SUPABASE_URL}/rest/v1/registrations?select=name,batch,phone,status,coupon_code,hard_copy_collected,reference_info&or=(${orFilter})&limit=1`;
    const r = await fetch(url, { headers: sbHeaders });
    if (!r.ok) {
      return res.status(500).json({ error: 'তথ্য যাচাই করা যায়নি।' });
    }
    const rows = await r.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(404).json({ found: false });
    }

    const d = rows[0];
    const p = String(d.phone || '');
    const maskedPhone = p.length >= 6 ? `${p.slice(0, 3)}****${p.slice(-3)}` : p;

    return res.status(200).json({
      found: true,
      data: {
        name: d.name || '',
        batch: d.batch || '',
        phone_masked: maskedPhone,
        status: d.status || 'Pending',
        coupon_code: d.status === 'Confirmed' ? (d.coupon_code || '') : '',
        hard_copy_collected: Boolean(d.hard_copy_collected),
        reference_info: d.reference_info || ''
      }
    });
  } catch (err) {
    return res.status(500).json({ error: 'সার্ভার ত্রুটি হয়েছে।' });
  }
}
