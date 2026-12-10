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
  if (cdata[link]) return cdata[link];
  if (cdata[l]) return cdata[l];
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
  await loadIndex();
  const el = document.getElementById('stats');
  if (el) el.textContent = `REGISTERED OBJECTS: ${INDEX.length} // ACCESS: RESTRICTED`;
}

async function loadSeries(){
  await loadIndex();
  const sel = document.getElementById('series');
  if (!sel) return;
  const series = [...new Set(INDEX.map(m=>m.series).filter(Boolean))].sort();
  series.forEach(s=>{
    const o = document.createElement('option');
    o.value = s; o.textContent = s;
    sel.appendChild(o);
  });
}

async function loadItems(){
  await loadIndex();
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
  const modal = document.getElementById('modal');
  const body = document.getElementById('modalBody');
  body.innerHTML = 'Loading dossier…';
  modal.classList.add('open');
  try {
    await loadIndex();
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
    body.innerHTML = `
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
      <div class="content">${merged.raw_content||'<p>Content unavailable.</p>'}</div>
      <div class="modal-actions">
        <button id="dlDocx">⬇ DOWNLOAD DOCX</button>
      </div>
    `;
    document.getElementById('dlDocx').addEventListener('click', ()=>downloadDocx(merged));
  } catch(e){
    body.innerHTML = '<p>Load error.</p>';
  }
}

function closeItem(){ document.getElementById('modal').classList.remove('open'); }
document.addEventListener('DOMContentLoaded', ()=>{
  const mc = document.getElementById('modalClose');
  if (mc) mc.addEventListener('click', closeItem);
  const mb = document.getElementById('modalBackdrop');
  if (mb) mb.addEventListener('click', closeItem);
});
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeItem(); });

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

// Tabs
document.addEventListener('DOMContentLoaded', ()=>{
  document.querySelectorAll('.tab').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      document.querySelectorAll('.tab').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.tabpane').forEach(p=>p.classList.remove('active'));
      const el = document.getElementById('tab-'+btn.dataset.tab);
      if (el) el.classList.add('active');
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

  loadSeries(); loadStats(); loadItems();
});

function searchYt(){
  const q = document.getElementById('ytQuery').value.trim();
  if (!q) return;
  const iframe = document.getElementById('ytSearchFrame');
  if (iframe) iframe.src = 'https://www.youtube.com/embed?listType=search&list=' + encodeURIComponent(q);
}

function escapeHtml(s){ return String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeAttr(s){ return escapeHtml(s); }

// load docx.js
(function(){
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js';
  document.head.appendChild(s);
})();
