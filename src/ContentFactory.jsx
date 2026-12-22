import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";

const empty = { id: null, productId: "", hook: "", script: "", caption: "" };
const CHECKS = ["Harga masih benar", "Link membuka produk yang tepat", "Klaim jujur dan bisa dibuktikan", "Foto/video boleh dipakai"];

const STYLES = {
  "Problem → Solusi": "Buka dengan masalah yang sering dialami, lalu tunjukkan bagaimana produk membantu.",
  "Cerita pengalaman": "Ceritakan secara urut: situasi, mencoba produk, hasilnya.",
  "Review jujur": "Sebutkan kelebihan, kekurangan, dan cocok untuk siapa.",
  "3 alasan": "Berikan tiga alasan singkat untuk mempertimbangkan produk ini.",
  "Demo cara pakai": "Tunjukkan langkah pemakaian per adegan.",
};

export default function ContentFactory({ products, onPosted }) {
  const [ideas, setIdeas] = useState([]);
  const [form, setForm] = useState(empty);
  const [checked, setChecked] = useState({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState(Object.keys(STYLES)[0]);
  const [facts, setFacts] = useState("");

  async function load() {
    const { data, error } = await supabase.from("content_ideas").select("*")
      .in("status", ["draft", "approved"]).order("created_at", { ascending: false });
    if (error) setNote(error.message);
    else setIdeas(data);
  }
  useEffect(() => { load(); }, []);

  const product = (id) => products.find((p) => p.id === id);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function copy(value, success) {
    try {
      await navigator.clipboard.writeText(value);
      setNote(success);
    } catch {
      setNote("Gagal menyalin. Izinkan akses clipboard.");
    }
  }

  function copyPrompt() {
    const p = product(form.productId);
    if (!p) return setNote("Pilih produk dulu.");
    copy(`Buat 3 variasi konten video pendek 15-30 detik dalam bahasa Indonesia santai untuk produk "${p.title}" (harga sekitar Rp${Number(p.price).toLocaleString("id-ID")}).
Gaya: ${style}. ${STYLES[style]}
Fakta dan pengalaman saya: ${facts.trim() || "belum ada. Jangan menulis seolah-olah saya sudah memakai produk ini; jangan pakai gaya cerita pengalaman pribadi."}
Tiap variasi berisi: HOOK (maksimal 8 kata), NASKAH per adegan, CAPTION dengan CTA dan tagar #affiliate.
Jangan mengarang fitur, testimoni, diskon, atau klaim yang tidak saya berikan.`, "Prompt disalin. Tempel ke chatbot AI, lalu salin hasil terbaik ke sini.");
  }

  async function run(action, success) {
    setBusy(true);
    const { error } = await action();
    setNote(error ? error.message : success);
    await load();
    setBusy(false);
    return !error;
  }

  async function save(e) {
    e.preventDefault();
    const row = {
      product_id: form.productId,
      platform: product(form.productId)?.affiliate_links[0]?.platform ?? "both",
      content_type: "short_video",
      hook: form.hook, script: form.script, caption: form.caption,
      status: "draft", // setiap perubahan harus disetujui ulang
    };
    const ok = await run(() => form.id
      ? supabase.from("content_ideas").update(row).eq("id", form.id)
      : supabase.from("content_ideas").insert(row), "Draf disimpan.");
    if (ok) {
      setChecked({ ...checked, [form.id]: [] });
      setForm(empty);
    }
  }

  const setStatus = (id, status, message) =>
    run(() => supabase.from("content_ideas").update({ status }).eq("id", id), message);

  async function posted(idea) {
    const ok = await run(async () => {
      const log = await supabase.from("publication_logs").insert({
        platform: idea.platform === "both" ? "shopee" : idea.platform, status: "published",
        published_at: new Date().toISOString(), notes: idea.hook,
      });
      if (log.error) return log;
      return supabase.from("content_ideas").update({ status: "used" }).eq("id", idea.id);
    }, "Posting dicatat.");
    if (ok) onPosted();
  }

  const toggle = (id, n) => {
    const list = checked[id] ?? [];
    setChecked({ ...checked, [id]: list.includes(n) ? list.filter((x) => x !== n) : [...list, n] });
  };

  return (
    <>
      <h2>Content Factory</h2>
      {note && <p className="message" role="status">{note}</p>}
      <form onSubmit={save}>
        <label>Produk
          <select value={form.productId} onChange={set("productId")} required>
            <option value="">Pilih produk</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
        <label>Gaya naskah
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            {Object.keys(STYLES).map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label>Fakta dan pengalaman Anda
          <textarea rows="3" value={facts} onChange={(e) => setFacts(e.target.value)} placeholder="Contoh: sudah dipakai 1 minggu, ringan, tapi kabelnya pendek" />
        </label>
        <button type="button" onClick={copyPrompt}>Salin prompt AI</button>
        <label>Hook<input value={form.hook} onChange={set("hook")} required /></label>
        <label>Naskah<textarea rows="5" value={form.script} onChange={set("script")} required /></label>
        <label>Caption<textarea rows="3" value={form.caption} onChange={set("caption")} required /></label>
        <button disabled={busy}>{form.id ? "Simpan perubahan" : "Simpan draf"}</button>
      </form>

      <h2>Approval Center</h2>
      {ideas.length === 0 && <p className="muted">Belum ada konten.</p>}
      {ideas.map((idea) => {
        const p = product(idea.product_id);
        const link = p?.affiliate_links[0]?.tracking_url;
        return (
          <div className="notice" key={idea.id}>
            <strong>{idea.status === "approved" ? "DISETUJUI" : "DRAF"} · {idea.hook}</strong>
            <p className="muted">{p?.title ?? "Produk tidak tersedia"} {link && <a href={link} target="_blank" rel="noreferrer">cek link</a>}</p>
            <p style={{ whiteSpace: "pre-wrap" }}>{idea.script}{"\n\n"}{idea.caption}</p>
            {idea.status === "draft" ? (
              <>
                {CHECKS.map((c, n) => (
                  <label key={c}><input type="checkbox" style={{ width: "auto", display: "inline", marginRight: 8 }}
                    checked={(checked[idea.id] ?? []).includes(n)} onChange={() => toggle(idea.id, n)} />{c}</label>
                ))}
                <button disabled={busy || (checked[idea.id]?.length ?? 0) < CHECKS.length}
                  onClick={() => setStatus(idea.id, "approved", "Konten disetujui.")}>Setujui</button>{" "}
              </>
            ) : (
              <>
                <button onClick={() => copy(`${idea.caption}\n${link ?? ""}`, "Caption disalin.")}>Salin caption</button>{" "}
                <button disabled={busy} onClick={() => posted(idea)}>Sudah posting</button>{" "}
              </>
            )}
            <button onClick={() => {
              setForm({ id: idea.id, productId: idea.product_id ?? "", hook: idea.hook ?? "", script: idea.script ?? "", caption: idea.caption ?? "" });
              setNote("Ubah di formulir Content Factory, lalu simpan.");
            }}>Edit</button>{" "}
            <button disabled={busy} onClick={() => setStatus(idea.id, "rejected", "Konten ditolak.")}>Tolak</button>
          </div>
        );
      })}
    </>
  );
}
