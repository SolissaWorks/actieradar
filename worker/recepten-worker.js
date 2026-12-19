// Actieradar: tussenstation voor "Radar bedenkt" (Cloudflare Worker)
// De sleutel staat NIET in deze code: zet hem in Cloudflare als geheim "ANTHROPIC_API_KEY".
// Optioneel: koppel een KV-namespace als "LIMIET" voor een maximum per bezoeker per dag.

const TOEGESTAAN = ["https://actieradar.online", "https://www.actieradar.online"];
const PER_DAG = 5;            // recepten per bezoeker per dag (alleen met KV "LIMIET")
const MODEL = "claude-haiku-5-5";
const MAX_TOKENS = 3000;

const SYSTEEM =
  "Je bent Radar, de kookhulp van de app Actieradar. Je schrijft alleen goedkope, eenvoudige recepten " +
  "in het Nederlands en antwoordt uitsluitend met de JSON die de opdracht vraagt. Gebruik nooit alcohol. " +
  "Gaat de opdracht niet over koken of recepten, antwoord dan alleen met: {\"recepten\":[]}";

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": TOEGESTAAN.includes(origin) ? origin : TOEGESTAAN[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };
}

function antwoord(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...cors(origin) },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
    if (request.method !== "POST") return antwoord({ fout: "alleen POST" }, 405, origin);
    if (!TOEGESTAAN.includes(origin)) return antwoord({ fout: "niet toegestaan" }, 403, origin);
    if (!env.ANTHROPIC_API_KEY) return antwoord({ fout: "sleutel ontbreekt" }, 500, origin);

    // Maximum per bezoeker per dag (alleen als KV "LIMIET" gekoppeld is)
    if (env.LIMIET) {
      const ip = request.headers.get("CF-Connecting-IP") || "onbekend";
      const sleutel = new Date().toISOString().slice(0, 10) + ":" + ip;
      const n = parseInt((await env.LIMIET.get(sleutel)) || "0", 10);
      if (n >= PER_DAG) return antwoord({ fout: "limiet" }, 429, origin);
      await env.LIMIET.put(sleutel, String(n + 1), { expirationTtl: 60 * 60 * 26 });
    }

    let prompt = "";
    try {
      const b = await request.json();
      prompt = String((b && b.prompt) || "").slice(0, 12000);
    } catch (e) {}
    if (!prompt) return antwoord({ fout: "lege vraag" }, 400, origin);

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: SYSTEEM,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!r.ok) return antwoord({ fout: "AI-dienst gaf een fout" }, 502, origin);
    const j = await r.json();
    const text = (j.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
    return antwoord({ text }, 200, origin);
  },
};
