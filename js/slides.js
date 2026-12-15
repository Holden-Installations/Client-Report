/* Client Report — slides.js
 * Slide rendering: cover, contents, data slides and typed-in slides.
 */
/* ================= Slide rendering ================= */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wordmark = (h) => WORDMARK ? `<img src="${WORDMARK}" alt="Holden" style="height: ${h}px; width: auto; display: block">`
  : `<span class="wmt" style="font-size: ${Math.round(h * 0.95)}px; line-height: 1">HOLDEN</span>`;

// ---- editable fields: a field shows its value, or an input in edit mode. Paths are stored as JSON in data-k.
const dk = (sid, path) => `data-sec="${esc(sid)}" data-k="${esc(JSON.stringify(path))}"`;
function field(ctx, sid, path, fallback, opt) {
  opt = opt || {};
  const v = getPath(E(sid), path), value = v == null ? (fallback == null ? '' : fallback) : v;
  if (!ctx.editing) return opt.view ? opt.view(value) : (String(value).trim() === '' ? (opt.empty == null ? '' : opt.empty) : esc(value));
  return `<input class="${opt.cls || 'ce'}" type="text" ${dk(sid, path)} value="${esc(value)}" aria-label="${esc(opt.label || '')}"${opt.placeholder ? ` placeholder="${esc(opt.placeholder)}"` : ''} style="${opt.style || ''}">`;
}
const cellField = (ctx, sid, path, label, align) => field(ctx, sid, path, '', { label, empty: '–', style: `text-align: ${align || 'center'}` });
function bullets(lines, style) {
  return lines.length ? `<ul class="bl" style="${style || ''}">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : '<div class="empty-hint">Nothing added yet.</div>';
}
function area(ctx, sid, path, label, opt) {
  opt = opt || {};
  const v = getPath(E(sid), path) || '';
  if (!ctx.editing) return bullets(linesOf(v), opt.listStyle);
  return `<textarea class="ta" ${dk(sid, path)} aria-label="${esc(label)}, one point per line" placeholder="One point per line" style="min-height: 40px; ${opt.style || ''}">${esc(v)}</textarea>`;
}
const commentsCard = (ctx, sid, title, style) => `<div class="card" style="${style || ''}"><div class="ch">${esc(title)}</div>${area(ctx, sid, ['comments'], title)}</div>`;
const addBtn = (sid, path, tpl, label) => `<button type="button" class="addrow" data-act="add" ${dk(sid, path)} data-tpl="${esc(JSON.stringify(tpl))}">${esc(label)}</button>`;
const delBtn = (sid, path, i, label) => `<button type="button" class="xb" data-act="del" ${dk(sid, path)} data-i="${i}" aria-label="${esc(label)}">×</button>`;

function hdr(s, ctx) {
  const n = ctx.per ? ctx.per.weeks : CONFIG.period.defaultWeeks;
  const k = s.type === 'lookahead' || s.type === 'resources' ? nextWeeks(n) : SUBKICK[s.type];
  const sub = k ? ' | ' + k : '';
  return `<div class="hdr"><img class="mono" src="${LOGO}" alt=""><div><div class="kick">${esc(ctx.code)} | Report ${ctx.no}${esc(sub)}</div><h2 class="ttl">${esc(s.title)}</h2></div></div>`;
}
const ftr = ctx => `<div class="ftr"><span>${esc(ctx.code)} ${cadenceName(ctx.per ? ctx.per.weeks : CONFIG.period.defaultWeeks)} Progress Report | Report ${ctx.no} | ${ctx.per ? fDMY(ctx.per.end) : ''}${demoOn() ? ' | DEMO DATA' : ''}</span>${wordmark(17)}</div>`;
// Demo data: a badge on every slide (also in the PDF), so a demo report can't be mistaken for a real one
const demoBadge = () => demoOn() ? '<div class="demoBadge">Demo data</div>' : '';
const frame = (s, ctx, body, bodyStyle, bodyClass) => `<section class="slide">${demoBadge()}${hdr(s, ctx)}<div class="body${bodyClass ? ' ' + bodyClass : ''}" style="${bodyStyle || ''}">${body}</div>${ftr(ctx)}</section>`;

// An image slot: the picture, or a placeholder; in edit mode an Upload / Replace button for its File column.
function uploadBtn(ctx, key, has, label, small) {
  if (!ctx.editing) return '';
  const st = small ? 'height: 28px; font-size: 12.5px; padding: 0 10px' : '';
  const up = `<button type="button" class="upl" data-upload="${key}" style="${st}">${esc(has ? 'Replace' : label)}</button>`;
  return has ? up + `<button type="button" class="upl" data-remove="${key}" style="${st}">Remove</button>` : up;
}
const imgTag = (a, fit, alt) => `<img src="${esc(a.url)}" data-asset="${esc(a.id)}" alt="${esc(alt || a.name)}" style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: ${fit}">`;
function filesNote(ctx, key) {
  const other = ctx.files && ctx.files.cur[key + 'Other'];
  return ctx.editing && other && other.length ? `<div class="err" style="position: absolute; left: 8px; right: 8px; bottom: 8px; font-size: 12px; padding: 6px 8px; z-index: 3">${esc(other.join(', '))} can't be shown on a slide. Please upload a picture (PNG or JPG) instead.</div>` : '';
}

function coverHTML(ctx, s) {
  const sid = s.id, cover = ctx.files ? ctx.files.cover : null, coverFrom = ctx.files ? ctx.files.coverFrom : null;
  const row = (k, key, def) => `<span class="kick">${k}</span><span style="font-size: 17px; font-weight: 700">${field(ctx, sid, [key], def, { cls: 'cv', label: k, empty: '<span style="color: #8A97A4">–</span>' })}</span>`;
  return `<section class="slide">${demoBadge()}
  <div style="position: absolute; left: 0; top: 0; right: 0; height: 6px; background: #44C8E8"></div>
  <div style="position: absolute; left: 64px; top: 58px; bottom: 50px; width: 470px; display: flex; flex-direction: column">
    <div style="align-self: flex-start">${wordmark(34)}</div>
    <div style="flex: 1"></div>
    <div class="kick" style="font-size: 13px; color: #0B6A82">${cadenceName(ctx.per ? ctx.per.weeks : CONFIG.period.defaultWeeks)} progress report</div>
    <div style="font-size: 44px; font-weight: 900; line-height: 1.08; margin-top: 10px">${field(ctx, sid, ['title'], ctx.code, { cls: 'cv', label: 'Report title', style: 'font-size: 28px; height: 50px; width: 100%' })}</div>
    <div style="width: 64px; height: 4px; background: #44C8E8; margin: 22px 0"></div>
    <div style="display: grid; grid-template-columns: 130px minmax(0, 1fr); gap: 12px 16px; align-items: baseline">
      ${row('Client', 'client', ctx.client)}${row('Prepared by', 'prep', ctx.preparedBy)}<span class="kick">Report no.</span><span style="font-size: 17px; font-weight: 700">${ctx.no}</span>${row('Presented on', 'pres', ctx.presentedOn ? fLong(ctx.presentedOn) : '')}
    </div>
    <div style="flex: 1"></div>
    <div style="font-size: 13px; color: #5B6472; display: flex; align-items: center; gap: 10px"><img src="${LOGO}" alt="" style="width: 22px; height: 28px">Reporting period ${ctx.per ? esc(periodText(ctx.per)) : 'not set'}</div>
  </div>
  <div style="position: absolute; right: 48px; top: 48px; bottom: 48px; width: 610px; border-radius: 14px; overflow: hidden; background: #EEF2F5">
    ${cover ? imgTag(cover, 'cover', 'Project image') : `<div style="position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: #5B6472">
      <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#8A97A4" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"></rect><circle cx="9" cy="10" r="1.6"></circle><path d="M21 16l-5-5-8 8"></path></svg>
      <div style="font-size: 17px; font-weight: 700; color: #3B4452">Project image</div>
      <div style="font-size: 13.5px">${ctx.files ? 'Render or site photo, set once per project' : 'Loading images…'}</div>
    </div>`}
    ${ctx.editing ? `<div style="position: absolute; left: 16px; top: 16px; display: flex; gap: 8px; align-items: center; z-index: 3">${uploadBtn(ctx, 'cover', !!cover && !coverFrom, 'Upload project image')}
      ${coverFrom ? `<span class="tag" style="background: #fff; color: #3B4452">Same image as Report ${coverFrom}</span>` : ''}</div>` : ''}
    ${filesNote(ctx, 'cover')}
  </div>
</section>`;
}
function contentsBody(ctx) {
  return ctx.contents.map(t => `<div style="display: flex; align-items: baseline; gap: 16px; padding: 14px 0; border-bottom: 1px solid #E6E9ED"><span style="font-size: 22px; font-weight: 900; color: #0B6A82; min-width: 30px">${t.n}</span><span style="font-size: 20px">${esc(t.label)}</span></div>`).join('');
}
function appendixBody() {
  return APPENDIX.map(a => `<div class="tl" style="border-top: 5px solid ${a.c[0]}; gap: 6px"><div style="font-size: 15px; font-weight: 700; color: ${a.c[1]}">${esc(a.name)}</div>
    <ul class="bl" style="font-size: 13.5px; gap: 3px">${a.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('');
}
function comingBody(s) {
  const c = COMING[s.type] || ['', ''];
  return `<div class="ph" style="height: 100%"><div style="font-size: 18px; font-weight: 700">${esc(NAME[s.type])}</div>
    <div style="font-size: 14px; max-width: 560px">${esc(c[1])}</div><span class="tag" style="background: #E1ECF7; color: #1F4E79">${esc(c[0])}</span></div>`;
}
/* ---------- Data slides ---------- */
const fmtN = n => n == null ? '–' : Number(n).toLocaleString('en-IE');
const pctOf = (a, b) => a != null && b ? Math.round(a / b * 100) : null;
const clamp = v => Math.max(0, Math.min(100, v || 0));
const barHTML = (p, color, tick) => `<div class="pb"><div class="pf" style="width: ${clamp(p)}%${color ? '; background: ' + color : ''}"></div>${tick != null ? `<div class="pt" style="left: ${clamp(tick)}%"></div>` : ''}</div>`;
const barCell = (pc, color) => pc == null ? '<span class="pc" style="flex: 1; text-align: center">–</span>' : barHTML(pc, color) + `<span class="pc">${pc}%</span>`;
const errBox = t => `<div class="err" style="font-size: 12.5px; padding: 8px 10px">${esc(t)}</div>`;
const noteLine = t => `<div style="font-size: 12px; color: #5B6472; margin-top: 8px">${esc(t)}</div>`;
const loadingBody = t => `<div class="note" style="margin: auto">${esc(t || 'Loading figures…')}</div>`;
// The blue "Source: POAP table…" note under the figure tables was removed (not wanted). The figures' source is still in ClientReport.state.figs.source.
const srcNote = () => '';

// Total / period / ITD / Progress table used by Design, Quality and Procurement. A row may carry typed-in cells (r.html).
function progressTable(rows, color, cols, withTotal, head) {
  const cell = (r, k) => r.html && r.html[k] != null ? r.html[k] : fmtN(r[k]);
  const cells = rows.map(r => `<div class="mc mi" style="padding: 12px 10px">${esc(r.label)}</div><div class="mc">${cell(r, 'total')}</div><div class="mc">${cell(r, 'ptd')}</div>
    <div class="mc" style="font-weight: 700">${cell(r, 'itd')}</div><div class="mc" style="gap: 8px">${barCell(pctOf(r.itd, r.total))}</div>`).join('');
  let tot = '';
  if (withTotal) {
    const s = k => rows.every(r => r[k] == null) ? null : rows.reduce((a, r) => a + (r[k] || 0), 0);
    const b = 'font-weight: 700; border-bottom: 0';
    tot = `<div class="mc mi" style="${b}">Total</div><div class="mc" style="${b}">${fmtN(s('total'))}</div><div class="mc" style="${b}">${fmtN(s('ptd'))}</div><div class="mc" style="${b}">${fmtN(s('itd'))}</div><div class="mc" style="border-bottom: 0"></div>`;
  }
  return `<div class="mt" style="grid-template-columns: ${cols}; border-left-color: ${color}"><div class="mh mi">Item</div><div class="mh">Total</div><div class="mh">${esc(head || 'PTD')}</div><div class="mh">ITD</div><div class="mh">Progress to date</div>${cells}${tot}</div>`;
}

function hsBody(f, ctx, s) {
  const comments = commentsCard(ctx, s.id, 'Health & safety comments');
  if (!f.hs) return `<div class="col">${errBox(f.errors.hs)}</div>${comments}`;
  const H = f.hs;
  const lead = [['Good catch cards (GCC)', 'gcc'], ['Toolbox talks (TBT)', 'tbt'], ['H&S audits', 'aud']].map(([l, k]) => {
    const t = H.target[k], pc = pctOf(H.y[k], t);
    return `<div class="mc mi">${l}</div><div class="mc">${fmtN(H.ptd[k])}</div><div class="mc" style="font-weight: 700">${fmtN(H.y[k])}</div><div class="mc">${fmtN(t)}</div>
      <div class="mc" style="gap: 8px">${barCell(pc, pc >= 100 ? '#1E7A46' : '#B45309')}</div>`;
  }).join('');
  const rate = k => H.y.hours ? (H.y[k] * 100000 / H.y.hours).toFixed(1) : '–';
  const lag = [['Incidents', 'inc'], ['Lost time injuries (LTI)', 'lti'], ['Near misses', 'nm'], ['Non-compliances', 'nc']].map(([l, k]) =>
    `<div class="mc mi">${l}</div><div class="mc">${fmtN(H.ptd[k])}</div><div class="mc" style="font-weight: 700">${fmtN(H.y[k])}</div><div class="mc">${rate(k)}</div>`).join('');
  const gaps = [];
  if (!H.hasData) gaps.push('No H&S figures for this project yet.');
  if (Object.values(H.target).every(x => x == null)) gaps.push(H.hasTimeline ? 'YTD targets need the H&S Total (project target) in the POAP table.' : 'YTD targets need the Programme Timeline on the Projects board.');
  return `<div class="col">
    <div><div class="gt" style="color: #1F7FB8">Leading indicators</div>
      <div class="mt" style="grid-template-columns: minmax(0, 1.2fr) 90px 74px 90px minmax(120px, 1fr); border-left-color: #66CCFF">
        <div class="mh mi">Item</div><div class="mh">${periodHead(f.weeks)}</div><div class="mh">YTD</div><div class="mh">YTD target</div><div class="mh">Against target</div>${lead}</div></div>
    <div><div class="gt" style="color: #1F7FB8">Lagging indicators</div>
      <div class="mt" style="grid-template-columns: minmax(0, 1.2fr) repeat(3, minmax(0, 1fr)); border-left-color: #66CCFF">
        <div class="mh mi">Item</div><div class="mh">${periodHead(f.weeks)}</div><div class="mh">YTD</div><div class="mh">Rate per 100,000 hrs (YTD)</div>${lag}</div>
      ${noteLine(`Hours worked: ${fmtN(H.y.hours)}. YTD: year to date.`)}${srcNote(f, true)}
      ${gaps.length ? noteLine(gaps.join(' ')) : ''}</div>
  </div>${comments}`;
}

function designBody(f, ctx, s) {
  const sid = s.id;
  const left = f.design ? `<div><div class="gt" style="color: #8A7A1A">Design</div>${progressTable(f.design.rows, '#CAB641', 'minmax(0, 1.2fr) 80px 90px 70px minmax(150px, 1.3fr)', true, periodHead(f.weeks))}
    ${noteLine('Total: required for the project. ITD: to date.')}${srcNote(f)}</div>` : errBox(f.errors.design);
  // RFIs: typed in until there is an RFI board. Open and overdue have no period figure.
  const rfi = [['RFIs raised', true], ['Responses received', true], ['Open RFIs', false], ['Overdue for response', false]].map(([l, hasA], i) =>
    `<div class="mc mi" style="padding: 7px 10px">${l}</div><div class="mc" style="padding: 5px 8px">${hasA ? cellField(ctx, sid, ['rfi', i, 'a'], l + ', ' + lastWeeks(f.weeks)) : '–'}</div>
     <div class="mc" style="padding: 5px 8px; font-weight: 700">${cellField(ctx, sid, ['rfi', i, 'b'], l + ', to date')}</div>`).join('');
  return `<div class="col">${left}
    <div><div class="gt" style="color: #8A7A1A">RFIs</div>
      <div class="mt" style="grid-template-columns: minmax(0, 1.6fr) 90px 90px; border-left-color: #CAB641"><div class="mh mi">Item</div><div class="mh">${periodHead(f.weeks)}</div><div class="mh">ITD</div>${rfi}</div></div>
  </div>${commentsCard(ctx, sid, 'Design comments')}`;
}

function qualityBody(f, ctx, s) {
  const sid = s.id;
  let left = errBox(f.errors.quality);
  if (f.quality) {
    // Condition reports are typed in; the other rows come from the Quality boards.
    const rows = f.quality.rows.map(r => {
      if (!r.manual) return r;
      const c = E(sid).cond || {};
      const x = Object.assign({}, r, { total: toNumOrNull(c.t), ptd: toNumOrNull(c.p), itd: toNumOrNull(c.i) });
      if (ctx.editing) x.html = { total: cellField(ctx, sid, ['cond', 't'], 'Condition reports, total'), ptd: cellField(ctx, sid, ['cond', 'p'], 'Condition reports, period'), itd: cellField(ctx, sid, ['cond', 'i'], 'Condition reports, to date') };
      return x;
    });
    left = `<div><div class="gt" style="color: #B8287F">Quality</div>${progressTable(rows, '#FF5AC4', 'minmax(0, 1.2fr) 80px 90px 80px minmax(140px, 1.2fr)', false, periodHead(f.weeks))}
      ${noteLine(`Total: planned. ${periodHead(f.weeks)}: completed in the period. ITD: completed to date.`)}${srcNote(f)}</div>`;
  }
  return `<div class="col">${left}</div>${commentsCard(ctx, sid, 'Quality comments')}`;
}

function procurementBody(f, ctx, s) {
  const left = f.commercial ? `<div><div class="gt" style="color: #B86E00">Procurement</div>${progressTable(f.commercial.rows, '#FDAB3D', 'minmax(0, 1.2fr) 74px 90px 64px minmax(140px, 1.3fr)', false, periodHead(f.weeks))}
    ${noteLine('Total: required for the project. ITD: to date.')}${srcNote(f)}</div>` : errBox(f.errors.commercial);
  return `<div class="col">${left}</div>${commentsCard(ctx, s.id, 'Procurement comments')}`;
}

// Programme headline: planned, actual (behind = blue, on track = green), worst delay, tasks behind
function progLook(c) {
  const behind = c.actual < c.planned;
  return { aC: behind ? '#0073EA' : '#2D2D2D', aBar: behind ? '#0073EA' : '#00C875', dC: c.worstDelay > 0 ? '#D83A52' : '#1E7A46' };
}
// Package status chip, as on the mockup
function pkgStatus(s, d) {
  if (s === 'done') return { t: 'Complete', bg: '#E3F1E8', fg: '#1E5E39' };
  if (s === 'behind') return { t: `⚠ ${(Number(d) || 0).toFixed(1)} days late`, bg: '#D83A52', fg: '#FFFFFF' };
  if (s === 'notstarted') return { t: 'Not started', bg: '#ECEEF1', fg: '#3B4452' };
  return { t: 'On track', bg: '#E3F1E8', fg: '#1E5E39' };
}
// The rows of the Site installation table: each package, then All packages (from the week's totals)
// "+ 29 more packages: 20 complete, 9 not started"
function moreText(m) {
  if (!m || !m.n) return '';
  const parts = [['behind', 'behind'], ['ontrack', 'in progress'], ['notstarted', 'not started'], ['done', 'complete']].filter(([k]) => m[k]).map(([k, w]) => `${m[k]} ${w}`);
  return `+ ${m.n} more ${m.n === 1 ? 'package' : 'packages'}${parts.length ? ': ' + parts.join(', ') : ''}`;
}
// Site installation shows at most CONFIG.siteMaxPackages packages: all of them in programme order when there are
// that few; otherwise the ones that matter most (behind, most days late first; then in progress; then not started).
// The rest are counted by status in a "+ N more packages" line.
function siteRows(c) {
  const all = (c.packages && c.packages.rows) || [], MAX = CONFIG.siteMaxPackages || 5;
  const more = Object.assign({ n: 0 }, (c.packages && c.packages.more) || {});
  let pick = all;
  if (all.length > MAX) {
    const rank = { behind: 0, ontrack: 1, notstarted: 2, done: 3 };
    pick = all.slice().sort((x, y) => (rank[x.s] ?? 4) - (rank[y.s] ?? 4) || (y.d || 0) - (x.d || 0) || all.indexOf(x) - all.indexOf(y)).slice(0, MAX);
    all.filter(x => !pick.includes(x)).forEach(x => { more.n++; more[x.s] = (more[x.s] || 0) + 1; });
  }
  const rows = pick.map(x => ({ n: x.n, p: x.p, a: x.a, behind: x.s === 'behind', st: pkgStatus(x.s, x.d) }));
  const moreLine = moreText(more);
  if (moreLine) rows.push({ more: moreLine });
  const allStatus = c.worstDelay > 0.05 ? 'behind' : c.actual >= 100 ? 'done' : c.planned === 0 && c.actual === 0 ? 'notstarted' : 'ontrack';
  rows.push({ n: 'All packages', p: Math.round(c.planned), a: Math.round(c.actual), behind: allStatus === 'behind', st: pkgStatus(allStatus, c.worstDelay), total: true });
  return rows;
}
function siteBody(f, ctx) {
  if (!f.prog) return errBox(f.errors.prog);
  const c = f.prog.cur;
  if (!c) return `<div class="note">No programme snapshot on or before the status date (${ctx.per ? fDMY(ctx.per.status) : ''}).</div>`;
  const L = progLook(c);
  const tiles = `<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px">
      <div class="tl"><div class="tv">${Math.round(c.planned)}%</div><div class="ts">- - Planned</div></div>
      <div class="tl"><div style="display: flex; align-items: center; gap: 12px"><div class="tv" style="color: ${L.aC}">${Math.round(c.actual)}%</div><div style="flex: 1; max-width: 110px">${barHTML(c.actual, L.aBar, c.planned)}</div></div><div class="ts">— Actual</div></div>
      <div class="tl"><div class="tv" style="color: ${L.dC}">${c.worstDelay.toFixed(1)} <span style="font-size: 16px">days</span></div><div class="ts">worst delay</div></div>
      <div class="tl"><div class="tv" style="color: ${L.dC}">${fmtN(c.tasksBehind)}</div><div class="ts">tasks behind of ${fmtN(c.tasksTracked)}</div></div>
    </div>`;
  const foot = `Weekly snapshot, status date ${esc(fDay(parseISO(c.weekEnding)))}`;
  if (!c.packages) return tiles + `<div class="ph" style="flex: 1; margin-top: 14px"><div style="font-size: 16px; font-weight: 700">Packages</div>
      <div style="font-size: 13.5px; max-width: 600px">Package rows appear once the weekly programme snapshot stores them (from its next Sunday run).</div></div>
    <div style="font-size: 12px; color: #5B6472; margin-top: 10px; text-align: right">${foot}</div>`;
  const rows = siteRows(c);
  // rows get shorter when there are many packages, so the table stays on the slide
  const rh = Math.max(30, Math.min(57, Math.floor((330 - (rows.some(r => r.more) ? 30 : 0)) / rows.filter(r => !r.more).length)));
  const hatch = w => `<svg style="position: absolute; left: 0; top: 0; height: 8px; width: ${clamp(w)}%" aria-hidden="true"><defs><pattern id="hatchP" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.5" height="6" fill="#AEB8C4"></rect></pattern></defs><rect width="100%" height="100%" fill="url(#hatchP)"></rect></svg>`;
  const body = rows.map(r => {
    if (r.more) return `<div style="grid-column: 1 / -1; height: 30px; border-bottom: 1px solid #E6E9EF; display: flex; align-items: center; font-size: 13px; color: #5B6472">${esc(r.more)}</div>`;
    const aBar = r.behind ? '#0073EA' : '#00C875', aC = r.behind ? '#0073EA' : '#2D2D2D';
    return `<div style="height: ${rh}px; border-bottom: 1px solid #E6E9EF; display: flex; flex-direction: column; justify-content: center; gap: ${rh > 44 ? 7 : 4}px; min-width: 0">
        <span style="${r.total ? 'font-weight: 700' : ''}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">${esc(r.n)}</span>
        <div style="position: relative; height: 8px"><div style="position: absolute; inset: 0; background: #E6E9ED; border-radius: 4px; overflow: hidden">${hatch(r.p)}
          <div style="position: absolute; left: 0; top: 0; bottom: 0; border-radius: 4px; width: ${clamp(r.a)}%; background: ${aBar}"></div></div>
          <div style="position: absolute; top: -4px; width: 2px; height: 16px; background: #2D2D2D; left: ${clamp(r.p)}%"></div></div></div>
      <div class="mc" style="border-left: 0; height: ${rh}px; ${r.total ? 'font-weight: 700' : ''}">${r.p}%</div>
      <div class="mc" style="border-left: 0; height: ${rh}px; font-weight: 700; color: ${aC}">${r.a}%</div>
      <div class="mc" style="border-left: 0; height: ${rh}px; justify-content: flex-end"><span class="chip" style="background: ${r.st.bg}; color: ${r.st.fg}">${esc(r.st.t)}</span></div>`;
  }).join('');
  return tiles + `<div style="display: grid; grid-template-columns: minmax(0, 1fr) 80px 80px 150px; font-size: 14px; margin-top: 14px">
      <div class="mh mi" style="border-left: 0">Package</div><div class="mh" style="border-left: 0">Planned</div><div class="mh" style="border-left: 0">Actual</div><div class="mh" style="border-left: 0; justify-content: flex-end">Status</div>
      ${body}</div>
    <div style="display: flex; gap: 16px; align-items: center; font-size: 12px; color: #5B6472; flex-wrap: wrap; margin-top: 10px">
      <span style="display: flex; align-items: center; gap: 6px"><svg width="18" height="8" aria-hidden="true"><defs><pattern id="hatchL" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2.5" height="6" fill="#AEB8C4"></rect></pattern></defs><rect width="18" height="8" rx="2" fill="url(#hatchL)"></rect></svg><span style="width: 2px; height: 12px; background: #2D2D2D"></span>Planned</span>
      <span style="display: flex; align-items: center; gap: 6px"><span style="width: 18px; height: 8px; border-radius: 4px; background: #0073EA"></span>Actual, behind</span>
      <span style="display: flex; align-items: center; gap: 6px"><span style="width: 18px; height: 8px; border-radius: 4px; background: #00C875"></span>Actual, on track</span>
      <span style="margin-left: auto">${foot}</span></div>`;
}

function chartHTML(f, ctx) {
  const hist = f.prog.history, n = hist.length, slots = Math.max(n + 2, 4);
  const ahead = ((f.prog.cur && f.prog.cur.ahead) || []).filter(x => x.w > hist[n - 1].w).slice(0, 2);   // planned % at the next Fridays
  const X = i => (i + 0.5) / slots * 1000, Y = v => 300 - clamp(v) * 3;
  const line = k => hist.map((h, i) => `${X(i).toFixed(1)},${Y(h[k]).toFixed(1)}`).join(' ');
  const aheadLine = ahead.length ? [`${X(n - 1).toFixed(1)},${Y(hist[n - 1].p).toFixed(1)}`].concat(ahead.map((x, k) => `${X(n + k).toFixed(1)},${Y(x.p).toFixed(1)}`)).join(' ') : '';
  const sx = X(n - 1);
  const dot = (h, i, k, style) => `<div style="position: absolute; left: ${X(i) / 10}%; top: ${Y(h[k]) / 3}%; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; ${style}"></div>`;
  const dates = hist.map(h => parseISO(h.w)).concat([1, 2].map(k => addDays(parseISO(hist[n - 1].w), 7 * k)));
  while (dates.length < slots) dates.push(addDays(dates[dates.length - 1], 7));
  const every = slots > 12 ? 2 : 1;
  const labels = dates.map((d, i) => `<span>${i % every === 0 ? d.getDate() + '/' + (d.getMonth() + 1) : ''}</span>`).join('');
  return `<div style="display: grid; grid-template-columns: 38px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 6px; flex: 1; min-height: 0">
      <div style="display: flex; flex-direction: column; justify-content: space-between; font-size: 11.5px; color: #5B6472; text-align: right; padding-bottom: 20px"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div>
      <div style="display: flex; flex-direction: column; gap: 4px; min-height: 0">
        <div style="position: relative; flex: 1; min-height: 0; border-left: 1px solid #DCE2E7; border-bottom: 1px solid #9AA7B1; background: linear-gradient(#EEF1F4 1px, transparent 1px) 0 0 / 100% 25%">
          <svg viewBox="0 0 1000 300" preserveAspectRatio="none" style="position: absolute; inset: 0; width: 100%; height: 100%" role="img" aria-label="Planned and actual percent complete by week">
            <line x1="${sx}" y1="0" x2="${sx}" y2="300" stroke="#9AA7B1" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"></line>
            <polyline points="${line('p')}" fill="none" stroke="#2D2D2D" stroke-width="2" stroke-dasharray="7 5" vector-effect="non-scaling-stroke"></polyline>
            <polyline points="${line('a')}" fill="none" stroke="#0073EA" stroke-width="3" vector-effect="non-scaling-stroke"></polyline>
            ${aheadLine ? `<polyline points="${aheadLine}" fill="none" stroke="#2D2D2D" stroke-width="2" stroke-dasharray="7 5" vector-effect="non-scaling-stroke"></polyline>` : ''}
          </svg>
          ${ahead.map((x, k) => dot({ p: x.p }, n + k, 'p', 'background: #fff; border: 2px solid #2D2D2D; box-sizing: border-box')).join('')}
          ${ahead.map((x, k) => `<div class="pv-hit" style="left: ${(n + k) / slots * 100}%; width: ${100 / slots}%"><div class="pv-tip" style="right: 50%; transform: translateX(10px)">
              <b>Week ending ${esc(fDMY(parseISO(x.w)))}</b><br>Planned ${Math.round(x.p)}% (programme)<br>Actual not yet reported</div></div>`).join('')}
          ${hist.map((h, i) => dot(h, i, 'p', 'background: #fff; border: 2px solid #2D2D2D; box-sizing: border-box')).join('')}
          ${hist.map((h, i) => dot(h, i, 'a', 'background: #0073EA')).join('')}
          ${hist.map((h, i) => {   // hover: that week's figures (app only; hidden in exports)
            const v = Math.round(h.a) - Math.round(h.p), side = i / slots > 0.6 ? 'right: 50%; transform: translateX(10px)' : i / slots < 0.25 ? 'left: 50%; transform: translateX(-10px)' : 'left: 50%; transform: translateX(-50%)';
            return `<div class="pv-hit" style="left: ${i / slots * 100}%; width: ${100 / slots}%"><div class="pv-tip" style="${side}">
              <b>Week ending ${esc(fDMY(parseISO(h.w)))}</b><br>Planned ${Math.round(h.p)}% · Actual ${Math.round(h.a)}%<br>Variance <span style="color: ${v < 0 ? '#FF8A9A' : '#7DE2B0'}">${v < 0 ? '−' : ''}${Math.abs(v)}%</span></div></div>`;
          }).join('')}
          <div style="position: absolute; top: 6px; left: ${sx / 10}%; transform: translateX(-50%); background: #0073EA; color: #fff; font-size: 11.5px; font-weight: 700; padding: 2px 8px; border-radius: 10px; white-space: nowrap">Status date ${esc(ctx.per ? fDMY(ctx.per.status).replace(/ \d{4}$/, '') : '')}</div>
        </div>
        <div style="display: grid; grid-template-columns: repeat(${slots}, minmax(0, 1fr)); font-size: 11px; color: #5B6472; text-align: center">${labels}</div>
      </div>
    </div>`;
}
const attentionLabel = it => [String(it.area || '').split(/\s*›\s*/).filter(x => x && !/^install/i.test(x)).join(' › '), it.name].filter(Boolean).join(' › ');
function attentionCard(f, ctx, sid) {
  const items = f.prog.cur ? f.prog.cur.topDelays : [];
  const rows = items.map(it => {
    const lab = attentionLabel(it), note = getPath(E(sid), ['notes', lab]) || '';
    const noteHTML = ctx.editing
      ? `<input class="ce" type="text" ${dk(sid, ['notes', lab])} value="${esc(note)}" aria-label="Comment for the client on this item" placeholder="Comment for the client (optional)" style="font-size: 12.5px; height: 26px">`
      : note.trim() ? `<div style="font-size: 12.5px; color: #3B4452; border-top: 1px dashed #DCE2E7; padding-top: 5px">${esc(note.trim())}</div>` : '';
    return `<div style="border: 1px solid #E6E9ED; border-radius: 6px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px">
      <div style="display: flex; justify-content: space-between; gap: 10px; font-size: 13.5px"><span style="font-weight: 700">${esc(lab)}</span><span style="color: #B42318; font-weight: 900; white-space: nowrap">${(Number(it.daysLate) || 0).toFixed(1)} days late</span></div>
      <div style="display: flex; align-items: center; gap: 8px"><div style="flex: 1">${barHTML(it.actual, '#B42318', it.planned)}</div><span class="pc" style="min-width: 70px">${Math.round(it.actual || 0)}% / ${Math.round(it.planned || 0)}%</span></div>
      ${noteHTML}</div>`;
  }).join('');
  return `<div class="tl" style="gap: 8px"><div style="font-size: 14px; font-weight: 700; display: flex; align-items: center; gap: 8px"><span style="color: #B42318">⚠</span>Needs attention</div>
    ${rows || '<div style="font-size: 13.5px">No items behind programme at the status date.</div>'}</div>`;
}
function planBody(f, ctx, s) {
  const comments = commentsCard(ctx, s.id, 'Programme comments', 'flex: 1; min-height: 0');
  if (!f.prog) return `<div class="col">${errBox(f.errors.prog)}</div>${comments}`;
  const c = f.prog.cur;
  if (!c) return `<div class="col"><div class="note">No programme snapshot on or before the status date.</div></div>${comments}`;
  const v = Math.round(c.actual) - Math.round(c.planned);
  return `<div class="tl" style="padding: 14px 18px; gap: 8px; min-height: 0">
      <div style="display: flex; justify-content: space-between; align-items: center"><div style="font-size: 15px; font-weight: 700">Planned vs actual</div>
        <div style="display: flex; gap: 14px; font-size: 12.5px; color: #5B6472"><span style="display: flex; align-items: center; gap: 6px"><span style="width: 20px; border-top: 2px dashed #2D2D2D"></span>Planned</span><span style="display: flex; align-items: center; gap: 6px"><span style="width: 20px; height: 3px; background: #0073EA"></span>Actual</span></div></div>
      ${chartHTML(f, ctx)}
      <div style="display: flex; gap: 20px; font-size: 14px"><span>Planned <b>${Math.round(c.planned)}%</b></span><span>Actual <b style="color: #0073EA">${Math.round(c.actual)}%</b></span>
        <span>Variance <b style="color: ${v < 0 ? '#D83A52' : '#1E7A46'}">${v < 0 ? '−' : ''}${Math.abs(v)}%</b></span></div>
    </div>
    <div class="col" style="overflow: hidden">${attentionCard(f, ctx, s.id)}${comments}</div>`;
}

// What the look-ahead slide holds: lines planned for each week, and constraints (for the At a glance tile)
function lookaheadCounts(ctx) {
  const la = ctx.layoutSlides.find(x => x.type === 'lookahead');
  if (!la) return null;
  const e = E(la.id), n = ctx.per ? ctx.per.weeks : CONFIG.period.defaultWeeks;
  const acts = Array.from({ length: n }, (_, i) => linesOf((e.w || [])[i]).length).reduce((a, b) => a + b, 0);
  const cons = linesOf(e.con).length;
  return acts || cons ? { acts, cons } : null;
}
// The six At a glance tiles, as data (used by the slide and by the PowerPoint export)
function summaryTiles(f, ctx) {
  const row = (kind, key) => f[kind] ? f[kind].rows.find(r => r.key === key) : null;
  const ratio = (name, col, r, what) => { const pc = r ? pctOf(r.itd, r.total) : null;
    return pc == null ? { name, col, big: '–', sub: what + ' (no data)' } : { name, col, big: pc + '%', sub: `${what} (${fmtN(r.itd)} of ${fmtN(r.total)})`, bar: { pct: pc } }; };
  const c = f.prog && f.prog.cur, la = lookaheadCounts(ctx);
  return [
    c ? { name: 'Programme', col: C1.prog, big: Math.round(c.actual) + '%', sub: `complete against ${Math.round(c.planned)}% planned`, bar: { pct: c.actual, tick: c.planned } } : { name: 'Programme', col: C1.prog, big: '–', sub: 'no programme snapshot' },
    f.hs ? { name: 'Health & safety', col: C1.hs, big: `${fmtN(f.hs.y.lti)} ${f.hs.y.lti === 1 ? 'LTI' : 'LTIs'}`, sub: `year to date; ${fmtN(f.hs.y.gcc)} GCCs, ${fmtN(f.hs.y.tbt)} TBTs, ${fmtN(f.hs.y.aud)} audits` } : { name: 'Health & safety', col: C1.hs, big: '–', sub: 'no data' },
    ratio('Design', C1.des, row('design', 'drawings'), 'drawings issued'),
    ratio('Procurement', C1.com, row('commercial', 'suppliers selected'), 'suppliers selected'),
    ratio('Quality', C1.q, row('quality', 'checksheet'), 'checksheets completed'),
    la ? { name: nextWeeks(f.weeks), col: C1.la, big: String(la.acts), sub: `activities planned; ${la.cons} ${la.cons === 1 ? 'constraint' : 'constraints'} to resolve` }
       : { name: nextWeeks(f.weeks), col: C1.la, big: '–', sub: 'filled in from the look-ahead slide' }
  ];
}
function summaryBody(f, ctx, s) {
  const tiles = summaryTiles(f, ctx).map(x => `<div class="tl" style="border-top: 5px solid ${x.col[0]}; justify-content: center; gap: 8px; min-height: 0">
      <div style="font-size: 13px; font-weight: 700; color: ${x.col[1]}">${esc(x.name)}</div><div class="tv">${esc(x.big)}</div><div class="ts">${esc(x.sub)}</div>
      <div style="display: flex; align-items: center; gap: 8px; min-height: 16px">${x.bar ? barHTML(x.bar.pct, null, x.bar.tick) : ''}</div></div>`).join('');
  return `<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 14px; min-height: 0; overflow: hidden">${tiles}</div>
    <div class="card"><div class="ch">Key messages</div>${area(ctx, s.id, ['key'], 'Key messages')}</div>`;
}

/* ---------- Progress photos: two per slide, in the order they are in the Progress Photos column ---------- */
const PHOTOS_PER_SLIDE = 2;
function photosBody(ctx, s) {
  const visiblePhotoSlides = ctx.layoutSlides.filter(x => x.type === 'photos' && !ctx.layoutHidden[x.id]);
  const k = visiblePhotoSlides.findIndex(x => x.id === s.id);
  const removed = E('photoMeta').removed || [];
  const all = ctx.files ? (ctx.files.cur.photos || []).filter(a => !removed.includes(a.id)) : [];
  const mine = k < 0 ? [] : all.slice(k * PHOTOS_PER_SLIDE, (k + 1) * PHOTOS_PER_SLIDE);
  const caps = E('photoMeta').caps || {};
  const cells = Array.from({ length: PHOTOS_PER_SLIDE }, (_, i) => {
    const a = mine[i];
    const pic = a ? imgTag(a, 'cover') : `<div class="ph" style="position: absolute; inset: 0; border: 0; border-radius: 0">
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#5F6E7A" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1"></rect><circle cx="9" cy="10" r="1.6"></circle><path d="M21 16l-5-5-8 8"></path></svg>
        <div style="font-size: 14px">${ctx.files ? 'Site photo' : 'Loading images…'}</div></div>`;
    const btn = ctx.editing ? `<div style="position: absolute; left: 12px; top: 12px; display: flex; gap: 8px; z-index: 3">${uploadBtn(ctx, 'photos', false, a ? 'Add photos' : 'Upload photos')}
      ${a ? `<button type="button" class="upl" data-hidephoto="${esc(a.id)}" >Remove from report</button>` : ''}</div>` : '';
    const cap = !a ? '<div style="min-height: 20px"></div>' : ctx.editing
      ? `<textarea class="ta" ${dk('photoMeta', ['caps', a.id])} rows="2" aria-label="Photo caption" placeholder="Write a caption, e.g. 21/10 | Whitewall installation, Data Hall 1" style="flex: none; height: 50px; min-height: 50px; text-align: center">${esc(caps[a.id] || '')}</textarea>`
      : `<div style="font-size: 14.5px; line-height: 1.35; text-align: center; min-height: 20px">${esc(caps[a.id] || '')}</div>`;
    return `<div style="display: flex; flex-direction: column; gap: 10px; min-height: 0">
        <div style="flex: 1; position: relative; min-height: 0; border-radius: 8px; overflow: hidden; border: 1px solid #DCE2E7">${pic}${btn}</div>${cap}</div>`;
  }).join('');
  // edit mode: say when photos don't all fit on the photo slides
  const isLast = k >= 0 && k === visiblePhotoSlides.length - 1, extra = all.length - visiblePhotoSlides.length * PHOTOS_PER_SLIDE;
  const more = ctx.editing && isLast && extra > 0 ? `<div class="err" style="grid-column: 1 / -1; font-size: 12px; padding: 6px 8px">${extra} more ${extra === 1 ? 'photo is' : 'photos are'} not shown. Use "Add progress photos slide" to show ${extra === 1 ? 'it' : 'them'}.</div>` : '';
  return cells + more;
}

/* ---------- Typed-in slides ---------- */
const LA_COLOURS = [C1.prog[0], C1.la[0], '#7B61FF', '#00A0A0'];
const CURRENCIES = ['€', '£', '$'];
const CURRENCY_NAMES = { '€': 'EUR', '£': 'GBP', '$': 'USD' };
function lookaheadBody(ctx, s) {
  const sid = s.id, per = ctx.per, n = per ? per.weeks : CONFIG.period.defaultWeeks;
  const done = per ? periodShort(per) : '', planned = per ? 'w/c ' + joinAnd(per.next.map(fDM)) : '';
  const h = Math.max(46, Math.floor(430 / (n + 1)) - 44);
  const card = (title, colour, path) => `<div class="tl" style="border-left: 6px solid ${colour}; gap: 6px; padding: 10px 14px; min-height: 0">
      <div style="font-size: 14px; font-weight: 700">${esc(title)}</div>
      ${area(ctx, sid, path, title, { listStyle: 'font-size: 13px; gap: 3px', style: `height: ${h}px; flex: none; font-size: 13px; padding: 4px 8px` })}</div>`;
  const weeks = (per ? per.next : []).map((d, i) => card('Planned for w/c ' + fDM(d), LA_COLOURS[i % LA_COLOURS.length], ['w', i])).join('');
  // drawings: the first image in each File column; placeholders as in the mockup until one is uploaded
  const slot = (key, title, sub, big) => {
    const a = ctx.files ? newest(ctx.files.cur[key]) : null;
    const pic = a ? `<div style="position: absolute; inset: 0; border: 1px solid #DCE2E7; border-radius: 6px; overflow: hidden; background: #fff">${imgTag(a, 'contain', title)}</div>`
      : `<div class="ph" style="position: absolute; inset: 0; ${big ? '' : 'padding: 8px'}"><div style="font-size: ${big ? 18 : 14}px; font-weight: 700">${esc(title)}</div><div style="font-size: ${big ? 14 : 12.5}px">${esc(sub)}</div></div>`;
    const btn = ctx.editing ? `<div style="position: absolute; ${big ? 'left: 12px; top: 12px' : 'right: 8px; bottom: 8px'}; display: flex; gap: 6px; z-index: 3">${uploadBtn(ctx, key, !!a, big ? 'Upload drawing' : 'Upload', !big)}</div>` : '';
    return pic + btn + filesNote(ctx, key);
  };
  return `<div style="display: flex; flex-direction: column; gap: 14px; min-height: 0">
      <div style="position: relative; flex: 1; min-height: 0">${slot('markup', 'Marked-up drawing', `Areas completed ${done}, and planned ${planned}`, true)}</div>
      <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; height: 150px; flex: none">
        <div style="position: relative">${slot('keyPlan', 'Key plan', 'Building and level reference')}</div>
        <div style="position: relative">${slot('lookahead', 'Look-ahead drawing', 'Areas planned ' + planned)}</div>
      </div>
    </div>
    <div class="col" style="gap: 12px; overflow: hidden">${ctx.editing ? `<div style="display: flex; justify-content: flex-end; flex: none"><button type="button" class="upl" data-fillla="${esc(sid)}" title="Lists the programme's tasks planned in each week (not yet complete)">Fill from programme</button></div>` : ''}${weeks}${card('Constraints', '#D83A52', ['con'])}</div>`;
}

// Resources, plant and deliveries: rows get shorter as rows are added, so both columns stay on the slide.
const BODY_H = 540;   // slide body height in px (720 minus header and footer)
function fitRows(rows, fixed) {
  const h = rows ? Math.floor((BODY_H - fixed) / rows) : 26;
  const size = Math.max(16, Math.min(26, h));
  return { h: size, font: size >= 22 ? 13 : size >= 19 ? 12 : 11, input: Math.max(14, size - 4), over: rows * 16 > BODY_H - fixed };
}
function resourcesBody(ctx, s) {
  const sid = s.id, e = E(sid), per = ctx.per, n = per ? per.weeks : CONFIG.period.defaultWeeks, ed = ctx.editing;
  const heads = (per ? per.next : []).map(d => `<div class="mh" style="padding: 6px 6px">w/c ${fDM(d)}</div>`).join('');
  const w = n > 3 ? 62 : 84;
  const resRows = e.res || RES_DEFAULT.map(t => ({ t, v: [] })), plantRows = e.plant || PLANT_DEFAULT.map(t => ({ t, v: [] }));
  const shown = list => ed ? list : list.filter(r => String(r.t || '').trim());
  // left column: two header rows, the gap between the tables, and the two Add row buttons in edit mode
  const L = fitRows(shown(resRows).length + shown(plantRows).length, 2 * 30 + 12 + (ed ? 2 * 30 : 0) + 6);
  // a cell's value: what was typed, else the default row (role names before anything is entered)
  const inp = (path, label, fit, align, fallback) => {
    const v = getPath(e, path), value = v == null ? (fallback == null ? '' : fallback) : v;
    return ed ? `<input class="ce" type="text" ${dk(sid, path)} value="${esc(value)}" aria-label="${esc(label)}" style="height: ${fit.input}px; font-size: ${fit.font}px; text-align: ${align || 'left'}">`
      : (String(value).trim() ? esc(value) : (align === 'center' ? '–' : ''));
  };
  const table = (key, title, rows) => {
    const cell = `height: ${L.h}px; padding: 0 8px; font-size: ${L.font}px`;
    const body = rows.map((r, i) => {
      if (!ed && !String(r.t || '').trim()) return '';
      const cells = Array.from({ length: n }, (_, j) => `<div class="mc" style="${cell}">${inp([key, i, 'v', j], `${r.t || title}, week ${j + 1}`, L, 'center', (r.v || [])[j])}</div>`).join('');
      return `<div class="mc mi" style="${cell}; gap: 4px">${inp([key, i, 't'], title, L, 'left', r.t)}${ed ? delBtn(sid, [key], i, 'Remove row') : ''}</div>${cells}`;
    }).join('');
    return `<div><div class="mt" style="grid-template-columns: minmax(0, 1fr) repeat(${n}, ${w}px); border-left-color: #0B6A82; font-size: ${L.font}px">
      <div class="mh mi" style="padding: 6px 10px">${esc(title)}</div>${heads}${body}</div>
      ${ed ? `<div style="display: flex; margin-top: 4px">${addBtn(sid, [key], { t: '', v: [] }, '+ Add row')}</div>` : ''}</div>`;
  };
  // right column: deliveries by group
  const groups = (e.deliv || DELIVERY_GROUPS.map(name => ({ name, rows: [] }))).map((g, gi) => ({ g, gi, rows: g.rows || [] })).filter(x => ed || x.rows.length);
  const R = fitRows(groups.reduce((a, x) => a + x.rows.length, 0), 26 + groups.length * 34 + groups.filter(x => x.rows.length).length * 30);
  const dcell = `height: ${R.h}px; padding: 0 8px; font-size: ${R.font}px`;
  const deliv = groups.map(({ g, gi, rows }) => {
    const body = rows.map((r, i) => `<div class="mc mi" style="${dcell}">${inp(['deliv', gi, 'rows', i, 'd'], 'Delivery description', R)}</div>
      <div class="mc" style="${dcell}">${inp(['deliv', gi, 'rows', i, 'r'], 'Holden reference', R, 'center')}</div>
      <div class="mc" style="${dcell}; gap: 2px">${inp(['deliv', gi, 'rows', i, 'dt'], 'Delivery date', R, 'center')}${ed ? delBtn(sid, ['deliv', gi, 'rows'], i, 'Remove delivery') : ''}</div>`).join('');
    return `<div><div style="display: flex; align-items: center; gap: 10px; margin-bottom: 4px"><div class="gt" style="color: #0B6A82; font-size: 14px; margin: 0">${esc(g.name)}</div>
        ${ed ? addBtn(sid, ['deliv', gi, 'rows'], { d: '', r: '', dt: '' }, '+ Add delivery') : ''}</div>
      ${rows.length ? `<div class="mt" style="grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 112px; border-left-color: #0B6A82; font-size: ${R.font}px">
        <div class="mh mi" style="padding: 6px 10px">Description</div><div class="mh" style="padding: 6px">Holden ref.</div><div class="mh" style="padding: 6px">Date</div>${body}</div>` : ''}</div>`;
  }).join('');
  const warn = t => ed ? `<div class="err" style="font-size: 12px; padding: 6px 8px">${esc(t)}</div>` : '';
  return `<div class="col" style="gap: 12px; overflow: hidden">${L.over ? warn('Too many rows to fit on one slide. Duplicate this slide and split the rows between the two.') : ''}${table('res', 'Resources', resRows)}${table('plant', 'Plant', plantRows)}</div>
    <div class="col" style="gap: 10px; overflow: hidden"><div style="font-size: 15px; font-weight: 700">Deliveries for the ${nextWeeks(n).toLowerCase()}</div>
      ${R.over ? warn('Too many deliveries to fit on one slide. Duplicate this slide and split them between the two.') : ''}
      ${deliv || '<div class="empty-hint">No deliveries entered.</div>'}</div>`;
}

function claimsBody(ctx, s) {
  const sid = s.id, e = E(sid), n = ctx.per ? ctx.per.weeks : CONFIG.period.defaultWeeks;
  const cur = CURRENCIES.includes(e.cur) ? e.cur : CURRENCIES[0];
  const eur = x => (x < 0 ? '−' : '') + cur + Math.abs(Math.round(x)).toLocaleString('en-IE');
  const vo = ['Notifications', 'Unagreed', 'Agreed'].map((l, i) => ({ l, i, r: (e.vo || [])[i] || {} }));
  const sum = k => vo.reduce((a, x) => a + (toNumOrNull(x.r[k]) || 0), 0);
  const any = k => vo.some(x => toNumOrNull(x.r[k]) != null);
  const rows = vo.map(({ l, i, r }) => `<div class="mc mi" style="padding: 12px 10px">${l}</div><div class="mc">${cellField(ctx, sid, ['vo', i, 'a'], `${l}, ${lastWeeks(n)}`)}</div>
    <div class="mc">${cellField(ctx, sid, ['vo', i, 'b'], `${l}, total`)}</div>
    <div class="mc" style="justify-content: flex-end">${ctx.editing ? cellField(ctx, sid, ['vo', i, 'v'], `${l}, value`, 'right') : (toNumOrNull(r.v) == null ? '–' : eur(toNumOrNull(r.v)))}</div>`).join('');
  const b = 'font-weight: 700; border-bottom: 0';
  return `<div class="col">
      <div><div style="display: flex; align-items: center; gap: 10px; margin: 0 0 6px"><div class="gt" style="color: #B86E00; margin: 0">Variations summary</div>
        ${ctx.editing ? `<label style="margin-left: auto; font-size: 12.5px; color: #5B6472; display: flex; align-items: center; gap: 6px">Currency
          <select class="cv" ${dk(sid, ['cur'])} aria-label="Currency" style="height: 26px; font-weight: 700">${CURRENCIES.map(c => `<option value="${c}"${c === cur ? ' selected' : ''}>${c} ${CURRENCY_NAMES[c]}</option>`).join('')}</select></label>` : ''}</div>
        <div class="mt" style="grid-template-columns: minmax(0, 1.2fr) 110px 80px 130px; border-left-color: #FDAB3D">
          <div class="mh mi">${esc(ctx.code)} variations</div><div class="mh">${periodHead(n)}</div><div class="mh">Total</div><div class="mh">Value</div>${rows}
          <div class="mc mi" style="${b}; padding: 12px 10px">Total</div><div class="mc" style="${b}">${any('a') ? fmtN(sum('a')) : '–'}</div><div class="mc" style="${b}">${any('b') ? fmtN(sum('b')) : '–'}</div><div class="mc" style="${b}; justify-content: flex-end">${any('v') ? eur(sum('v')) : '–'}</div>
        </div></div>
      <div class="card" style="flex: 1"><div class="ch">Variation comments</div>${area(ctx, sid, ['voComments'], 'Variation comments')}</div>
    </div>
    <div class="card"><div class="ch">Progress claims</div>${area(ctx, sid, ['claims'], 'Progress claims')}</div>`;
}

const DATA_SLIDES = {
  summary: [summaryBody, 'two'], ehs: [hsBody, 'two'], design: [designBody, 'two'], quality: [qualityBody, 'two'],
  site: [siteBody, '', 'display: flex; flex-direction: column'], plan: [planBody, 'two'], commercial: [procurementBody, 'two']
};
const TYPED_SLIDES = {
  photos: [photosBody, '', 'display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: minmax(0, 1fr) auto; gap: 12px 30px'],
  lookahead: [lookaheadBody, 'two'], resources: [resourcesBody, '', 'display: grid; grid-template-columns: 400px minmax(0, 1fr); gap: 40px'], claims: [claimsBody, 'two']
};

function slideHTML(s, ctx) {
  if (s.type === 'cover') return coverHTML(ctx, s);
  if (s.type === 'contents') return frame(s, ctx, contentsBody(ctx), 'display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(5, auto); grid-auto-flow: column; gap: 0 60px; align-content: start; padding-top: 14px');
  if (s.type === 'appendix') return frame(s, ctx, appendixBody(), 'display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; align-content: start');
  const ts = TYPED_SLIDES[s.type];
  if (ts) return frame(s, ctx, ts[0](ctx, s), ts[2] || '', ts[1]);
  const ds = DATA_SLIDES[s.type];
  if (ds) {
    if (ctx.figsError) return frame(s, ctx, errBox('Figures could not be loaded: ' + ctx.figsError), 'display: flex');
    if (!ctx.figs) return frame(s, ctx, loadingBody(), 'display: flex');
    return frame(s, ctx, ds[0](ctx.figs, ctx, s), ds[2] || '', ds[1]);
  }
  return frame(s, ctx, comingBody(s));
}
