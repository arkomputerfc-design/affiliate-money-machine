import { useState } from "react";
import { supabase } from "./lib/supabase";
import { score } from "./ProductHunter.jsx";
import VideoMaker from "./VideoMaker.jsx";

const template = (title) => {
  const nama = title.replace(/^tidak dikirim secara terpisah\s*-\s*|\[[^\]]*\]|\([^)]*\)/gi, "")
    .trim().split(/\s+/).slice(0, 4).join(" ");
  return { hook: `Lagi cari ${nama}?`.slice(0, 60), teks2: "Cek detailnya dulu", teks3: "Link ada di bawah",
    naskah: `1. Tunjukkan masalah atau kebutuhan.\n2. Perlihatkan ${nama} dari dekat.\n3. Demo cara pakai, lalu ajak cek link.`,
    caption: `${title}\nCek harga terbaru lewat link. #affiliate` };
};
const FIELDS = [["hook", "Hook (teks foto 1)"], ["teks2", "Teks foto 2"], ["teks3", "Teks foto 3"], ["naskah", "Naskah"], ["caption", "Caption"]];

export default function Studio({ products, onPosted }) {
  const [id, setId] = useState("");
  const [facts, setFacts] = useState("");
  const [draft, setDraft] = useState(null);
  const [checked, setChecked] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const ranked = [...products].sort((a, b) => score(b) - score(a));
  const product = ranked.find((p) => p.id === id);
  const link = product?.affiliate_links[0];

  async function generate() {
    setBusy(true);
    setNote("Menyusun naskah...");
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/naskah", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${data.session.access_token}` },
        body: JSON.stringify({ title: product.title, facts }),
      });
      const body = await res.json().catch(() => {
        throw new Error(`server membalas ${res.status}, cek Logs di Vercel`);
      });
      if (!res.ok) throw new Error(body.error);
      setDraft({ ...template(product.title), ...body });
      setNote("Naskah dari AI siap. Baca dan betulkan dulu.");
    } catch (error) {
      setDraft(template(product.title));
      setNote(`AI gagal (${error.message}). Dipakai template.`);
    }
    setChecked(false);
    setBusy(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${draft.caption}\n${link?.tracking_url ?? ""}`);
      setNote("Caption dan link disalin.");
    } catch {
      setNote("Gagal menyalin. Izinkan akses clipboard.");
    }
  }

  async function posted() {
    setBusy(true);
    const platform = link?.platform ?? "shopee";
    const idea = await supabase.from("content_ideas").insert({ product_id: id, platform, content_type: "short_video",
      hook: draft.hook, script: draft.naskah, caption: draft.caption, status: "used" });
    const log = idea.error ? idea : await supabase.from("publication_logs").insert({
      platform, status: "published", published_at: new Date().toISOString(), notes: product.title });
    setNote(log.error ? log.error.message : "Posting dicatat. Lanjut produk berikutnya.");
    if (!log.error) { setDraft(null); setId(""); await onPosted(); }
    setBusy(false);
  }

  return (
    <>
      <div className="card">
        <h2>1. Pilih produk</h2>
        <label>Diurutkan dari skor tertinggi
          <select value={id} onChange={(e) => { setId(e.target.value); setDraft(null); }}>
            <option value="">Pilih produk</option>
            {ranked.map((p) => <option key={p.id} value={p.id}>{score(p)} · {p.title.slice(0, 60)}</option>)}
          </select>
        </label>
        <label>Fakta produk (opsional)<textarea rows="2" value={facts} onChange={(e) => setFacts(e.target.value)} /></label>
        <button disabled={!product || busy} onClick={generate}>Buat naskah</button>
        {note && <p className="message" role="status">{note}</p>}
      </div>

      {draft && product && (
        <>
          <div className="card">
            <h2>2. Periksa naskah</h2>
            {FIELDS.map(([key, label]) => (
              <label key={key}>{label}<textarea rows={key === "naskah" ? 5 : 2} value={draft[key]}
                onChange={(e) => { setDraft({ ...draft, [key]: e.target.value }); setChecked(false); }} /></label>
            ))}
          </div>
          <div className="card">
            <h2>3. Video</h2>
            <VideoMaker key={id} initial={[draft.hook, draft.teks2, draft.teks3, "", ""]} />
          </div>
          <div className="card">
            <h2>4. Posting</h2>
            <label><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /> Harga, link, dan klaim sudah saya cek</label>
            <button disabled={!checked} onClick={copy}>Salin caption + link</button>{" "}
            <button disabled={!checked || busy} onClick={posted}>Sudah posting</button>
          </div>
        </>
      )}
    </>
  );
}
