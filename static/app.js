const INDEX_URL = 'https://scp-data.tedivm.com/data/scp/items/index.json';
const CONTENT_BASE = 'https://scp-data.tedivm.com/data/scp/items/';

let INDEX = null;
let INDEX_LOADING = null;
const CONTENT_CACHE = {};

const state = { page:1, perPage:24, sort:'number', order:'asc', q:'', series:'', cls:'' };

const $ = (s)=>document.querySelector(s);

function classFromTags(tags){
  const classes = ['safe','euclid','keter','thaumiel','neutralized','explained','archon','apollyon'];
  for (const t of (tags||[])) {
    const low = String(t).toLowerCase();
    if (classes.includes(low)) return low.toUpperCase();
  }
  return '';
}

function escapeHtml(s){ return String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeAttr(s){ return escapeHtml(s); }

async function loadIndex(){
  if (INDEX) return INDEX;
  if (INDEX_LOADING) return INDEX_LOADING;
  INDEX_LOADING = (async ()=>{
    const res = await fetch(INDEX_URL);
    const data = await res.json();
    INDEX = Object.values(data).map(m=>{
      if (!m.link) m.link = (m.scp||'').toLowerCase();
      return m;
    });
    return INDEX;
  })();
  return INDEX_LOADING;
}

async function loadContent(filename){
  if (!filename) return {};
  if (CONTENT_CACHE[filename]) return CONTENT_CACHE[filename];
  const res = await fetch(CONTENT_BASE + filename);
  const data = await res.json();
  CONTENT_CACHE[filename] = data;
  return data;
}

function findContentItem(cdata, link){
  const l = String(link).toLowerCase();
  const candidates = [link, l, (l.startsWith('scp-') ? l.slice(4) : 'scp-'+l), String(link).toUpperCase(), String(link).replace('scp-','')];
  for (const c of candidates) {
    if (cdata[c]) return cdata[c];
  }
  for (const k in cdata) {
    if (String(k).toLowerCase() === l) return cdata[k];
  }
  return {};
}

function filteredItems(){
  if (!INDEX) return [];
  const q = state.q.toLowerCase();
  return INDEX.filter(m=>{
    if (q) {
      const hay = (m.title||'')+' '+(m.scp||'')+' '+(m.tags||[]).join(' ');
      if (!hay.toLowerCase().includes(q)) return false;
    }
    if (state.series && m.series !== state.series) return false;
    if (state.cls) {
      const tags = (m.tags||[]).map(t=>String(t).toLowerCase());
      if (!tags.includes(state.cls)) return false;
    }
    return true;
  });
}

function sortedItems(list){
  const arr = list.slice();
  arr.sort((a,b)=>{
    let va, vb;
    if (state.sort === 'date') { va = a.created_at||''; vb = b.created_at||''; }
    else if (state.sort === 'name') { va = (a.title||a.scp||'').toLowerCase(); vb = (b.title||b.scp||'').toLowerCase(); }
    else { va = a.scp_number??0; vb = b.scp_number??0; }
    if (va < vb) return state.order==='asc' ? -1 : 1;
    if (va > vb) return state.order==='asc' ? 1 : -1;
    return 0;
  });
  return arr;
}

async function loadStats(){
  try { await loadIndex(); } catch(e){}
  const el = document.getElementById('stats');
  if (el) el.textContent = INDEX ? `REGISTERED OBJECTS: ${INDEX.length} // ACCESS: RESTRICTED` : 'Loading registry…';
}

async function loadSeries(){
  try { await loadIndex(); } catch(e){}
  const sel = document.getElementById('series');
  if (!sel) return;
  const series = INDEX ? [...new Set(INDEX.map(m=>m.series).filter(Boolean))].sort() : [];
  series.forEach(s=>{
    const o = document.createElement('option');
    o.value = s; o.textContent = s;
    sel.appendChild(o);
  });
}

async function loadItems(){
  const grid = document.getElementById('grid');
  const pagination = document.getElementById('pagination');
  try {
    await loadIndex();
  } catch(e){
    if(grid) grid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--red-bright)">Failed to load registry data. Check your internet connection.</p>';
    if(pagination) pagination.innerHTML = '';
    return;
  }
  const list = sortedItems(filteredItems());
  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / state.perPage));
  if (state.page > pages) state.page = pages;
  const start = (state.page-1)*state.perPage;
  const pageItems = list.slice(start, start+state.perPage);
  renderGrid(pageItems);
  renderPagination(pages, state.page);
}

function renderGrid(items){
  const grid = document.getElementById('grid');
  grid.innerHTML = '';
  if (!items.length){ grid.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:var(--muted)">Nothing found.</p>'; return; }
  items.forEach(m=>{
    const card = document.createElement('div');
    card.className = 'card';
    const cls = classFromTags(m.tags);
    card.innerHTML = `
      ${cls?`<span class="card-class">${escapeHtml(cls)}</span>`:''}
      <div class="card-num">${escapeHtml(m.scp||m.link)}</div>
      <div class="card-title">${escapeHtml(m.title||'')}</div>
      <div class="card-meta"><span>★ ${m.rating??'—'}</span><span>${(m.created_at||'').slice(0,10)}</span></div>
      <div class="card-tags">${(m.tags||[]).slice(0,4).map(t=>`<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>
    `;
    card.addEventListener('click', ()=>openItem(m.link));
    grid.appendChild(card);
  });
}

function renderPagination(totalPages, cur){
  const pagination = document.getElementById('pagination');
  pagination.innerHTML = '';
  const mk = (label, p, disabled=false, active=false)=>{
    const b = document.createElement('button');
    b.textContent = label;
    if (disabled) b.disabled = true;
    if (active) b.classList.add('active');
    b.addEventListener('click', ()=>{ state.page = p; loadItems(); });
    return b;
  };
  pagination.appendChild(mk('◀', Math.max(1,cur-1), cur<=1));
  const windowSize = 7;
  let start = Math.max(1, cur - 3);
  let end = Math.min(totalPages, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);
  for (let i=start;i<=end;i++){
    pagination.appendChild(mk(String(i), i, false, i===cur));
  }
  pagination.appendChild(mk('▶', Math.min(totalPages,cur+1), cur>=totalPages));
}

async function openItem(link){
  try { await loadIndex(); } catch(e){
    alert('Unable to load data. Please check your internet connection.');
    return;
  }
  const meta = INDEX.find(m=> (m.link||'').toLowerCase() === String(link).toLowerCase()) || {};
  let content = {};
  const cf = meta.content_file;
  if (cf) {
    try {
      const cdata = await loadContent(cf);
      content = findContentItem(cdata, link);
    } catch(e){ content = {error: String(e)}; }
  }
  const merged = Object.assign({}, meta, content);
  if (!merged.tags) merged.tags = meta.tags||[];
  const cls = classFromTags(merged.tags);
  const raw = merged.raw_content || '';
  const images = (merged.images||[]).filter(Boolean);
  const imgHtml = images.length ? `<div class="content-images" style="margin:10px 0;display:flex;flex-wrap:wrap;gap:8px;">${images.map(u=>`<img src="${escapeAttr(u)}" style="max-width:160px;max-height:160px;border:1px solid var(--border);object-fit:cover;">`).join('')}</div>` : '';

  const modal = document.createElement('div');
  modal.className = 'modal open';
  modal.innerHTML = `
    <div class="modal-backdrop"></div>
    <div class="modal-panel">
      <button class="modal-close">✕</button>
      <div class="modal-body">
        <h2>${escapeHtml(merged.scp||merged.link||link)} ${cls?`— ${cls}`:''}</h2>
        <p style="color:var(--muted);font-style:italic">${escapeHtml(merged.title||'')}</p>
        <div class="dossier">
          <div class="field"><span class="k">NUMBER:</span><span>${escapeHtml(merged.scp||'')}</span></div>
          <div class="field"><span class="k">CLASS:</span><span>${escapeHtml(cls||'—')}</span></div>
          <div class="field"><span class="k">RATING:</span><span>${merged.rating??'—'}</span></div>
          <div class="field"><span class="k">SERIES:</span><span>${escapeHtml(merged.series||'')}</span></div>
          <div class="field"><span class="k">CREATED:</span><span>${escapeHtml(merged.created_at||'')}</span></div>
          <div class="field"><span class="k">AUTHOR:</span><span>${escapeHtml(merged.creator||merged.created_by||'')}</span></div>
          <div class="field"><span class="k">TAGS:</span><span>${(merged.tags||[]).map(escapeHtml).join(', ')}</span></div>
          ${merged.url?`<div class="field"><span class="k">SOURCE:</span><span><a href="${escapeAttr(merged.url)}" target="_blank" style="color:var(--amber)">open on wiki</a></span></div>`:''}
        </div>
        ${imgHtml}
        <div class="content">${raw||'<p style="color:var(--muted)">Content not available in the database. <a href="'+escapeAttr(merged.url||'')+'" target="_blank" style="color:var(--amber)">Open on SCP Wiki</a></p>'}</div>
        <div class="modal-actions">
          <button class="dl-btn">⬇ DOWNLOAD DOCX</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const closeBtn = modal.querySelector('.modal-close');
  const backdrop = modal.querySelector('.modal-backdrop');
  const doClose = ()=>{ modal.remove(); };
  closeBtn.addEventListener('click', doClose);
  backdrop.addEventListener('click', doClose);

  modal.querySelector('.dl-btn').addEventListener('click', ()=>{
    downloadDocx(merged);
  });
}

function closeAllModals(){
  document.querySelectorAll('.modal.open').forEach(m=>m.remove());
}

// YouTube
async function ytFetch(instance, path){
  const ctrl = new AbortController();
  const t = setTimeout(()=>ctrl.abort(), 7000);
  try {
    const res = await fetch(instance + path, { signal: ctrl.signal, headers:{Accept:'application/json'} });
    return await res.json();
  } finally { clearTimeout(t); }
}

async function searchYtInvidious(q){
  const path = '/api/v1/search?q=' + encodeURIComponent(q) + '&type=video';
  const instances = [
    'https://invidious.nerdvpn.de',
    'https://invidious.f5.si',
    'https://iv.melmac.space',
    'https://invidious.jing.rocks',
    'https://yewtu.be',
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
    'https://pipedapi.reallyaweso.me',
  ];
  for (const inst of instances) {
    try {
      const data = await ytFetch(inst, path);
      if (data && Array.isArray(data.items)) return data.items.map(v=>({
        id: v.videoId,
        title: v.title,
        channel: v.author,
        duration: v.lengthSeconds,
        thumbnail: v.videoThumbnail || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${v.videoId}`,
      }));
    } catch(e){ continue; }
  }
  return null;
}

function ytCardHtml(v){
  return `<div class="yt-card">
    <div class="yt-thumb" style="position:relative;">
      <img src="${escapeAttr(v.thumbnail)}" alt="">
      <span class="yt-dur">${formatDur(v.duration)}</span>
    </div>
    <div class="yt-info" style="padding:8px;">
      <div class="yt-title" style="font-size:13px;color:#fff;margin-bottom:3px;">${escapeHtml(v.title)}</div>
      <div class="yt-meta" style="font-size:10px;color:var(--muted);">${escapeHtml(v.channel||'')} · ${formatDur(v.duration)}</div>
      <div style="margin-top:8px;">
        <button class="yt-open" data-id="${escapeAttr(v.id)}" style="background:var(--red);color:#fff;border:none;padding:6px 10px;font-family:inherit;font-size:11px;cursor:pointer;">WATCH</button>
        <a href="${escapeAttr(v.url)}" target="_blank" style="font-size:11px;color:var(--amber);margin-left:6px;">YouTube</a>
      </div>
    </div>
  </div>`;
}

function formatDur(s){
  if (!s) return '';
  const m = Math.floor(Number(s)/60), sec = Number(s)%60;
  return `${m}:${String(sec).padStart(2,'0')}`;
}

async function searchYt(){
  const q = document.getElementById('ytQuery').value.trim();
  const resEl = document.getElementById('ytResults');
  const fallback = document.getElementById('ytEmbedFallback');
  if (!q){ resEl.innerHTML=''; fallback.style.display='none'; return; }
  resEl.innerHTML = '<div style="color:var(--muted);padding:10px;">Searching video services…</div>';
  fallback.style.display='none';
  try {
    let items = await searchYtInvidious(q);
    if (!items) {
      resEl.innerHTML = '<div style="color:var(--muted);padding:10px;">Video search service unavailable.</div>';
      fallback.style.display='block';
      return;
    }
    resEl.innerHTML = '';
    if (!items.length){ resEl.innerHTML = '<div style="color:var(--muted);padding:10px;">No videos found.</div>'; return; }
    items.forEach(v=>{
      const d = document.createElement('div');
      d.innerHTML = ytCardHtml(v);
      resEl.appendChild(d.firstElementChild);
      d.firstElementChild.querySelector('.yt-open').addEventListener('click', (e)=>{
        e.stopPropagation();
        openYt(v.id, v.title);
      });
    });
  } catch(e){
    resEl.innerHTML = '<div style="color:var(--red-bright);padding:10px;">Search error.</div>';
    fallback.style.display='block';
  }
}

function openYt(id, title){
  closeAllModals();
  const modal = document.createElement('div');
  modal.className = 'modal open';
  modal.innerHTML = `
    <div class="modal-backdrop"></div>
    <div class="modal-panel yt-panel">
      <button class="modal-close">✕</button>
      <div id="ytPlayerTitle" style="font-family:var(--display);font-size:16px;color:var(--red-bright);letter-spacing:2px;margin-bottom:10px;">${escapeHtml(title)}</div>
      <div id="ytPlayer" style="position:relative;padding-bottom:56.25%;height:0;">
        <iframe src="https://www.youtube.com/embed/${escapeAttr(id)}?autoplay=1" allowfullscreen allow="autoplay; encrypted-media" style="position:absolute;inset:0;width:100%;height:100%;border:0;"></iframe>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.querySelector('.modal-close').addEventListener('click', ()=>modal.remove());
  modal.querySelector('.modal-backdrop').addEventListener('click', ()=>modal.remove());
}

// Tabs
document.addEventListener('DOMContentLoaded', ()=>{
  document.querySelectorAll('.tab').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      closeAllModals();
      document.querySelectorAll('.tab').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.tabpane').forEach(p=>p.classList.remove('active'));
      const el = document.getElementById('tab-'+btn.dataset.tab);
      if (el){
        el.classList.add('active');
        el.scrollIntoView({behavior:'smooth', block:'start'});
      }
    });
  });
  const applyBtn = document.getElementById('apply');
  if (applyBtn) applyBtn.addEventListener('click', ()=>{
    state.q = document.getElementById('search').value.trim();
    state.sort = document.getElementById('sort').value;
    state.order = document.getElementById('order').value;
    state.series = document.getElementById('series').value;
    state.cls = document.getElementById('classFilter').value;
    state.page = 1;
    loadItems();
  });
  const searchInput = document.getElementById('search');
  if (searchInput) searchInput.addEventListener('keydown', e=>{ if(e.key==='Enter') document.getElementById('apply').click(); });

  const ytSearchBtn = document.getElementById('ytSearch');
  if (ytSearchBtn) ytSearchBtn.addEventListener('click', searchYt);
  const ytQuery = document.getElementById('ytQuery');
  if (ytQuery) ytQuery.addEventListener('keydown', e=>{ if(e.key==='Enter') searchYt(); });

  const ytAdd = document.getElementById('ytAdd');
  const ytId = document.getElementById('ytId');
  if (ytAdd) ytAdd.addEventListener('click', ()=>{
    const id = ytId.value.trim();
    if (!id) return;
    const m2 = id.match(/(?:v=|be\/|embed\/)([\w-]{11})/);
    const vid = m2 ? m2[1] : id;
    openYt(vid, 'YouTube video');
    ytId.value='';
  });

  document.addEventListener('keydown', e=>{
    if(e.key==='Escape'){ closeAllModals(); }
  });

  loadSeries(); loadStats(); loadItems();
});

function downloadDocx(m){
  if (typeof docx === 'undefined') { alert('docx library not loaded'); return; }
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell } = docx;
  const doc = new Document({});
  doc.addHeading(String(m.scp||m.link||'SCP'), 0);
  doc.addParagraph(new Paragraph({ children: [new TextRun({ text: m.title||'', italics: true })] }));
  const rows = [
    ['Number', m.scp],
    ['Class', classFromTags(m.tags)],
    ['Rating', m.rating],
    ['Series', m.series],
    ['Created', m.created_at],
    ['Author', m.creator||m.created_by],
    ['Tags', (m.tags||[]).join(', ')],
    ['Source', m.url],
  ];
  const table = new Table({
    rows: rows.map(([k,v])=> new TableRow({
      children: [new TableCell({children:[new Paragraph(k)]}), new TableCell({children:[new Paragraph(String(v??''))]})]
    }))
  });
  try { doc.addTable(table); } catch(e) {}
  const text = htmlToText(m.raw_content||'');
  doc.addHeading('Dossier Content', 1);
  text.split('\n').forEach(line=>{
    if (line.trim()) doc.addParagraph(new Paragraph(line.trim()));
  });
  Packer.toBlob(doc).then(blob=>{
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(m.scp||'scp').replace(/\s+/g,'_')}.docx`;
    a.click();
  }).catch(err=>{ console.error(err); alert('Generation error'); });
}

function htmlToText(html){
  html = String(html||'').replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '');
  html = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<\/div>/gi, '\n');
  html = html.replace(/<[^>]+>/g, '');
  const ta = document.createElement('textarea');
  ta.innerHTML = html;
  const text = ta.value;
  const out = [];
  let blank = false;
  for (const ln of text.split('\n')) {
    const t = ln.trim();
    if (!t) { if (!blank) out.push(''); blank = true; }
    else { out.push(t); blank = false; }
  }
  return out.join('\n');
}

// load docx.js
(function(){
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js';
  document.head.appendChild(s);
})();
