// @ts-nocheck
// POST /api/emergency-alert
// Body: { type: 'police'|'ambulance'|'sos', lat, lng, name, userId, contacts: [{phone, channel}], message? }
// Uses Twilio for SMS/WhatsApp. The server returns { ok: true } on success or partial success with details.

const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_FROM_SMS = process.env.TWILIO_FROM_SMS; // E.g. '+1234567890'
const TWILIO_FROM_WA = process.env.TWILIO_FROM_WHATSAPP; // E.g. 'whatsapp:+1234567890'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { type, lat, lng, name, userId, contacts = [], message } = req.body || {};
    if (!TWILIO_SID || !TWILIO_TOKEN) {
      return res.status(200).json({ ok: false, error: 'Twilio not configured' });
    }
    const client = require('twilio')(TWILIO_SID, TWILIO_TOKEN);
    const text = message || `EMERGENCY (${type?.toUpperCase() || 'SOS'})\nName: ${name || 'Unknown'}\nLocation: https://maps.google.com/?q=${lat},${lng}`;
    const results = [];
    for (const c of contacts) {
      const to = c.channel === 'whatsapp' ? `whatsapp:${c.phone}` : c.phone;
      const from = c.channel === 'whatsapp' ? TWILIO_FROM_WA : TWILIO_FROM_SMS;
      if (!from) continue;
      try {
        const resp = await client.messages.create({ from, to, body: text });
        results.push({ to, sid: resp.sid });
      } catch (e) {
        results.push({ to, error: e?.message || 'failed' });
      }
    }
    res.status(200).json({ ok: true, results });
  } catch (e) {
    res.status(200).json({ ok: false, error: e?.message || 'unknown' });
  }
}
