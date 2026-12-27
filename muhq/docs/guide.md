# MuHQ setup and feature guide

A planner for people balancing school, work and personal projects. The interface uses IBM Plex Sans, a navy navigation rail, compact dashboard metrics and a flat planning workspace. The idea is to answer two questions: what needs to get done, and what can I realistically fit into my time?

## Start — personal Mac edition

**No account or password required.** Generate `OPEN_MuHQ.html` with `npm run preview` (Node.js 22.13+) and open it in Safari or Chrome for the personal offline planner. It keeps the previous browser-draft storage key; export backups in Settings.

For reliable KSU Brightspace subscription refresh, use the personal Mac launcher. Install Node.js 22.13+ (no npm packages needed), then double-click `START_SERVER.command` or run:

```sh
npm start
```

The server opens a personal workspace on local loopback (127.0.0.1), with SQLite persistence in `data/personal/`. No login, signup, or external account is required. Keep the terminal open. The standalone HTML draft and the server's database are separate: export JSON from the HTML version and restore it in the server version once to move your planner.

### D2L connection

In Brightspace: Calendar → Settings → enable Calendar Feeds → Subscribe → All Calendars and Tasks → copy the private subscription URL. In MuHQ Settings, paste the link under D2L, then save. The KSU personal server accepts the exact trusted `kennesaw.view.usg.edu` calendar-feed endpoint over HTTPS; advanced deployments can configure trusted school hosts via `D2L_FEED_HOSTS`. It will not follow redirects, forward browser cookies, request arbitrary URLs, or store/log the private feed on the server. Never share the tokenized link. The link is stored in your browser; refresh runs at launch and every 15 minutes while open. In standalone HTML or for When2Work, direct feeds depend on browser CORS support; import a downloaded ICS when unavailable.

Calendar subscriptions show events and deadlines only. They do not expose grades, submission state, course credits, or study activity. MuHQ estimates coursework effort; manually confirm completed assignments. Imported items update by source and UID, preserving local completion, effort and readiness. Time-zone-aware local and UTC times are supported; recurring rule expansion, disappeared feed entries and full Brightspace API integration are not implemented. See [Brightspace Calendar documentation](https://community.d2l.com/brightspace/kb/articles/33719-manage-course-events-with-the-calendar-tool).

### Adaptive study and accountability

- Set a **maximum**, not a mandatory daily target, and a preferred study start. The next-seven-day planner uses deadline order, configurable effort, booked calendar time, confirmed study time and already reserved sessions. It schedules up to 60-minute blocks with breaks and reports shortfalls instead of pretending all work fits.
- The task-level Focus button supports scheduled and unscheduled tasks, a pause/resume timer, and a finish-and-log button. Confirm the planned duration with one click or record actual minutes to adjust the estimate. The timer measures elapsed time, not attention; pause it when you take a break. Unconfirmed past study blocks earn no credit and are replanned.
- Readiness check-ins let you choose Need practice (150% of baseline effort), On track (100%), or Feel ready (65%, rounded to five minutes). These are adjustable planning heuristics, not academic outcomes. A general study session adds to weekly hours; link a study block to a specific school deadline to reduce its outstanding prep target.
- Schedule Study, Gym and Music blocks from Overview, Calendar or the universal task editor. Gym is a workspace. Commitments can be moved or canceled freely until two hours before start. After that, changes retain the previous commitment in history. A late change is recorded as missed unless already confirmed. Check in from Overview with Did it or Missed; past unconfirmed blocks are separate from explicit misses. Monthly/yearly adherence is fully kept commitments divided by ended commitments; partially completed study below 80% of planned minutes is labeled partial. No scheduled session means no penalty. Routine checklist items are separate from timed commitments.

## What it does

- A customizable non-negotiables checklist to complete by the end of the day, with daily, weekday or weekend schedules. View past dates, track daily progress, and change the starter activities to fit your life. Completion is stored by date and is saved with the planner account or guest backup.
- Quick capture parses supported English date phrases (today, tomorrow, next week, weekday, this weekday, next weekday or YYYY-MM-DD), times such as 4pm, and a #workspace tag. A live interpretation preview appears before adding. “Next week” means seven calendar days from today. A bare weekday means the nearest upcoming occurrence; “this Friday” refers to the current Monday–Sunday week and “next Friday” to the following week. For example, `Pay rent next Friday #bills`.
- Completed task and routine dates power monthly and yearly reporting, activity comparisons, workspace breakdowns and optional per-period goals. Existing undated completions are not assigned invented dates; undoing a task removes the completion date. Routine history retains up to 3,650 days, and deleting a routine item removes its stored checkoffs.
- Quick actions include postponing due/unscheduled tasks until tomorrow, a five-second undo for delete, quick completion/reopen and postpone (Cmd/Ctrl+Z outside editors), a daily remaining-task count in the browser tab, and a visible background-save status. The full task editor saves on submission to avoid storing incomplete drafts.
- Manual task creation for tasks that don't have dates yet, custom workspaces, deadlines, priority, duration, notes and subtasks.
- Weekly workload: union of booked time intervals, academic deadlines, estimated work due and suggested study time.
- Focus: choose a task, start a timer, pause/resume and finish; linked study sessions recalculate prep recommendations.
- Monthly calendar and two-hour default duration; daily and weekly recurring tasks advance when completed.
- Study recommendations adapt to confirmed study minutes, readiness, missed blocks and availability.
- ICS import and subscription refresh with the KSU personal-server feed reader and direct browser feeds as described above.
- Account-specific storage in SQLite, salted scrypt passwords, hashed session tokens and revision checks to avoid silent overwrites. Signed-in pages refresh when focused and every 30 seconds if no changes are pending. A conflicting edit requires backup and reload rather than automatic merging.

## Use on another device or share with someone

Account mode is optional and unchanged: use `npm run start:account` for a shared server; personal mode is deliberately local-only. For the same planner on a phone and computer, both must connect to **the same hosted HTTPS address** and sign in with the same account. GitHub source hosting alone does not run a Node server.

Deploy on a Node-compatible host with a persistent disk/volume. Set `HOST=0.0.0.0`, `PORT` to the host's assigned port, `DATA_DIR` to the persistent mounted directory, and `COOKIE_SECURE=1` for HTTPS. Run `node server.mjs` as the start command. The host must serve TLS and forward the original Host header. Add the resulting HTTPS address to the iPhone home screen from Safari if desired.

A Dockerfile and Compose configuration are included as another option. With Docker installed, run `docker compose up --build -d` on the host, which binds the service to loopback and preserves the database in a named volume. For external access, configure a reverse proxy with a domain and valid TLS certificate, forwarding to port 3000. Set `COOKIE_SECURE=1` before exposing the HTTPS site. Never expose the plain HTTP endpoint directly. Back up the persistent volume. Docker deployment was not exercised in this environment.

This is a portfolio app, not a fully hardened public SaaS. Before unrestricted public signup, add email verification, recovery, production abuse controls, monitoring and a privacy policy. Use a trusted private deployment initially. Do not publish database files, private ICS URLs, or personal backups. The included host configuration does not create a cloud account or deploy the app automatically.

## Code and tests

- `server.mjs` — HTTP server, auth, account storage and revision conflict handling
- `public/planner.js` — recurring tasks, calendar import and study logic
- `public/focus.js` — time-budget selection and weekly workload calculations
- `public/study.js` — study workload and adaptive deadline-aware scheduler
- `public/commitments.js` — commitment cutoff, historical snapshots and adherence metrics
- `calendar-feed.mjs` — restricted personal-server Brightspace feed reader
- `public/routine.js` — reusable routine templates and date-specific completion logic
- `public/progress.js` — date-tracked completions, per-period goals and summaries
- `public/quick-add.js` — limited natural-language parser and quick-action date helpers
- `public/fonts/` — IBM Plex Sans under the included SIL Open Font License
- `public/app.js` — frontend and account synchronization
- `scripts/build-preview.mjs` — regenerate the guest preview (`npm run preview`)
- `npm test` — deterministic logic and HTTP integration tests
- `npm run build` — syntax checks

The account system preserves the prior SQLite schema and JSON backup structure. The 44 automated logic and HTTP tests passed, including the local no-login mode, D2L feed validation and classification, adaptive scheduling and commitment consistency. A live browser walkthrough and actual external hosting are not verified.

The project is under active development.

## Quick capture and holidays

The default Auto-detect workspace option recognizes words such as gym, study, music, record, and internship; a manually selected workspace or explicit #tag overrides it. The task form also suggests a workspace on new titles. Today and overdue tasks precede the study and progress summaries, with other work separately displayed. Scheduled school, gym and music blocks feed commitment history without a separate tracking field. The calendar includes U.S. federal holidays and their observed dates, plus common observances; the dates are not KSU-specific closures. For the federal calendar see https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/. Brightspace OAuth app registration is an administrative step; see https://community.d2l.com/brightspace/kb/articles/23725-register-an-application. The calendar feed remains the no-password connection.
