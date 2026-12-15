/* Client Report — export.js
 * Download PDF and Download PowerPoint.
 */
/* ================= Download PDF: one 16:9 page per slide in the report ================= */
function loadScript(src) {
  return new Promise((ok, fail) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok;
    s.onerror = () => fail(new Error('Could not load ' + src)); document.head.appendChild(s);
  });
}
// The slides as the client sees them: no edit boxes, no hidden slides, no "Nothing added yet" hints
function exportContext() {
  const ctx = context(); if (!ctx) return null;
  const deco = decorate(currentLayout(), false);
  return Object.assign({}, ctx, { editing: false, slides: deco.list, contents: deco.contents });
}
const blobToDataURL = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
// Images are copied into the page, then drawn as backgrounds so photos stay cropped (html2canvas ignores object-fit).
// Copies bypass the browser cache (a cached copy of an image shown on screen can't be reused for the PDF);
// if that fails, monday is asked for a fresh link. Returns the names of images that still couldn't be added.
async function copyImage(img) {   // img: an <img>, or { src, dataset: { asset } }
  if (/^data:/.test(img.src || '')) return img.src;   // already in the page (demo pictures, embedded images)
  const tryFetch = async url => { const r = await fetch(url, { mode: 'cors', cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return blobToDataURL(await r.blob()); };
  try { return await tryFetch(img.src); }
  catch (e) {
    const id = img.dataset.asset;
    if (!id) throw e;
    const d = await gql('query ($i: [ID!]!) { assets(ids: $i) { id public_url } }', { i: [id] });
    const fresh = ((d.assets || [])[0] || {}).public_url;
    if (!fresh) throw e;
    return tryFetch(fresh);
  }
}
async function prepareImages(root) {
  const failed = [];
  const imgs = [...root.querySelectorAll('img')];
  await Promise.all(imgs.map(async img => {
    if (!/^data:/.test(img.getAttribute('src') || '')) {
      try { img.src = await copyImage(img); }
      catch (e) { console.warn(LOG, 'Image could not be added to the PDF', img.alt, e); failed.push(img.alt || 'an image'); img.remove(); return; }
    }
    const fit = img.style.objectFit;
    if (fit === 'cover' || fit === 'contain') {
      const d = document.createElement('div');
      d.style.cssText = `position: absolute; top: 0; right: 0; bottom: 0; left: 0; background-image: url("${img.src}"); background-position: center; background-size: ${fit}; background-repeat: no-repeat`;
      img.replaceWith(d);
    }
  }));
  await Promise.all([...root.querySelectorAll('img')].map(i => i.decode ? i.decode().catch(() => {}) : null));
  return failed;
}
async function exportPdf() {
  const r = curReport(), p = curProject();
  if (!r || !p || state.busy) return;
  const btn = $('pdfBtn');
  if (!state.figs && !state.figsError) { msg('The figures are still loading. Try again in a moment.'); return; }
  btn.disabled = true; msg('Preparing PDF…');
  let area = null;
  try {
    if (!state.files) await reloadFiles(r);
    const ctx = exportContext();
    area = document.createElement('div'); area.id = 'exportArea';
    area.innerHTML = ctx.slides.map(s => slideHTML(s, ctx)).join('');
    document.body.appendChild(area);
    // slides that show an error or are still loading: check before exporting
    const pages = [...area.querySelectorAll('section.slide')];
    const issues = ctx.slides.filter((s, i) => pages[i] && pages[i].querySelector('.err, .note')).map(s => s.tab);
    if (issues.length && !await ask(`These slides show a problem or missing data: ${issues.join(', ')}. Download the PDF anyway?`, 'Download anyway', 'Cancel')) { msg(''); return; }
    await Promise.all([loadScript(CONFIG.pdf.libs.html2canvas), loadScript(CONFIG.pdf.libs.jspdf), document.fonts ? document.fonts.ready : null]);
    const failedImages = await prepareImages(area);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [960, 540], compress: true });
    for (let i = 0; i < pages.length; i++) {
      msg(`Preparing PDF… page ${i + 1} of ${pages.length}`);
      const canvas = await window.html2canvas(pages[i], { scale: CONFIG.pdf.scale, backgroundColor: '#ffffff', useCORS: true, logging: false, width: 1280, height: 720 });
      if (i) pdf.addPage([960, 540], 'landscape');
      pdf.addImage(canvas.toDataURL('image/jpeg', CONFIG.pdf.quality), 'JPEG', 0, 0, 960, 540);
    }
    const n = ctx.per ? ctx.per.weeks : CONFIG.period.defaultWeeks;
    pdf.save(`${p.code} ${cadenceName(n)} Progress Report - Report ${r.no}${r.revision ? ' rev ' + r.revision : ''}${demoOn() ? ' - DEMO DATA' : ''}.pdf`);
    msg(`PDF downloaded (${pages.length} pages).` + (failedImages.length ? ` These images could not be added: ${failedImages.join(', ')}. Try again, or use Refresh first.` : ''));
  } catch (e) { msg('PDF export failed: ' + (e.message || e)); console.error(LOG, e); }
  finally { if (area) area.remove(); btn.disabled = false; }
}

/* ================= Download PowerPoint (editable) =================
   Every slide is rebuilt with native PowerPoint parts: text boxes, tables, shapes, images and a line chart,
   placed with the same measurements as the slides. Slides are 1280 × 720 px; PowerPoint's wide layout is
   13.33 × 7.5 in, so 96 px = 1 inch and text sizes convert at 0.75 pt per px. */
const IN = px => +(px / 96).toFixed(4);
const PT = px => +(px * 0.75).toFixed(2);
const HEX = c => String(c || '#2D2D2D').replace('#', '').toUpperCase();
const PX = { L: 48, W: 1184, TOP: 118, BOTTOM: 658, LEFT_W: 701, RIGHT_X: 779, RIGHT_W: 453 };

function pText(sl, text, x, y, w, h, o) {
  o = o || {};
  sl.addText(text, { x: IN(x), y: IN(y), w: IN(w), h: IN(h), fontFace: CONFIG.pptx.font, fontSize: PT(o.size || 14), bold: !!o.bold,
    color: HEX(o.color), align: o.align || 'left', valign: o.valign || 'top', margin: 0, charSpacing: o.spacing || 0, italic: !!o.italic });
}
function pRect(sl, x, y, w, h, fill, o) {
  o = o || {};
  sl.addShape(o.radius ? 'roundRect' : 'rect', { x: IN(x), y: IN(y), w: IN(w), h: IN(h),
    fill: fill ? { color: HEX(fill) } : { type: 'none' },
    line: o.line ? { color: HEX(o.line), width: o.lineW || 0.75, dashType: o.dash ? 'dash' : 'solid' } : { type: 'none' },
    rectRadius: o.radius ? Math.min(0.5, o.radius / Math.min(w, h)) : undefined });
}
// Progress bar: grey track, coloured fill, optional black tick for "planned"
function pBar(sl, x, y, w, pct, color, tick, h) {
  h = h || 8;
  pRect(sl, x, y, w, h, '#E6E9ED', { radius: h / 2 });
  const fw = w * clamp(pct) / 100;
  if (fw > 0.5) pRect(sl, x, y, Math.max(fw, h), h, color || '#0B6A82', { radius: h / 2 });
  if (tick != null) pRect(sl, x + w * clamp(tick) / 100 - 1, y - 4, 2, h + 8, '#2D2D2D');
}
// Bulleted lines (one paragraph each), or nothing when empty
function pBullets(sl, lines, x, y, w, h, size) {
  if (!lines.length) return;
  sl.addText(lines.map((l, i) => ({ text: l, options: { bullet: { indent: PT(16) }, breakLine: i < lines.length - 1, paraSpaceAfter: PT(7) } })),
    { x: IN(x), y: IN(y), w: IN(w), h: IN(h), fontFace: CONFIG.pptx.font, fontSize: PT(size || 14), color: '2D2D2D', valign: 'top', margin: 0, lineSpacingMultiple: 1.1 });
}
function pCard(sl, x, y, w, h, title, lines) {
  pRect(sl, x, y, w, h, '#F7F8FA', { line: '#E6E9ED', radius: 8 });
  pText(sl, title.toUpperCase(), x + 18, y + 14, w - 36, 18, { size: 12.5, bold: true, color: '#0B6A82', spacing: 0.75 });
  pBullets(sl, lines, x + 18, y + 42, w - 36, h - 56, 14);
}
function pHeader(sl, s, ctx) {
  sl.addImage({ data: LOGO, x: IN(48), y: IN(30), w: IN(30), h: IN(38) });
  const n = ctx.per ? ctx.per.weeks : CONFIG.period.defaultWeeks;
  const k = s.type === 'lookahead' || s.type === 'resources' ? nextWeeks(n) : SUBKICK[s.type];
  pText(sl, `${ctx.code} | Report ${ctx.no}${k ? ' | ' + k : ''}`.toUpperCase(), 94, 30, 1100, 16, { size: 11.5, bold: true, color: '#5B6472', spacing: 0.9 });
  pText(sl, s.title, 94, 46, 1100, 36, { size: 28, bold: true });
  pRect(sl, 48, 84, 1184, 3, '#44C8E8');
}
function pFooter(sl, ctx) {
  pRect(sl, 48, 680, 1184, 1, '#E6E9ED');
  const n = ctx.per ? ctx.per.weeks : CONFIG.period.defaultWeeks;
  pText(sl, `${ctx.code} ${cadenceName(n)} Progress Report | Report ${ctx.no} | ${ctx.per ? fDMY(ctx.per.end) : ''}${demoOn() ? ' | DEMO DATA' : ''}`, 48, 688, 800, 18, { size: 11.5, color: '#5B6472', valign: 'middle' });
  if (WORDMARK) sl.addImage({ data: WORDMARK, x: IN(1232 - 17 * 199 / 46), y: IN(689), w: IN(17 * 199 / 46), h: IN(17) });
}
// Table in the slides' style: white header row in grey text, light borders, a coloured bar down the left.
// cells: strings or { text, bold, align, color }. Returns the table's height in px.
function pTable(sl, x, y, colW, head, rows, o) {
  o = o || {};
  const headH = o.headH || 32, rowH = o.rowH || 38, size = o.size || 14, accent = o.accent;
  const ax = accent ? 6 : 0;
  const cell = (c, isHead, i) => {
    const v = typeof c === 'object' && c !== null ? c : { text: c };
    return { text: String(v.text == null ? '' : v.text), options: { bold: !!v.bold, color: HEX(v.color || (isHead ? '#676879' : '#2D2D2D')),
      align: v.align || (i === 0 ? 'left' : 'center'), fontSize: PT(isHead ? (o.headSize || 12.5) : size), fill: { color: 'FFFFFF' } } };
  };
  const data = [head.map((c, i) => cell(c, true, i))].concat(rows.map(r => r.map((c, i) => cell(c, false, i))));
  sl.addTable(data, { x: IN(x + ax), y: IN(y), colW: colW.map(IN), rowH: [IN(headH)].concat(rows.map(() => IN(rowH))),
    fontFace: CONFIG.pptx.font, valign: 'middle', margin: [0, 0.08, 0, 0.1], border: { type: 'solid', pt: 0.75, color: 'E6E9EF' } });
  const h = headH + rows.length * rowH;
  if (accent) pRect(sl, x, y, 6, h, accent);
  return h;
}
// Bars drawn over a table's "Progress" column (row heights are fixed, so positions are known)
function pBarsInColumn(sl, x, y, colW, col, headH, rowH, pcts, color) {
  const cx = x + 6 + colW.slice(0, col).reduce((a, b) => a + b, 0), w = colW[col];
  pcts.forEach((pc, i) => { if (pc != null) pBar(sl, cx + 10, y + headH + i * rowH + rowH / 2 - 4, w - 62, pc, color); });
}
const pPct = pc => pc == null ? '–' : { text: pc + '%', align: 'right', color: '#5B6472' };
const pPlaceholder = (sl, x, y, w, h, title, sub) => {
  pRect(sl, x, y, w, h, '#F2F4F6', { line: '#9AA7B1', lineW: 1.5, dash: true, radius: 6 });
  pText(sl, title, x + 10, y + h / 2 - (sub ? 20 : 10), w - 20, 22, { size: h > 200 ? 18 : 14, bold: true, color: '#3B4A56', align: 'center', valign: 'middle' });
  if (sub) pText(sl, sub, x + 10, y + h / 2 + 4, w - 20, 20, { size: h > 200 ? 14 : 12.5, color: '#3B4A56', align: 'center', valign: 'middle' });
};
// Image fitted into a box: "contain" shows it whole; "cover" fills the box and crops the overflow
function pImage(sl, info, x, y, w, h, fit) {
  if (!info) return;
  const r = info.w / info.h;
  if (fit === 'contain') {
    let iw = w, ih = w / r; if (ih > h) { ih = h; iw = h * r; }
    sl.addImage({ data: info.data, x: IN(x + (w - iw) / 2), y: IN(y + (h - ih) / 2), w: IN(iw), h: IN(ih) });
  } else {
    let iw = w, ih = w / r; if (ih < h) { ih = h; iw = h * r; }
    sl.addImage({ data: info.data, x: IN(x), y: IN(y), w: IN(iw), h: IN(ih), sizing: { type: 'crop', x: IN((iw - w) / 2), y: IN((ih - h) / 2), w: IN(w), h: IN(h) } });
  }
}

/* ---------- one builder per slide type ---------- */
const PPT = {
  cover(sl, s, ctx, X) {
    const e = E(s.id), val = (k, d) => { const v = getPath(e, [k]); return v == null || String(v).trim() === '' ? d : v; };
    pRect(sl, 0, 0, 1280, 6, '#44C8E8');
    if (WORDMARK) sl.addImage({ data: WORDMARK, x: IN(64), y: IN(58), w: IN(34 * 199 / 46), h: IN(34) });
    const n = ctx.per ? ctx.per.weeks : CONFIG.period.defaultWeeks;
    pText(sl, `${cadenceName(n)} progress report`.toUpperCase(), 64, 250, 470, 18, { size: 13, bold: true, color: '#0B6A82', spacing: 0.9 });
    pText(sl, val('title', ctx.code), 64, 270, 470, 56, { size: 44, bold: true });
    pRect(sl, 64, 342, 64, 4, '#44C8E8');
    [['Client', val('client', ctx.client)], ['Prepared by', val('prep', ctx.preparedBy)], ['Report no.', String(ctx.no)],
     ['Presented on', val('pres', ctx.presentedOn ? fLong(ctx.presentedOn) : '')]].forEach(([k, v], i) => {
      pText(sl, k.toUpperCase(), 64, 372 + i * 33, 130, 20, { size: 11.5, bold: true, color: '#5B6472', spacing: 0.9, valign: 'middle' });
      pText(sl, v || '–', 210, 370 + i * 33, 324, 24, { size: 17, bold: true, color: v ? '#2D2D2D' : '#8A97A4', valign: 'middle' });
    });
    sl.addImage({ data: LOGO, x: IN(64), y: IN(642), w: IN(22), h: IN(28) });
    pText(sl, 'Reporting period ' + (ctx.per ? periodText(ctx.per) : 'not set'), 96, 646, 440, 20, { size: 13, color: '#5B6472', valign: 'middle' });
    pRect(sl, 622, 48, 610, 624, '#EEF2F5', { radius: 14 });
    const img = X.images[ctx.files && ctx.files.cover ? ctx.files.cover.id : ''];
    if (img) pImage(sl, img, 622, 48, 610, 624, 'cover');
    else { pText(sl, 'Project image', 622, 340, 610, 24, { size: 17, bold: true, color: '#3B4452', align: 'center' }); }
  },
  contents(sl, s, ctx) {
    const colW = (1184 - 60) / 2;
    ctx.contents.forEach((t, i) => {
      const x = 48 + (i < 5 ? 0 : colW + 60), y = 132 + (i % 5) * 64;
      pText(sl, String(t.n), x, y + 12, 36, 30, { size: 22, bold: true, color: '#0B6A82' });
      pText(sl, t.label, x + 46, y + 14, colW - 46, 28, { size: 20 });
      pRect(sl, x, y + 63, colW, 1, '#E6E9ED');
    });
  },
  appendix(sl) {
    const w = (1184 - 36) / 3;
    APPENDIX.forEach((a, i) => {
      const x = 48 + (i % 3) * (w + 18), y = 118 + Math.floor(i / 3) * 170, h = 56 + a.items.length * 26;
      pRect(sl, x, y, w, h, '#FFFFFF', { line: '#DCE2E7', radius: 8 });
      pRect(sl, x, y, w, 5, a.c[0]);
      pText(sl, a.name, x + 16, y + 16, w - 32, 22, { size: 15, bold: true, color: a.c[1] });
      pBullets(sl, a.items, x + 16, y + 44, w - 32, h - 48, 13.5);
    });
  },
  summary(sl, s, ctx, X, f) {
    const tw = (PX.LEFT_W - 28) / 3, th = (540 - 14) / 2;
    summaryTiles(f, ctx).forEach((t, i) => {
      const x = 48 + (i % 3) * (tw + 14), y = 118 + Math.floor(i / 3) * (th + 14), top = y + th / 2 - 62;
      pRect(sl, x, y, tw, th, '#FFFFFF', { line: '#DCE2E7', radius: 8 });
      pRect(sl, x, y, tw, 5, t.col[0]);
      pText(sl, t.name, x + 16, top, tw - 32, 18, { size: 13, bold: true, color: t.col[1] });
      pText(sl, t.big, x + 16, top + 22, tw - 32, 36, { size: 30, bold: true });
      pText(sl, t.sub, x + 16, top + 62, tw - 32, 34, { size: 12.5, color: '#5B6472' });
      if (t.bar) pBar(sl, x + 16, top + 106, tw - 32, t.bar.pct, '#0B6A82', t.bar.tick);
    });
    pCard(sl, PX.RIGHT_X, 118, PX.RIGHT_W, 540, 'Key messages', linesOf(E(s.id).key));
  },
  ehs(sl, s, ctx, X, f) {
    pCard(sl, PX.RIGHT_X, 118, PX.RIGHT_W, 540, 'Health & safety comments', linesOf(E(s.id).comments));
    if (!f.hs) { pText(sl, f.errors.hs || 'No data', 48, 130, 690, 40, { color: '#8E1B12' }); return; }
    const H = f.hs, head = periodHead(f.weeks);
    pText(sl, 'Leading indicators', 48, 118, 400, 22, { size: 16, bold: true, color: '#1F7FB8' });
    const lw = [244, 90, 74, 90, 197];
    const lead = [['Good catch cards (GCC)', 'gcc'], ['Toolbox talks (TBT)', 'tbt'], ['H&S audits', 'aud']].map(([l, k]) => ({ l, k, t: H.target[k], pc: pctOf(H.y[k], H.target[k]) }));
    pTable(sl, 48, 144, lw, ['Item', head, 'YTD', 'YTD target', 'Against target'],
      lead.map(r => [r.l, fmtN(H.ptd[r.k]), { text: fmtN(H.y[r.k]), bold: true }, fmtN(r.t), pPct(r.pc)]), { accent: '#66CCFF', headH: 36 });
    lead.forEach((r, i) => { if (r.pc != null) pBar(sl, 48 + 6 + 498 + 10, 144 + 36 + i * 38 + 15, 197 - 62, r.pc, r.pc >= 100 ? '#1E7A46' : '#B45309'); });
    pText(sl, 'Lagging indicators', 48, 312, 400, 22, { size: 16, bold: true, color: '#1F7FB8' });
    const rate = k => H.y.hours ? (H.y[k] * 100000 / H.y.hours).toFixed(1) : '–';
    pTable(sl, 48, 338, [199, 165, 165, 166], ['Item', head, 'YTD', 'Rate per 100,000 hrs (YTD)'],
      [['Incidents', 'inc'], ['Lost time injuries (LTI)', 'lti'], ['Near misses', 'nm'], ['Non-compliances', 'nc']].map(([l, k]) => [l, fmtN(H.ptd[k]), { text: fmtN(H.y[k]), bold: true }, rate(k)]),
      { accent: '#66CCFF', headH: 44 });
    pText(sl, `Hours worked: ${fmtN(H.y.hours)}. YTD: year to date.`, 48, 544, 690, 18, { size: 12, color: '#5B6472' });
  },
  design(sl, s, ctx, X, f) {
    pCard(sl, PX.RIGHT_X, 118, PX.RIGHT_W, 540, 'Design comments', linesOf(E(s.id).comments));
    pText(sl, 'Design', 48, 118, 400, 22, { size: 16, bold: true, color: '#8A7A1A' });
    if (f.design) {
      const cw = [218, 80, 90, 70, 237], rows = f.design.rows;
      const sum = k => rows.every(r => r[k] == null) ? null : rows.reduce((a, r) => a + (r[k] || 0), 0);
      pTable(sl, 48, 144, cw, ['Item', 'Total', periodHead(f.weeks), 'ITD', 'Progress to date'],
        rows.map(r => [r.label, fmtN(r.total), fmtN(r.ptd), { text: fmtN(r.itd), bold: true }, pPct(pctOf(r.itd, r.total))])
          .concat([[{ text: 'Total', bold: true }, { text: fmtN(sum('total')), bold: true }, { text: fmtN(sum('ptd')), bold: true }, { text: fmtN(sum('itd')), bold: true }, '']]),
        { accent: '#CAB641', rowH: 42 });
      pBarsInColumn(sl, 48, 144, cw, 4, 32, 42, rows.map(r => pctOf(r.itd, r.total)));
      pText(sl, 'Total: required for the project. ITD: to date.', 48, 350, 690, 18, { size: 12, color: '#5B6472' });
    } else pText(sl, f.errors.design || 'No data', 48, 150, 690, 40, { color: '#8E1B12' });
    pText(sl, 'RFIs', 48, 380, 400, 22, { size: 16, bold: true, color: '#8A7A1A' });
    const rfi = E(s.id).rfi || [], v = (i, k) => { const x = (rfi[i] || {})[k]; return x == null || String(x).trim() === '' ? '–' : String(x); };
    pTable(sl, 48, 406, [515, 90, 90], ['Item', periodHead(f.weeks), 'ITD'],
      ['RFIs raised', 'Responses received', 'Open RFIs', 'Overdue for response'].map((l, i) => [l, i < 2 ? v(i, 'a') : '–', { text: v(i, 'b'), bold: true }]),
      { accent: '#CAB641', rowH: 34 });
  },
  quality(sl, s, ctx, X, f) {
    pCard(sl, PX.RIGHT_X, 118, PX.RIGHT_W, 540, 'Quality comments', linesOf(E(s.id).comments));
    pText(sl, 'Quality', 48, 118, 400, 22, { size: 16, bold: true, color: '#B8287F' });
    if (!f.quality) { pText(sl, f.errors.quality || 'No data', 48, 150, 690, 40, { color: '#8E1B12' }); return; }
    const c = E(s.id).cond || {};
    const rows = f.quality.rows.map(r => r.manual ? Object.assign({}, r, { total: toNumOrNull(c.t), ptd: toNumOrNull(c.p), itd: toNumOrNull(c.i) }) : r);
    const cw = [222, 80, 90, 80, 223];
    pTable(sl, 48, 144, cw, ['Item', 'Total', periodHead(f.weeks), 'ITD', 'Progress to date'],
      rows.map(r => [r.label, fmtN(r.total), fmtN(r.ptd), { text: fmtN(r.itd), bold: true }, pPct(pctOf(r.itd, r.total))]), { accent: '#FF5AC4', rowH: 52 });
    pBarsInColumn(sl, 48, 144, cw, 4, 32, 52, rows.map(r => pctOf(r.itd, r.total)));
    pText(sl, `Total: planned. ${periodHead(f.weeks)}: completed in the period. ITD: completed to date.`, 48, 152 + 32 + 4 * 52, 690, 18, { size: 12, color: '#5B6472' });
  },
  commercial(sl, s, ctx, X, f) {
    pCard(sl, PX.RIGHT_X, 118, PX.RIGHT_W, 540, 'Procurement comments', linesOf(E(s.id).comments));
    pText(sl, 'Procurement', 48, 118, 400, 22, { size: 16, bold: true, color: '#B86E00' });
    if (!f.commercial) { pText(sl, f.errors.commercial || 'No data', 48, 150, 690, 40, { color: '#8E1B12' }); return; }
    const cw = [224, 74, 90, 64, 243], rows = f.commercial.rows;
    pTable(sl, 48, 144, cw, ['Item', 'Total', periodHead(f.weeks), 'ITD', 'Progress to date'],
      rows.map(r => [r.label, fmtN(r.total), fmtN(r.ptd), { text: fmtN(r.itd), bold: true }, pPct(pctOf(r.itd, r.total))]), { accent: '#FDAB3D', rowH: 52 });
    pBarsInColumn(sl, 48, 144, cw, 4, 32, 52, rows.map(r => pctOf(r.itd, r.total)));
    pText(sl, 'Total: required for the project. ITD: to date.', 48, 152 + 32 + 3 * 52, 690, 18, { size: 12, color: '#5B6472' });
  },
  site(sl, s, ctx, X, f) {
    const c = f.prog && f.prog.cur;
    if (!c) { pText(sl, f.errors.prog || 'No programme snapshot on or before the status date.', 48, 130, 1184, 30, { color: '#5B6472' }); return; }
    const L = progLook(c), tw = (1184 - 42) / 4;
    [[Math.round(c.planned) + '%', '- - Planned', '#2D2D2D'], [Math.round(c.actual) + '%', '— Actual', L.aC],
     [c.worstDelay.toFixed(1) + ' days', 'worst delay', L.dC], [fmtN(c.tasksBehind), 'tasks behind of ' + fmtN(c.tasksTracked), L.dC]].forEach(([big, sub, col], i) => {
      const x = 48 + i * (tw + 14);
      pRect(sl, x, 118, tw, 86, '#FFFFFF', { line: '#DCE2E7', radius: 8 });
      pText(sl, big, x + 16, 130, i === 1 ? 110 : tw - 32, 36, { size: 30, bold: true, color: col });
      if (i === 1) pBar(sl, x + 130, 145, tw - 150, c.actual, L.aBar, c.planned);
      pText(sl, sub, x + 16, 170, tw - 32, 20, { size: 12.5, color: '#5B6472' });
    });
    const foot = 'Weekly snapshot, status date ' + fDay(parseISO(c.weekEnding));
    if (!c.packages) { pPlaceholder(sl, 48, 218, 1184, 410, 'Packages', 'Package rows appear once the weekly programme snapshot stores them.'); pText(sl, foot, 632, 636, 600, 18, { size: 12, color: '#5B6472', align: 'right' }); return; }
    const rows = siteRows(c), rh = Math.max(30, Math.min(57, Math.floor((330 - (rows.some(r => r.more) ? 30 : 0)) / rows.filter(r => !r.more).length)));
    const cols = { p: 1232 - 310, a: 1232 - 230, s: 1232 - 150 };
    let y = 218;
    pText(sl, 'Package', 48, y + 6, 400, 18, { size: 12.5, color: '#676879' });
    pText(sl, 'Planned', cols.p, y + 6, 80, 18, { size: 12.5, color: '#676879', align: 'center' });
    pText(sl, 'Actual', cols.a, y + 6, 80, 18, { size: 12.5, color: '#676879', align: 'center' });
    pText(sl, 'Status', cols.s, y + 6, 150, 18, { size: 12.5, color: '#676879', align: 'right' });
    y += 30; pRect(sl, 48, y, 1184, 1, '#E6E9EF');
    rows.forEach(r => {
      if (r.more) { pText(sl, r.more, 48, y + 6, 900, 18, { size: 13, color: '#5B6472' }); y += 30; pRect(sl, 48, y, 1184, 1, '#E6E9EF'); return; }
      const bw = cols.p - 48 - 20, mid = y + rh / 2;
      pText(sl, r.n, 48, y + rh / 2 - 19, bw, 18, { size: 14, bold: !!r.total });
      // bar: grey track, planned part in a darker grey, actual on top, tick at planned
      pRect(sl, 48, mid + 4, bw, 8, '#E6E9ED', { radius: 4 });
      if (r.p > 0) pRect(sl, 48, mid + 4, Math.max(8, bw * clamp(r.p) / 100), 8, '#C9D1DA', { radius: 4 });
      if (r.a > 0) pRect(sl, 48, mid + 4, Math.max(8, bw * clamp(r.a) / 100), 8, r.behind ? '#0073EA' : '#00C875', { radius: 4 });
      pRect(sl, 48 + bw * clamp(r.p) / 100 - 1, mid, 2, 16, '#2D2D2D');
      pText(sl, r.p + '%', cols.p, mid - 10, 80, 20, { size: 14, bold: !!r.total, align: 'center', valign: 'middle' });
      pText(sl, r.a + '%', cols.a, mid - 10, 80, 20, { size: 14, bold: true, color: r.behind ? '#0073EA' : '#2D2D2D', align: 'center', valign: 'middle' });
      const cw = Math.min(150, 14 + r.st.t.length * 7);
      pRect(sl, 1232 - cw, mid - 12, cw, 24, r.st.bg, { radius: 4 });
      pText(sl, r.st.t, 1232 - cw, mid - 12, cw, 24, { size: 12, bold: true, color: r.st.fg, align: 'center', valign: 'middle' });
      y += rh; pRect(sl, 48, y, 1184, 1, '#E6E9EF');
    });
    pText(sl, 'Planned (grey, black tick)   ·   Actual, behind (blue)   ·   Actual, on track (green)', 48, y + 10, 700, 18, { size: 12, color: '#5B6472' });
    pText(sl, foot, 832, y + 10, 400, 18, { size: 12, color: '#5B6472', align: 'right' });
  },
  plan(sl, s, ctx, X, f) {
    const e = E(s.id), c = f.prog && f.prog.cur;
    pRect(sl, 48, 118, PX.LEFT_W, 540, '#FFFFFF', { line: '#DCE2E7', radius: 8 });
    if (!c) pText(sl, f.errors.prog || 'No programme snapshot on or before the status date.', 66, 140, 660, 30, { color: '#5B6472' });
    else {
      pText(sl, 'Planned vs actual', 66, 132, 300, 22, { size: 15, bold: true });
      if (ctx.per) pText(sl, 'Status date ' + fDMY(ctx.per.status).replace(/ \d{4}$/, ''), 520, 132, 210, 22, { size: 11.5, bold: true, color: '#0073EA', align: 'right' });
      const h = f.prog.history, labels = h.map(x => { const d = parseISO(x.w); return d.getDate() + '/' + (d.getMonth() + 1); });
      sl.addChart('line', [{ name: 'Planned', labels, values: h.map(x => Math.round(x.p)) }, { name: 'Actual', labels, values: h.map(x => Math.round(x.a)) }], {
        x: IN(58), y: IN(160), w: IN(680), h: IN(440), chartColors: ['2D2D2D', '0073EA'], lineSize: 2, lineDataSymbol: 'circle', lineDataSymbolSize: 6,
        showLegend: true, legendPos: 't', legendFontFace: CONFIG.pptx.font, legendFontSize: 9,
        valAxisMinVal: 0, valAxisMaxVal: 100, valAxisMajorUnit: 25, valAxisLabelFormatCode: '0"%"', valAxisLabelFontSize: 8.5, catAxisLabelFontSize: 8.5,
        valAxisLabelFontFace: CONFIG.pptx.font, catAxisLabelFontFace: CONFIG.pptx.font, valGridLine: { color: 'EEF1F4', size: 1 }, catGridLine: { style: 'none' } });
      const v = Math.round(c.actual) - Math.round(c.planned);
      sl.addText([{ text: 'Planned ' }, { text: Math.round(c.planned) + '%', options: { bold: true } }, { text: '      Actual ' },
        { text: Math.round(c.actual) + '%', options: { bold: true, color: '0073EA' } }, { text: '      Variance ' },
        { text: (v < 0 ? '−' : '') + Math.abs(v) + '%', options: { bold: true, color: v < 0 ? 'D83A52' : '1E7A46' } }],
        { x: IN(66), y: IN(614), w: IN(660), h: IN(24), fontFace: CONFIG.pptx.font, fontSize: PT(14), color: '2D2D2D', margin: 0, valign: 'middle' });
    }
    // Needs attention
    const items = c ? c.topDelays : [], notes = e.notes || {};
    const itemH = it => 62 + (String(notes[attentionLabel(it)] || '').trim() ? 26 : 0);
    const cardH = 44 + (items.length ? items.reduce((a, it) => a + itemH(it) + 8, 0) : 26);
    pRect(sl, PX.RIGHT_X, 118, PX.RIGHT_W, cardH, '#FFFFFF', { line: '#DCE2E7', radius: 8 });
    pText(sl, '⚠  Needs attention', PX.RIGHT_X + 16, 130, 300, 20, { size: 14, bold: true });
    let y = 158;
    if (!items.length) pText(sl, 'No items behind programme at the status date.', PX.RIGHT_X + 16, y, PX.RIGHT_W - 32, 20, { size: 13.5 });
    items.forEach(it => {
      const lab = attentionLabel(it), note = String(notes[lab] || '').trim(), h = itemH(it), x = PX.RIGHT_X + 12, w = PX.RIGHT_W - 24;
      pRect(sl, x, y, w, h, '#FFFFFF', { line: '#E6E9ED', radius: 6 });
      pText(sl, lab, x + 10, y + 8, w - 130, 20, { size: 13.5, bold: true });
      pText(sl, (Number(it.daysLate) || 0).toFixed(1) + ' days late', x + w - 130, y + 8, 120, 20, { size: 13.5, bold: true, color: '#B42318', align: 'right' });
      pBar(sl, x + 10, y + 40, w - 110, it.actual, '#B42318', it.planned, 7);
      pText(sl, `${Math.round(it.actual || 0)}% / ${Math.round(it.planned || 0)}%`, x + w - 92, y + 34, 82, 18, { size: 12.5, color: '#5B6472', align: 'right' });
      if (note) pText(sl, note, x + 10, y + 60, w - 20, 22, { size: 12.5, color: '#3B4452' });
      y += h + 8;
    });
    const cy = 118 + cardH + 18;
    pCard(sl, PX.RIGHT_X, cy, PX.RIGHT_W, 658 - cy, 'Programme comments', linesOf(e.comments));
  },
  lookahead(sl, s, ctx, X) {
    const e = E(s.id), per = ctx.per, n = per ? per.weeks : CONFIG.period.defaultWeeks;
    const done = per ? periodShort(per) : '', planned = per ? 'w/c ' + joinAnd(per.next.map(fDM)) : '';
    const slot = (key, x, y, w, h, title, sub) => {
      const a = ctx.files ? newest(ctx.files.cur[key]) : null, img = a ? X.images[a.id] : null;
      if (img) { pRect(sl, x, y, w, h, '#FFFFFF', { line: '#DCE2E7', radius: 6 }); pImage(sl, img, x + 2, y + 2, w - 4, h - 4, 'contain'); }
      else pPlaceholder(sl, x, y, w, h, title, sub);
    };
    slot('markup', 48, 118, PX.LEFT_W, 376, 'Marked-up drawing', `Areas completed ${done}, and planned ${planned}`);
    const hw = (PX.LEFT_W - 14) / 2;
    slot('keyPlan', 48, 508, hw, 150, 'Key plan', 'Building and level reference');
    slot('lookahead', 48 + hw + 14, 508, hw, 150, 'Look-ahead drawing', 'Areas planned ' + planned);
    const cards = (per ? per.next : []).map((d, i) => ['Planned for w/c ' + fDM(d), LA_COLOURS[i % LA_COLOURS.length], linesOf((e.w || [])[i])])
      .concat([['Constraints', '#D83A52', linesOf(e.con)]]);
    const ch = (540 - 12 * (cards.length - 1)) / cards.length;
    cards.forEach(([title, col, lines], i) => {
      const y = 118 + i * (ch + 12);
      pRect(sl, PX.RIGHT_X, y, PX.RIGHT_W, ch, '#FFFFFF', { line: '#DCE2E7', radius: 8 });
      pRect(sl, PX.RIGHT_X, y, 6, ch, col);
      pText(sl, title, PX.RIGHT_X + 20, y + 10, PX.RIGHT_W - 34, 20, { size: 14, bold: true });
      pBullets(sl, lines, PX.RIGHT_X + 20, y + 34, PX.RIGHT_W - 34, ch - 40, 13);
    });
  },
  resources(sl, s, ctx) {
    const e = E(s.id), per = ctx.per, n = per ? per.weeks : CONFIG.period.defaultWeeks, w = n > 3 ? 62 : 84;
    const heads = (per ? per.next : []).map(d => 'w/c ' + fDM(d));
    const named = list => list.filter(r => String(r.t || '').trim());
    const res = named(e.res || RES_DEFAULT.map(t => ({ t, v: [] }))), plant = named(e.plant || PLANT_DEFAULT.map(t => ({ t, v: [] })));
    const L = fitRows(res.length + plant.length, 2 * 30 + 12 + 6);
    const rowsOf = list => list.map(r => [r.t].concat(Array.from({ length: n }, (_, j) => { const v = (r.v || [])[j]; return v == null || String(v).trim() === '' ? '–' : String(v); })));
    const cw = [400 - 6 - n * w].concat(Array(n).fill(w));
    let y = 118;
    y += pTable(sl, 48, y, cw, ['Resources'].concat(heads), rowsOf(res), { accent: '#0B6A82', headH: 30, rowH: L.h, size: L.font, headSize: 12 }) + 12;
    pTable(sl, 48, y, cw, ['Plant'].concat(heads), rowsOf(plant), { accent: '#0B6A82', headH: 30, rowH: L.h, size: L.font, headSize: 12 });
    // deliveries
    const groups = (e.deliv || []).filter(g => (g.rows || []).length);
    const R = fitRows(groups.reduce((a, g) => a + g.rows.length, 0), 26 + groups.length * 34 + groups.length * 30);
    pText(sl, `Deliveries for the ${nextWeeks(n).toLowerCase()}`, 488, 118, 744, 22, { size: 15, bold: true });
    let dy = 148;
    groups.forEach(g => {
      pText(sl, g.name, 488, dy, 744, 20, { size: 14, bold: true, color: '#0B6A82' });
      dy += 24;
      dy += pTable(sl, 488, dy, [365, 261, 112], ['Description', 'Holden ref.', 'Date'], g.rows.map(r => [r.d || '', r.r || '', r.dt || '']),
        { accent: '#0B6A82', headH: 30, rowH: R.h, size: R.font, headSize: 12 }) + 10;
    });
  },
  claims(sl, s, ctx) {
    const e = E(s.id), n = ctx.per ? ctx.per.weeks : CONFIG.period.defaultWeeks;
    const cur = CURRENCIES.includes(e.cur) ? e.cur : CURRENCIES[0];
    const money = x => (x < 0 ? '−' : '') + cur + Math.abs(Math.round(x)).toLocaleString('en-IE');
    const vo = ['Notifications', 'Unagreed', 'Agreed'].map((l, i) => ({ l, r: (e.vo || [])[i] || {} }));
    const show = v => toNumOrNull(v) == null ? '–' : fmtN(toNumOrNull(v));
    const sum = k => vo.reduce((a, x) => a + (toNumOrNull(x.r[k]) || 0), 0), any = k => vo.some(x => toNumOrNull(x.r[k]) != null);
    pText(sl, 'Variations summary', 48, 118, 400, 22, { size: 16, bold: true, color: '#B86E00' });
    pTable(sl, 48, 144, [375, 110, 80, 130], [`${ctx.code} variations`, periodHead(n), 'Total', { text: 'Value', align: 'right' }],
      vo.map(x => [x.l, show(x.r.a), show(x.r.b), { text: toNumOrNull(x.r.v) == null ? '–' : money(toNumOrNull(x.r.v)), align: 'right' }])
        .concat([[{ text: 'Total', bold: true }, { text: any('a') ? fmtN(sum('a')) : '–', bold: true }, { text: any('b') ? fmtN(sum('b')) : '–', bold: true },
          { text: any('v') ? money(sum('v')) : '–', bold: true, align: 'right' }]]), { accent: '#FDAB3D', rowH: 46 });
    pCard(sl, 48, 378, PX.LEFT_W, 280, 'Variation comments', linesOf(e.voComments));
    pCard(sl, PX.RIGHT_X, 118, PX.RIGHT_W, 540, 'Progress claims', linesOf(e.claims));
  },
  photos(sl, s, ctx, X) {
    const visible = ctx.layoutSlides.filter(x => x.type === 'photos' && !ctx.layoutHidden[x.id]);
    const k = visible.findIndex(x => x.id === s.id), removed = E('photoMeta').removed || [], caps = E('photoMeta').caps || {};
    const all = ctx.files ? (ctx.files.cur.photos || []).filter(a => !removed.includes(a.id)) : [];
    const mine = k < 0 ? [] : all.slice(k * PHOTOS_PER_SLIDE, (k + 1) * PHOTOS_PER_SLIDE);
    const w = (1184 - 30) / 2;
    for (let i = 0; i < PHOTOS_PER_SLIDE; i++) {
      const x = 48 + i * (w + 30), a = mine[i];
      pRect(sl, x, 118, w, 488, '#F2F4F6', { line: '#DCE2E7', radius: 8 });
      if (a && X.images[a.id]) pImage(sl, X.images[a.id], x + 1, 119, w - 2, 486, 'cover');
      else pText(sl, 'Site photo', x, 350, w, 22, { size: 14, color: '#3B4A56', align: 'center' });
      if (a && caps[a.id]) pText(sl, caps[a.id], x, 616, w, 40, { size: 14.5, align: 'center' });
    }
  }
};

// Every image the deck uses, as data with its size: cover, drawings, photos
async function collectImages(ctx) {
  const F = ctx.files; if (!F) return { images: {}, failed: [] };
  const list = [F.cover, newest(F.cur.markup), newest(F.cur.keyPlan), newest(F.cur.lookahead)].concat(F.cur.photos || []).filter(Boolean);
  const images = {}, failed = [];
  await Promise.all(list.map(async a => {
    try {
      const data = await copyImage({ src: a.url, dataset: { asset: a.id } });
      const size = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = no; im.src = data; });
      images[a.id] = Object.assign({ data }, size);
    } catch (e) { console.warn(LOG, 'Image could not be added to the PowerPoint', a.name, e); failed.push(a.name); }
  }));
  return { images, failed };
}
async function exportPptx() {
  const r = curReport(), p = curProject();
  if (!r || !p || state.busy) return;
  if (!state.figs && !state.figsError) { msg('The figures are still loading. Try again in a moment.'); return; }
  const btn = $('pptBtn'); btn.disabled = true; msg('Preparing PowerPoint…');
  try {
    if (!state.files) await reloadFiles(r);
    const ctx = exportContext(), f = state.figs || { errors: { all: state.figsError }, weeks: ctx.per ? ctx.per.weeks : 2 };
    await loadScript(CONFIG.pptx.lib);
    const X = await collectImages(ctx);
    const pres = new window.PptxGenJS();
    pres.layout = 'LAYOUT_WIDE';
    pres.author = 'Holden'; pres.company = 'Holden';
    pres.title = `${p.code} ${cadenceName(ctx.per ? ctx.per.weeks : 2)} Progress Report - Report ${r.no}`;
    ctx.slides.forEach((s, i) => {
      msg(`Preparing PowerPoint… slide ${i + 1} of ${ctx.slides.length}`);
      const sl = pres.addSlide();
      sl.background = { color: 'FFFFFF' };
      if (demoOn()) sl.addText('DEMO DATA', { x: IN(1092), y: IN(14), w: IN(140), h: IN(24), fontFace: CONFIG.pptx.font, fontSize: 10, bold: true,
        color: 'FFFFFF', fill: { color: 'D98A1C' }, align: 'center', valign: 'middle', charSpacing: 1 });
      const build = PPT[s.type];
      if (s.type !== 'cover') pHeader(sl, s, ctx);
      if (build) build(sl, s, ctx, X, f);
      if (s.type !== 'cover') pFooter(sl, ctx);
    });
    await pres.writeFile({ fileName: pres.title + (r.revision ? ' rev ' + r.revision : '') + (demoOn() ? ' - DEMO DATA' : '') + '.pptx' });
    msg(`PowerPoint downloaded (${ctx.slides.length} slides).` + (X.failed.length ? ` These images could not be added: ${X.failed.join(', ')}.` : ''));
  } catch (e) { msg('PowerPoint export failed: ' + (e.message || e)); console.error(LOG, e); }
  btn.disabled = false;
}
