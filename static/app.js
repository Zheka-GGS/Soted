:root {
  --bg: #0a0a0a;
  --bg2: #111111;
  --panel: #161616;
  --border: #2a2a2a;
  --red: #b30000;
  --red-bright: #ff2a2a;
  --amber: #ffb000;
  --text: #d6d6d6;
  --muted: #7a7a7a;
  --mono: "Share Tech Mono", "Courier New", monospace;
  --display: "Oswald", "Arial Narrow", sans-serif;
  --serif: "Special Elite", "Courier New", serif;
}

* { box-sizing: border-box; }
html, body { margin:0; padding:0; background:var(--bg); color:var(--text); font-family:var(--mono); }
body { min-height:100vh; }

.scanlines {
  pointer-events:none; position:fixed; inset:0; z-index:9999;
  background: repeating-linear-gradient(to bottom, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 3px);
  mix-blend-mode: overlay;
}

.topbar { background:#000; border-bottom:3px solid var(--red); }
.topbar-inner { display:flex; align-items:center; justify-content:space-between; padding:12px 24px; flex-wrap:wrap; gap:12px; }
.brand { display:flex; align-items:center; gap:14px; }
.logo { width:54px; height:54px; border:2px solid var(--red); display:flex; align-items:center; justify-content:center; font-family:var(--display); font-weight:700; font-size:26px; color:var(--red-bright); background:#1a0000; letter-spacing:2px; }
.brand-title { font-family:var(--display); font-size:20px; letter-spacing:3px; color:#fff; }
.brand-sub { font-size:11px; letter-spacing:4px; color:var(--muted); }
.clearance { font-size:11px; letter-spacing:2px; color:var(--amber); border:1px solid var(--amber); padding:6px 10px; background:rgba(255,176,0,0.08); }
.warning-strip { background:var(--red); color:#fff; text-align:center; padding:6px; font-size:12px; letter-spacing:2px; font-weight:700; }

.container { max-width:1280px; margin:0 auto; padding:24px; }

.hero { text-align:center; padding:32px 0 16px; border-bottom:1px dashed var(--border); margin-bottom:20px; }
.hero h1 { font-family:var(--display); font-size:42px; letter-spacing:6px; color:#fff; margin:0 0 8px; }
.hero-sub { color:var(--muted); font-size:14px; letter-spacing:1px; }
.stats { margin-top:12px; font-size:12px; color:var(--amber); letter-spacing:2px; }

.controls { background:var(--panel); border:1px solid var(--border); padding:16px; margin-bottom:20px; }
.control-row { display:flex; gap:10px; flex-wrap:wrap; align-items:center; }
.control-row input, .control-row select { background:#000; color:var(--text); border:1px solid var(--border); padding:8px 10px; font-family:var(--mono); font-size:13px; flex:1; min-width:140px; }
.control-row button { background:var(--red); color:#fff; border:none; padding:8px 18px; font-family:var(--display); letter-spacing:2px; cursor:pointer; }
.control-row button:hover { background:var(--red-bright); }

.grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px,1fr)); gap:16px; }
.card { background:var(--panel); border:1px solid var(--border); padding:14px; cursor:pointer; transition:transform .15s, border-color .15s; position:relative; overflow:hidden; }
.card:hover { transform:translateY(-3px); border-color:var(--red); }
.card::before { content:""; position:absolute; top:0; left:0; right:0; height:3px; background:var(--red); }
.card-num { font-family:var(--display); font-size:22px; color:var(--red-bright); letter-spacing:2px; }
.card-title { font-size:13px; color:#fff; margin:6px 0 8px; min-height:32px; }
.card-meta { font-size:11px; color:var(--muted); display:flex; justify-content:space-between; }
.card-tags { margin-top:8px; display:flex; flex-wrap:wrap; gap:4px; }
.tag { font-size:10px; padding:2px 6px; border:1px solid var(--border); color:var(--muted); }
.card-class { position:absolute; top:8px; right:8px; font-size:10px; letter-spacing:1px; color:var(--amber); }

.pagination { display:flex; justify-content:center; gap:8px; margin:24px 0; flex-wrap:wrap; }
.pagination button { background:#000; color:var(--text); border:1px solid var(--border); padding:6px 12px; cursor:pointer; font-family:var(--mono); }
.pagination button.active { background:var(--red); border-color:var(--red); color:#fff; }
.pagination button:disabled { opacity:.4; cursor:not-allowed; }

.modal { position:fixed; inset:0; display:none; z-index:10000; }
.modal.open { display:block; }
.modal-backdrop { position:absolute; inset:0; background:rgba(0,0,0,0.85); }
.modal-panel { position:relative; max-width:900px; margin:40px auto; background:var(--panel); border:2px solid var(--red); max-height:85vh; overflow:auto; padding:24px; }
.modal-close { position:absolute; top:8px; right:12px; background:none; border:none; color:var(--red-bright); font-size:22px; cursor:pointer; }
.modal-body h2 { font-family:var(--display); color:var(--red-bright); letter-spacing:3px; }
.modal-body .dossier { border:1px solid var(--border); padding:12px; margin:12px 0; background:#0d0d0d; }
.modal-body .field { display:flex; gap:8px; margin:4px 0; font-size:13px; }
.modal-body .field .k { color:var(--amber); min-width:160px; }
.modal-body .content { margin-top:16px; line-height:1.6; font-size:14px; }
.modal-body .content img { max-width:100%; }
.modal-body .content p { margin:8px 0; }
.modal-body .content strong { color:var(--red-bright); }

.footer { text-align:center; padding:20px; color:var(--muted); font-size:11px; border-top:1px solid var(--border); margin-top:40px; }
