/* Client Report — start.js
 * Button and keyboard events, console helpers, and start-up (init). Must load last.
 */
/* ================= Events ================= */
$('fProject').addEventListener('change', async e => {
  const v = e.target.value; if (!await okToLeave()) { render(); return; }
  state.project = v; state.page = 0; $('newPanel').hidden = true; openReport((reportsFor(state.project)[0] || {}).id);
});
$('fReport').addEventListener('change', async e => {
  const v = e.target.value; if (!await okToLeave()) { render(); return; }
  state.page = 0; openReport(v);
});
$('editBtn').addEventListener('click', toggleEdit);
$('pdfBtn').addEventListener('click', exportPdf);
$('pptBtn').addEventListener('click', exportPptx);
$('issueBtn').addEventListener('click', issueReport);
$('revBtn').addEventListener('click', createRevision);
$('saveBtn').addEventListener('click', saveDraft);
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-sl]'); if (!b) return; const chip = b.closest('.chipb'); slideAction(b.dataset.sl, chip.dataset.id, +b.dataset.i); });
$('addPhotos').addEventListener('click', () => {
  const L = currentLayout(); let at = -1; L.slides.forEach((s, i) => { if (s.type === 'photos') at = i; });
  if (at < 0) at = Math.max(0, L.slides.length - 2);
  const nid = newSlideId('photos');
  setLayout(x => { x.slides.splice(at + 1, 0, { id: nid, type: 'photos' }); });
  state.mode = 'slides'; state.page = at + 1; render();
});
// typing updates the report straight away; leaving a field redraws totals and the At a glance tile
$('stage').addEventListener('input', e => { const el = e.target; if (!el.dataset || !el.dataset.k) return; applyInput(el); renderSaveState(); });
$('stage').addEventListener('change', e => { const el = e.target; if (!el.dataset || !el.dataset.k) return; applyInput(el); setTimeout(render, 0); });
$('stage').addEventListener('click', e => {
  const up = e.target.closest('[data-upload]'); if (up && state.editing) { openUpload(up.dataset.upload); return; }
  const fl = e.target.closest('[data-fillla]'); if (fl && state.editing) { fillLookahead(fl.dataset.fillla); return; }
  const rm = e.target.closest('[data-remove]'); if (rm && state.editing) { removeFile(rm.dataset.remove); return; }
  const hp = e.target.closest('[data-hidephoto]');
  if (hp && state.editing) {
    const list = (E('photoMeta').removed || []).slice(); list.push(hp.dataset.hidephoto);
    setPath('photoMeta', ['removed'], list); render(); return;
  }
  const b = e.target.closest('[data-act]'); if (!b || !state.editing) return;
  const sid = b.dataset.sec, path = JSON.parse(b.dataset.k);
  ensureSection(sid);
  let arr = getPath(state.edits[sid], path);
  if (!Array.isArray(arr)) { setPath(sid, path, []); arr = getPath(state.edits[sid], path); }
  if (b.dataset.act === 'add') arr.push(JSON.parse(b.dataset.tpl));
  if (b.dataset.act === 'del') arr.splice(+b.dataset.i, 1);
  render();
});
window.addEventListener('beforeunload', e => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });
$('fWeeks').addEventListener('change', e => changePeriod(clampWeeks(+e.target.value)));
$('newBtn').addEventListener('click', openNewPanel);
$('newCancel').addEventListener('click', () => { $('newPanel').hidden = true; msg(''); });
$('newCreate').addEventListener('click', createFromPanel);
$('newWeeks').addEventListener('change', newDefaults);
$('newWeek1').addEventListener('change', () => { $('newWeek1').dataset.auto = ''; newDefaults(); });
$('refresh').addEventListener('click', refresh);
$('modeSlides').addEventListener('click', () => { state.mode = 'slides'; render(); });
$('modeAll').addEventListener('click', () => { state.mode = 'all'; render(); });
$('prev').addEventListener('click', () => { state.page--; render(); });
$('next').addEventListener('click', () => { state.page++; render(); });
$('tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) { state.page = +b.dataset.i; render(); } });
document.addEventListener('keydown', e => {
  if (/^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey || state.mode !== 'slides') return;
  const ctx = context(); if (!ctx) return;
  if (e.key === 'ArrowLeft' && state.page > 0) { state.page--; render(); }
  if (e.key === 'ArrowRight' && state.page < ctx.slides.length - 1) { state.page++; render(); }
});
window.addEventListener('resize', fitSlides);

// For checks in the browser console
window.ClientReport = { selfTest, imageTest, filesCheck, loadContent, saveSection, loadFigures, state, timings, demo: DEMO };

/* ================= Demo data switch ================= */
function showDemoSwitch() {
  $('demoSwitch').hidden = !DEMO.allowed();
  $('demoToggle').checked = demoOn();
  document.body.classList.toggle('demo', demoOn());
}
// Switching reloads the page, so nothing from one source is left over in the other. Demo changes are not kept.
$('demoToggle').addEventListener('change', async e => {
  const on = e.target.checked;
  if (!await okToLeave()) { e.target.checked = !on; return; }
  if (state.edits) state.savedText = snapshotOf(state.edits);   // already agreed to leave: no second warning on reload
  DEMO.set(on);
  $('demoToggle').disabled = true; msg(on ? 'Switching to demo data…' : 'Switching back to monday data…');
  location.reload();
});

/* ================= Start ================= */
function pickDefaults() {
  loadPrefs();
  if (!state.project) state.project = (state.projects.find(p => reportsFor(p.id).length) || state.projects[0] || {}).id || '';
  if (!state.report) state.report = (reportsFor(state.project)[0] || {}).id || '';
}
// After starting from the saved lists: read the live lists, and take them in. If the open report or its project changed
// (e.g. issued, period changed, or removed elsewhere), the report opens again, unless it has unsaved changes.
async function liveLists(opening) {
  const t0 = performance.now();
  let projects, reports;
  try { [projects, reports] = await Promise.all([loadProjects(), loadReports()]); }
  catch (e) { console.warn(LOG, 'The live lists of projects and reports could not be read; showing the saved ones', e); return; }
  await opening;
  const sig = () => JSON.stringify([curProject() || null, curReport() || null]);
  const before = sig();
  state.projects = projects; state.reports = reports;
  if (!state.projects.some(p => p.id === state.project)) state.project = '';
  if (!state.reports.some(r => r.id === state.report && r.projectId === state.project)) state.report = '';
  pickDefaults();
  console.info(`${LOG} Live lists read in the background, ${Math.round(performance.now() - t0)} ms`);
  if (sig() !== before && !isDirty() && !state.editing) { console.info(LOG, 'The open report changed since last time: opening it again'); await openReport(state.report); }
  else render();
}

(async function init() {
  showDemoSwitch();
  if (demoOn()) console.info(LOG, 'Demo data is on: nothing is read from or written to monday.');
  // start the remembered report and the boards every report needs, so they load while the projects and reports are read
  earlyStart();
  render();
  [loadProgressHistory].forEach(fn => { fn().catch(() => {}); });
  // lists saved last time: show them at once, and read the live ones in the background
  const saved = savedLists();
  if (saved) {
    state.projects = saved.projects; state.reports = saved.reports;
    T_LISTS = Math.round(performance.now());
    pickDefaults();
    state.loading = false;
    console.info(`${LOG} Saved lists from ${new Date(saved.at).toLocaleString('en-IE')} shown`);
    const opening = openReport(state.report);
    liveLists(opening);
    return;
  }
  try {
    await loadAll();
    T_LISTS = Math.round(performance.now());
    pickDefaults();
  } catch (e) { AM.reportLoadFailure(e, "Couldn't load the report lists"); state.error = e.message || String(e); }
  state.loading = false;
  await openReport(state.report);
})();
