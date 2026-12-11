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
| `js/slides.js` | Slide rendering: cover, contents, data slides and typed-in slides |
| `js/app.js` | State and page rendering, opening reports, edit mode, Save draft, look-ahead fill, image uploads |
| `js/export.js` | Download PDF and Download PowerPoint |
| `js/reports.js` | Issue report, revisions, changing the period, new report, remembered choices, refresh |
| `js/start.js` | Events, console helpers and start-up (loaded last) |

The load order in `index.html` matters. All files share one scope, so a new top-level name must not reuse one
from another file.

PDF and PowerPoint export use html2canvas and jsPDF (cdnjs) and PptxGenJS (jsDelivr).

## monday.com API version

All monday.com calls use API version **2026-07**, the same as the n8n workflows (handover document, Section 9.1).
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
