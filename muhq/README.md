# MuHQ

A personal planner for balancing college, work, music, and the gym. MuHQ puts my main planning needs in one workspace: school deadlines, daily non-negotiables, focus sessions, and progress over time.

**Status:** Ongoing personal project. Development continues as my planning needs evolve.

## Run locally

With Node.js 22.13 or newer installed, run `npm run preview` to generate `OPEN_MuHQ.html`, then open it in a browser. No sign-in is needed; this version saves in that browser. Export a JSON backup in Settings to move your data to another device.

For automatic KSU Brightspace calendar refresh, install Node.js 22.13 or newer and run:

```bash
npm start
```

The personal server listens on 127.0.0.1 and stores data in SQLite. Alternatively, double-click `START_SERVER.command`. Use the calendar subscription URL from D2L in Settings; keep it private. The feed contains events and deadlines, not grades or submission status. Direct Brightspace OAuth requires an app registered with KSU administration; do not enter a D2L password into MuHQ.

## Features

- Today and overdue tasks come first; tasks use priority and duration, with a holiday-aware calendar and daily non-negotiables.
- Quick add: `Gym tomorrow at 6pm` → Gym; `Study next week` → School; `Record vocals #Music` → Music. Explicit workspace selections and tags override automatic guesses. Next week means seven days from today.
- Study recommendations based on deadlines, availability, readiness, and completed study time.
- Task-level focus timer and completed-session logging; scheduled study, gym, and music are tracked automatically.
- Monthly and yearly consistency reports for scheduled study, gym, and music sessions. Rescheduling less than two hours before a commitment retains its original record.
- ICS imports, backup/restore, undo, and a remaining-task count in the tab title.

## Code

| File | Purpose |
| --- | --- |
| `server.mjs` | HTTP API, SQLite, personal mode and optional accounts |
| `public/app.js` | Browser interface and persistence |
| `public/study.js` | Study estimates and scheduling |
| `public/commitments.js` | Accountability and progress calculations |
| `public/quick-add.js` | Date and tag parsing |
| `calendar-feed.mjs` | Restricted Brightspace feed reader |

```bash
npm run build  # syntax checks
npm test       # automated tests
npm run preview  # rebuild standalone HTML
```

All 44 automated tests passed. Live browser interaction and external hosting are not verified. For setup, calendar behavior, data storage, and optional hosting details, see the [feature guide](docs/guide.md).

## Development

The current release is intended for personal use rather than production SaaS. Study recommendations are estimates, not grades or guarantees. Remote device sync requires a shared hosted HTTPS server.
