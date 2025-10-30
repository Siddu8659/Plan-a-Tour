// @ts-nocheck
// Deno - Supabase Edge Function
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

function corsHeaders(origin?: string) {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Content-Type": "application/json",
  } as Record<string, string>;
}

serve(async (req) => {
  const origin = req.headers.get("origin") || "*";

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }

  try {
    const url = new URL(req.url);
    let q = "";
    let state = "";
    if (req.method === "GET") {
      q = url.searchParams.get("q") || "";
      state = url.searchParams.get("state") || "";
    } else {
      const body = await req.json().catch(() => ({}));
      q = body.q || body.query || "";
      state = body.state || "";
    }

    if (!q || !state) {
      return new Response(JSON.stringify({ results: [] }), { headers: corsHeaders(origin), status: 200 });
    }

    const params = new URLSearchParams({
      q: `${q}, ${state}, India`,
      format: "json",
      addressdetails: "1",
      limit: "25",
      countrycodes: "in",
      dedupe: "1",
      "accept-language": "en",
      extratags: "1",
      namedetails: "1",
    });

    const nomi = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: {
        // You cannot set User-Agent from browsers, but from the edge function we can provide a contact string.
        "User-Agent": "Plan-a-Tour1/1.0 (support@example.com)",
        Accept: "application/json",
      },
    });
    if (!nomi.ok) {
      return new Response(JSON.stringify({ results: [] }), { headers: corsHeaders(origin), status: 200 });
    }
    const data = await nomi.json();
    const rows = Array.isArray(data) ? data : [];
    const filtered = rows.filter((item: any) => {
      const addr = item.address || {};
      const st = (addr.state || addr.region || addr.county || "").toString();
      const disp = (item.display_name || "").toString();
      const matchState = st.toLowerCase().includes(state.toLowerCase());
      const matchInDisplay = disp.toLowerCase().includes(state.toLowerCase());
      return matchState || matchInDisplay;
    });
    const priority = new Set(["city", "town", "village", "municipality", "suburb", "hamlet", "county", "district"]);
    const ranked = (filtered.length > 0 ? filtered : rows).sort((a: any, b: any) => {
      const at = (a.type || '').toString();
      const bt = (b.type || '').toString();
      const ai = priority.has(at) ? 0 : 1;
      const bi = priority.has(bt) ? 0 : 1;
      return ai - bi;
    });
    const results = ranked.slice(0, 25).map((it: any) => ({ display: it.display_name as string }));

    return new Response(JSON.stringify({ results }), { headers: corsHeaders(origin), status: 200 });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ results: [] }), { headers: corsHeaders(), status: 200 });
  }
});
