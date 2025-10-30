// @ts-nocheck
// Minimal endpoint to get emergency numbers for a given lat/lng using reverse geocoding
// Vercel Edge/Node API route
// GET /api/emergency-numbers?lat=..&lng=..
// Returns { countryCode, countryName, police, ambulance, fire }

type Numbers = { police?: string; ambulance?: string; fire?: string };

const STATIC_NUMBERS: Record<string, Numbers> = {
  IN: { police: '100', ambulance: '102', fire: '101' },
  US: { police: '911', ambulance: '911', fire: '911' },
  GB: { police: '999', ambulance: '999', fire: '999' },
  AU: { police: '000', ambulance: '000', fire: '000' },
  CA: { police: '911', ambulance: '911', fire: '911' },
  SG: { police: '999', ambulance: '995', fire: '995' },
  AE: { police: '999', ambulance: '998', fire: '997' },
  EU: { police: '112', ambulance: '112', fire: '112' },
};

export default async function handler(req, res) {
  try {
    const lat = parseFloat((req.query.lat as string) || '');
    const lng = parseFloat((req.query.lng as string) || '');
    if (!isFinite(lat) || !isFinite(lng)) {
      res.status(400).json({ error: 'Invalid coordinates' });
      return;
    }
    // Reverse geocode via Nominatim to get country code
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=3&accept-language=en`;
    const r = await fetch(url, { headers: { 'User-Agent': 'Plan-a-Tour Emergency/1.0' } });
    const j = await r.json();
    const cc = (j?.address?.country_code || '').toUpperCase();
    const countryName = j?.address?.country || 'Unknown';
    const numbers = STATIC_NUMBERS[cc] || STATIC_NUMBERS['EU'];
    res.status(200).json({ countryCode: cc || 'EU', countryName, ...numbers });
  } catch (e: any) {
    res.status(200).json({ countryCode: 'EU', countryName: 'Unknown', police: '112', ambulance: '112', fire: '112' });
  }
}
