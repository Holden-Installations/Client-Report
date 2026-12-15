/* Client Report — config.js
 * Board IDs, column IDs and settings: the only place they live.
 */
/* =========================================================
   CONFIG: the only place board IDs, column IDs and settings live.
   The report never depends on the board it is hosted on.
   ========================================================= */
const CONFIG = {
  boards: {
    portfolio: 5100469221,     // Portfolio | Projects
    reports: 5107777871,       // Client Report: one item per project per report
    reportParts: 5107778630,   // Subitems of Client Report: saved content, split into parts
    snapshots: 5107802036,         // Client Report Snapshots: weekly copy of each project's POAP table (n8n, Sundays)
    sitePerformance: 5106971717,   // Site Performance: H&S, one row per project per month
    progressHistory: 5106398376    // Programme Progress history: one row per project board per week
  },
  portfolio: {
    client: 'board_relation_mm5a20pg',     // Client (connected board)
    projectBoardId: 'text_mm7ghd9',        // Project Board ID
    pm: 'multiple_person_mm5ab64y',        // Project Manager: default "Prepared by" on a new report
    programmeTimeline: 'timerange_mm91j0ar',   // MS Project start and finish, written by n8n
    hsTargets: { gcc: 'numeric_mm7haytr', tbt: 'numeric_mm7h73j8', aud: 'numeric_mm7hgn88' }
  },
  // The POAP table on each project board is the single source of truth for Design, Commercial, Quality and H&S.
  // The weekly snapshot copies it every Sunday; the app reads the snapshot for the report's status week,
  // and reads POAP live only when that week has no snapshot yet.
  poap: { total: 'numeric_mm83y3cg', planned: 'numeric_mm7rwtjg', actual: 'numeric_mm7rx2gw' },
  snapshot: { projectId: 'project_id', weekEnding: 'week_ending', metric: 'metric', total: 'total', planned: 'planned_to_date', toDate: 'to_date' },
  // Each figure: [snapshot metric, POAP group, POAP row, slide section, key, label on the slide]
  metrics: [
    ['Drawings', 'Design', 'Drawings', 'design', 'drawings', 'Drawings'],
    ['Techsubs', 'Design', 'Techsubs', 'design', 'techsubs', 'Techsubs'],
    ['Design Call-offs', 'Design', 'Call-Offs', 'design', 'call-offs', 'Call-offs'],
    ['RFQ', 'Commercial', 'RFQ', 'commercial', 'rfq', 'RFQs'],
    ['Suppliers Selected', 'Commercial', 'Suppliers Selected', 'commercial', 'suppliers selected', 'Suppliers selected'],
    ['Commercial Call-offs', 'Commercial', 'Call-Offs', 'commercial', 'call-offs', 'Call-offs'],
    ['Benchmarks', 'Quality', 'Benchmarks', 'quality', 'benchmark', 'Benchmarks (FOAKs)'],
    ['Checksheets', 'Quality', 'Checksheets', 'quality', 'checksheet', 'Checksheets'],
    ['Handover', 'Quality', 'Handover', 'quality', 'handover', 'Handover'],
    ['GCC', 'H&S', 'GCC', 'hs', 'gcc'], ['TBT', 'H&S', 'TBT', 'hs', 'tbt'], ['Audits', 'H&S', 'Audits', 'hs', 'aud'],
    // not in POAP: the snapshot copies these from Site Performance (all months)
    ['Incidents', null, null, 'hs', 'inc'], ['LTI', null, null, 'hs', 'lti'], ['Near Misses', null, null, 'hs', 'nm'],
    ['Non-compliances', null, null, 'hs', 'nc'], ['Hours Worked', null, null, 'hs', 'hours']
  ],
  sitePerformance: {
    project: 'board_relation_mm8m8fh7', projectName: 'dropdown_mm8mmeh0', month: 'date_mm8mgh19',
    hours: 'numeric_mm8mfp3', gcc: 'numeric_mm8m5r81', tbt: 'numeric_mm8mtstn', aud: 'numeric_mm8mtt3t',
    inc: 'numeric_mm8mdc1g', lti: 'numeric_mm8md4dc', nm: 'numeric_mm8m42dn', nc: 'numeric_mm8ms02h'
  },
  progressHistory: {
    projectBoardId: 'text_mm8a8vpx', weekEnding: 'date_mm8av3kd',
    planned: 'numeric_mm8aya41', actual: 'numeric_mm8av2aw', worstDelay: 'numeric_mm8a4dkt',
    tasksBehind: 'numeric_mm8as8my', tasksTracked: 'numeric_mm8av68a',
    topDelays: 'long_text_mm911tf3',   // JSON list of the week's tasks furthest behind
    packages: 'text_mm95fdca',         // JSON list of each package's planned %, actual %, days late and status (Site installation)
    plannedAheadTitle: 'Planned ahead', // optional Text column (found by title): planned % at the next Fridays, for the chart
    chartWeeks: 10,                    // weeks shown on the planned vs actual chart, up to the status date
    attentionCount: 3                  // tasks shown in "Needs attention"
  },
  // Quality boards: each item has a Project link, a Due Date and a Status
  quality: {
    benchmark:  { board: 5106892134, project: 'board_relation_mm8k8g4m', due: 'date_mm8mt3z1', status: 'color_mm8ky1sa', label: 'Benchmarks (FOAKs)' },
    checksheet: { board: 5106894810, project: 'board_relation_mm8krc9t', due: 'date_mm8kr3tz', status: 'color_mm8k28jr', label: 'Checksheets' },
    handover:   { board: 5106941328, project: 'board_relation_mm8tc9g7', due: 'date4',         status: 'status',         label: 'Handover' },
    doneLabels: ['complete', 'completed', 'done', 'approved', 'signed off']   // same as the leadership report
  },
  report: {
    project: 'board_relation_mm92saqz', projectId: 'text_mm92cwcr',
    no: 'numeric_mm92xg31', revision: 'numeric_mm92dt36',
    week1: 'date_mm92e3cq', statusDate: 'date_mm92sb7c', presentedOn: 'date_mm92zwxr',
    preparedBy: 'multiple_person_mm92h5az', status: 'color_mm928f4v',
    issuedOn: 'date_mm9247az', issuedBy: 'multiple_person_mm92z03a',
    files: {   // used from Phase 3
      cover: 'file_mm92bnzs', markup: 'file_mm92f91k', keyPlan: 'file_mm92yz4p',
      lookahead: 'file_mm92gm2j', photos: 'file_mm92embf', issuedPdf: 'file_mm9294y7'
    }
  },
  parts: { section: 'text_mm92y44k', kind: 'dropdown_mm92acnb', part: 'numeric_mm92z333', content: 'long_text_mm92mzrj' },
  statusLabels: { draft: 'Draft', review: 'In Review', issued: 'Issued', superseded: 'Superseded' },
  kinds: { edits: 'Edits', issued: 'Issued data' },
  // Long text holds up to 2,000 characters; parts are kept a little under that.
  chunkChars: 1800,
  // Period: counted from Week 1 Commencing (a Monday), N weeks long. Status date = Friday of the last week; footer date = its Sunday.
  period: { defaultWeeks: 2, maxWeeks: 4, weeksColumnTitle: 'Period (weeks)' },   // the Period (weeks) column is found by its title
  excludeNameContains: [],     // e.g. ['test'] to hide test projects before go-live
  siteMaxPackages: 5,          // packages shown on Site installation; the rest go in a "+ N more packages" line
  // PDF export: same libraries as the leadership report. Pages are 16:9, like the slides (13.33 × 7.5 in).
  pdf: { libs: {
    html2canvas: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js' }, scale: 2, quality: 0.92 },
  // Demo data: the "Demo data" switch in the top bar runs the whole app on invented projects, reports and figures
  // (js/demo.js). Nothing is read from or written to monday while it is on, and demo changes are not kept.
  demo: { allowToggle: true },   // set to false to remove the switch
  // PowerPoint export: PptxGenJS (includes JSZip), from jsDelivr like the monday SDK
  pptx: { lib: 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js', font: 'Lato' }
};
