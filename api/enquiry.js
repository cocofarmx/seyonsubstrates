// Enquiry form handler: validates the request and emails it through Resend.
// Needs the RESEND_API_KEY environment variable (added by the Resend integration on Vercel).
// Optional: ENQUIRY_TO (default seyonsubstrates@gmail.com), ENQUIRY_FROM (default website@seyonsubstrates.com; the domain is verified in Resend).

const LIMITS = { name: 200, company: 200, email: 200, country: 100, quantity: 100, port: 200, message: 3000, lang: 10 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return res.status(400).json({ ok: false }); }
  }
  if (!body || typeof body !== 'object') return res.status(400).json({ ok: false });

  // Honeypot: real visitors never fill the hidden "website" field.
  if (body.website) return res.status(200).json({ ok: true });

  const f = {};
  for (const [key, max] of Object.entries(LIMITS)) {
    f[key] = String(body[key] ?? '').trim().slice(0, max);
  }
  if (!f.name || !EMAIL_RE.test(f.email)) return res.status(400).json({ ok: false, error: 'invalid' });

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, error: 'not_configured' });

  const text = [
    'New enquiry from seyonsubstrates.com',
    '',
    `Name: ${f.name}`,
    `Company: ${f.company || '-'}`,
    `Email: ${f.email}`,
    `Country: ${f.country || '-'}`,
    `Quantity: ${f.quantity || '-'}`,
    `Destination port: ${f.port || '-'}`,
    `Page language: ${f.lang || 'en'}`,
    '',
    'Message:',
    f.message || '-',
  ].join('\n');

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.ENQUIRY_FROM || 'Seyon Website <website@seyonsubstrates.com>',
        to: [process.env.ENQUIRY_TO || 'seyonsubstrates@gmail.com'],
        reply_to: f.email,
        subject: `Enquiry: ${f.company || f.name}${f.country ? ` (${f.country})` : ''}`,
        text,
      }),
    });
    if (!r.ok) {
      console.error('Resend error', r.status, await r.text());
      return res.status(502).json({ ok: false });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Enquiry send failed', err);
    return res.status(502).json({ ok: false });
  }
};
