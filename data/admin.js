  // text typed into the form or read from the data files is escaped before it is shown
  const esc = v => String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const TOKEN_KEY = 'yaraSitePAT';
  const CFG_KEY = 'yaraSiteRepoCfg';
  const REELS_PATH = 'data/reels.json';
  const PROJECTS_PATH = 'data/projects.json';

  const tokenInput = document.getElementById('token-input');
  const ownerInput = document.getElementById('owner-input');
  const repoInput = document.getElementById('repo-input');
  const branchInput = document.getElementById('branch-input');
  const connDot = document.getElementById('conn-dot');
  const connStatus = document.getElementById('conn-status');

  // ---------- tabs ----------
  document.querySelectorAll('.tab-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    });
  });

  // ---------- init from storage ----------
  (function initFromStorage(){
    const savedToken = localStorage.getItem(TOKEN_KEY);
    if (savedToken) tokenInput.value = savedToken;
    const savedCfg = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
    if (savedCfg.owner) ownerInput.value = savedCfg.owner;
    if (savedCfg.repo) repoInput.value = savedCfg.repo;
    if (savedCfg.branch) branchInput.value = savedCfg.branch;
    if (savedToken) connectToGitHub();
  })();

  function utf8ToBase64(str){ return btoa(unescape(encodeURIComponent(str))); }
  function base64ToUtf8(str){ return decodeURIComponent(escape(atob(str))); }

  function contentsUrl(path){
    const owner = ownerInput.value.trim();
    const repo = repoInput.value.trim();
    return `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  }
  function authHeaders(){
    const token = tokenInput.value.trim();
    return token ? { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } : { Accept: 'application/vnd.github+json' };
  }
  function showStatus(el, type, msg){ el.className = `status show ${type}`; el.textContent = msg; }
  function hideStatus(el){ el.className = 'status'; }

  document.getElementById('save-token-btn').addEventListener('click', ()=>{
    localStorage.setItem(TOKEN_KEY, tokenInput.value.trim());
    localStorage.setItem(CFG_KEY, JSON.stringify({ owner: ownerInput.value.trim(), repo: repoInput.value.trim(), branch: branchInput.value.trim() }));
    connectToGitHub();
  });
  document.getElementById('clear-token-btn').addEventListener('click', ()=>{
    localStorage.removeItem(TOKEN_KEY);
    tokenInput.value = '';
    connDot.className = 'conn-dot';
    hideStatus(connStatus);
    document.getElementById('r-list').innerHTML = '<p class="empty-note">Connect to GitHub above to see existing reels.</p>';
    document.getElementById('p-list').innerHTML = '<p class="empty-note">Connect to GitHub above to see existing projects.</p>';
  });

  async function connectToGitHub(){
    showStatus(connStatus, 'loading', 'Connecting...');
    try {
      await Promise.all([loadFile(REELS_PATH, 'reels'), loadFile(PROJECTS_PATH, 'projects')]);
      connDot.className = 'conn-dot ok';
      showStatus(connStatus, 'ok', `Connected — ${reelsState.items.length} reels, ${projectsState.items.length} portfolio projects.`);
    } catch (err){
      connDot.className = 'conn-dot err';
      showStatus(connStatus, 'err', err.message || 'Connection failed.');
    }
  }

  // ---------- generic file state ----------
  const reelsState = { sha: null, items: [] };
  const projectsState = { sha: null, items: [] };

  async function loadFile(path, kind){
    const branch = branchInput.value.trim() || 'main';
    const res = await fetch(`${contentsUrl(path)}?ref=${encodeURIComponent(branch)}`, { headers: authHeaders() });
    const state = kind === 'reels' ? reelsState : projectsState;
    if (res.status === 404){ state.sha = null; state.items = []; renderList(kind); return; }
    if (!res.ok) throw new Error(`GitHub returned ${res.status} — check your token and permissions.`);
    const json = await res.json();
    state.sha = json.sha;
    const parsed = JSON.parse(base64ToUtf8(json.content.replace(/\n/g,'')));
    state.items = kind === 'reels' ? (parsed.reels || []) : (parsed.projects || []);
    renderList(kind);
  }

  async function saveFile(path, kind, commitMessage){
    const state = kind === 'reels' ? reelsState : projectsState;
    const branch = branchInput.value.trim() || 'main';
    const payload = kind === 'reels' ? { reels: state.items } : { projects: state.items };
    const body = { message: commitMessage, content: utf8ToBase64(JSON.stringify(payload, null, 2)), branch };
    if (state.sha) body.sha = state.sha;
    const res = await fetch(contentsUrl(path), {
      method: 'PUT', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    if (!res.ok){ const e = await res.json().catch(()=>({})); throw new Error(e.message || `Save failed (${res.status})`); }
    const json = await res.json();
    state.sha = json.content.sha;
    renderList(kind);
  }

  function renderList(kind){
    const state = kind === 'reels' ? reelsState : projectsState;
    const el = document.getElementById(kind === 'reels' ? 'r-list' : 'p-list');
    if (state.items.length === 0){ el.innerHTML = `<p class="empty-note">No ${kind === 'reels' ? 'reels' : 'projects'} yet.</p>`; return; }
    el.innerHTML = '';
    state.items.forEach(item => {
      const row = document.createElement('div');
      row.className = 'item-row';
      const title = kind === 'reels' ? item.title : item.name;
      const tags = kind === 'reels' ? `${item.brand || ''} · ${item.format || ''}` : (item.category || '');
      row.innerHTML = `<div class="meta"><div class="t">${esc(title || 'Untitled')}</div><div class="tags">${esc(tags)}</div></div><button class="btn btn-danger">Delete</button>`;
      row.querySelector('button').addEventListener('click', ()=> deleteItem(kind, item.id));
      el.appendChild(row);
    });
  }

  async function deleteItem(kind, id){
    if (!confirm('Delete this item? This publishes immediately.')) return;
    const state = kind === 'reels' ? reelsState : projectsState;
    state.items = state.items.filter(i => i.id !== id);
    const path = kind === 'reels' ? REELS_PATH : PROJECTS_PATH;
    const statusEl = kind === 'reels' ? document.getElementById('r-publish-status') : document.getElementById('p-publish-status');
    try {
      showStatus(statusEl, 'loading', 'Deleting...');
      await saveFile(path, kind, `Remove ${kind === 'reels' ? 'reel' : 'project'} (${id})`);
      showStatus(statusEl, 'ok', 'Deleted ✓');
    } catch (err){ showStatus(statusEl, 'err', err.message); }
  }

  // ================= REELS FORM =================
  const rStepsList = document.getElementById('r-steps-list');
  function addStepRow(list, placeholder, value=''){
    const row = document.createElement('div');
    row.className = 'list-row';
    row.innerHTML = `<input type="text" class="row-input" placeholder="${esc(placeholder)}" value="${esc(value)}"><button class="row-remove" type="button">✕</button>`;
    row.querySelector('.row-remove').addEventListener('click', ()=> row.remove());
    list.appendChild(row);
  }
  addStepRow(rStepsList, 'e.g. Close-up on the product as it opens');
  addStepRow(rStepsList, 'e.g. Cut to reaction shot');
  document.getElementById('r-add-step-btn').addEventListener('click', ()=> addStepRow(rStepsList, 'Next shot...'));

  function resetReelForm(){
    document.getElementById('r-title').value = '';
    document.getElementById('r-brand').selectedIndex = 0;
    document.getElementById('r-format').selectedIndex = 0;
    document.getElementById('r-why').value = '';
    document.getElementById('r-video-file').value = '';
    document.getElementById('r-video-url').value = '';
    rStepsList.innerHTML = '';
    addStepRow(rStepsList, 'e.g. Close-up on the product as it opens');
    addStepRow(rStepsList, 'e.g. Cut to reaction shot');
    hideStatus(document.getElementById('r-publish-status'));
  }
  document.getElementById('r-reset-btn').addEventListener('click', resetReelForm);

  async function uploadVideo(file){
    const branch = branchInput.value.trim() || 'main';
    const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9_.-]/g, '_')}`;
    const path = `media/reels/${safeName}`;
    const base64 = await fileToBase64(file);
    const body = { message: `Upload reel video: ${safeName}`, content: base64, branch };
    const res = await fetch(contentsUrl(path), {
      method: 'PUT', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    if (!res.ok){ const e = await res.json().catch(()=>({})); throw new Error(e.message || `Video upload failed (${res.status})`); }
    return path;
  }

  document.getElementById('r-publish-btn').addEventListener('click', async ()=>{
    const statusEl = document.getElementById('r-publish-status');
    const title = document.getElementById('r-title').value.trim();
    const brand = document.getElementById('r-brand').value;
    const format = document.getElementById('r-format').value;
    const why = document.getElementById('r-why').value.trim();
    const steps = [...rStepsList.querySelectorAll('.row-input')].map(i=>i.value.trim()).filter(Boolean);
    const videoFile = document.getElementById('r-video-file').files[0];
    const videoUrlInput = document.getElementById('r-video-url').value.trim();

    if (!tokenInput.value.trim()){ showStatus(statusEl, 'err', 'Connect to GitHub above first.'); return; }
    if (!title || !why || steps.length === 0){ showStatus(statusEl, 'err', 'Needs a title, at least one storyboard step, and a "Why This Works" note.'); return; }
    if (videoFile && videoFile.size > 20 * 1024 * 1024){
      showStatus(statusEl, 'err', 'That video is over 20MB — use the URL field instead (Google Drive, YouTube unlisted, etc.) rather than direct upload.');
      return;
    }

    try {
      let videoUrl = '';
      if (videoFile){
        showStatus(statusEl, 'loading', 'Uploading video (this can take a moment)...');
        videoUrl = await uploadVideo(videoFile);
      } else if (videoUrlInput){
        videoUrl = videoUrlInput;
      }

      reelsState.items.push({ id: `${brand.toLowerCase()}-${Date.now()}`, title, brand, format, storyboard: steps, whyItWorks: why, videoUrl });
      showStatus(statusEl, 'loading', 'Publishing to GitHub...');
      await saveFile(REELS_PATH, 'reels', `Add reel idea: ${title}`);
      showStatus(statusEl, 'ok', 'Published ✓ (live on reels.html in a minute or two)');
      resetReelForm();
    } catch (err){ showStatus(statusEl, 'err', err.message); }
  });

  // ================= PORTFOLIO FORM =================
  const pStrategyList = document.getElementById('p-strategy-list');
  const pMetricsList = document.getElementById('p-metrics-list');
  const color1 = document.getElementById('p-color1');
  const color2 = document.getElementById('p-color2');
  const gradientPreview = document.getElementById('p-gradient-preview');

  function updateGradientPreview(){
    gradientPreview.style.background = `linear-gradient(135deg, ${color1.value}, ${color2.value})`;
  }
  color1.addEventListener('input', updateGradientPreview);
  color2.addEventListener('input', updateGradientPreview);
  updateGradientPreview();

  addStepRow(pStrategyList, 'e.g. Positions the brand around...');
  addStepRow(pStrategyList, 'e.g. Five-pillar content system...');
  document.getElementById('p-add-strategy-btn').addEventListener('click', ()=> addStepRow(pStrategyList, 'Next strategy point...'));

  function addMetricRow(value='', label=''){
    const row = document.createElement('div');
    row.className = 'list-row';
    row.innerHTML = `
      <input type="text" class="metric-value" placeholder="Value (e.g. +25%)" style="max-width:140px;" value="${esc(value)}">
      <input type="text" class="metric-label" placeholder="Label (e.g. reach)" value="${esc(label)}">
      <button class="row-remove" type="button">✕</button>
    `;
    row.querySelector('.row-remove').addEventListener('click', ()=> row.remove());
    pMetricsList.appendChild(row);
  }
  addMetricRow(); addMetricRow();
  document.getElementById('p-add-metric-btn').addEventListener('click', ()=> addMetricRow());

  function resetProjectForm(){
    document.getElementById('p-name').value = '';
    document.getElementById('p-category').value = '';
    document.getElementById('p-badge-text').value = '';
    document.getElementById('p-badge-style').selectedIndex = 0;
    document.getElementById('p-media-label').value = '';
    document.getElementById('p-description').value = '';
    document.getElementById('p-pdf-file').value = '';
    color1.value = '#8B7BFF'; color2.value = '#FF4D94'; updateGradientPreview();
    pStrategyList.innerHTML = ''; addStepRow(pStrategyList, 'e.g. Positions the brand around...'); addStepRow(pStrategyList, 'e.g. Five-pillar content system...');
    pMetricsList.innerHTML = ''; addMetricRow(); addMetricRow();
    hideStatus(document.getElementById('p-publish-status'));
  }
  document.getElementById('p-reset-btn').addEventListener('click', resetProjectForm);

  function fileToBase64(file){
    return new Promise((resolve, reject)=>{
      const reader = new FileReader();
      reader.onload = ()=> resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function uploadPdf(file){
    const branch = branchInput.value.trim() || 'main';
    const safeName = file.name.replace(/[^a-zA-Z0-9_.-]/g, '_');
    const path = `project/${safeName}`;
    const base64 = await fileToBase64(file);
    // check if a file already exists at this path to get its sha (avoid overwrite conflict)
    let sha = null;
    try {
      const existing = await fetch(`${contentsUrl(path)}?ref=${encodeURIComponent(branch)}`, { headers: authHeaders() });
      if (existing.ok){ const j = await existing.json(); sha = j.sha; }
    } catch(e){ /* file doesn't exist yet, fine */ }

    const body = { message: `Upload PDF: ${safeName}`, content: base64, branch };
    if (sha) body.sha = sha;
    const res = await fetch(contentsUrl(path), {
      method: 'PUT', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    if (!res.ok){ const e = await res.json().catch(()=>({})); throw new Error(e.message || `PDF upload failed (${res.status})`); }
    return path;
  }

  document.getElementById('p-publish-btn').addEventListener('click', async ()=>{
    const statusEl = document.getElementById('p-publish-status');
    const name = document.getElementById('p-name').value.trim();
    const category = document.getElementById('p-category').value.trim();
    const badgeText = document.getElementById('p-badge-text').value.trim();
    const badgeStyle = document.getElementById('p-badge-style').value;
    const mediaLabel = document.getElementById('p-media-label').value.trim();
    const description = document.getElementById('p-description').value.trim();
    const pdfFile = document.getElementById('p-pdf-file').files[0];
    const strategyPoints = [...pStrategyList.querySelectorAll('.row-input')].map(i=>i.value.trim()).filter(Boolean);
    const metrics = [...pMetricsList.querySelectorAll('.list-row')].map(row=>({
      value: row.querySelector('.metric-value').value.trim(),
      label: row.querySelector('.metric-label').value.trim()
    })).filter(m=>m.value || m.label);

    if (!tokenInput.value.trim()){ showStatus(statusEl, 'err', 'Connect to GitHub above first.'); return; }
    if (!name || !description){ showStatus(statusEl, 'err', 'Needs at least a project name and description.'); return; }

    try {
      let pdfUrl = null;
      if (pdfFile){
        showStatus(statusEl, 'loading', 'Uploading PDF...');
        pdfUrl = await uploadPdf(pdfFile);
      }
      const newProject = {
        id: `${name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}-${Date.now()}`,
        name, category,
        gradient: `linear-gradient(135deg,${color1.value},${color2.value})`,
        badgeText, badgeStyle,
        mediaLabel,
        description,
        strategyPoints,
        metrics,
        pdfUrl: pdfUrl || '',
        pdfLabel: pdfUrl ? `↓ Download ${name} (PDF)` : ''
      };
      projectsState.items.push(newProject);
      showStatus(statusEl, 'loading', 'Publishing to GitHub...');
      await saveFile(PROJECTS_PATH, 'projects', `Add portfolio project: ${name}`);
      showStatus(statusEl, 'ok', 'Published ✓ (live on the site in a minute or two)');
      resetProjectForm();
    } catch (err){ showStatus(statusEl, 'err', err.message); }
  });
