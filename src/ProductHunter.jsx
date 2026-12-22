import { useState } from "react";
import { supabase } from "./lib/supabase";

const rp = (n) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
const COLS = ["nama", "platform", "link", "harga", "komisi", "terjual", "rating", "folder"];
const empty = Object.fromEntries(COLS.map((c) => [c, c === "platform" ? "shopee" : ""]));
const digits = (v) => Number(String(v).replace(/\D/g, ""));
const decimal = (v) => Number(String(v).replace(",", ".").replace("%", ""));

// Angka Shopee: "81,3RB" -> 81300, "2RB+" -> 2000, "1,2JT" -> 1200000
const singkat = (v = "") => {
  const unit = /JT/i.test(v) ? 1e6 : /RB/i.test(v) ? 1e3 : 1;
  const n = v.replace(/[^\d.,]/g, "").replace(/\./g, "").replace(",", ".");
  return n === "" ? "" : Math.round(Number(n) * unit);
};

// Ubah baris CSV "Buat Link Massal" Shopee ke format aplikasi
export const fromShopee = (r) => !r["nama produk"] ? r : {
  nama: r["nama produk"], platform: "shopee", link: r["link komisi ekstra"],
  harga: String(singkat(r.harga)), komisi: r["komisi hingga"], komisiRp: digits(r.komisi),
  terjual: String(singkat(r.penjualan)), folder: "Shopee " + new Date().toLocaleDateString("id-ID"),
};

// Skor 0-100: komisi per item (40), jumlah terjual (35), rating (25)
// Tanpa rating (file Shopee tidak memuatnya), skor dihitung dari 75 poin lalu diskalakan
export const score = (p) => {
  const dasar = Math.min((p.commission_estimate || 0) / 10000, 1) * 40 +
    Math.min(Math.log10((p.sold || 0) + 1) / 4, 1) * 35;
  return Math.round(p.rating == null ? (dasar / 75) * 100 : dasar + Math.min(Math.max(p.rating - 4, 0), 1) * 25);
};

const SORTS = { "Skor tertinggi": score, "Komisi per item": (p) => p.commission_estimate || 0, "Paling laris": (p) => p.sold || 0 };

export function parseCsv(text) {
  const sep = text.split("\n")[0].includes(";") ? ";" : ",";
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], row = rows.at(-1);
    if (quoted) {
      if (c !== '"') row[row.length - 1] += c;
      else if (text[i + 1] === '"') { row[row.length - 1] += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  const [head, ...body] = rows.filter((r) => r.some((v) => v.trim()));
  const keys = head.map((h) => h.replace("\uFEFF", "").trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] || "").trim()])));
}

export async function saveProduct(f, id) {
  const price = digits(f.harga), rate = decimal(f.komisi);
  const row = {
    title: f.nama, price, commission_rate: rate, commission_estimate: f.komisiRp ?? Math.round((price * rate) / 100),
    sold: f.terjual === "" ? null : digits(f.terjual), rating: f.rating === "" ? null : decimal(f.rating),
    category: f.folder || null, status: "selected",
  };
  const res = await (id ? supabase.from("products").update(row).eq("id", id) : supabase.from("products").insert(row)).select("id").single();
  if (res.error) return res.error;
  const link = { platform: f.platform === "tiktok" ? "tiktok" : "shopee", tracking_url: f.link };
  const saved = id
    ? await supabase.from("affiliate_links").update(link).eq("product_id", id)
    : await supabase.from("affiliate_links").insert({ ...link, product_id: res.data.id });
  if (saved.error && !id) await supabase.from("products").delete().eq("id", res.data.id);
  return saved.error;
}

export default function ProductHunter({ products, onChange, onCopy, onPosted }) {
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("");
  const [sort, setSort] = useState("Skor tertinggi");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const folders = [...new Set(products.map((p) => p.category).filter(Boolean))];
  const shown = products
    .filter((p) => (!folder || p.category === folder) && p.title.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => SORTS[sort](b) - SORTS[sort](a));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const error = await saveProduct(form, editId);
    setNote(error ? error.message : "Produk disimpan.");
    if (!error) { setForm(empty); setEditId(null); await onChange(); }
    setBusy(false);
  }

  async function importCsv(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    const rows = parseCsv(await file.text());
    const links = new Set(products.map((p) => p.affiliate_links[0]?.tracking_url));
    const names = new Set(products.map((p) => p.title));
    let ok = 0, skipped = 0, last = "";
    for (const r of rows) {
      const row = fromShopee(r);
      const f = { ...empty, ...row, platform: (row.platform || "shopee").toLowerCase() };
      if (!f.nama || !f.link?.startsWith("http") || links.has(f.link) || names.has(f.nama)) { skipped++; continue; }
      const error = await saveProduct(f);
      if (error) { skipped++; last = error.message; } else { ok++; links.add(f.link); names.add(f.nama); }
    }
    setNote(`${ok} produk masuk, ${skipped} dilewati. ${last}`);
    await onChange();
    setBusy(false);
  }

  function exportCsv() {
    const cell = (v) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
    const rows = shown.map((p) => [p.title, p.affiliate_links[0]?.platform, p.affiliate_links[0]?.tracking_url,
      p.price, p.commission_rate, p.sold, p.rating, p.category].map(cell).join(";"));
    const url = URL.createObjectURL(new Blob(["\uFEFF" + [COLS.join(";"), ...rows].join("\n")], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: "produk.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function edit(p) {
    const l = p.affiliate_links[0];
    setForm({ nama: p.title, platform: l?.platform ?? "shopee", link: l?.tracking_url ?? "", harga: String(p.price ?? ""),
      komisi: String(p.commission_rate ?? ""), terjual: String(p.sold ?? ""), rating: String(p.rating ?? ""), folder: p.category ?? "" });
    setEditId(p.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function archive(p) {
    const { error } = await supabase.from("products").update({ status: "archived" }).eq("id", p.id);
    setNote(error ? error.message : "Produk diarsipkan.");
    await onChange();
  }

  const field = (key, label, props) => (
    <label>{label}<input value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} /></label>
  );

  return (
    <>
      {note && <p className="message" role="status">{note}</p>}
      <form className="card grid" onSubmit={submit}>
        {field("nama", "Nama produk", { required: true })}
        <label>Platform<select value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
          <option value="shopee">Shopee</option><option value="tiktok">TikTok</option></select></label>
        {field("link", "Link affiliate", { type: "url", required: true })}
        {field("harga", "Harga (Rp)", { inputMode: "numeric", required: true })}
        {field("komisi", "Komisi (%)", { type: "number", min: 0, max: 100, step: "0.01", required: true })}
        {field("terjual", "Terjual", { inputMode: "numeric" })}
        {field("rating", "Rating (0-5)", { type: "number", min: 0, max: 5, step: "0.1" })}
        {field("folder", "Folder", { list: "folders" })}
        <datalist id="folders">{folders.map((f) => <option key={f} value={f} />)}</datalist>
        <div><button disabled={busy}>{editId ? "Simpan perubahan" : "Tambah produk"}</button>{" "}
          {editId && <button type="button" onClick={() => { setEditId(null); setForm(empty); }}>Batal</button>}</div>
      </form>

      <div className="card">
        <div className="grid">
          <label>Cari<input value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <label>Folder<select value={folder} onChange={(e) => setFolder(e.target.value)}>
            <option value="">Semua</option>{folders.map((f) => <option key={f}>{f}</option>)}</select></label>
          <label>Urutkan<select value={sort} onChange={(e) => setSort(e.target.value)}>
            {Object.keys(SORTS).map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Impor CSV<input type="file" accept=".csv" disabled={busy} onChange={importCsv} /></label>
        </div>
        <button type="button" onClick={exportCsv}>Ekspor CSV</button>
        <p className="muted">{shown.length} produk. Kolom CSV: {COLS.join(", ")}</p>
        <div className="scroll">
          <table>
            <thead><tr>{["Produk", "Harga", "Terjual", "Rating", "Komisi", "Skor", "Aksi"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {shown.map((p) => {
                const s = score(p), link = p.affiliate_links[0];
                return (
                  <tr key={p.id}>
                    <td><strong>{p.title}</strong><br /><span className="muted">{link?.platform} · {p.category || "tanpa folder"}</span></td>
                    <td>{rp(p.price)}</td>
                    <td>{p.sold ?? "-"}</td>
                    <td>{p.rating ?? "-"}</td>
                    <td>{rp(p.commission_estimate)}<br /><span className="muted">{p.commission_rate}%</span></td>
                    <td><strong>{s}</strong><br /><span className="muted">{s >= 75 ? "Sangat potensial" : s >= 55 ? "Potensial" : "Uji dulu"}</span></td>
                    <td className="row">
                      {link && <a href={link.tracking_url} target="_blank" rel="noreferrer">Buka</a>}
                      <button onClick={() => onCopy(p)}>Caption</button>
                      <button onClick={() => onPosted(p)}>Posted</button>
                      <button onClick={() => edit(p)}>Ubah</button>
                      <button onClick={() => archive(p)}>Arsip</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
