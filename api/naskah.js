// Server Vercel: kunci Gemini tidak pernah dikirim ke browser
export default async function handler(req, res) {
  try {
    return await buatNaskah(req, res);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: `Server: ${error.message} ${error.cause?.message || ""}` });
  }
}

async function buatNaskah(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Gunakan POST." });
  const url = (process.env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const anon = (process.env.VITE_SUPABASE_ANON_KEY || "").trim();
  if (!url || !anon) return res.status(500).json({ error: "Variabel Supabase tidak terbaca di server Vercel." });
  const auth = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: anon, authorization: req.headers.authorization || "" },
  });
  if (!auth.ok) return res.status(401).json({ error: "Silakan login ulang." });
  const { title = "", facts = "" } = req.body || {};
  const prompt = `Buat konten video pendek 15 detik berbahasa Indonesia santai.
Produk: ${String(title).slice(0, 300)}
Fakta dari pembuat: ${String(facts).slice(0, 500) || "tidak ada"}
Jangan mengarang fitur, testimoni, diskon, atau pengalaman memakai.
Balas JSON dengan kunci: hook (maks 8 kata), teks2 (maks 8 kata), teks3 (ajakan, maks 8 kata), naskah (per adegan), caption (tanpa link, sertakan #affiliate).`;
  // Dicoba berurutan; penyedia tanpa API key dilewati
  const providers = [["Groq", process.env.GROQ_API_KEY, groq], ["Gemini", process.env.GEMINI_API_KEY, gemini]].filter(([, key]) => key);
  if (!providers.length) return res.status(500).json({ error: "Isi GROQ_API_KEY di Vercel." });
  const errors = [];
  for (const [name, key, call] of providers) {
    try {
      return res.status(200).json(JSON.parse(await call(key, prompt)));
    } catch (error) {
      errors.push(`${name}: ${error.message}`);
    }
  }
  return res.status(502).json({ error: errors.join(" | ") });
}

async function post(url, headers, body) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error?.message || `status ${r.status}`);
  return data;
}

async function groq(key, prompt) {
  const data = await post("https://api.groq.com/openai/v1/chat/completions", { authorization: `Bearer ${key}` }, {
    model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
    messages: [{ role: "user", content: prompt }],
    response_format: { type: "json_object" },
  });
  return data.choices[0].message.content;
}

async function gemini(key, prompt) {
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const data = await post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { "x-goog-api-key": key },
    { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json" } });
  return data.candidates[0].content.parts[0].text;
}
