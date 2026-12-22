import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import ContentFactory from "./ContentFactory.jsx";
import VideoMaker from "./VideoMaker.jsx";

const rp = (n) => "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD lokal
const emptyProduct = { title: "", platform: "shopee", url: "", price: "", rate: "" };

export default function Dashboard() {
  const [products, setProducts] = useState([]);
  const [posts, setPosts] = useState([]);
  const [commissions, setCommissions] = useState([]);
  const [form, setForm] = useState(emptyProduct);
  const [komisi, setKomisi] = useState({ platform: "shopee", amount: "", status: "estimated" });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const [p, l, c] = await Promise.all([
      supabase.from("products").select("*, affiliate_links(platform, tracking_url)")
        .neq("status", "archived").order("commission_estimate", { ascending: false, nullsFirst: false }),
      supabase.from("publication_logs").select("id").eq("status", "published").gte("published_at", weekAgo),
      supabase.from("commission_records").select("*").gte("order_date", today().slice(0, 8) + "01"),
    ]);
    const error = p.error || l.error || c.error;
    if (error) return setNote(error.message);
    setProducts(p.data);
    setPosts(l.data);
    setCommissions(c.data);
  }
  useEffect(() => { load(); }, []);

  async function run(action, success) {
    setBusy(true);
    const { error } = await action();
    setNote(error ? error.message : success);
    if (!error) await load();
    setBusy(false);
    return !error;
  }

  async function addProduct(e) {
    e.preventDefault();
    const price = Number(form.price), rate = Number(form.rate);
    const ok = await run(async () => {
      const { data, error } = await supabase.from("products").insert({
        title: form.title, price, commission_rate: rate,
        commission_estimate: Math.round((price * rate) / 100), status: "selected",
      }).select("id").single();
      if (error) return { error };
      const link = await supabase.from("affiliate_links")
        .insert({ product_id: data.id, platform: form.platform, tracking_url: form.url });
      if (link.error) await supabase.from("products").delete().eq("id", data.id);
      return link;
    }, "Produk disimpan.");
    if (ok) setForm(emptyProduct);
  }

  async function copyCaption(p) {
    const link = p.affiliate_links[0]?.tracking_url ?? "";
    const text = `${p.title}\nCek harga terbaru di sini: ${link}\n\n#affiliate #racun${p.affiliate_links[0]?.platform ?? ""}`;
    try {
      await navigator.clipboard.writeText(text);
      setNote("Caption disalin.");
    } catch {
      setNote("Gagal menyalin. Izinkan akses clipboard di browser.");
    }
  }

  const markPosted = (p) => run(() => supabase.from("publication_logs").insert({
    platform: p.affiliate_links[0]?.platform ?? "shopee", status: "published",
    published_at: new Date().toISOString(), notes: p.title,
  }), "Posting dicatat.");

  async function addCommission(e) {
    e.preventDefault();
    const amount = Number(komisi.amount);
    const ok = await run(() => supabase.from("commission_records").insert({
      platform: komisi.platform, status: komisi.status, order_date: today(),
      estimated_amount: amount, validated_amount: komisi.status === "validated" ? amount : 0,
    }), "Komisi dicatat.");
    if (ok) setKomisi({ ...komisi, amount: "" });
  }

  const sum = (key) => commissions.filter((c) => c.status !== "cancelled").reduce((t, c) => t + Number(c[key]), 0);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const platformOptions = <><option value="shopee">Shopee</option><option value="tiktok">TikTok</option></>;

  return (
    <>
      <div className="notice">
        Posting 7 hari terakhir: <strong>{posts.length} / 14</strong><br />
        Estimasi komisi bulan ini: <strong>{rp(sum("estimated_amount"))}</strong><br />
        Tervalidasi: <strong>{rp(sum("validated_amount"))}</strong>
      </div>
      {note && <p className="message" role="status">{note}</p>}

      <ContentFactory products={products} onPosted={load} />

      <VideoMaker />

      <h2>Tambah produk</h2>
      <form onSubmit={addProduct}>
        <label>Nama produk<input value={form.title} onChange={set("title")} required /></label>
        <label>Platform<select value={form.platform} onChange={set("platform")}>{platformOptions}</select></label>
        <label>Link affiliate<input type="url" value={form.url} onChange={set("url")} required /></label>
        <label>Harga (angka saja)<input type="number" min="0" value={form.price} onChange={set("price")} required /></label>
        <label>Komisi (%)<input type="number" min="0" max="100" step="0.1" value={form.rate} onChange={set("rate")} required /></label>
        <button disabled={busy}>Simpan produk</button>
      </form>

      <h2>Produk (komisi per item terbesar di atas)</h2>
      {products.length === 0 && <p className="muted">Belum ada produk.</p>}
      {products.map((p) => (
        <div className="notice" key={p.id}>
          <strong>{p.title}</strong><br />{rp(p.commission_estimate)} per item<br />
          <button onClick={() => copyCaption(p)}>Salin caption</button>{" "}
          <button disabled={busy} onClick={() => markPosted(p)}>Sudah posting</button>
        </div>
      ))}

      <h2>Catat komisi</h2>
      <form onSubmit={addCommission}>
        <label>Platform<select value={komisi.platform} onChange={(e) => setKomisi({ ...komisi, platform: e.target.value })}>{platformOptions}</select></label>
        <label>Status<select value={komisi.status} onChange={(e) => setKomisi({ ...komisi, status: e.target.value })}>
          <option value="estimated">Estimasi</option><option value="validated">Tervalidasi</option>
        </select></label>
        <label>Jumlah (Rp)<input type="number" min="0" value={komisi.amount} onChange={(e) => setKomisi({ ...komisi, amount: e.target.value })} required /></label>
        <button disabled={busy}>Simpan komisi</button>
      </form>
    </>
  );
}
