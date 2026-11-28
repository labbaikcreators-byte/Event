export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'BREVO_API_KEY is not configured in Vercel Environment Variables.' });
  }

  try {
    const {
      type = 'confirmed',
      name,
      email,
      phone,
      whatsapp,
      batch,
      method,
      trxId,
      couponCode,
      customSubject,
      customBody,
      siteTitle
    } = req.body || {};

    const ADMIN_EMAIL = 'labbaik.creat.ors@gmail.com';
    const appTitle = siteTitle || 'গ্র্যান্ড রিইউনিয়ন ও কনসার্ট ২০২৭';

    const replaceVars = (str) => String(str || '')
      .replace(/\{name\}/g, name || 'অংশগ্রহণকারী')
      .replace(/\{batch\}/g, batch || '')
      .replace(/\{couponCode\}/g, couponCode || '')
      .replace(/\{trxId\}/g, trxId || '');

    let toEmail = email;
    let toName = name || 'Participant';
    let subject = '';
    let htmlContent = '';

    if (type === 'admin_alert') {
      toEmail = ADMIN_EMAIL;
      toName = 'Admin';
      subject = `নতুন রেজিস্ট্রেশন: ${name || 'অংশগ্রহণকারী'} (ব্যাচ ${batch || ''})`;
      htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #4f46e5; margin-top: 0;">নতুন রেজিস্ট্রেশন এসেছে!</h2>
          <p style="font-size: 14px; color: #1e293b;"><strong>${appTitle}</strong> পোর্টালে একটি নতুন আবেদন জমা হয়েছে:</p>
          <ul style="font-size: 14px; color: #334155; line-height: 1.8;">
            <li><strong>নাম:</strong> ${name || ''}</li>
            <li><strong>ব্যাচ:</strong> ${batch || ''}</li>
            <li><strong>মোবাইল:</strong> ${phone || ''} | <strong>WhatsApp:</strong> ${whatsapp || phone || ''}</li>
            <li><strong>Gmail:</strong> ${email || ''}</li>
            <li><strong>পেমেন্ট:</strong> ${method || ''} (TrxID: <strong>${trxId || ''}</strong>)</li>
          </ul>
          <p style="font-size: 13px; color: #64748b;">অ্যাডমিন প্যানেলে লগইন করে পেমেন্ট যাচাই ও কনফার্ম করুন।</p>
        </div>
      `;
    } else if (type === 'rejected') {
      if (!email) return res.status(400).json({ error: 'Missing email' });
      subject = customSubject
        ? replaceVars(customSubject)
        : `রেজিস্ট্রেশন বাতিল সংক্রান্ত বিজ্ঞপ্তি — ${appTitle}`;
      const bodyMessage = customBody
        ? replaceVars(customBody).replace(/\n/g, '<br/>')
        : `প্রিয় <strong>${name || 'অংশগ্রহণকারী'}</strong> (ব্যাচ: ${batch || ''}),<br/><br/>দুঃখিত, আপনার প্রদত্ত পেমেন্ট তথ্য (TrxID: <strong>${trxId || ''}</strong>) যাচাই করে সঠিক না পাওয়ায় আপনার রেজিস্ট্রেশনটি বাতিল (Rejected) করা হয়েছে।<br/><br/>সঠিক তথ্য বা সহায়তার জন্য ওয়েবসাইটের হোয়াটসঅ্যাপ লাইভ সাপোর্টে যোগাযোগ করুন।`;
      htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #fecdd3; border-radius: 12px; background: #fff1f2;">
          <h2 style="color: #be123c; margin-top: 0;">${appTitle}</h2>
          <p style="font-size: 14px; color: #1e293b; line-height: 1.6;">${bodyMessage}</p>
          <p style="font-size: 12px; color: #64748b; margin-top: 24px;">ধন্যবাদান্তে,<br/>ইভেন্ট আয়োজক কমিটি</p>
        </div>
      `;
    } else {
      if (!email || !couponCode) {
        return res.status(400).json({ error: 'Missing email or couponCode' });
      }
      subject = customSubject
        ? replaceVars(customSubject)
        : `আপনার ইভেন্ট কুপন কোড: ${couponCode}`;
      const bodyMessage = customBody
        ? replaceVars(customBody).replace(/\n/g, '<br/>')
        : `প্রিয় <strong>${name || 'অংশগ্রহণকারী'}</strong> (ব্যাচ: ${batch || ''}),<br/><br/>আপনার রেজিস্ট্রেশন ও পেমেন্ট সফলভাবে কনফার্ম করা হয়েছে! ইভেন্টের দিন নিচের কুপন কোডটি দেখিয়ে আপনার হার্ড কপি সংগ্রহ করুন।`;
      htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <h2 style="color: #4f46e5; margin-top: 0;">${appTitle}</h2>
          <p style="font-size: 14px; color: #1e293b; line-height: 1.6;">${bodyMessage}</p>
          <div style="background: #f8fafc; border: 2px dashed #6366f1; border-radius: 10px; padding: 16px; text-align: center; margin: 20px 0;">
            <div style="font-size: 12px; color: #64748b; text-transform: uppercase;">আপনার ইউনিক কুপন কোড</div>
            <div style="font-size: 26px; font-weight: bold; color: #1e1b4b; letter-spacing: 2px; margin-top: 4px;">${couponCode}</div>
          </div>
          <p style="font-size: 12px; color: #94a3b8; margin-top: 24px;">ধন্যবাদান্তে,<br/>ইভেন্ট আয়োজক কমিটি</p>
        </div>
      `;
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'accept': 'application/json',
        'api-key': apiKey,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        sender: { name: appTitle, email: ADMIN_EMAIL },
        to: [{ email: toEmail, name: toName }],
        subject,
        htmlContent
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
