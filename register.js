export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  let SUPABASE_URL = String(process.env.SUPABASE_URL || 'https://ypcsoqcfqjhywrscteao.supabase.co').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(SUPABASE_URL)) {
    SUPABASE_URL = 'https://' + SUPABASE_URL;
  }
  const SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const TURNSTILE_SECRET = String(process.env.TURNSTILE_SECRET_KEY || '').trim();

  if (!SERVICE_KEY) {
    return res.status(500).json({ error: 'সার্ভারে SUPABASE_SERVICE_ROLE_KEY সেট করা নেই (Vercel Environment Variables চেক করুন)।' });
  }
  if (!TURNSTILE_SECRET) {
    return res.status(500).json({ error: 'সার্ভারে TURNSTILE_SECRET_KEY সেট করা নেই (Vercel Environment Variables চেক করুন)।' });
  }

  try {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const batch = String(body.batch || '').trim();
    const phone = String(body.phone || '').trim();
    const whatsapp = String(body.whatsapp || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const method = String(body.method || '').trim();
    const sender = String(body.sender || '').trim();
    const trx_id = String(body.trx_id || '').trim().toUpperCase();
    const reference_info = String(body.reference_info || '').trim();
    const id_card_base64 = String(body.id_card_base64 || '').trim();
    const honeypot = String(body.website || '').trim();
    const turnstileToken = String(body.turnstileToken || '').trim();

    // 1. Silent honeypot trap for bots
    if (honeypot) {
      return res.status(400).json({ error: 'Invalid submission.' });
    }

    // 2. Verify Cloudflare Turnstile CAPTCHA token BEFORE any DB or Storage call
    if (!turnstileToken) {
      return res.status(400).json({ error: 'দয়া করে নিরাপত্তা যাচাই (CAPTCHA) সম্পন্ন করুন।' });
    }

    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const rawCity = String(req.headers['x-vercel-ip-city'] || '').trim();
    const city = rawCity ? decodeURIComponent(rawCity) : '';
    const country = String(req.headers['x-vercel-ip-country'] || '').trim();
    const locParts = [city, country].filter(Boolean).join(', ');
    const reg_location = locParts ? `${locParts}${ip ? ` (${ip})` : ''}` : (ip || '');
    const formData = new URLSearchParams();
    formData.append('secret', TURNSTILE_SECRET);
    formData.append('response', turnstileToken);
    if (ip) formData.append('remoteip', ip);

    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString()
    });
    const verifyData = await verifyRes.json();
    if (!verifyData.success) {
      return res.status(403).json({ error: 'নিরাপত্তা যাচাই (CAPTCHA) ব্যর্থ হয়েছে। আবার চেষ্টা করুন।' });
    }

    // 3. Strict server-side field validation
    if (!name || name.length < 3 || name.length > 100) {
      return res.status(400).json({ error: 'সঠিক পূর্ণ নাম লিখুন (কমপক্ষে ৩ অক্ষর)।' });
    }
    if (/hacked|test_temp|spam/i.test(name) || /hacked|test_temp/i.test(batch)) {
      return res.status(400).json({ error: 'অবৈধ নাম বা ব্যাচ।' });
    }
    if (!/^01[3-9][0-9]{8}$/.test(phone)) {
      return res.status(400).json({ error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।' });
    }
    if (!whatsapp || whatsapp.length < 10) {
      return res.status(400).json({ error: 'সঠিক হোয়াটসঅ্যাপ নম্বর দিন।' });
    }
    if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)
        || /@test\.local$|^hacked\.|^mdm\d+@gmail\.com$/i.test(email)) {
      return res.status(400).json({ error: 'সঠিক Gmail / ইমেইল ঠিকানা দিন।' });
    }
    if (!['bKash', 'Nagad', 'Rocket', 'Bank'].includes(method)) {
      return res.status(400).json({ error: 'সঠিক পেমেন্ট মাধ্যম নির্বাচন করুন।' });
    }
    if (!sender || sender.length < 4 || sender.length > 120) {
      return res.status(400).json({ error: 'প্রেরকের নম্বর বা অ্যাকাউন্টের তথ্য সঠিকভাবে দিন।' });
    }
    if (!trx_id || trx_id.length < 4 || trx_id.length > 50 || /^SPAM/i.test(trx_id)) {
      return res.status(400).json({ error: 'সঠিক Transaction ID (TrxID) দিন।' });
    }

    // Support both legacy JWT service_role key (eyJ...) and new sb_secret_... key
    const sbHeaders = {
      apikey: SERVICE_KEY,
      'Content-Type': 'application/json'
    };
    if (SERVICE_KEY.startsWith('eyJ')) {
      sbHeaders.Authorization = `Bearer ${SERVICE_KEY}`;
    }

    // 4. Verify batch exists in Supabase batches table
    const batchRes = await fetch(
      `${SUPABASE_URL}/rest/v1/batches?name=eq.${encodeURIComponent(batch)}&select=name&limit=1`,
      { headers: sbHeaders }
    );
    if (!batchRes.ok) {
      const errBody = await batchRes.text().catch(() => '');
      return res.status(500).json({
        error: `ব্যাচ যাচাই করা যায়নি (HTTP ${batchRes.status}): ${errBody.slice(0, 180)}`
      });
    }
    const batchRows = await batchRes.json();
    if (!Array.isArray(batchRows) || batchRows.length === 0) {
      return res.status(400).json({ error: 'নির্বাচিত ব্যাচটি বৈধ নয়।' });
    }

    // 5. Server-side duplicate check (Phone / Email / TrxID)
    const orQuery = `phone.eq.${encodeURIComponent(phone)},email.ilike.${encodeURIComponent(email)},trx_id.eq.${encodeURIComponent(trx_id)}`;
    const dupRes = await fetch(
      `${SUPABASE_URL}/rest/v1/registrations?select=id,status,coupon_code&or=(${orQuery})&limit=1`,
      { headers: sbHeaders }
    );
    if (dupRes.ok) {
      const dupRows = await dupRes.json();
      if (Array.isArray(dupRows) && dupRows.length > 0) {
        const ex = dupRows[0];
        const msg = ex.coupon_code
          ? `এই মোবাইল নম্বর, Gmail বা TrxID দিয়ে ইতিমধ্যেই রেজিস্ট্রেশন ও কুপন (${ex.coupon_code}) ইস্যু করা আছে! একজনের জন্য একটিই কুপন প্রযোজ্য।`
          : 'এই মোবাইল নম্বর, Gmail অথবা TrxID দিয়ে ইতিমধ্যেই একটি আবেদন জমা আছে!';
        return res.status(409).json({ error: msg });
      }
    }

    // 6. Secure server-side ID card upload (strictly AFTER Turnstile + duplicate checks)
    //    Allowed: JPEG / PNG / WEBP only, max 2 MB
    let id_card_url = '';
    if (id_card_base64) {
      const match = id_card_base64.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return res.status(400).json({ error: 'শুধুমাত্র JPG, PNG অথবা WEBP আইডি কার্ডের ছবি আপলোড করা যাবে।' });
      }
      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const mimeType = `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}`;
      const buffer = Buffer.from(match[2], 'base64');

      const MAX_BYTES = 2 * 1024 * 1024; // 2 MB hard cap
      if (buffer.length === 0 || buffer.length > MAX_BYTES) {
        return res.status(400).json({ error: 'আইডি কার্ডের ছবির সাইজ ২ MB-এর কম হতে হবে।' });
      }

      const fileName = `id_card_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const storageHeaders = {
        apikey: SERVICE_KEY,
        'Content-Type': mimeType,
        'x-upsert': 'false'
      };
      if (SERVICE_KEY.startsWith('eyJ')) {
        storageHeaders.Authorization = `Bearer ${SERVICE_KEY}`;
      }

      const upRes = await fetch(
        `${SUPABASE_URL}/storage/v1/object/event-media/${fileName}`,
        {
          method: 'POST',
          headers: storageHeaders,
          body: buffer
        }
      );
      if (!upRes.ok) {
        const upErr = await upRes.text().catch(() => '');
        return res.status(500).json({ error: `আইডি কার্ড আপলোড ব্যর্থ হয়েছে (HTTP ${upRes.status}): ${upErr.slice(0, 150)}` });
      }
      id_card_url = `${SUPABASE_URL}/storage/v1/object/public/event-media/${fileName}`;
    }

    // 7. Insert safely with forced Pending status and empty coupon_code
    const payload = {
      name,
      batch,
      phone,
      whatsapp,
      email,
      method,
      sender,
      trx_id,
      status: 'Pending',
      coupon_code: '',
      ...(reference_info ? { reference_info } : {}),
      ...(id_card_url ? { id_card_url } : {}),
      ...(reg_location ? { reg_location } : {})
    };

    let insertRes = await fetch(`${SUPABASE_URL}/rest/v1/registrations`, {
      method: 'POST',
      headers: { ...sbHeaders, Prefer: 'return=minimal' },
      body: JSON.stringify(payload)
    });

    // Fallback if optional columns (reg_location / reference_info) do not exist yet
    if (!insertRes.ok && (reference_info || reg_location)) {
      const errText = await insertRes.text();
      if (/reg_location|reference_info|schema cache|column/i.test(errText)) {
        const fallbackPayload = { ...payload };
        if (/reg_location/i.test(errText)) delete fallbackPayload.reg_location;
        if (/reference_info/i.test(errText) && reference_info) {
          fallbackPayload.sender = `${sender} | রেফারেন্স: ${reference_info}`;
          delete fallbackPayload.reference_info;
        }
        insertRes = await fetch(`${SUPABASE_URL}/rest/v1/registrations`, {
          method: 'POST',
          headers: { ...sbHeaders, Prefer: 'return=minimal' },
          body: JSON.stringify(fallbackPayload)
        });
      } else {
        return res.status(400).json({ error: `রেজিস্ট্রেশন সেভ করতে সমস্যা হয়েছে (HTTP ${insertRes.status}): ${errText.slice(0, 180)}` });
      }
    }

    if (!insertRes.ok) {
      const errText = await insertRes.text();
      if (/duplicate|unique|23505/i.test(errText)) {
        return res.status(409).json({ error: 'এই মোবাইল নম্বর, Gmail অথবা TrxID দিয়ে ইতিমধ্যেই একটি আবেদন জমা আছে!' });
      }
      return res.status(400).json({ error: `রেজিস্ট্রেশন সেভ করতে সমস্যা হয়েছে (HTTP ${insertRes.status}): ${errText.slice(0, 180)}` });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: 'সার্ভার ত্রুটি: ' + (err.message || 'Unknown error') });
  }
}
