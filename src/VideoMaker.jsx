import { useEffect, useRef, useState } from "react";

const W = 720, H = 1280, SECONDS = 3;
const TYPES = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];

function text(ctx, value, y, size) {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  const lines = [""];
  for (const word of value.trim().split(/\s+/)) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (ctx.measureText(next).width > W - 120 && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = size / 5;
  ctx.strokeStyle = "#000";
  ctx.fillStyle = "#fff";
  lines.forEach((line, i) => {
    ctx.strokeText(line, W / 2, y + i * size * 1.2, W - 100);
    ctx.fillText(line, W / 2, y + i * size * 1.2, W - 100);
  });
}

function photo(ctx, img, scale) {
  const w = img.width * scale, h = img.height * scale;
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}

export default function VideoMaker({ initial }) {
  const canvas = useRef(null);
  const [files, setFiles] = useState([]);
  const [captions, setCaptions] = useState(initial ?? ["", "", "", "", ""]);
  const seed = (initial ?? []).join("|");
  useEffect(() => { if (initial) setCaptions(initial.map((c) => String(c).slice(0, 60))); }, [seed]);
  const [video, setVideo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url); }, [video]);

  async function make() {
    const type = window.MediaRecorder && TYPES.find((t) => MediaRecorder.isTypeSupported(t));
    if (!type || !canvas.current.captureStream) return setNote("Browser ini belum mendukung. Coba Chrome terbaru.");
    setBusy(true);
    setVideo(null);
    setNote("Membuat video, biarkan tab ini tetap terbuka...");
    try {
      const images = await Promise.all(files.map((f) => createImageBitmap(f)));
      const ctx = canvas.current.getContext("2d");
      const total = images.length * SECONDS * 1000;

      const draw = (ms) => {
        const i = Math.min(Math.floor(ms / (SECONDS * 1000)), images.length - 1);
        const img = images[i];
        const zoom = 1 + 0.08 * ((ms - i * SECONDS * 1000) / (SECONDS * 1000));
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, W, H);
        photo(ctx, img, Math.max(W / img.width, H / img.height)); // latar
        ctx.fillStyle = "rgba(0,0,0,.6)";
        ctx.fillRect(0, 0, W, H);
        photo(ctx, img, Math.min(W / img.width, H / img.height) * zoom); // foto utuh
        if (captions[i].trim()) text(ctx, captions[i], 220, i === 0 ? 64 : 50);
        text(ctx, "Link affiliate", H - 260, 30);
      };

      draw(0);
      const stream = canvas.current.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5_000_000 });
      const chunks = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      const stopped = new Promise((resolve) => (recorder.onstop = resolve));
      recorder.start();

      let hidden = false;
      await new Promise((resolve) => {
        const start = performance.now();
        const frame = (now) => {
          const ms = now - start;
          hidden = document.hidden;
          if (ms >= total || hidden) return resolve();
          draw(Math.max(ms, 0));
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
      recorder.stop();
      await stopped;
      stream.getTracks().forEach((t) => t.stop());
      images.forEach((img) => img.close());
      if (hidden) throw new Error("Tab sempat ditinggalkan, silakan ulangi.");

      const ext = type.startsWith("video/mp4") ? "mp4" : "webm";
      setVideo({ url: URL.createObjectURL(new Blob(chunks, { type })), ext });
      setNote("Video jadi. Cek dulu, lalu unduh.");
    } catch (error) {
      setNote(`Gagal: ${error.message}`);
    }
    setBusy(false);
  }

  return (
    <>
      <h2>Buat video dari foto</h2>
      <label>Pilih 3–5 foto produk
        <input type="file" accept="image/*" multiple disabled={busy}
          onChange={(e) => { setFiles([...e.target.files].slice(0, 5)); setVideo(null); }} />
      </label>
      {files.map((file, i) => (
        <label key={file.name + i}>{i === 0 ? "Hook (foto 1)" : `Teks foto ${i + 1}`}
          <input maxLength={60} value={captions[i]} disabled={busy}
            placeholder={i === 0 ? "Meja berantakan gara-gara kabel?" : ""}
            onChange={(e) => setCaptions(captions.map((c, n) => (n === i ? e.target.value : c)))} />
        </label>
      ))}
      <button onClick={make} disabled={busy || files.length === 0}>{busy ? "Merekam..." : "Buat video"}</button>
      {note && <p className="message" role="status">{note}</p>}
      <canvas ref={canvas} width={W} height={H} style={{ width: 240, maxWidth: "100%", display: busy ? "block" : "none" }} />
      {video && (
        <>
          <video src={video.url} controls playsInline style={{ width: 240, maxWidth: "100%" }} />
          <p><a href={video.url} download={`video-produk.${video.ext}`} style={{ color: "#83c2ff" }}>Unduh video (.{video.ext})</a></p>
        </>
      )}
    </>
  );
}
