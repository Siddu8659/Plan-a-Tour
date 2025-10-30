// @ts-nocheck
import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    const { q, state } = (req.method === 'GET' ? req.query : req.body) as { q?: string; state?: string };
    const query = (Array.isArray(q) ? q[0] : q) || '';
    const st = (Array.isArray(state) ? state[0] : state) || '';
    if (!query || !st) return res.status(200).json({ results: [] });

    const params = new URLSearchParams({
      q: `${query}, ${st}, India`,
      format: 'json',
      addressdetails: '1',
      limit: '25',
      countrycodes: 'in',
      dedupe: '1',
      'accept-language': 'en',
    });

    const resp = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: { 'Accept': 'application/json', 'User-Agent': 'Plan-a-Tour1/1.0 (contact@example.com)' },
    });
    if (!resp.ok) return res.status(200).json({ results: [] });
    const data = await resp.json();
    const arr = Array.isArray(data) ? data : [];
    const filtered = arr.filter((item: any) => {
      const addr = item.address || {};
      const st2 = (addr.state || addr.region || addr.county || '').toString();
      const disp = (item.display_name || '').toString();
      return st2.toLowerCase().includes(st.toLowerCase()) || disp.toLowerCase().includes(st.toLowerCase());
    });
    const priority = new Set(['city','town','village','municipality','suburb','hamlet','county','district']);
    const ranked = (filtered.length > 0 ? filtered : arr).sort((a: any, b: any) => {
      const at = (a.type || '').toString();
      const bt = (b.type || '').toString();
      const ai = priority.has(at) ? 0 : 1;
      const bi = priority.has(bt) ? 0 : 1;
      return ai - bi;
    });
    const results = ranked.slice(0, 25).map((it: any) => ({ display: it.display_name as string }));
    return res.status(200).json({ results });
  } catch (e) {
    return res.status(200).json({ results: [] });
  }
}
