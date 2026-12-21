import { useEffect, useState } from "react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

export default function App() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function signIn(event) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setMessage(error ? error.message : "Berhasil masuk.");
    setBusy(false);
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    setMessage(error ? error.message : "Anda sudah keluar.");
  }

  if (!isSupabaseConfigured) {
    return (
      <main className="shell">
        <section className="panel">
          <p className="eyebrow">FASE 1 · FOUNDATION</p>
          <h1>Affiliate Money Machine</h1>
          <p>Hubungkan proyek ini ke Supabase untuk mulai menggunakan dashboard.</p>
          <div className="notice">Salin <code>.env.example</code> menjadi <code>.env</code>, lalu isi URL dan publishable/anon key dari Supabase.</div>
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <section className="panel">
        <p className="eyebrow">FASE 1 · FOUNDATION</p>
        <h1>Affiliate Money Machine</h1>
        <p className="muted">Dashboard pribadi untuk riset produk, konten, kampanye, dan komisi Shopee + TikTok.</p>
        {session ? (
          <>
            <div className="notice">Terautentikasi sebagai <strong>{session.user.email}</strong>.</div>
            <p className="muted">Fondasi koneksi Supabase aktif. Modul produk dan kampanye akan dibangun pada fase berikutnya.</p>
            <button onClick={signOut}>Keluar</button>
          </>
        ) : (
          <form onSubmit={signIn}>
            <label>Email akun Supabase</label>
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <label>Password</label>
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <button disabled={busy}>{busy ? "Memproses..." : "Masuk"}</button>
          </form>
        )}
        {message && <p className="message">{message}</p>}
      </section>
    </main>
  );
}