import { useEffect, useState } from "react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import Dashboard from "./Dashboard.jsx";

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

  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("theme") || "dark"; } catch { return "dark"; }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("theme", theme); } catch { /* penyimpanan diblokir */ }
  }, [theme]);

  const toggle = (
    <button type="button" className="ghost" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
      {theme === "dark" ? "☀️ Light" : "🌙 Dark"}
    </button>
  );

  if (session) {
    return (
      <div className="app">
        <header className="topbar">
          <strong>Affiliate Money Machine</strong>
          <div className="actions">
            <span className="muted email">{session.user.email}</span>
            {toggle}
            <button type="button" className="ghost" onClick={signOut}>Keluar</button>
          </div>
        </header>
        <Dashboard />
      </div>
    );
  }

  return (
    <main className="login">
      <section className="card">
        {toggle}
        <h1>Affiliate Money Machine</h1>
        {!isSupabaseConfigured ? (
          <p>Isi URL dan publishable key Supabase di environment variables.</p>
        ) : (
          <form onSubmit={signIn}>
            <label>Email<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
            <button disabled={busy}>{busy ? "Memproses..." : "Masuk"}</button>
          </form>
        )}
        {message && <p className="message">{message}</p>}
      </section>
    </main>
  );
}
