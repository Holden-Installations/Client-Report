/* Client Report — reports.js
 * Issue report, revisions, changing the period, new report, remembered choices, refresh.
 */
/* ================= Issue report (Phase 5) =================
   Freezes the report: its figures, the project details and the images used, saved as "Issued data" on the report item.
   Sets Report Status = Issued, Issued On = today, Issued By = you. Issued reports open from the frozen copy and can't be edited.
   Issuing a revision marks the earlier issued revision of the same report Superseded. */
// Slides that show a problem or missing data, as the client would see them
function slidesWithProblems() {
  const ctx = exportContext(); if (!ctx) return [];
  const area = document.createElement('div'); area.id = 'exportArea';
  area.innerHTML = ctx.slides.map(s => slideHTML(s, ctx)).join('');
  document.body.appendChild(area);
  const pages = [...area.querySelectorAll('section.slide')];
  const out = ctx.slides.filter((s, i) => pages[i] && pages[i].querySelector('.err, .note')).map(s => s.tab);
  area.remove();
  return out;
}
async function setReportColumns(itemId, vals) {
  if (demoOn()) return DEMO.setColumns(itemId, vals);
  await gql('mutation ($b: ID!, $i: ID!, $v: JSON!) { change_multiple_column_values(board_id: $b, item_id: $i, column_values: $v) { id } }',
    { b: String(CONFIG.boards.reports), i: String(itemId), v: JSON.stringify(vals) });
}
async function issueReport() {
  const r = curReport(), p = curProject();
  if (!r || !p || !canEdit(r) || state.busy) return;
  if (!state.figs) { msg(state.figsError ? 'The figures could not be loaded, so the report can\'t be issued yet.' : 'The figures are still loading. Try again in a moment.'); return; }
  if (isDirty()) {
    if (!await ask('Save your changes first?', 'Save and continue', 'Cancel')) return;
    await saveDraft();
    if (isDirty()) { msg('The changes could not be saved, so the report was not issued.'); return; }
  }
  if (!state.files) await reloadFiles(r);
  const issues = slidesWithProblems(), name = `Report ${r.no}${r.revision ? ' rev ' + r.revision : ''}`;
  const text = `Issue ${name}?\n\nThe report will be locked and won't change. To make changes later, create a revision.`
    + (issues.length ? `\n\nMissing data on: ${issues.join(', ')}.` : '');
  if (!await ask(text, 'Issue report', 'Cancel')) return;
  state.busy = true; msg('Issuing…'); render();
  try {
    const me = demoOn() ? DEMO.me() : ((await gql('query { me { id name } }')) || {}).me || {};
    const F = state.files || { cur: {} }, removed = E('photoMeta').removed || [];
    const one = k => { const a = newest(F.cur[k]); return a ? [a.id] : []; };
    const meta = {
      issuedAt: new Date().toISOString(), issuedBy: me.name || '',
      project: { name: p.name, code: p.code, client: p.client, pmNames: p.pmNames },
      files: { cover: F.cover ? { id: F.cover.id, from: F.coverFrom || null } : null, markup: one('markup'), keyPlan: one('keyPlan'), lookahead: one('lookahead'),
        photos: (F.cur.photos || []).filter(a => !removed.includes(a.id)).map(a => a.id) }
    };
    const store = await loadContent(r.id), I = CONFIG.kinds.issued;
    const figs = Object.assign({}, state.figs); delete figs.frozen; delete figs.issuedAt;
    await saveSection(store, 'figures', I, figs, { reload: false });
    await saveSection(store, 'frozen', I, meta, { reload: false });
    const R = CONFIG.report, vals = { [R.status]: { label: CONFIG.statusLabels.issued }, [R.issuedOn]: { date: iso(new Date()) } };
    if (me.id) vals[R.issuedBy] = { personsAndTeams: [{ id: Number(me.id), kind: 'person' }] };
    await setReportColumns(r.id, vals);
    // an earlier issued revision of this report is now superseded
    for (const x of state.reports.filter(x => x.projectId === r.projectId && x.no === r.no && x.revision < r.revision && x.status === CONFIG.statusLabels.issued))
      await setReportColumns(x.id, { [R.status]: { label: CONFIG.statusLabels.superseded } });
    cache.clear(); state.reports = await loadReports();
    state.busy = false; msg(`${name} issued.`);
    await openReport(r.id);
  } catch (e) { state.busy = false; msg('Could not issue the report: ' + (e.message || e)); render(); }
}
// Copies a report's typed content (all saved sections except those listed) into another report
async function copyContent(fromId, toId, skip, forNewPeriod) {
  const src = editsFrom(await loadContent(fromId));
  // a new period: the look-ahead's weekly lists belong to the old period (constraints carry over)
  if (forNewPeriod) Object.keys(src).filter(k => typeOf(k) === 'lookahead').forEach(k => { src[k] = Object.assign({}, src[k], { w: [] }); });
  const store = await loadContent(toId);
  for (const k of Object.keys(src)) if (!(skip || []).includes(k)) await saveSection(store, k, CONFIG.kinds.edits, src[k], { reload: false });
}
// Create revision: a new draft of the same report number, with everything copied (images carry over from the original)
async function createRevision() {
  const r = curReport(), p = curProject();
  if (!r || !p || r.status !== CONFIG.statusLabels.issued || state.busy) return;
  const same = reportsFor(p.id).filter(x => x.no === r.no);
  const open = same.find(x => x.revision > r.revision && canEdit(x));
  if (open) { msg(`Report ${r.no} rev ${open.revision} is already being drafted.`); await openReport(open.id); return; }
  const rev = Math.max(...same.map(x => x.revision)) + 1;
  if (!await ask(`Create Report ${r.no} rev ${rev}?\n\nYou'll get an editable copy. The issued report stays as it is.`, 'Create revision', 'Cancel')) return;
  state.busy = true; msg('Creating the revision…'); render();
  try {
    const per = periodOf(r);
    const id = await createReport(p, r.no, per ? per.w1 : parseISO(r.week1), per ? per.weeks : CONFIG.period.defaultWeeks, rev);
    await copyContent(r.id, id, []);
    cache.clear(); state.reports = await loadReports();
    state.busy = false; msg(`Report ${r.no} rev ${rev} created as a draft.`);
    await openReport(id);
  } catch (e) { state.busy = false; msg('Could not create the revision: ' + (e.message || e)); render(); }
}

/* ================= Change the open report's period ================= */
async function changePeriod(n) {
  const r = curReport(), per = r && periodOf(r);
  if (!r || !per || n === per.weeks) { render(); return; }
  if (!await okToLeave()) { render(); return; }
  try {
    if (![CONFIG.statusLabels.draft, CONFIG.statusLabels.review].includes(r.status)) throw new Error('Issued reports keep their period.');
    const wc = await weeksCol();
    if (!wc) throw new Error(`Add a Numbers column titled "${CONFIG.period.weeksColumnTitle}" to the Client Report board, then use Refresh.`);
    const end = addDays(per.w1, 7 * n - 1);
    // the new period must not run into the project's next report
    const clash = state.reports.find(x => x.id !== r.id && x.projectId === r.projectId && parseISO(x.week1) && parseISO(x.week1) > per.w1 && parseISO(x.week1) <= end);
    if (clash) throw new Error(`A ${n}-week period would overlap Report ${clash.no}, which starts ${fDMY(parseISO(clash.week1))}.`);
    state.busy = true; msg('Changing the period…'); render();
    await setReportColumns(r.id, { [wc]: String(n), [CONFIG.report.statusDate]: { date: iso(addDays(per.w1, 7 * n - 3)) } });
    cache.clear();
    state.reports = await loadReports();
    state.busy = false;
    const np = periodOf(curReport() || r);
    msg(`Report ${r.no} now covers ${np ? periodText(np) : n + ' weeks'}.`);
    await openReport(r.id);
  } catch (e) { state.busy = false; msg('Could not change the period: ' + (e.message || e)); render(); }
}

/* ================= New report ================= */
function openNewPanel() {
  const list = reportsFor(state.project), last = list[0];
  const lastPer = last ? periodOf(last) : null;
  $('newNo').value = last ? last.no + 1 : 1;
  $('newWeeks').value = String(lastPer ? lastPer.weeks : CONFIG.period.defaultWeeks);
  $('newWeek1').dataset.auto = '1';
  $('newCopyWrap').hidden = !last;
  $('newCopy').checked = true;
  $('newCopyText').textContent = last ? `Start from Report ${last.no}${last.revision ? ' rev ' + last.revision : ''}'s content (commentary, tables, constraints and slide layout; not photos or the weekly look-ahead)` : '';
  newDefaults();
  $('newPanel').hidden = false;
}
// Week 1 follows on from the last report; for a first report, the period ending this week.
function newDefaults() {
  const last = reportsFor(state.project)[0], lastPer = last ? periodOf(last) : null;
  const n = clampWeeks(+$('newWeeks').value);
  if ($('newWeek1').dataset.auto === '1') $('newWeek1').value = iso(lastPer ? addDays(lastPer.end, 1) : addDays(mondayOf(new Date()), -7 * (n - 1)));
  const w1 = parseISO($('newWeek1').value);
  const per = w1 ? periodOf({ week1: iso(w1), weeks: n }) : null;
  $('newHint').textContent = (last ? `Last report: Report ${last.no}${lastPer ? ', ' + periodShort(lastPer) : ''}. ` : 'First report for this project. ')
    + (per ? `This report covers ${periodText(per)}; status date ${fDMY(per.status)}.` : '');
}
async function createFromPanel() {
  const p = curProject(), no = parseInt($('newNo').value, 10), w1 = parseISO($('newWeek1').value), n = clampWeeks(+$('newWeeks').value);
  if (!p) return;
  if (!(no > 0)) { msg('Enter a report number.'); return; }
  if (!w1 || w1.getDay() !== 1) { msg('Week 1 commencing must be a Monday.'); return; }
  if (!await okToLeave()) return;
  state.busy = true; $('newCreate').disabled = true; msg('Creating the draft…'); render();
  try {
    const id = await createReport(p, no, w1, n);
    const last = reportsFor(p.id)[0];
    if (last && $('newCopy').checked) { msg('Copying the last report\'s content…'); await copyContent(last.id, id, ['photoMeta'], true); }
    cache.clear();
    state.reports = await loadReports();
    if (!state.reports.some(r => r.id === id)) throw new Error('The report was created but could not be read back yet. Use Refresh in a moment.');
    $('newPanel').hidden = true; state.page = 0; msg(`Report ${no} created as a draft.`);
    state.busy = false; await openReport(id);
  } catch (e) { msg('Could not create the report: ' + (e.message || e)); state.busy = false; render(); }
  $('newCreate').disabled = false;
}

/* ================= Remembered choices (this browser only) ================= */
const PREFS_KEY = 'holden-client-report';
const prefsKey = () => PREFS_KEY + (demoOn() ? '-demo' : '');   // demo data remembers its own project, report and page
function savePrefs() {
  if (state.loading) return;   // nothing chosen yet: keep what was remembered
  try {
    const p = curProject(), r = curReport(), src = state.figs && state.figs.source;
    // boardId, locked and live let the next start-up begin reading the report straight away (see earlyStart)
    localStorage.setItem(prefsKey(), JSON.stringify({ project: state.project, report: state.report, page: state.page, mode: state.mode,
      boardId: p ? p.boardId : '', locked: isLocked(r), live: src ? src.mode === 'live' : null }));
  } catch (e) {}
}
// Start-up: the remembered report's content and figures start loading at once, alongside the lists of projects and
// reports, instead of after them. Everything read here is the same call the report makes anyway; if another report
// ends up open, these results are simply not used.
function earlyStart() {
  try {
    const p = JSON.parse(localStorage.getItem(prefsKey()) || 'null');
    if (!p || !p.report) return;
    warm = { id: String(p.report), p: loadContent(p.report) }; warm.p.catch(() => {});
    if (p.locked) return;                       // issued: figures come from the frozen copy
    if (p.project) loadSnapshots(p.project).catch(() => {});
    if (p.live !== false) {                     // last time the figures were read live from POAP (or not known)
      if (p.boardId) loadPOAP(p.boardId).catch(() => {});
      loadSitePerformance().catch(() => {});
    }
  } catch (e) {}
}
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(prefsKey()) || 'null');
    if (!p) return;
    if (state.projects.some(x => x.id === p.project)) state.project = p.project;
    if (state.reports.some(x => x.id === p.report && x.projectId === state.project)) state.report = p.report;
    if (Number.isInteger(p.page)) state.page = p.page;
    if (p.mode === 'all' || p.mode === 'slides') state.mode = p.mode;
  } catch (e) {}
}

async function loadAll() {
  const [projects, reports] = await Promise.all([loadProjects(), loadReports()]);
  state.projects = projects; state.reports = reports;
}
async function refresh() {
  if (!await okToLeave()) return;
  cache.clear(); poapCache.clear(); snapCache.clear(); snapKnown.clear(); forgetPoapGroups(); weeksColPromise = null; state.loading = true; state.error = ''; render();
  try { await loadAll(); } catch (e) { state.error = e.message || String(e); }
  state.loading = false;
  if (!state.reports.some(r => r.id === state.report)) state.report = (reportsFor(state.project)[0] || {}).id || '';
  await openReport(state.report);
}
