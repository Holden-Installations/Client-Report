/* Client Report — app.js
 * State and page rendering, opening reports, edit mode, Save draft, look-ahead fill, image uploads.
 */
/* ================= State and page ================= */
const state = { loading: true, error: '', projects: [], reports: [], project: '', report: '', content: null, contentLoading: false, contentError: '', figs: null, figsError: '', page: 0, mode: 'slides', busy: false, edits: null, savedText: {}, editing: false, saving: false, files: null, frozen: null };
const $ = id => document.getElementById(id);
const msg = t => { $('msg').textContent = t || ''; };
const curProject = () => state.projects.find(p => p.id === state.project) || null;
const curReport = () => state.reports.find(r => r.id === state.report) || null;

function context() {
  const p = curProject(), r = curReport();
  if (!p || !r || !state.content || !state.edits) return null;
  const layout = currentLayout(), editing = state.editing && canEdit(r);
  const deco = decorate(layout, editing);
  const fz = state.frozen && state.frozen.reportId === r.id ? state.frozen.project || {} : {};   // issued: details as they were at issue
  return { project: p, report: r, code: fz.code || p.code, no: r.no, client: fz.client != null ? fz.client : p.client, preparedBy: r.preparedBy || fz.pmNames || p.pmNames,
    presentedOn: parseISO(r.presentedOn), per: periodOf(r), contents: deco.contents, slides: deco.list, figs: state.figs, figsError: state.figsError,
    editing, layoutSlides: layout.slides, layoutHidden: layout.hidden, files: state.files && state.files.reportId === r.id ? state.files : null };
}

function renderBar() {
  const fp = $('fProject'), fr = $('fReport');
  fp.innerHTML = state.projects.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('') || '<option value="">No projects</option>';
  fp.value = state.project;
  const list = reportsFor(state.project);
  fr.innerHTML = list.length ? list.map(r => {
    const per = periodOf(r);
    return `<option value="${esc(r.id)}">Report ${r.no}${r.revision ? ' rev ' + r.revision : ''}${per ? ' · ' + periodShort(per) : ''} · ${esc(r.status)}</option>`;
  }).join('') : '<option value="">No reports yet</option>';
  fr.value = state.report;
  fp.disabled = fr.disabled = state.loading || state.busy;
  const cr = curReport(), fw = $('fWeeks'), weeksEditable = canEdit(cr);
  fw.value = String(cr ? clampWeeks(cr.weeks) : CONFIG.period.defaultWeeks);
  fw.disabled = !weeksEditable || state.loading || state.busy || state.saving;
  fw.title = !cr ? '' : weeksEditable ? 'Length of this report' : 'Issued reports keep their period';
  $('newBtn').disabled = state.loading || state.busy || !state.project;
  $('refresh').disabled = demoOn() || state.loading || state.busy;
  $('refresh').title = demoOn() ? 'Demo data does not need refreshing' : 'Reload the latest data from monday';
  const r = curReport(), tag = $('statusTag');
  if (r) {
    const st = STATUS_STYLE[r.status] || STATUS_STYLE.Draft;
    tag.hidden = false; tag.style.background = st[0]; tag.style.color = st[1];
    tag.textContent = r.status === CONFIG.statusLabels.issued && parseISO(r.issuedOn) ? `Issued ${fDMY(parseISO(r.issuedOn))}` : `${r.status}: Report ${r.no}`;
  } else tag.hidden = true;
  const editable = canEdit(r) && !!state.edits && !state.loading;
  $('editBtn').hidden = !r;
  $('pdfBtn').hidden = !r;
  $('pptBtn').hidden = !r;
  $('pptBtn').disabled = !state.edits || state.loading || state.busy;
  // Issue report: anyone who can edit, on a Draft or In Review report. Create revision: on an issued report.
  $('issueBtn').hidden = !canEdit(r);
  $('issueBtn').disabled = !state.edits || !state.figs || state.loading || state.busy || state.saving;
  $('issueBtn').title = !state.figs ? 'Waiting for the figures to load' : '';
  $('revBtn').hidden = !(r && r.status === CONFIG.statusLabels.issued);
  $('revBtn').disabled = state.loading || state.busy;
  $('pdfBtn').disabled = !state.edits || state.loading || state.busy;
  $('editBtn').disabled = !editable || state.busy || state.saving;
  $('editBtn').textContent = state.editing ? 'Done editing' : 'Edit report';
  $('editBtn').title = r && !canEdit(r) ? 'Issued reports cannot be edited' : '';
  renderSaveState();
  $('modeSlides').setAttribute('aria-pressed', String(state.mode === 'slides'));
  $('modeAll').setAttribute('aria-pressed', String(state.mode === 'all'));
}

function renderNav(ctx) {
  const show = !!ctx && state.mode === 'slides';
  $('nav').hidden = !show;
  if (!show) return;
  const n = ctx.slides.length;
  state.page = Math.min(Math.max(state.page, 0), Math.max(n - 1, 0));
  $('pageName').textContent = ctx.slides[state.page] ? ctx.slides[state.page].tab : '';
  $('pageNo').textContent = `Page ${state.page + 1} of ${n}`;
  $('prev').disabled = state.page === 0;
  $('next').disabled = state.page >= n - 1;
  $('tabs').innerHTML = ctx.slides.map((s, i) => `<button type="button" class="tab" data-i="${i}" aria-current="${i === state.page ? 'page' : 'false'}">${esc(s.tab)}</button>`).join('');
}

function renderStage(ctx) {
  const st = $('stage');
  if (state.loading) { st.innerHTML = '<div class="note">Loading projects and reports…</div>'; return; }
  if (state.error) { st.innerHTML = `<div class="err">${esc(state.error)}</div>`; return; }
  if (!state.project) { st.innerHTML = '<div class="note">No projects found on the Projects board.</div>'; return; }
  if (!state.report) { st.innerHTML = '<div class="note">There are no reports for this project yet. Use New report to start the first draft.</div>'; return; }
  if (state.contentError) { st.innerHTML = `<div class="err">${esc(state.contentError)}</div>`; return; }
  if (state.contentLoading || !ctx) { st.innerHTML = '<div class="note">Loading the report…</div>'; return; }
  const problems = state.content.problems.map(p => `<div class="err">${esc(p)}</div>`).join('');
  const views = state.mode === 'all' ? ctx.slides : [ctx.slides[state.page]].filter(Boolean);
  // keep the cursor where it was when the page is redrawn
  const a = document.activeElement, keep = a && a.dataset && a.dataset.k ? { sec: a.dataset.sec, k: a.dataset.k, s: a.selectionStart, e: a.selectionEnd } : null;
  st.innerHTML = problems + views.map(s => `<div class="${s.hidden ? 'is-hidden' : ''}">${s.hidden ? '<div class="slide-tags"><span class="tag" style="background: #3B4452; color: #fff">Hidden: not included in the report</span></div>' : ''}
    <div class="fit"><div class="fit-in">${slideHTML(s, ctx)}</div></div></div>`).join('');
  fitSlides();
  if (keep) {
    const el = [...st.querySelectorAll('[data-k]')].find(x => x.dataset.sec === keep.sec && x.dataset.k === keep.k);
    if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(keep.s, keep.e); } catch (e) {} }
  }
}
// Slides are drawn at 1280 × 720 and scaled to the width available.
function fitSlides() {
  const w = $('stage').clientWidth;
  const s = Math.min(1, w / 1280);
  document.querySelectorAll('.fit').forEach(f => { f.style.height = Math.round(720 * s) + 'px'; f.firstElementChild.style.transform = `scale(${s})`; });
}

function renderSlidePanel(ctx) {
  const show = !!ctx && ctx.editing;
  $('slidePanel').hidden = !show;
  if (!show) return;
  const n = ctx.slides.length;
  $('chips').innerHTML = ctx.slides.map((s, i) => {
    const cur = state.mode === 'slides' && i === state.page, copy = s.id !== s.type;
    return `<div class="chipb" data-id="${esc(s.id)}" style="border-color: ${cur ? '#0B6A82' : '#B8C2CC'}; background: ${cur ? '#E6F4F7' : '#fff'}">
      <button type="button" class="nm" data-sl="go" data-i="${i}" style="color: ${s.hidden ? '#6B7785' : '#2D2D2D'}; text-decoration: ${s.hidden ? 'line-through' : 'none'}">${i + 1} ${esc(s.tab)}</button>
      <button type="button" class="mi2" data-sl="up" ${i === 0 ? 'disabled' : ''} aria-label="Move earlier">‹</button>
      <button type="button" class="mi2" data-sl="down" ${i === n - 1 ? 'disabled' : ''} aria-label="Move later">›</button>
      <button type="button" class="hd" data-sl="hide">${s.hidden ? 'Show' : 'Hide'}</button>
      ${NO_COPY.includes(s.type) ? '' : '<button type="button" class="hd" data-sl="dup">Duplicate</button>'}
      ${copy ? '<button type="button" class="hd" data-sl="remove">Remove</button>' : ''}</div>`;
  }).join('');
}
function renderSaveState() {
  const el = $('saveState'), dirty = isDirty();
  $('saveBtn').hidden = !(state.editing || dirty);
  $('saveBtn').disabled = !dirty || state.saving;
  $('saveBtn').textContent = state.saving ? 'Saving…' : 'Save draft';
  el.className = 'small' + (dirty ? ' dirty' : '');
  el.textContent = !curReport() || !state.edits ? '' : state.saving ? '' : dirty ? 'Unsaved changes' : state.editing ? 'All changes saved' : '';
}
function render() {
  const ctx = context();
  renderBar(); renderSlidePanel(ctx); renderNav(ctx); renderStage(ctx);
  savePrefs();
}

const isLocked = r => !!r && [CONFIG.statusLabels.issued, CONFIG.statusLabels.superseded].includes(r.status);
// Speed check: how long each part of opening a report took (console, and ClientReport.timings)
const timings = [];
let firstOpen = true;
function logTiming(t) {
  timings.push(t); if (timings.length > 20) timings.shift();
  console.info(LOG, `Report opened in ${t.total} ms (content ${t.content} ms, figures ${t.figures} ms, images ${t.images} ms)`);
  if (firstOpen) { firstOpen = false; t.sincePageOpened = Math.round(performance.now()); console.info(LOG, `First report ready ${t.sincePageOpened} ms after the page started (app code started at ${T_CODE} ms, projects and reports ready at ${T_LISTS} ms)`); }
}
// At start-up the last report's content is read before the lists of projects and reports have arrived (see init)
let warm = null;
async function openReport(id) {
  state.report = id || ''; state.content = null; state.contentError = ''; state.figs = null; state.figsError = '';
  state.edits = null; state.savedText = {}; state.editing = false; state.files = null; state.frozen = null;
  if (!state.report) { render(); return; }
  const token = state.report, p = curProject(), r = curReport(), locked = isLocked(r);
  const t0 = performance.now(), T = { report: r ? `${r.no}${r.revision ? ' rev ' + r.revision : ''}` : '', content: null, figures: null, images: null };
  let imagesPending = false;
  const done = () => { if (state.report !== token || T.total != null || T.figures == null || T.content == null || imagesPending) return; T.total = Math.round(performance.now() - t0); logTiming(T); };
  state.contentLoading = true; render();
  // the report's saved content and its figures load at the same time (an issued report: its frozen figures)
  const figsP = p && r && !locked ? loadFigures(p, r) : Promise.resolve(null);
  if (r && !locked) { const fp = reloadFiles(r); if (fp) { imagesPending = true; const got = () => { T.images = Math.round(performance.now() - t0); imagesPending = false; done(); }; fp.then(got, got); } }
  let c = null;
  const contentP = warm && warm.id === token ? warm.p : loadContent(token); warm = null;
  try { c = await contentP; if (state.report === token) { state.content = c; state.edits = editsFrom(c); state.savedText = snapshotOf(state.edits); } }
  catch (e) { AM.reportLoadFailure(e, "Couldn't open the report"); if (state.report === token) state.contentError = e.message || String(e); }
  if (state.report !== token) return;
  T.content = Math.round(performance.now() - t0);
  state.contentLoading = false; render();
  if (locked && c) {
    const I = CONFIG.kinds.issued, figs = (c.sections.figures || {})[I], meta = (c.sections.frozen || {})[I];
    if (meta) { state.frozen = Object.assign({ reportId: token }, meta); loadFrozenFiles(token, meta.files); }
    else reloadFiles(r);
    if (figs) { state.figs = Object.assign({}, figs, { frozen: true, issuedAt: meta && meta.issuedAt }); T.figures = 0; done(); render(); return; }
    // issued before freezing existed: show the figures as they are now
    try { const f = await loadFigures(p, r); if (state.report === token) state.figs = f; }
    catch (e) { AM.reportLoadFailure(e, "Couldn't load the report figures"); if (state.report === token) state.figsError = e.message || String(e); }
    if (state.report === token) render();
    return;
  }
  try { const f = await figsP; if (state.report === token) state.figs = f; }
  catch (e) { AM.reportLoadFailure(e, "Couldn't load the report figures"); if (state.report === token) state.figsError = e.message || String(e); }
  T.figures = Math.round(performance.now() - t0); done();
  if (state.report === token) render();
}
// An issued report's images: exactly the files used when it was issued, read by their ids
async function loadFrozenFiles(token, F) {
  try {
    F = F || {};
    const ids = [F.cover && F.cover.id].concat(F.markup || [], F.keyPlan || [], F.lookahead || [], F.photos || []).filter(Boolean);
    const d = !ids.length ? { assets: [] } : demoOn() ? { assets: DEMO.assets(ids) }
      : await gql('query ($i: [ID!]!) { assets(ids: $i) { id name public_url file_extension created_at } }', { i: ids });
    const by = {}; (d.assets || []).forEach(a => { by[String(a.id)] = { id: String(a.id), name: a.name, url: a.public_url, created: a.created_at }; });
    const list = k => (F[k] || []).map(id => by[String(id)]).filter(Boolean);
    keepUrls(Object.values(by));
    if (state.report !== token) return;
    state.files = { reportId: token, cur: { markup: list('markup'), keyPlan: list('keyPlan'), lookahead: list('lookahead'), photos: list('photos') },
      cover: F.cover ? by[String(F.cover.id)] || null : null, coverFrom: F.cover ? F.cover.from || null : null };
    render();
  } catch (e) { console.warn(LOG, 'Frozen images could not be loaded', e); if (state.report === token) msg('Images could not be loaded: ' + (e.message || e)); }
}

/* ================= In-app confirm (browser pop-ups can be blocked inside monday) ================= */
function ask(text, yes, no) {
  return new Promise(res => {
    $('dlgText').textContent = text; $('dlgYes').textContent = yes || 'OK'; $('dlgNo').textContent = no || 'Cancel';
    $('dlg').hidden = false; $('dlgYes').focus();
    const done = v => { $('dlg').hidden = true; $('dlgYes').onclick = $('dlgNo').onclick = null; res(v); };
    $('dlgYes').onclick = () => done(true); $('dlgNo').onclick = () => done(false);
  });
}
// Before leaving a report with unsaved changes
async function okToLeave() {
  if (!isDirty()) return true;
  return ask('This report has unsaved changes. Leave without saving them?', 'Leave without saving', 'Stay');
}

/* ================= Edit mode and Save draft ================= */
function toggleEdit() {
  const ctx = context(); if (!ctx) return;
  const curId = ctx.slides[state.page] && ctx.slides[state.page].id;
  state.editing = !state.editing && canEdit(curReport());
  const after = context();
  const i = after ? after.slides.findIndex(s => s.id === curId) : -1;
  state.page = i >= 0 ? i : 0;
  render();
}
function applyInput(el) {
  const sid = el.dataset.sec, path = JSON.parse(el.dataset.k);
  ensureSection(sid);
  setPath(sid, path, el.value);
}
async function saveDraft() {
  const r = curReport();
  if (!r || !canEdit(r) || state.saving) return;
  const keys = changedKeys();
  if (!keys.length) return;
  state.saving = true; renderSaveState(); msg('');
  try {
    // someone else may have saved this report since it was opened
    const fresh = await loadContent(r.id);
    const serverText = k => { const x = (fresh.sections[k] || {})[CONFIG.kinds.edits]; return x === undefined ? undefined : JSON.stringify(x); };
    const clashes = keys.filter(k => serverText(k) !== state.savedText[k]);
    if (clashes.length) {
      const names = clashes.map(k => k === 'layout' ? 'the slide list' : (NAME[typeOf(k)] || k)).join(', ');
      state.saving = false; renderSaveState();
      if (!await ask(`Someone else saved changes to ${names} after you opened this report. Save yours over theirs?`, 'Save mine', 'Cancel')) { msg('Not saved.'); return; }
      state.saving = true; renderSaveState();
    }
    for (const k of keys) await saveSection(fresh, k, CONFIG.kinds.edits, state.edits[k] === undefined ? null : state.edits[k], { reload: false });
    const after = await loadContent(r.id);
    // keep what was typed; take everyone else's latest for the sections not changed here
    const latest = editsFrom(after);
    Object.keys(latest).forEach(k => { if (!keys.includes(k)) state.edits[k] = latest[k]; });
    state.content = after; state.savedText = snapshotOf(latest);
    msg(`Saved at ${new Date().toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit' })}.`);
  } catch (e) { msg('Could not save: ' + (e.message || e)); }
  state.saving = false; render();
}
// Slide list: open, reorder, hide, duplicate (with its typed-in content), remove a copy
function slideAction(act, id, i) {
  const ctx = context(); if (!ctx) return;
  if (act === 'go') { state.mode = 'slides'; state.page = i; render(); return; }
  const at = currentLayout().slides.findIndex(s => s.id === id);
  if (at < 0) return;
  if (act === 'up' || act === 'down') {
    const to = act === 'up' ? at - 1 : at + 1;
    setLayout(L => { const t = L.slides[at]; L.slides[at] = L.slides[to]; L.slides[to] = t; });
    state.page = to;
  } else if (act === 'hide') {
    setLayout(L => { L.hidden[id] = !L.hidden[id]; });
  } else if (act === 'dup') {
    const src = currentLayout().slides[at], nid = newSlideId(src.type);
    setLayout(L => { L.slides.splice(at + 1, 0, { id: nid, type: src.type }); });
    if (state.edits[id] !== undefined) state.edits[nid] = deepCopy(state.edits[id]);
    state.page = at + 1; state.mode = 'slides';
  } else if (act === 'remove') {
    setLayout(L => { L.slides = L.slides.filter(s => s.id !== id); });
    state.edits[id] = undefined;
    state.page = Math.max(0, at - 1);
  }
  render();
}

/* ================= Look-ahead: tasks planned in the next weeks, from the project board ================= */
// Tracked tasks are found as the programme snapshot finds them: the lowest rows with an Install / Installations row above.
// Dates: Latest Baseline, else Original Baseline, else Timeline. Complete tasks (Actual 100%) are left out.
const LA_MAX = 8;   // tasks listed per week; the rest are counted in a last line
async function loadProgrammeTasks(boardId) {
  if (demoOn()) { await DEMO.pause(300); return DEMO.programmeTasks(boardId); }
  const meta = await gql('query ($b: [ID!]) { boards(ids: $b, hierarchy_types: [classic, multi_level]) { id columns { id title type } } }', { b: [String(boardId)] });
  const b = (meta.boards || [])[0];
  if (!b) throw new Error('The project board could not be read.');
  const norm = s => String(s || '').trim().toLowerCase();
  const tl = (id, title) => b.columns.find(c => c.type === 'timeline' && (c.id === id || c.id.endsWith('__' + id))) || b.columns.find(c => c.type === 'timeline' && norm(c.title) === norm(title));
  const cols = { latest: tl('timerange_mm8b45mv', 'Latest Baseline'), original: tl('timerange_mm8bx25a', 'Original Baseline'), timeline: tl('', 'Timeline'),
    actual: b.columns.find(c => c.id === 'numeric_mm85vp3d') || b.columns.find(c => norm(c.title) === 'actual %') };
  const ids = Object.values(cols).filter(Boolean).map(c => c.id);
  const F = `cursor items { id name parent_item { id } column_values(ids: $c, capabilities: [CALCULATED]) { id text value ... on TimelineValue { from to } ... on NumbersValue { number } } }`;
  let d = await gql(`query ($b: [ID!], $c: [String!]) { boards(ids: $b, hierarchy_types: [classic, multi_level]) { items_page(limit: 500, hierarchy_scope_config: "allItems") { ${F} } } }`, { b: [String(boardId)], c: ids });
  let page = d.boards[0].items_page, items = page.items;
  while (page.cursor) { d = await gql(`query ($cur: String!, $c: [String!]) { next_items_page(limit: 500, cursor: $cur) { ${F} } }`, { cur: page.cursor, c: ids }); page = d.next_items_page; items = items.concat(page.items); }
  const cv = (it, c) => c && (it.column_values || []).find(v => v.id === c.id);
  const dates = v => { if (!v) return null; let f = v.from, t = v.to; if (!f || !t) { try { const j = JSON.parse(v.value || 'null'); if (j) { f = j.from; t = j.to; } } catch (e) {} } return f && t ? [String(f).slice(0, 10), String(t).slice(0, 10)] : null; };
  const byId = {}, kids = {};
  items.forEach(it => { byId[it.id] = it; if (it.parent_item) kids[it.parent_item.id] = 1; });
  const out = [];
  items.forEach(it => {
    if (kids[it.id]) return;
    const chain = []; let p = it.parent_item && byId[it.parent_item.id], g = 0;
    while (p && g++ < 12) { chain.unshift(p.name); p = p.parent_item && byId[p.parent_item.id]; }
    if (!chain.some(n => /^install(ation)?s?$/i.test(String(n).trim()))) return;
    const span = dates(cv(it, cols.latest)) || dates(cv(it, cols.original)) || dates(cv(it, cols.timeline));
    const a = cv(it, cols.actual), actual = a ? (typeof a.number === 'number' ? a.number : num(a.text)) : 0;
    if (!span || actual >= 100) return;
    out.push({ label: chain.filter(n => !/^install/i.test(String(n).trim())).concat([it.name]).join(' › '), from: span[0], to: span[1] });
  });
  return out;
}
async function fillLookahead(sid) {
  const p = curProject(), r = curReport(), per = r && periodOf(r);
  if (!p || !per) return;
  if (!p.boardId) { msg(`${p.code} has no Project Board ID on the Projects board, so its programme can't be read.`); return; }
  const e = E(sid);
  if ((e.w || []).some(x => String(x || '').trim()) && !await ask('Replace the planned lists with the tasks from the programme?', 'Replace', 'Cancel')) return;
  msg('Reading the programme…');
  try {
    const tasks = await loadProgrammeTasks(p.boardId);
    const lists = per.next.map(mon => {
      const from = iso(mon), to = iso(addDays(mon, 6));
      const due = tasks.filter(t => t.from <= to && t.to >= from).sort((a, b) => a.from.localeCompare(b.from) || a.label.localeCompare(b.label));
      const lines = due.slice(0, LA_MAX).map(t => t.label);
      if (due.length > LA_MAX) lines.push(`+ ${due.length - LA_MAX} more tasks`);
      return lines.join('\n');
    });
    lists.forEach((txt, i) => setPath(sid, ['w', i], txt));
    render();
    const n = lists.reduce((a, l) => a + (l ? l.split('\n').length : 0), 0);
    msg(n ? 'Planned lists filled from the programme. Edit them as needed, then save.' : 'No tasks are planned in those weeks on the programme.');
  } catch (err) { msg('Could not read the programme: ' + (err.message || err)); }
}

/* ================= Uploading images ================= */
// Reads this report's images again (after an upload, or when coming back to the app)
let filesLoading = null;
function reloadFiles(r) {
  r = r || curReport();
  if (!r || filesLoading) return filesLoading;
  if (state.frozen && state.frozen.reportId === r.id) return Promise.resolve();   // issued: the images frozen at issue
  filesLoading = loadReportFiles(r).then(f => {
    if (state.report !== r.id) return;
    const before = JSON.stringify(state.files && state.files.cur), after = JSON.stringify(f.cur);
    state.files = f;
    if (before !== after && /^Add the /.test($('msg').textContent)) msg('');
    render();
  })
    .catch(e => { console.warn(LOG, 'Images could not be loaded', e); if (state.report === r.id) msg('Images could not be loaded: ' + (e.message || e)); })
    .finally(() => { filesLoading = null; });
  return filesLoading;
}
// Upload buttons open the computer's file picker and upload straight into the report item's File column
// (monday's "triggerFilesUpload"; works when the app is open on the Client Report board, not in the app preview or the mobile app).
// If the upload can't start, the item card opens instead so the file can be added there.
const FILE_COLUMN_TITLES = { cover: 'Cover Image', markup: 'Marked-up Drawing', keyPlan: 'Key Plan', lookahead: 'Look-ahead Drawing', photos: 'Progress Photos' };
const IMAGE_NAMES = { cover: 'project image', markup: 'marked-up drawing', keyPlan: 'key plan', lookahead: 'look-ahead drawing', photos: 'photos' };
// After Upload, check every 2 seconds (up to 2 minutes) until the new image is there, then show it.
let watch = null;
const fileSig = (f, key) => JSON.stringify(((f && f.cur[key]) || []).map(a => a.id));
function watchFor(key) {
  if (watch) clearInterval(watch.timer);
  const r = curReport(); if (!r) return;
  const before = fileSig(state.files, key), started = Date.now();
  watch = { key, timer: setInterval(async () => {
    if (state.report !== r.id || Date.now() - started > 120000) { clearInterval(watch.timer); watch = null; return; }
    try {
      const f = await loadReportFiles(r);
      if (state.report === r.id && fileSig(f, key) !== before) { clearInterval(watch.timer); watch = null; state.files = f; msg(''); render(); }
    } catch (e) { /* try again on the next tick */ }
  }, 2000) };
}
async function openUpload(key) {
  const r = curReport(); if (!r) return;
  if (demoOn()) { demoUpload(r, key); return; }
  const columnId = CONFIG.report.files[key];
  try {
    await monday.execute('triggerFilesUpload', { boardId: Number(CONFIG.boards.reports), itemId: Number(r.id), columnId });
    watchFor(key);
  } catch (e) {
    console.warn(LOG, 'triggerFilesUpload failed, opening the item card', e);
    msg(`Add the ${IMAGE_NAMES[key]} in the panel that opened, then close it. The slide updates by itself.`);
    try { await monday.execute('openItemCard', { itemId: Number(r.id), kind: 'columns' }); watchFor(key); } catch (e2) { msg('Could not open the upload: ' + (e2.message || e2)); }
  }
}
// monday also tells the app when an item on this board changes: read the images again straight away
try { monday.listen('events', ev => { const d = (ev && ev.data) || {}; if (state.report && (!d.itemId || String(d.itemId) === state.report)) reloadFiles(); }); } catch (e) {}
// Coming back to the app after uploading in monday: read the images again (at most every few seconds)
let lastFocusReload = 0;
window.addEventListener('focus', () => { if (state.report && Date.now() - lastFocusReload > 4000) { lastFocusReload = Date.now(); reloadFiles(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden && state.report && Date.now() - lastFocusReload > 4000) { lastFocusReload = Date.now(); reloadFiles(); } });

// Remove (cover and drawings): clears the report's File column after asking.
async function removeFile(key) {
  const r = curReport(); if (!r) return;
  if (!await ask(`Remove the ${IMAGE_NAMES[key]} from this report?`, 'Remove', 'Cancel')) return;
  if (demoOn()) { DEMO.clearFiles(r.id, key); msg('Image removed (demo data).'); reloadFiles(); return; }
  try {
    await gql('mutation ($b: ID!, $i: ID!, $c: String!, $v: JSON!) { change_column_value(board_id: $b, item_id: $i, column_id: $c, value: $v) { id } }',
      { b: String(CONFIG.boards.reports), i: r.id, c: CONFIG.report.files[key], v: JSON.stringify({ clear_all: true }) });
    msg('Image removed.');
  } catch (e) { msg('Could not remove the image: ' + (e.message || e)); }
  reloadFiles();
}

// Demo data: Upload opens this computer's file picker; the pictures are shown in this page only and never uploaded.
function demoUpload(r, key) {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.multiple = key === 'photos';
  input.addEventListener('change', async () => {
    const chosen = [...(input.files || [])].filter(f => /^image\//.test(f.type));
    if (!chosen.length) return;
    try {
      const list = await Promise.all(chosen.map(f => blobAsDataURL(f).then(url => ({ name: f.name, url }))));
      if (state.report !== r.id) return;
      DEMO.addFiles(r.id, key, list);
      msg(`Added ${list.length === 1 ? 'the picture' : list.length + ' pictures'} (demo data: shown here only, not uploaded to monday).`);
      reloadFiles(r);
    } catch (e) { msg('Could not read the picture: ' + (e.message || e)); }
  });
  input.click();
}
const blobAsDataURL = b => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => no(fr.error); fr.readAsDataURL(b); });
