// Enquiry form handler: validates the request, emails it to Seyon through Resend,
// and sends the buyer a short confirmation in the language of the page they used.
// Needs RESEND_API_KEY (added by the Resend integration on Vercel).
// Optional: ENQUIRY_TO (default seyonsubstrates@gmail.com), ENQUIRY_FROM (default website@seyonsubstrates.com).

const LIMITS = { name: 200, company: 200, email: 200, country: 100, quantity: 100, port: 200, message: 3000, lang: 10 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TO = process.env.ENQUIRY_TO || 'seyonsubstrates@gmail.com';
const FROM = process.env.ENQUIRY_FROM || 'Seyon Substrates <website@seyonsubstrates.com>';
const WHATSAPP = '+91 93639 52388';

// Spam protection. Counters live in this function instance's memory, which Vercel reuses
// across requests; they reset when the instance is recycled, so they slow abuse rather than block it outright.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_IP = 5;            // form submissions per IP per 10 minutes
const MAX_CONFIRM_PER_EMAIL = 2; // confirmation emails per address per 10 minutes
const MIN_FILL_MS = 3000;        // a person takes longer than 3 seconds to fill the form
const hits = new Map();

function overLimit(key, max) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return list.length > max;
}

const CONFIRM = {
  en: {
    subject: 'We have received your request – Seyon Substrates',
    body: (n) => `Dear ${n},\n\nThank you for contacting Seyon Substrates. We have received your request for our 5 kg cocopeat blocks.\n\nWe will reply to this email with price, specifications and sample details. If you would like to talk sooner, you can reach us on WhatsApp at ${WHATSAPP}.\n\nKind regards,\nSeyon Coir Products\nDharapuram, Tamil Nadu, India\nhttps://www.seyonsubstrates.com`,
  },
  es: {
    subject: 'Hemos recibido su solicitud – Seyon Substrates',
    body: (n) => `Estimado/a ${n}:\n\nGracias por contactar con Seyon Substrates. Hemos recibido su solicitud sobre nuestros bloques de sustrato de coco de 5 kg.\n\nLe responderemos a este correo con el precio, las especificaciones y los detalles de la muestra. Si prefiere hablar antes, puede escribirnos por WhatsApp al ${WHATSAPP}.\n\nAtentamente,\nSeyon Coir Products\nDharapuram, Tamil Nadu, India\nhttps://www.seyonsubstrates.com/es/`,
  },
  ar: {
    subject: 'لقد استلمنا طلبك – Seyon Substrates',
    body: (n) => `عزيزي/عزيزتي ${n}،\n\nشكراً لتواصلك مع Seyon Substrates. لقد استلمنا طلبك بخصوص كتل الكوكوبيت بوزن 5 كغ.\n\nسنرد على هذا البريد بالسعر والمواصفات وتفاصيل العينة. وإذا رغبت في التحدث قبل ذلك، يمكنك مراسلتنا عبر واتساب على ‎${WHATSAPP}.\n\nمع أطيب التحيات،\nSeyon Coir Products\nدارابورام، تاميل نادو، الهند\nhttps://www.seyonsubstrates.com/ar/`,
  },
  ko: {
    subject: '요청이 접수되었습니다 – Seyon Substrates',
    body: (n) => `${n}님께,\n\nSeyon Substrates에 문의해 주셔서 감사합니다. 5kg 코코피트 블록에 대한 요청이 접수되었습니다.\n\n이 이메일로 가격, 사양, 샘플 안내를 보내드리겠습니다. 더 빨리 상담을 원하시면 WhatsApp(${WHATSAPP})으로 연락 주세요.\n\n감사합니다.\nSeyon Coir Products\n인도 타밀나두 다라푸람\nhttps://www.seyonsubstrates.com/ko/`,
  },
  nl: {
    subject: 'We hebben uw aanvraag ontvangen – Seyon Substrates',
    body: (n) => `Beste ${n},\n\nBedankt voor uw bericht aan Seyon Substrates. We hebben uw aanvraag voor onze cocopeat-blokken van 5 kg ontvangen.\n\nWe antwoorden op deze e-mail met prijs, specificaties en informatie over het monster. Wilt u eerder contact, dan kunt u ons via WhatsApp bereiken op ${WHATSAPP}.\n\nMet vriendelijke groet,\nSeyon Coir Products\nDharapuram, Tamil Nadu, India\nhttps://www.seyonsubstrates.com/nl/`,
  },
};

async function send(apiKey, payload) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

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

  // Bots: hidden "website" field filled in, or the form sent within seconds of the page loading.
  const started = Number(body.ts) || 0;
  if (body.website || (started && Date.now() - started < MIN_FILL_MS)) return res.status(200).json({ ok: true });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (overLimit(`ip:${ip}`, MAX_PER_IP)) return res.status(429).json({ ok: false, error: 'too_many' });

  const f = {};
  for (const [key, max] of Object.entries(LIMITS)) f[key] = String(body[key] ?? '').trim().slice(0, max);
  if (!f.name || !EMAIL_RE.test(f.email)) return res.status(400).json({ ok: false, error: 'invalid' });
  const lang = CONFIRM[f.lang] ? f.lang : 'en';

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, error: 'not_configured' });

  const text = [
    'New enquiry from seyonsubstrates.com', '',
    `Name: ${f.name}`, `Company: ${f.company || '-'}`, `Email: ${f.email}`, `Country: ${f.country || '-'}`,
    `Quantity: ${f.quantity || '-'}`, `Destination port: ${f.port || '-'}`, `Page language: ${lang}`, `IP: ${ip}`,
    '', 'Message:', f.message || '-',
  ].join('\n');

  try {
    await send(apiKey, {
      from: FROM, to: [TO], reply_to: f.email,
      subject: `Enquiry: ${f.company || f.name}${f.country ? ` (${f.country})` : ''}`, text,
    });
  } catch (err) {
    console.error('Enquiry send failed', err);
    return res.status(502).json({ ok: false });
  }

  // Confirmation to the buyer. A failure here does not fail the request: Seyon already has the enquiry.
  if (!overLimit(`mail:${f.email.toLowerCase()}`, MAX_CONFIRM_PER_EMAIL)) {
    try {
      await send(apiKey, {
        from: FROM, to: [f.email], reply_to: TO,
        subject: CONFIRM[lang].subject, text: CONFIRM[lang].body(f.name),
      });
    } catch (err) {
      console.error('Confirmation send failed', err);
    }
  }
  return res.status(200).json({ ok: true });
};
