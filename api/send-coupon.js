export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'BREVO_API_KEY is not configured in Vercel Environment Variables.' });
  }

  try {
    const { name, email, batch, couponCode, customSubject, customBody, siteTitle } = req.body || {};
    if (!email || !couponCode) {
      return res.status(400).json({ error: 'Missing email or couponCode' });
    }

    const replaceVars = (str) => String(str || '')
      .replace(/\{name\}/g, name || 'অংশগ্রহণকারী')
      .replace(/\{batch\}/g, batch || '')
      .replace(/\{couponCode\}/g, couponCode || '');

    const subject = customSubject
      ? replaceVars(customSubject)
      : `আপনার ইভেন্ট কুপন কোড: ${couponCode}`;

    const bodyMessage = customBody
      ? replaceVars(customBody).replace(/\n/g, '<br/>')
      : `প্রিয় <strong>${name || 'অংশগ্রহণকারী'}</strong> (ব্যাচ: ${batch || ''}),<br/><br/>আপনার রেজিস্ট্রেশন ও পেমেন্ট সফলভাবে কনফার্ম করা হয়েছে! ইভেন্টের দিন নিচের কুপন কোডটি দেখিয়ে আপনার হার্ড কপি সংগ্রহ করুন।`;

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        sender: {
          name: siteTitle || 'Grand Reunion 2027',
          email: 'labbaik.creat.ors@gmail.com'
        },
        to: [{ email, name: name || 'Participant' }],
        subject,
        htmlContent: `
          <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
            <h2 style="color: #4f46e5; margin-top: 0;">${siteTitle || 'গ্র্যান্ড রিইউনিয়ন ও কনসার্ট ২০২৭'}</h2>
            <p style="font-size: 14px; color: #1e293b; line-height: 1.6;">${bodyMessage}</p>
            <div style="background: #f8fafc; border: 2px dashed #6366f1; border-radius: 10px; padding: 16px; text-align: center; margin: 20px 0;">
              <div style="font-size: 12px; color: #64748b; text-transform: uppercase;">আপনার ইউনিক কুপন কোড</div>
              <div style="font-size: 26px; font-weight: bold; color: #1e1b4b; letter-spacing: 2px; margin-top: 4px;">${couponCode}</div>
            </div>
            <p style="font-size: 12px; color: #94a3b8; margin-top: 24px;">ধন্যবাদান্তে,<br/>ইভেন্ট আয়োজক কমিটি</p>
          </div>
        `
      })
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data });
    }
    return res.status(200).json({ ok: true, data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
