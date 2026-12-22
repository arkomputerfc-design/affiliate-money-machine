import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { parseCsv, fromShopee, saveProduct, score } from "./ProductHunter.jsx";

const rp = (n) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
const nilai = (r) => score({ commission_estimate: r.commission, sold: r.sold });

// Waktu ekspor diambil dari nama file Shopee, supaya file yang sama tidak terhitung dua kali
function waktuFile(file) {
  const m = file.name.match(/(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/);
  return new Date(m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : file.lastModified).toISOString();
}

export default function Trend({ products, onProduce }) {
  const [rows, setRows] = useState([]);
  const [made, setMade] = useState(new Set());
  const [filter, setFilter] = useState("Semua");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    let all = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from("product_snapshots").select("*")
        .order("captured_at", { ascending: false }).order("item_id").range(from, from + 999);
      if (error) return setNote(error.message);
      all = all.concat(data);
      if (data.length < 1000) break;
    }
    setRows(all);
    const [ideas, logs] = await Promise.all([
      supabase.from("content_ideas").select("products(title)").neq("status", "rejected"),
      supabase.from("publication_logs").select("notes"),
    ]);
    setMade(new Set([...(ideas.data ?? []).map((i) => i.products?.title), ...(logs.data ?? []).map((l) => l.notes)]));
  }
  useEffect(() => { load(); }, [products]);

  async function importFile(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    const captured_at = waktuFile(file);
    const data = parseCsv(await file.text()).filter((r) => r["id produk"]).map((r) => {
      const f = fromShopee(r);
      return { item_id: r["id produk"], captured_at, title: f.nama, link: f.link, price: Number(f.harga) || 0,
        sold: Number(f.terjual) || 0, commission: f.komisiRp, rate: parseFloat(f.komisi) || 0 };
    });
    if (!data.length) setNote("Ini bukan file Buat Link Massal Shopee.");
    else {
      const { error } = await supabase.from("product_snapshots")
        .upsert(data, { onConflict: "user_id,item_id,captured_at", ignoreDuplicates: true });
      setNote(error ? error.message : `${data.length} produk dicatat.`);
      await load();
    }
    setBusy(false);
  }

  const history = new Map();
  rows.forEach((r) => history.set(r.item_id, [...(history.get(r.item_id) ?? []), r]));
  const batches = new Set(rows.map((r) => r.captured_at)).size;
  const items = [...history.values()].map(([now, before]) => ({
    ...now,
    naik: before ? now.sold - before.sold : 0,
    baru: !before && batches > 1 && now.captured_at === rows[0].captured_at,
    ubah: before ? now.commission - before.commission : 0,
  })).sort((a, b) => b.naik - a.naik || nilai(b) - nilai(a));

  const FILTERS = { "Semua": () => true, "Sedang naik": (i) => i.naik > 0, "Baru muncul": (i) => i.baru, "Komisi berubah": (i) => i.ubah !== 0 };
  const saran = items.filter((i) => !made.has(i.title) && i.sold > 0).slice(0, 3);
  const shown = items.filter(FILTERS[filter]);

  async function produce(item) {
    setBusy(true);
    if (!products.some((p) => p.title === item.title)) {
      const error = await saveProduct({ nama: item.title, platform: "shopee", link: item.link, harga: String(item.price),
        komisi: String(item.rate), komisiRp: item.commission, terjual: String(item.sold), rating: "", folder: "Produksi" });
      if (error) { setBusy(false); return setNote(error.message); }
    }
    await onProduce();
    setBusy(false);
  }

  const info = (i) => (
    <>
      <strong>{i.title}</strong><br />
      <span className="muted">{rp(i.commission)} · terjual {i.sold.toLocaleString("id-ID")}
        {i.naik > 0 && ` · naik ${i.naik.toLocaleString("id-ID")}`}{i.baru && " · baru"}
        {i.ubah !== 0 && ` · komisi ${i.ubah > 0 ? "+" : "-"}${rp(Math.abs(i.ubah))}`}</span>
    </>
  );
  const actions = (i) => (
    <div className="row">
      <a href={i.link} target="_blank" rel="noreferrer">Buka</a>
      <button disabled={busy} onClick={() => produce(i)}>Produksi</button>
    </div>
  );

  return (
    <>
      {note && <p className="message" role="status">{note}</p>}
      <div className="card">
        <label>Impor file Shopee (Buat Link Massal)<input type="file" accept=".csv" disabled={busy} onChange={importFile} /></label>
        <p className="muted">{items.length} produk dipantau dari {batches} impor. Tren terlihat mulai impor kedua.</p>
      </div>

      <div className="card">
        <h2>Saran produksi</h2>
        {saran.length === 0 && <p className="muted">Belum ada saran. Impor file dulu.</p>}
        {saran.map((i) => <div className="notice" key={i.item_id}>{info(i)}{actions(i)}</div>)}
      </div>

      <div className="card">
        <label>Tampilkan<select value={filter} onChange={(e) => setFilter(e.target.value)}>
          {Object.keys(FILTERS).map((f) => <option key={f}>{f}</option>)}</select></label>
        <div className="scroll">
          <table><tbody>
            {shown.map((i) => <tr key={i.item_id}><td>{info(i)}</td><td>{actions(i)}</td></tr>)}
          </tbody></table>
        </div>
      </div>
    </>
  );
}
