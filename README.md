# Client Reporting

A monday board view on the Client Report board. Project managers create, edit and issue client reports: slides
built from the data (summary, H&S, design, quality, site, programme, procurement) plus added slides (progress
photos, look-ahead, resources, progress claims). Reports can be duplicated or revised, and downloaded as PDF or
PowerPoint.

| | |
|---|---|
| App ID | 12691797 |
| Hosted on | Client Report (Client Report view) |
| Used by | Project managers |

## Files

| File | What it holds |
|---|---|
| `index.html` | Page layout; loads the scripts below in order |
| `css/styles.css` | All styles |
| `js/monitoring.js` | Error monitoring: sends errors to the central Error Ingest workflow (loaded first) |
| `js/config.js` | Board IDs, column IDs and settings: the only place they live |
| `js/brand-images.js` | Holden monogram and wordmark, embedded as images |
| `js/data.js` | Slide definitions, monday data layer and API version, dates, projects and reports, report figures, images, saved content |
| `js/demo.js` | Demo data: invented projects, reports, figures and pictures, held in the page; switched on from the top bar |
| `js/slides.js` | Slide rendering: cover, contents, data slides and typed-in slides |
| `js/app.js` | State and page rendering, opening reports, edit mode, Save draft, look-ahead fill, image uploads |
| `js/export.js` | Download PDF and Download PowerPoint |
| `js/reports.js` | Issue report, revisions, changing the period, new report, remembered choices, refresh |
| `js/start.js` | Events, console helpers and start-up (loaded last) |

The load order in `index.html` matters. All files share one scope, so a new top-level name must not reuse one
from another file.

PDF and PowerPoint export use html2canvas and jsPDF (cdnjs) and PptxGenJS (jsDelivr).

## Demo data

The **Demo data** switch in the top bar runs the whole app on invented projects (the same ones as the leadership
report's demo), with issued, superseded and draft reports, figures for every slide, and placeholder pictures.
It is for trying the app out and showing it to people without touching real data.

- Nothing is read from or written to monday while it is on. The data lives in a small database held in the page
  (`js/demo.js`). Save draft, Issue report, Create revision, New report, changing the period, Fill from programme and
  uploading or removing pictures all work, against that database. As a safety net, `gql()` refuses to run in demo mode.
- Upload opens the computer's file picker; the chosen picture is shown in the page and in exports, never uploaded.
- Demo changes are not kept: the demo starts again from the same data whenever the page reloads. Switching demo on or
  off reloads the page.
- Slides carry a "Demo data" badge and footer note; PDF and PowerPoint file names end in "- DEMO DATA".
- The choice is remembered in the user's browser, and demo mode remembers its own project, report and page.
- To remove the switch, set `CONFIG.demo.allowToggle = false` in `js/config.js`.

## monday.com API version

All monday.com calls use API version **2026-07**.
It is set in `js/data.js` (`const API_VERSION = '2026-07';`), and every call goes through `gql()` in that file.
The monday SDK is loaded from jsDelivr, pinned to `monday-sdk-js@0.5.5`.

To move to a newer API version, change that line, test on a test board, and release.

## Deploying

Pushing to `main` deploys through `.github/workflows/deploy.yml`, which calls Holden's shared monday deploy
workflow (`Holden-Installations/shared-workflows`, `monday-deploy.yml`). Pull requests to `main` run it too, and
it can be started by hand from the Actions tab. It needs the `MONDAY_API_TOKEN` repository secret.

Release steps (handover document, Section 8.7.5):
1. Make the change on a branch and open a pull request.
2. Test it against a test board.
3. Merge; the pipeline deploys it to monday code as a new app version.
4. Tag the release and record it in the app version register (handover document, Section 9.3).
