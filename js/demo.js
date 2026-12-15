/* Client Report — demo.js
 * Demo data: invented projects, reports, figures and pictures, so the whole app can be tried without touching monday.
 * Switched on with the "Demo data" switch in the top bar (remembered in this browser; switching reloads the page).
 *
 * While it is on, the app works against a small database held in this page instead of monday:
 *  - every loader in data.js (projects, reports, snapshots, POAP, Site Performance, progress history, saved content,
 *    files) returns data built here, in exactly the shape the live loaders return;
 *  - every write (Save draft, Issue report, Create revision, New report, changing the period, uploading and removing
 *    pictures) changes that database instead of monday;
 *  - gql() refuses to run (data.js), so if anything were ever missed it fails with a message instead of reaching monday.
 * Nothing is kept: the demo starts again from the same invented data whenever the page is reloaded or demo is switched.
 * To remove the switch once it is no longer wanted, set CONFIG.demo.allowToggle = false.
 */
const DEMO_KEY = 'holden-client-report-demo';
const DEMO_WEEKS_COL = 'demo_weeks';   // stands in for the Period (weeks) column

const DEMO = {
  on: (() => { try { return !!(CONFIG.demo && CONFIG.demo.allowToggle) && localStorage.getItem(DEMO_KEY) === 'on'; } catch (e) { return false; } })(),
  _db: null, _img: {}, _seq: 0,
  allowed() { return !!(CONFIG.demo && CONFIG.demo.allowToggle); },
  set(on) { try { if (on && this.allowed()) localStorage.setItem(DEMO_KEY, 'on'); else localStorage.removeItem(DEMO_KEY); } catch (e) {} },
  db() { return this._db || (this._db = buildDemoDb()); },
  copy(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); },
  pause(ms) { return new Promise(ok => setTimeout(ok, ms == null ? 150 : ms)); },   // so "Saving…" and "Issuing…" are seen
  model(projectId) { return this.db().models[String(projectId)] || null; },
  modelByBoard(boardId) { const p = this.db().projects.find(x => x.boardId === String(boardId)); return p ? this.model(p.id) : null; },

  /* ---- reads: same shapes as the live loaders ---- */
  projects() {
    return this.db().projects.map(p => Object.assign({}, p, { pmIds: [], hsTarget: Object.assign({}, p.hsTarget),
      timeline: { start: new Date(p.timeline.start), end: new Date(p.timeline.end) } }));
  },
  reports() { return this.copy(this.db().reports); },
  poap(boardId) { const m = this.modelByBoard(boardId); return m ? this.copy(m.poap) : {}; },
  snapshots(projectId) { const m = this.model(projectId); return m ? this.copy(m.snaps) : {}; },
  sitePerformance() { return this.copy([].concat(...Object.values(this.db().models).map(m => m.site))); },
  progressHistory() { return this.copy([].concat(...Object.values(this.db().models).map(m => m.prog))); },
  quality() { return { benchmark: [], checksheet: [], handover: [] }; },
  // Look-ahead "Fill from programme": tasks not yet complete
  programmeTasks(boardId) {
    const m = this.modelByBoard(boardId);
    if (!m) throw new Error('The project board could not be read.');
    const t = iso(new Date());
    return this.copy(m.tasks.filter(x => x.to >= t));
  },
  content(reportId) {
    const id = String(reportId), saved = this.db().content[id] || {};
    const out = { reportId: id, sections: this.copy(saved), parts: {}, problems: [] };
    Object.entries(saved).forEach(([sec, kinds]) => Object.entries(kinds).forEach(([kind, data]) => {
      out.parts[sec + '|' + kind] = [{ id: 'demo', part: 1, text: toAsciiJSON(data) }];
    }));
    return out;
  },
  asset(aid) {
    const a = this.db().assets[aid];
    return a ? { id: a.id, name: a.name, url: a.url || this.image(a.img), created: a.created } : null;
  },
  files(ids) {
    const db = this.db(), out = {};
    ids.map(String).forEach(id => {
      const F = db.files[id]; if (!F) return;
      const o = {};
      FILE_KEYS.forEach(k => { o[k] = (F[k] || []).map(aid => this.asset(aid)).filter(Boolean); o[k + 'Other'] = []; });
      out[id] = o;
    });
    return out;
  },
  assets(ids) {   // as monday's assets query
    return ids.map(id => this.asset(String(id))).filter(Boolean)
      .map(a => ({ id: a.id, name: a.name, public_url: a.url, file_extension: a.name.split('.').pop(), created_at: a.created }));
  },
  image(name) { return this._img[name] || (this._img[name] = paintDemoImage(name)); },
  me() { return { id: '1', name: 'Demo user' }; },

  /* ---- writes: change the demo database, never monday ---- */
  async saveSection(store, section, kind, data, opts) {
    const key = section + '|' + kind, raw = data == null ? '' : toAsciiJSON(data);
    if ((store.parts[key] || []).map(x => x.text).join('') === raw) return false;
    const db = this.db(), c = db.content[store.reportId] || (db.content[store.reportId] = {});
    if (data == null) { if (c[section]) { delete c[section][kind]; if (!Object.keys(c[section]).length) delete c[section]; } }
    else (c[section] = c[section] || {})[kind] = this.copy(data);
    await this.pause(60);
    if (opts && opts.reload === false) return true;
    Object.assign(store, this.content(store.reportId));
    return true;
  },
  async createReport(project, no, week1, weeks, revision) {
    const db = this.db(), id = String(9300000901 + (++this._seq));
    db.reports.push({ id, name: `${project.name} · Report ${no}${revision ? ' rev ' + revision : ''}`, projectId: project.id, no, revision: revision || 0,
      weeks, week1: iso(week1), statusDate: iso(addDays(week1, 7 * weeks - 3)), presentedOn: '', preparedBy: project.pmNames,
      status: CONFIG.statusLabels.draft, issuedOn: '' });
    db.content[id] = {}; db.files[id] = {};
    await this.pause();
    return id;
  },
  // As change_multiple_column_values on the Client Report board
  async setColumns(itemId, vals) {
    const r = this.db().reports.find(x => x.id === String(itemId));
    if (!r) throw new Error('Report not found in the demo data.');
    const R = CONFIG.report;
    Object.entries(vals).forEach(([col, v]) => {
      if (col === R.status) r.status = v.label;
      else if (col === R.issuedOn) r.issuedOn = v.date;
      else if (col === R.statusDate) r.statusDate = v.date;
      else if (col === R.week1) r.week1 = v.date;
      else if (col === R.presentedOn) r.presentedOn = v.date;
      else if (col === DEMO_WEEKS_COL) r.weeks = clampWeeks(+v);
    });
    await this.pause();
  },
  // Pictures chosen on this computer: shown in this page only, never uploaded
  addFiles(reportId, key, list) {
    const db = this.db(), F = db.files[String(reportId)] || (db.files[String(reportId)] = {});
    list.forEach(f => {
      const id = 'demo-up-' + (++this._seq);
      db.assets[id] = { id, name: f.name, url: f.url, created: new Date().toISOString() };
      (F[key] = F[key] || []).push(id);
    });
  },
  clearFiles(reportId, key) { const F = this.db().files[String(reportId)]; if (F) F[key] = []; }
};

/* =========================================================
   The invented data. Seeded random numbers, so every visit shows the same projects and figures
   (dates move with today, so the latest report is always the current period).
   ========================================================= */
function buildDemoDb() {
  const DAY = 86400000;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const seeded = (str) => {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };
  const between = (r, lo, hi) => lo + r() * (hi - lo);
  const int = (r, lo, hi) => Math.floor(between(r, lo, hi + 1));
  const pick = (r, list) => list[Math.floor(r() * list.length)];
  const shuffle = (r, list) => list.map(x => [r(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const r1 = v => Math.round(v * 10) / 10;

  // Same invented projects and clients as the leadership report's demo data
  const DEFS = [
    { n: 0, name: '2026-004 | MILO06', client: 'Northwind Developments', pm: 'Aoife Brennan', profile: 'good',  from: -9,  to: 9,  weeks: 2, reports: 4, revision: 1, draft: 'Draft' },
    { n: 1, name: '2026-005 | CWL015', client: 'Brightwater Health',     pm: 'Tom Gallagher', profile: 'watch', from: -6,  to: 12, weeks: 1, reports: 4, revision: -1, draft: 'Draft' },
    { n: 2, name: '2026-006 | KGH014', client: 'Northwind Developments', pm: 'Priya Nair',    profile: 'late',  from: -11, to: 4,  weeks: 2, reports: 3, revision: -1, draft: 'In Review' },
    { n: 7, name: '2026-011 | NGC025', client: 'Meridian Estates',       pm: 'Seán Doyle',    profile: 'good',  from: -3,  to: 16, weeks: 2, reports: 0 }
  ];
  // good = on track, watch = at risk, late = action required
  const PROF = {
    good:  { varr: [0, 2],   lag: [0, 0.025], lagN: 0, short: 0.03, worst: 0.03, pace: 1.08, incP: 0.04, ncP: 0.02, tb: [1, 6] },
    watch: { varr: [-4, -2], lag: [0.08, 0.14], lagN: 2, short: 0.06, worst: 0.15, pace: 0.9, incP: 0.07, ncP: 0.1, tb: [9, 22] },
    late:  { varr: [-9, -6], lag: [0.2, 0.3],  lagN: 4, short: 0.2,  worst: 0.33, pace: 0.76, incP: 0.1, ncP: 0.18, tb: [28, 52] }
  };
  const AREAS = ['FOH-L0', 'FOH-L1', 'BOH-L0', 'DH-L1', 'DH-L2', 'Core A', 'Core B', 'Roof plant'];
  const TASKS = ['First fix containment', 'Partition framing', 'Ceiling grid install', 'Whitewall boarding', 'Column encasement',
    'Raised access floor', 'Door sets install', 'Fire stopping', 'Skirting and trims', 'Secondary steel', 'Bulkhead framing', 'Taping and jointing'];
  const PACKAGES = ['Partition system', 'Ceiling grid', 'Whitewall linings', 'Door sets', 'Raised floor', 'Fire stopping', 'Column encasement',
    'Bulkhead framing', 'Secondary steel', 'Acoustic panels', 'Mesh partitions'];
  const TEXT = {
    key: {
      good: ['Programme on track; actual progress ahead of plan in FOH areas.', 'No lost time injuries; leading H&S indicators above target.',
        'Design submittals closing out on time with no open client comments.', 'Procurement complete for all packages starting in the next period.',
        'Ceiling grid complete in DH-L1; snagging walk booked with the client.'],
      watch: ['Programme slightly behind in BOH-L0 due to M&E clashes; recovery sequence agreed with the PM.', 'Core B partition drawings awaiting revision; a small slip is expected until they are issued.',
        'H&S leading indicators below target this period; toolbox talk frequency increased.', 'Two packages still awaiting supplier selection.'],
      late: ['Programme behind on DH-L2 after a late steel delivery; recovery programme issued for client review.', 'One lost time injury this year; investigation complete and actions closed.',
        'Roof plant design changes remain unresolved; a client instruction is needed to proceed.', 'Labour shortage continues; agency resource requested to protect the critical path.']
    },
    ehs: {
      good: ['All operatives inducted; no incidents this period.', 'Weekly safety walk with the main contractor: no actions raised.', 'Housekeeping standard good across all work areas.'],
      watch: ['Near miss reported in BOH-L0 (unsecured board stack); toolbox talk delivered to all gangs.', 'Two corrective actions open from the client audit; due for close-out next week.', 'GCC returns below target; supervisors reminded to submit daily.'],
      late: ['Lost time injury investigation closed; revised RAMS briefed to all operatives.', 'Non-compliance raised for MEWP use without harness; operative retrained.', 'Overdue corrective actions escalated to the contracts manager.']
    },
    design: {
      good: ['Drawings for DH-L2 issued at Status A.', 'Tech subs for door sets approved first time.', 'No outstanding client comments.'],
      watch: ['Core B partition layout awaiting revision from the architect.', 'Two tech subs returned Status B; resubmission planned this week.', 'RFI on bulkhead heights outstanding for 9 days.'],
      late: ['Roof plant enclosure redesign on hold pending client instruction.', 'Fire stopping details not yet approved; works proceeding at risk in Core A.', 'Three RFIs overdue for response; escalated at the design meeting.']
    },
    quality: {
      good: ['Benchmarks approved for partitions and ceilings.', 'Check sheets up to date for all completed areas.'],
      watch: ['Benchmark for whitewall linings awaiting client sign-off.', 'Check sheets behind in BOH-L0; site supervisor catching up this week.'],
      late: ['Condition report raised for damaged boards in DH-L2; replacement ordered.', 'Several check sheets overdue; QA manager visiting site next week.']
    },
    commercial: {
      good: ['All current packages ordered and call-offs placed.', 'Acoustic panel supplier selected; PO issued.'],
      watch: ['Supplier selection for mesh partitions due next week.', 'Raised floor call-off delayed by revised quantities.'],
      late: ['Secondary steel re-procured after supplier delay.', 'Call-offs on hold for roof plant until design is confirmed.']
    },
    plan: {
      good: ['Progress steady across all areas; second fix started in FOH ahead of plan.', 'All labour on site; no access issues.'],
      watch: ['Access to BOH-L0 delayed by M&E clashes; labour resequenced to FOH.', 'Two operatives short this period; recovery plan agreed.'],
      late: ['Late steel delivery held up bulkhead framing on DH-L2.', 'Recovery programme prepared: second gang from next week and Saturday working agreed.']
    },
    con: {
      good: ['Client sign-off of DH-L1 benchmark'],
      watch: ['Revised Core B drawings from the architect', 'M&E clearance in BOH-L0'],
      late: ['Client instruction on roof plant design', 'Secondary steel delivery confirmation', 'Agency labour start date']
    },
    vo: {
      good: ['All variations agreed to date.', 'One new notification for additional door sets.'],
      watch: ['Two variations awaiting QS agreement.', 'Notification issued for resequencing costs in BOH-L0.'],
      late: ['Delay notification issued for the steel delivery.', 'Roof plant redesign costs to be valued once instructed.']
    },
    note: {
      watch: 'Recovery: labour moved from FOH; back on plan in two weeks.',
      late: 'Second gang starts Monday; recovery dates in the revised programme.'
    }
  };

  const projects = [], models = {}, reports = [], content = {}, files = {}, assets = {};
  let reportSeq = 0, assetSeq = 0;
  const addAsset = (img, name, created) => { const id = 'demo-a' + (++assetSeq); assets[id] = { id, name, img, created }; return id; };

  DEFS.forEach(def => {
    const r = seeded('client-demo|' + def.name), P = PROF[def.profile];
    const start = new Date(today.getFullYear(), today.getMonth() + def.from, 1 + int(r, 0, 20));
    const end = new Date(today.getFullYear(), today.getMonth() + def.to, 1 + int(r, 0, 25));
    const tl = { start, end }, months = Math.max(1, (end - start) / (30.4 * DAY));
    const hsTarget = { gcc: Math.round(months * between(r, 26, 36)), tbt: Math.round(months * between(r, 10, 14)), aud: Math.round(months * between(r, 3, 5)) };
    const p = { id: String(9000000101 + def.n), name: def.name, code: def.name.split('|').pop().trim(), client: def.client,
      boardId: String(9100000101 + def.n), pmNames: def.pm, pmIds: [], timeline: tl, hsTarget };
    projects.push(p);
    const m = models[p.id] = buildModel(p, def, P, r);

    /* ---------- reports: a chain of periods ending with the current one ---------- */
    const K = def.reports; if (!K) return;
    const W = def.weeks, w1Draft = addDays(mondayOf(today), -7 * (W - 1));
    const lastNo = Math.max(K, Math.floor((w1Draft - start) / (7 * W * DAY)) + 1);
    const chain = [];
    for (let k = 0; k < K; k++) {
      const w1 = addDays(w1Draft, -7 * W * (K - 1 - k)), no = lastNo - (K - 1 - k), status = addDays(w1, 7 * W - 3), draft = k === K - 1;
      const base = { projectId: p.id, no, weeks: W, week1: iso(w1), statusDate: iso(status), presentedOn: iso(addDays(status, 4)), preparedBy: def.pm };
      const issuedOn = d => iso(d > today ? today : d);
      const mk = (rev, st, issued) => {
        const row = Object.assign({ id: String(9300000001 + (++reportSeq)), name: `${p.name} · Report ${no}${rev ? ' rev ' + rev : ''}`, revision: rev, status: st, issuedOn: issued || '' }, base);
        reports.push(row); chain.push(row); return row;
      };
      if (draft) mk(0, def.draft);
      else if (k === def.revision) { mk(0, CONFIG.statusLabels.superseded, issuedOn(addDays(status, 3))); mk(1, CONFIG.statusLabels.issued, issuedOn(addDays(status, 5))); }
      else mk(0, CONFIG.statusLabels.issued, issuedOn(addDays(status, 3)));
    }

    /* ---------- typed-in content and pictures for each report ---------- */
    const photoPool = shuffle(r, [0, 1, 2, 3, 4, 5, 6, 7]);
    chain.forEach((rep, ci) => {
      const rr = seeded('client-demo|' + rep.id), per = periodOf(rep);
      const e = demoEdits(def, p, rep, per, rr, m);
      if (rep.revision) {   // the revision: content copied from rev 0, then corrected
        const prev = chain[ci - 1];
        Object.assign(e, DEMO.copy(Object.fromEntries(Object.entries(content[prev.id]).map(([k, v]) => [k, v.Edits]))));
        e.plan = Object.assign({}, e.plan, { comments: (e.plan.comments || '') + '\nRevised after client review: recovery dates updated.' });
      }
      content[rep.id] = {};
      Object.entries(e).forEach(([k, v]) => { content[rep.id][k] = { [CONFIG.kinds.edits]: v }; });
      const F = files[rep.id] = {};
      if (rep.revision) return;   // a revision uses rev 0's pictures, as in the live app
      const created = n => new Date(addDays(per.status, 0).getTime() + 12 * 3600000 + n * 1000).toISOString();
      if (ci === 0) F.cover = [addAsset('cover:' + def.n, `${p.code} site.jpg`, created(0))];
      F.markup = [addAsset(`markup:${def.n}:${rep.no}`, 'Marked-up drawing.jpg', created(1))];
      F.keyPlan = [addAsset(`keyplan:${def.n}`, 'Key plan.jpg', created(2))];
      F.lookahead = [addAsset(`lookahead:${def.n}:${rep.no}`, 'Look-ahead drawing.jpg', created(3))];
      const caps = {};
      F.photos = [0, 1, 2, 3].map(i => {
        const id = addAsset('photo:' + photoPool[(ci * 3 + i) % 8], `IMG_${4100 + rep.no * 10 + i}.jpg`, created(4 + i));
        const d = addDays(per.w1, Math.min(7 * per.weeks - 3, i * 2 + 1));
        caps[id] = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} | ${TASKS[(rep.no + i * 5) % TASKS.length]}, ${AREAS[(rep.no + i) % AREAS.length]}`;
        return id;
      });
      content[rep.id].photoMeta = { [CONFIG.kinds.edits]: { caps } };
    });

    /* ---------- issuing: figures and details frozen at issue, as Issue report saves them ---------- */
    const issuedByEnd = {};   // period end -> the issued report for that period (a later revision replaces the earlier one)
    chain.forEach((rep, ci) => {
      if (![CONFIG.statusLabels.issued, CONFIG.statusLabels.superseded].includes(rep.status)) return;
      const per = periodOf(rep);
      const prev = issuedByEnd[iso(addDays(per.w1, -1))] || null;
      const src = { snap: { value: m.snaps }, prog: { value: m.prog }, poap: { value: m.poap }, hs: { value: m.site },
        prev: { value: prev ? { report: prev.rep, figures: prev.figs } : null } };
      const figs = computeFigures(p, rep, src);
      const own = files[rep.id], rev0 = rep.revision ? files[chain[ci - 1].id] : null;
      const list = k => ((own[k] && own[k].length ? own[k] : rev0 && rev0[k]) || []);
      const coverId = (files[chain[0].id].cover || [])[0];
      const meta = { issuedAt: new Date(parseISO(rep.issuedOn).getTime() + 15 * 3600000).toISOString(), issuedBy: def.pm,
        project: { name: p.name, code: p.code, client: p.client, pmNames: p.pmNames },
        files: { cover: coverId ? { id: coverId, from: ci === 0 ? null : String(chain[0].no) } : null,
          markup: list('markup').slice(-1), keyPlan: list('keyPlan').slice(-1), lookahead: list('lookahead').slice(-1), photos: list('photos') } };
      const behind = figs.prog && figs.prog.cur && figs.prog.cur.topDelays[0];
      if (behind && TEXT.note[def.profile]) content[rep.id].plan[CONFIG.kinds.edits].notes = { [attentionLabel(behind)]: TEXT.note[def.profile] };
      content[rep.id].figures = { [CONFIG.kinds.issued]: figs };
      content[rep.id].frozen = { [CONFIG.kinds.issued]: meta };
      issuedByEnd[iso(per.end)] = { rep, figs };
    });
  });
  return { projects, models, reports, content, files, assets };

  /* ---------- one project's figures, week by week ---------- */
  function buildModel(p, def, P, r) {
    const tl = p.timeline, totalWd = workdays(tl.start, tl.end);
    const shareAt = d => totalWd ? cl(workdays(tl.start, d < tl.end ? d : tl.end) / totalWd, 0, 1) : 1;
    const sev = d => cl(1 - (today - d) / (110 * DAY), 0.35, 1);   // slip grows towards today
    const fris = [];
    for (let f = fridayOf(tl.start); f <= fridayOf(today); f = addDays(f, 7)) fris.push(f);
    const past = fris.filter(f => f <= today);
    const lastFull = past[past.length - 1];
    const cur = fris[fris.length - 1] > today ? fris[fris.length - 1] : null;   // this week, still running
    const frac = cur ? cl((today - addDays(cur, -7)) / (7 * DAY), 0, 1) : 0;

    /* H&S: weekly returns, added up (Site Performance holds them by month) */
    const weeksTotal = Math.max(1, totalWd / 5), T = p.hsTarget;
    const ltiAt = def.profile === 'late' ? past.length - 6 : -1;
    const wk = fris.map((f, i) => {
      const x = { hours: int(r, 1500, 3600), gcc: T.gcc / weeksTotal * P.pace * between(r, 0.8, 1.2), tbt: T.tbt / weeksTotal * P.pace * between(r, 0.8, 1.2),
        aud: T.aud / weeksTotal * P.pace * between(r, 0.7, 1.3), inc: r() < P.incP ? 1 : 0, lti: i === ltiAt ? 1 : 0, nm: r() < 0.3 ? 1 : 0, nc: r() < P.ncP ? 1 : 0 };
      if (x.lti) x.inc = 1;
      if (f > today) ['hours', 'inc', 'lti', 'nm', 'nc'].forEach(k => { x[k] = Math.round(x[k] * frac); });   // this week so far
      return x;
    });
    const HS = { gcc: 'GCC', tbt: 'TBT', aud: 'Audits', inc: 'Incidents', lti: 'LTI', nm: 'Near Misses', nc: 'Non-compliances', hours: 'Hours Worked' };
    const cum = {}; Object.keys(HS).forEach(k => { cum[k] = 0; });
    const hsAt = [];   // cumulative H&S at each past Friday
    fris.forEach((f, i) => {
      const part = f > today ? frac : 1;
      Object.keys(HS).forEach(k => { cum[k] += ['gcc', 'tbt', 'aud'].includes(k) ? wk[i][k] * part : wk[i][k]; });
      hsAt.push(Object.assign({}, cum));
    });
    const site = {};
    fris.forEach((f, i) => {
      const month = iso(f > today ? today : f).slice(0, 7), part = f > today ? frac : 1;
      const row = site[month] = site[month] || { projectIds: [p.id], projectName: p.name, month, hours: 0, gcc: 0, tbt: 0, aud: 0, inc: 0, lti: 0, nm: 0, nc: 0 };
      ['hours', 'inc', 'lti', 'nm', 'nc'].forEach(k => { row[k] += wk[i][k]; });
      ['gcc', 'tbt', 'aud'].forEach(k => { row[k] += wk[i][k] * part; });
    });
    Object.values(site).forEach(x => ['gcc', 'tbt', 'aud'].forEach(k => { x[k] = Math.round(x[k]); }));

    /* POAP rows: Design, Commercial and Quality, planned from the programme with a lead, actual a little behind */
    const rfq = int(r, 15, 40);
    const POAP = [
      ['Drawings', 'design', int(r, 80, 200), 1.6], ['Techsubs', 'design', int(r, 20, 60), 1.6], ['Design Call-offs', 'design', int(r, 10, 30), 1.6],
      ['RFQ', 'commercial', rfq, 1.3], ['Suppliers Selected', 'commercial', rfq, 1.3], ['Commercial Call-offs', 'commercial', int(r, 10, 30), 1.3],
      ['Benchmarks', 'quality', int(r, 8, 14), 1.0], ['Checksheets', 'quality', int(r, 30, 70), 1.0], ['Handover', 'quality', int(r, 4, 8), 'handover']
    ];
    const worstOf = {}; ['design', 'commercial', 'quality'].forEach(k => { worstOf[k] = int(r, 0, 2); });
    const sf = POAP.map(([, kind], i) => def.profile === 'good' ? 0 : (i % 3 === worstOf[kind] ? P.worst : between(r, 0, P.short)));
    const itdMax = POAP.map(() => 0);
    const poapAt = (d, s) => {
      const sh = shareAt(d), out = {};
      POAP.forEach(([name, , total, lead], i) => {
        const planned = Math.round(total * cl(lead === 'handover' ? (sh - 0.6) / 0.4 : sh * lead, 0, 1));
        const raw = def.profile === 'good' ? Math.min(total, planned + int(r, 0, 2)) : Math.round(planned * (1 - sf[i] * s));
        itdMax[i] = Math.min(total, Math.max(itdMax[i], raw));
        out[name] = { total, planned, itd: itdMax[i] };
      });
      return out;
    };
    const hsRows = (h, d) => {
      const sh = shareAt(d), o = {};
      ['gcc', 'tbt', 'aud'].forEach(k => { o[HS[k]] = { total: T[k], planned: Math.round(T[k] * sh), itd: Math.round(h[k]) }; });
      ['inc', 'lti', 'nm', 'nc', 'hours'].forEach(k => { o[HS[k]] = { total: null, planned: null, itd: Math.round(h[k]) }; });
      return o;
    };
    const snaps = {};
    past.forEach(f => { snaps[iso(f)] = Object.assign(poapAt(f, sev(f)), hsRows(hsAt[fris.indexOf(f)], f)); });
    const now = Object.assign(poapAt(today, 1), hsRows(hsAt[hsAt.length - 1], today));
    const poap = {};
    CONFIG.metrics.forEach(([metric, group, row]) => { if (group && now[metric]) (poap[group.toLowerCase()] = poap[group.toLowerCase()] || {})[row.toLowerCase()] = now[metric]; });

    /* Programme progress: weekly planned vs actual, packages and tasks furthest behind */
    const pkgNames = shuffle(r, PACKAGES).slice(0, int(r, 6, 8));
    const shNow = shareAt(today);
    const pkgs = pkgNames.map((n, k) => {
      const s0 = cl(0.04 + k * (0.9 / pkgNames.length) + between(r, -0.03, 0.03), 0, 0.85);
      return { n, s0, s1: cl(s0 + between(r, 0.25, 0.4), s0 + 0.1, 1), lag: between(r, 0, 0.02) };
    });
    shuffle(r, pkgs.filter(x => x.s0 < shNow && x.s1 > shNow)).slice(0, P.lagN).forEach(x => { x.lag = between(r, P.lag[0], P.lag[1]); });
    const cands = Array.from({ length: 6 }, () => ({ name: pick(r, TASKS), area: pick(r, AREAS) }));
    const vb = between(r, P.varr[0], P.varr[1]), tracked = int(r, 140, 320);
    let aMax = 0;
    const prog = past.filter(f => f >= tl.start).map(f => {
      const sh = shareAt(f), s = sev(f), planned = r1(sh * 100);
      const actual = aMax = planned === 0 ? 0 : r1(cl(Math.max(aMax, planned + (vb + between(r, -0.6, 0.6)) * s), 0, 100));
      const rows = pkgs.map(x => {
        const pp = cl((sh - x.s0) / (x.s1 - x.s0), 0, 1) * 100, aa = pp * (1 - x.lag * s);
        const d = r1((pp - aa) / 100 * (x.s1 - x.s0) * totalWd);
        const st = pp === 0 && aa === 0 ? 'notstarted' : aa >= 99.5 ? 'done' : d >= 1 ? 'behind' : 'ontrack';
        return { n: x.n, p: Math.round(pp), a: Math.round(aa), s: st, d: st === 'behind' ? d : 0 };
      });
      const behind = rows.filter(x => x.s === 'behind').sort((a, b) => b.d - a.d);
      const worst = behind.length ? behind[0].d : 0;
      const nTop = !worst ? 0 : def.profile === 'good' ? 1 : Math.min(5, Math.max(2, behind.length + 1));
      const topDelays = cands.slice(0, nTop).map((c, k) => {
        const pl = int(r, 40, 95);
        return { name: c.name, area: `${c.area} › ${(behind[k] || behind[0] || rows[0]).n}`, planned: pl, actual: cl(pl - int(r, 8, 35), 0, 100),
          daysLate: k === 0 ? worst : r1(worst * between(r, 0.3, 0.9)) };
      });
      return { boardId: p.boardId, weekEnding: iso(f), planned, actual, worstDelay: worst, tasksTracked: tracked,
        tasksBehind: Math.round(int(r, P.tb[0], P.tb[1]) * s), packages: { total: rows.length, rows, more: { n: 0 } }, topDelays,
        plannedAhead: [7, 14].map(n => ({ w: iso(addDays(f, n)), p: r1(shareAt(addDays(f, n)) * 100) })) };
    });

    /* Programme tasks for the look-ahead */
    const tasks = [];
    for (let d = addDays(today, -150), k = 0; d < addDays(today, 70); d = addDays(d, int(r, 2, 5)), k++) {
      const to = addDays(d, int(r, 5, 14));
      tasks.push({ label: `${pick(r, AREAS)} › ${pick(r, TASKS)}`, from: iso(d), to: iso(to) });
    }
    return { snaps, poap, site: Object.values(site), prog, tasks };
  }

  /* ---------- what a project manager would have typed into a report ---------- */
  function demoEdits(def, p, rep, per, r, m) {
    const pr = def.profile, lines = (list, n) => shuffle(r, list).slice(0, n).join('\n');
    const n = per.weeks;
    const week = mon => { const from = iso(mon), to = iso(addDays(mon, 6));
      const due = m.tasks.filter(t => t.from <= to && t.to >= from).slice(0, 6).map(t => t.label);
      return due.join('\n'); };
    const res = ['Contracts Manager', 'Project Manager', 'Site Manager', 'Site Supervisor', 'Quantity Surveyor', 'Design Manager', 'Design Technician',
      'Panel Installers', 'Panel Opes', 'Wall (stud) Installers', 'Mesh Installers', 'Ceiling/HAC Installers', 'Flooring Finishers'];
    const crew = { 'Panel Installers': [6, 14], 'Wall (stud) Installers': [8, 18], 'Ceiling/HAC Installers': [4, 12], 'Mesh Installers': [0, 6], 'Flooring Finishers': [0, 6], 'Panel Opes': [2, 6], 'Site Supervisor': [1, 3] };
    const v = t => Array.from({ length: n }, () => String(crew[t] ? int(r, crew[t][0], crew[t][1]) : 1));
    const delivery = (d, i) => ({ d, r: 'HD-' + (4200 + rep.no * 10 + i), dt: fDM(addDays(per.next[0], int(r, 0, 7 * n - 3))) });
    const rfiTotal = 20 + rep.no * 2 + int(r, 0, 4), resp = rfiTotal - int(r, 2, 6);
    return {
      // two photo slides, so all four progress photos are shown
      layout: { slides: DEFAULT_SLIDES.flatMap(x => x.type === 'photos' ? [{ id: 'photos', type: 'photos' }, { id: 'photos_2', type: 'photos' }] : [{ id: x.id, type: x.type }]), hidden: {} },
      summary: { key: lines(TEXT.key[pr], 3) },
      ehs: { comments: lines(TEXT.ehs[pr], 2) },
      design: { rfi: [{ a: String(int(r, 1, 5)), b: String(rfiTotal) }, { a: String(int(r, 1, 5)), b: String(resp) }, { b: String(rfiTotal - resp) },
        { b: String(pr === 'good' ? 0 : int(r, 1, pr === 'late' ? 4 : 2)) }], comments: lines(TEXT.design[pr], 2) },
      quality: { cond: { t: String(10 + int(r, 0, 6)), p: String(pr === 'good' ? 0 : int(r, 0, 2)), i: String(3 + int(r, 0, 5)) }, comments: lines(TEXT.quality[pr], 2) },
      commercial: { comments: lines(TEXT.commercial[pr], 2) },
      plan: { comments: lines(TEXT.plan[pr], 2) },
      lookahead: { w: per.next.map(week), con: TEXT.con[pr].join('\n') },
      resources: { res: res.map(t => ({ t, v: v(t) })), plant: [{ t: 'MEWP', v: Array(n).fill(String(int(r, 2, 6))) }, { t: 'Reach trucks', v: Array(n).fill('1') }, { t: 'Cladboy', v: Array(n).fill(String(int(r, 0, 2))) }],
        deliv: [{ name: 'Stud wall deliveries', rows: [delivery(`Stud and track, ${AREAS[rep.no % AREAS.length]}`, 1)] },
          { name: 'Ceiling deliveries', rows: [delivery(`Ceiling grid and tiles, ${AREAS[(rep.no + 3) % AREAS.length]}`, 2)] },
          { name: 'Mesh deliveries', rows: [] }, { name: 'Whitewall deliveries', rows: pr === 'good' ? [] : [delivery('Whitewall boards, DH-L2', 3)] }] },
      claims: { cur: '€', vo: [{ a: String(int(r, 0, 3)), b: String(6 + rep.no), v: String(int(r, 30, 90) * 1000) },
        { a: String(int(r, 0, 2)), b: String(pr === 'good' ? 1 : int(r, 3, 8)), v: String(int(r, 10, 60) * 1000) },
        { a: String(int(r, 0, 2)), b: String(4 + Math.floor(rep.no / 2)), v: String(int(r, 40, 160) * 1000) }],
        voComments: lines(TEXT.vo[pr], 2),
        claims: `Progress claim ${Math.max(1, Math.round(rep.no * n / 4))} submitted ${fDM(addDays(per.status, -2))}: €${(int(r, 120, 380) * 1000).toLocaleString('en-IE')}.\nPrevious claim certified in full.` }
    };
  }
}

/* =========================================================
   Placeholder pictures, drawn in the browser (no image files needed). Each is marked "Demo image".
   name: 'cover:N', 'photo:N', 'markup:…', 'keyplan:…', 'lookahead:…'
   ========================================================= */
function paintDemoImage(name) {
  const kind = name.split(':')[0];
  let h = 2166136261; for (let i = 0; i < name.length; i++) { h ^= name.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const size = { cover: [1000, 1000], photo: [960, 640], markup: [1200, 720], keyplan: [900, 450], lookahead: [900, 450] }[kind] || [960, 640];
  const cv = document.createElement('canvas'); cv.width = size[0]; cv.height = size[1];
  const c = cv.getContext('2d'), W = cv.width, H = cv.height;
  const poly = (pts, fill, stroke, lw) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke(); } };
  const line = (x0, y0, x1, y1, col, lw) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = col; c.lineWidth = lw || 1; c.stroke(); };
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const label = (dark) => {
    c.font = `700 ${Math.round(W / 48)}px Lato, Arial, sans-serif`;
    const t = 'DEMO IMAGE', tw = c.measureText(t).width, pad = W / 90;
    c.fillStyle = dark ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.85)';
    const lx = (W - tw) / 2 - pad;
    c.fillRect(lx, H - W / 30 - pad * 2, tw + pad * 2, W / 30 + pad);
    c.fillStyle = dark ? '#fff' : '#3B4452'; c.textBaseline = 'middle'; c.textAlign = 'left';
    c.fillText(t, lx + pad, H - W / 60 - pad * 1.5);
  };

  if (kind === 'photo') {
    // inside a fit-out: framed or boarded walls, ceiling grid, a scissor lift and board stacks
    const stage = Math.floor(rnd() * 3);   // 0 framing, 1 boarding, 2 ceilings
    const vx = W * (0.38 + rnd() * 0.24), vy = H * (0.4 + rnd() * 0.1), bw = W * (0.18 + rnd() * 0.08), bh = H * (0.24 + rnd() * 0.06);
    const B = [vx - bw / 2, vy - bh / 2, vx + bw / 2, vy + bh / 2];
    const TL = [0, 0], TR = [W, 0], BL = [0, H], BR = [W, H], bTL = [B[0], B[1]], bTR = [B[2], B[1]], bBL = [B[0], B[3]], bBR = [B[2], B[3]];
    const warm = rnd() * 20;
    poly([TL, TR, bTR, bTL], stage === 2 ? '#E9ECEF' : '#4A5058');
    const fg = c.createLinearGradient(0, B[3], 0, H); fg.addColorStop(0, `hsl(${30 + warm},6%,52%)`); fg.addColorStop(1, `hsl(${30 + warm},8%,66%)`);
    poly([BL, BR, bBR, bBL], fg);
    const wall = stage === 0 ? '#5B6168' : '#E8E6DF';
    poly([TL, bTL, bBL, BL], wall); poly([TR, bTR, bBR, BR], stage === 0 ? '#646A72' : '#DEDCD4');
    poly([bTL, bTR, bBR, bBL], stage === 0 ? '#3E434A' : '#D4D2CA');
    // studs (framing) or board joints (boarded)
    for (let k = 1; k < 16; k++) {
      const t = 1 - 1 / (1 + k * 0.32);
      const lt = lerp(TL, bTL, t), lb = lerp(BL, bBL, t), rt = lerp(TR, bTR, t), rb = lerp(BR, bBR, t);
      const col = stage === 0 ? '#C3C9D0' : 'rgba(150,150,140,.45)', lw = stage === 0 ? Math.max(2, 12 * (1 - t)) : 1.5;
      line(lt[0], lt[1], lb[0], lb[1], col, lw); line(rt[0], rt[1], rb[0], rb[1], col, lw);
    }
    if (stage === 0) { line(0, H * 0.02, B[0], B[1] + 4, '#C3C9D0', 8); line(0, H - 4, B[0], B[3], '#C3C9D0', 8); line(W, H * 0.02, B[2], B[1] + 4, '#C3C9D0', 8); line(W, H - 4, B[2], B[3], '#C3C9D0', 8); }
    // ceiling grid and lights
    if (stage === 2) {
      for (let k = -6; k <= 6; k++) line(W / 2 + k * W / 8, 0, B[0] + (B[2] - B[0]) * ((k + 6) / 12), B[1], '#B9BFC6', 2);
      for (let k = 1; k < 12; k++) { const t = 1 - 1 / (1 + k * 0.35); const l = lerp(TL, bTL, t), rr = lerp(TR, bTR, t); line(l[0], l[1], rr[0], rr[1], '#B9BFC6', Math.max(1, 3 * (1 - t))); }
      for (let k = 1; k < 8; k += 2) { const t0 = 1 - 1 / (1 + k * 0.35), t1 = 1 - 1 / (1 + (k + 0.7) * 0.35); const p0 = lerp([W * 0.42, 0], [vx, B[1]], t0), p1 = lerp([W * 0.58, 0], [vx, B[1]], t0), p2 = lerp([W * 0.58, 0], [vx, B[1]], t1), p3 = lerp([W * 0.42, 0], [vx, B[1]], t1); poly([p0, p1, p2, p3], '#FFFDF2'); }
    } else {
      for (let k = 1; k < 10; k++) { const t = 1 - 1 / (1 + k * 0.4); const l = lerp(TL, bTL, t), rr = lerp(TR, bTR, t); line(l[0], l[1], rr[0], rr[1], 'rgba(200,205,210,.35)', 2); }
    }
    // board stacks along the walls
    const stack = (t, side) => {
      const fl = lerp(side ? BR : BL, side ? bBR : bBL, t), s = 1 - t * 0.9, w = 150 * s, hh = 46 * s;
      const x = side ? fl[0] - w - 20 * s : fl[0] + 20 * s, y = fl[1] - hh;
      for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#E6E1D6' : '#F2EEE5'; c.fillRect(x, y + i * hh / 4, w, hh / 4); }
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.strokeRect(x, y, w, hh);
    };
    stack(0.25 + rnd() * 0.2, 0); stack(0.4 + rnd() * 0.2, 1);
    // scissor lift
    const t = 0.35 + rnd() * 0.25, fl = lerp([W * (0.4 + rnd() * 0.2), H], [vx, B[3]], t), s = 1 - t * 0.85;
    const lw = 220 * s, lh = 260 * s, x = fl[0] - lw / 2, y = fl[1];
    c.fillStyle = '#E8A317'; c.fillRect(x, y - 40 * s, lw, 40 * s);
    c.fillStyle = '#2D2D2D'; [x + 25 * s, x + lw - 25 * s].forEach(wx => { c.beginPath(); c.arc(wx, y - 4 * s, 14 * s, 0, 7); c.fill(); });
    for (let i = 0; i < 4; i++) { const y0 = y - 40 * s - i * lh / 4, y1 = y0 - lh / 4; line(x + 15 * s, y0, x + lw - 15 * s, y1, '#C98A0E', 6 * s); line(x + lw - 15 * s, y0, x + 15 * s, y1, '#C98A0E', 6 * s); }
    c.fillStyle = '#E8A317'; c.fillRect(x - 10 * s, y - 40 * s - lh - 16 * s, lw + 20 * s, 16 * s);
    c.strokeStyle = '#E8A317'; c.lineWidth = 4 * s; c.strokeRect(x - 10 * s, y - 40 * s - lh - 70 * s, lw + 20 * s, 54 * s);
    const vg = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
    label(true);
  } else if (kind === 'cover') {
    // the building from outside, with a tower crane
    const hue = 195 + rnd() * 25;
    const sky = c.createLinearGradient(0, 0, 0, H * 0.75); sky.addColorStop(0, `hsl(${hue},60%,62%)`); sky.addColorStop(1, `hsl(${hue},55%,88%)`);
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.fillStyle = '#8F9A8A'; c.fillRect(0, H * 0.78, W, H * 0.22);
    const fx = W * 0.14, fy = H * (0.3 + rnd() * 0.08), fw = W * 0.5, fh = H * 0.78 - fy, dx = W * 0.22, dy = -H * 0.08;
    poly([[fx + fw, fy], [fx + fw + dx, fy + dy], [fx + fw + dx, fy + fh + dy], [fx + fw, fy + fh]], '#B9C0C7');
    poly([[fx, fy], [fx + dx, fy + dy], [fx + fw + dx, fy + dy], [fx + fw, fy]], '#D7DCE0');
    c.fillStyle = '#CDD3D8'; c.fillRect(fx, fy, fw, fh);
    const floors = 5 + Math.floor(rnd() * 3), cols = 7;
    for (let i = 0; i < floors; i++) for (let j = 0; j < cols; j++) {
      const wx = fx + 18 + j * (fw - 36) / cols, wy = fy + 18 + i * (fh - 36) / floors;
      c.fillStyle = (i + j) % 5 === 0 ? '#7FA9C4' : '#5E87A3'; c.fillRect(wx, wy, (fw - 36) / cols - 12, (fh - 36) / floors - 14);
    }
    for (let i = 0; i < floors; i++) for (let j = 0; j < 3; j++) {
      const t0 = (j + 0.2) / 3, t1 = (j + 0.8) / 3, y = fy + 18 + i * (fh - 36) / floors;
      poly([[fx + fw + dx * t0, y + dy * t0], [fx + fw + dx * t1, y + dy * t1], [fx + fw + dx * t1, y + dy * t1 + (fh - 36) / floors - 14], [fx + fw + dx * t0, y + dy * t0 + (fh - 36) / floors - 14]], '#4F7690');
    }
    // crane
    const mx = W * (0.74 + rnd() * 0.1), top = H * 0.1;
    c.strokeStyle = '#E2A100'; c.lineWidth = 6;
    c.strokeRect(mx - 14, top, 28, H * 0.78 - top);
    for (let y = top; y < H * 0.78; y += 28) { line(mx - 14, y, mx + 14, y + 28, '#E2A100', 3); }
    c.fillStyle = '#E2A100'; c.fillRect(mx - W * 0.5, top - 10, W * 0.62, 14);
    c.fillStyle = '#5B6472'; c.fillRect(mx + W * 0.06, top - 6, 40, 30);
    line(mx, top - 50, mx - W * 0.45, top - 6, '#B07D00', 2); line(mx, top - 50, mx + W * 0.1, top - 6, '#B07D00', 2); line(mx, top - 50, mx, top, '#E2A100', 6);
    const hx = mx - W * (0.2 + rnd() * 0.2); line(hx, top + 4, hx, top + H * 0.22, '#3B4452', 2);
    c.fillStyle = '#3B4452'; c.fillRect(hx - 30, top + H * 0.22, 60, 26);
    c.fillStyle = '#2E6E80'; c.fillRect(0, H * 0.84, W, H * 0.05);
    label(true);
  } else {
    // drawings: a floor plan with grid lines; marked up, key plan or look-ahead
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, W, H);
    const m = W * 0.08, x0 = m, y0 = H * 0.12, x1 = W - (kind === 'markup' ? W * 0.26 : m), y1 = H * 0.88;
    const nc = 8, nr = 4;
    c.font = `700 ${Math.round(H / 34)}px Lato, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i <= nc; i++) {
      const x = x0 + (x1 - x0) * i / nc; c.setLineDash([8, 6]); line(x, y0 - H * 0.05, x, y1 + H * 0.02, '#B8C2CC', 1); c.setLineDash([]);
      c.beginPath(); c.arc(x, y0 - H * 0.07, H / 40, 0, 7); c.strokeStyle = '#8A97A4'; c.stroke(); c.fillStyle = '#5B6472'; c.fillText(String.fromCharCode(65 + i), x, y0 - H * 0.07);
    }
    for (let j = 0; j <= nr; j++) {
      const y = y0 + (y1 - y0) * j / nr; c.setLineDash([8, 6]); line(x0 - W * 0.03, y, x1, y, '#B8C2CC', 1); c.setLineDash([]);
      c.beginPath(); c.arc(x0 - W * 0.045, y, H / 40, 0, 7); c.strokeStyle = '#8A97A4'; c.stroke(); c.fillStyle = '#5B6472'; c.fillText(String(j + 1), x0 - W * 0.045, y);
    }
    const cell = (i, j, wi, hj) => [x0 + (x1 - x0) * i / nc, y0 + (y1 - y0) * j / nr, (x1 - x0) * wi / nc, (y1 - y0) * hj / nr];
    const rooms = [];
    for (let i = 0; i < nc;) { const w = 1 + Math.floor(rnd() * 3), ww = Math.min(w, nc - i); rooms.push(cell(i, 0, ww, 2)); i += ww; }
    for (let i = 0; i < nc;) { const w = 1 + Math.floor(rnd() * 3), ww = Math.min(w, nc - i); rooms.push(cell(i, 2.5, ww, 1.5)); i += ww; }
    const hatch = (rc, col) => {
      c.save(); c.beginPath(); c.rect(rc[0], rc[1], rc[2], rc[3]); c.clip();
      c.fillStyle = col.replace(')', ',.14)').replace('rgb', 'rgba'); c.fillRect(rc[0], rc[1], rc[2], rc[3]);
      for (let d = -rc[3]; d < rc[2]; d += 14) line(rc[0] + d, rc[1] + rc[3], rc[0] + d + rc[3], rc[1], col, 2);
      c.restore();
    };
    const fill = (rc, col) => { c.fillStyle = col; c.fillRect(rc[0], rc[1], rc[2], rc[3]); };
    const pickRooms = n => rooms.map(x => [rnd(), x]).sort((p, q) => p[0] - q[0]).slice(0, n).map(x => x[1]);
    if (kind === 'markup') {
      const sel = pickRooms(rooms.length);
      sel.slice(0, 3).forEach(rc => fill(rc, 'rgba(0,115,234,.28)'));
      sel.slice(3, 6).forEach(rc => hatch(rc, 'rgb(232,130,30)'));
    } else if (kind === 'lookahead') {
      const sel = pickRooms(rooms.length);
      sel.slice(0, 2).forEach(rc => hatch(rc, 'rgb(0,115,234)'));
      sel.slice(2, 4).forEach(rc => hatch(rc, 'rgb(11,106,130)'));
      c.fillStyle = '#2D2D2D'; c.font = `700 ${Math.round(H / 22)}px Lato, Arial, sans-serif`;
      sel.slice(0, 4).forEach((rc, i) => c.fillText('Wk ' + (i < 2 ? 1 : 2), rc[0] + rc[2] / 2, rc[1] + rc[3] / 2));
    } else {
      fill(pickRooms(1)[0], 'rgba(68,200,232,.5)');
    }
    rooms.forEach(rc => { c.strokeStyle = '#2D2D2D'; c.lineWidth = 3; c.strokeRect(rc[0], rc[1], rc[2], rc[3]); });
    c.strokeStyle = '#2D2D2D'; c.lineWidth = 6; c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    if (kind === 'markup') {
      const lx = x1 + W * 0.04, ly = y0;
      c.textAlign = 'left'; c.font = `700 ${Math.round(H / 30)}px Lato, Arial, sans-serif`; c.fillStyle = '#2D2D2D';
      c.fillText('Legend', lx, ly);
      c.fillStyle = 'rgba(0,115,234,.28)'; c.fillRect(lx, ly + H * 0.05, 34, 22); hatch([lx, ly + H * 0.12, 34, 22], 'rgb(232,130,30)');
      c.fillStyle = '#2D2D2D'; c.font = `400 ${Math.round(H / 36)}px Lato, Arial, sans-serif`;
      c.fillText('Completed this period', lx + 46, ly + H * 0.05 + 11); c.fillText('Planned next period', lx + 46, ly + H * 0.12 + 11);
      c.strokeStyle = '#2D2D2D'; c.lineWidth = 2; c.strokeRect(lx, y1 - H * 0.16, W - lx - m * 0.5, H * 0.16);
      c.font = `700 ${Math.round(H / 34)}px Lato, Arial, sans-serif`; c.fillText('Level 1 GA', lx + 12, y1 - H * 0.11);
      c.font = `400 ${Math.round(H / 40)}px Lato, Arial, sans-serif`; c.fillText('Progress mark-up', lx + 12, y1 - H * 0.05);
    } else if (kind === 'keyplan') {
      const nx = W - m * 0.55, ny = y0 + H * 0.05;
      poly([[nx, ny - 26], [nx + 12, ny + 10], [nx, ny + 2], [nx - 12, ny + 10]], '#2D2D2D');
      c.fillStyle = '#2D2D2D'; c.font = `700 ${Math.round(H / 24)}px Lato, Arial, sans-serif`; c.fillText('N', nx, ny + 30);
    }
    label(false);
  }
  return cv.toDataURL('image/jpeg', 0.86);
}
