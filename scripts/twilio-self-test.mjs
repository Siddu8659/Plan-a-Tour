// Simple Twilio SMS self-test. Usage:
//   Windows PowerShell (example):
//   $env:TWILIO_ACCOUNT_SID="AC..."; $env:TWILIO_AUTH_TOKEN="..."; $env:TWILIO_FROM_SMS="+14155551234"; node scripts/twilio-self-test.mjs +91XXXXXXXXXX
//
// Reads env vars:
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_SMS
// Args:
//   [0] recipient phone in E.164, e.g., +919876543210

import Twilio from 'twilio';

const to = process.argv[2] || process.env.TWILIO_TO;
const sid = process.env.TWILIO_ACCOUNT_SID;
const token = process.env.TWILIO_AUTH_TOKEN;
const from = process.env.TWILIO_FROM_SMS;

function fail(msg) {
  console.error(`❌ ${msg}`);
  process.exit(1);
}

if (!sid || !token) fail('Missing TWILIO_ACCOUNT_SID or TWILIO_AUTH_TOKEN');
if (!from) fail('Missing TWILIO_FROM_SMS (e.g., +14155551234)');
if (!to) fail('Provide recipient number as arg or set TWILIO_TO');

const client = new Twilio(sid, token);

try {
  const body = `Twilio self-test ✅ ${new Date().toISOString()}`;
  const resp = await client.messages.create({ from, to, body });
  console.log('✅ Sent. SID:', resp.sid);
} catch (e) {
  console.error('❌ Send failed:', e?.message || e);
  process.exit(1);
}
