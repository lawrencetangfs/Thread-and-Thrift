# Thread & Thrift Ledger

A lightweight tracking dashboard for **Thread & Thrift**, a textile upcycling programme at Desa Mentari Block 6 — part of a Sunway University community service assignment under Theme 6 (Waste-to-Community Value).

Residents drop off old fabric, a volunteer sewing group turns it into tote bags, rags, cushion covers and other items, and a "data steward" logs everything here — fabric collected, items made, where they went, and who's involved — so the programme's impact can be tracked even for residents without smartphones.

## Features

- **Dashboard** — key stats at a glance: fabric diverted (kg), items made, blocks participating, sessions run, estimated CO₂ saved, and a Sustainability Index scored against the programme's monthly targets (first session month 20 kg / 24 items / 12 participants and 12 volunteers, later 15 kg / 18 / 8 and 8), plus fabric reuse rate, latest attendance and average satisfaction
- **Charts** — fabric collected by month (last 12 months, empty months shown), items made by type, where items went, and sales by week (last 8 weeks). All are inline SVG or HTML bars sized to their panel, with no external chart library
- **Recent activity** — the latest drop-offs and items, with a "show all" toggle and a two-click remove for fixing mistaken entries
- **Log a Drop-off** — data stewards record date, block, donor (optional), and one or more fabric types with weight per drop-off, with a running kg total and suggestions for previously used blocks and names; the latest 15 drop-offs and this month's total sit beside the form
- **Log a Finished Item** — record item type, quantity, destination (returned to donor / family in need / local shop / sold / still with us), sale amount if sold, and who made it; the latest 15 items, this month's count against target and the stock on hand sit beside the form
- **Log a Session** — date, resident participants, volunteers and kg of fabric used
- **Feedback** — anonymous 1–5 satisfaction ratings asked before and after a session, with average and standard deviation
- **Hand over stock** — move items marked "still with us" to where they went, in full or in part
- **Donors & Participants** — automatically built directory of everyone who's dropped off fabric, searchable by name or block, with total kg and visit count
- **Stakeholders** — a simple directory for community leaders, building management, shop partners, and volunteer coordinators
- **CSV export** — download drop-offs, finished items, sales, sessions, or feedback as CSV files (Excel-friendly; copies to the clipboard where downloads aren't available)
- **Demo mode** — switches every tab onto a temporary copy filled with five months of sample records (donors, sessions, feedback, stakeholders, stock and sales), then logs simulated activity every few seconds. Every form works during the demo; nothing is saved, and the real records come back when it stops
- **Works offline** — when the live database isn't available (the page opened from a file, or hosted outside Claude), entries are saved in the browser on that device instead
- **English / Bahasa Melayu** — a switch in the header changes every label, message, chart and date on the page between English and Malay, and the browser remembers the choice. Records are always saved with the same English values whichever language is showing, so data logged in either language adds up together and CSV exports stay consistent. Demo mode started in Malay uses Malay sample comments and notes
- **Live status** — a small indicator shows whether the page is live, view-only, offline, in a demo, or still loading
- **Accessible and responsive** — keyboard-navigable tabs (arrow keys, Home/End), bookmarkable sections (`#log-donation`, `#donors`, …), tap/keyboard-friendly info tooltips, light and dark themes, and layouts tested from phone to desktop

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure and markup for all seven tabs |
| `style.css` | Styling — a "stitched ledger" visual concept (dashed stitch borders on stat tiles, craft-paper tones, light/dark theme support) |
| `animations.css`, `animations.js` | Playful motion layered on top: a needle sews the header hem, stat tiles stitch their borders on, numbers count up, charts grow, a pill slides between tabs, and saved forms burst with sewing buttons. Switched off for anyone who prefers reduced motion |
| `i18n.js` | The English / Bahasa Melayu switch: the Malay text for every label and message (keyed by the English), month names, and the code that relabels the page when the language changes |
| `db.js` | A small in-browser database with the same calls as the live one (`collection`, `doc`, `set`, `delete`, `orderBy`, `limit`, `onSnapshot`): browser storage for offline use, or memory for demos |
| `demo-data.js` | Sample records for demo mode, generated to end on today's date, and the simulator that adds new activity |
| `app.js` | All application logic: tab switching, form handling, SVG chart rendering, CSV export, demo mode, and switching between the live, offline and demo databases |

## How it works

This project is built as a **Claude Artifact** with a built-in live database (accessed via `window.claude.use("db")` in `app.js`), so drop-off, item, and stakeholder records are shared and persisted automatically — not just a static mockup. If the live database isn't available, the page falls back to `db.js` and saves in the browser's own storage, so it still works when opened from the files or hosted elsewhere; if that storage is blocked too, entries last until the page closes, and the status indicator says so. Saves retry once on a transient error, and view-only visitors get a clear message instead of a failed write.

Data flows one way: residents' real activity is entered through the forms, stored in five collections (`donations`, `items`, `stakeholders`, `sessions`, `feedback`), and the dashboard, charts, and directories all derive their numbers from those collections in real time via `onSnapshot` listeners.

## Known limitations

- There's no Google Sheets/Drive live-sync — that would require connecting a Google Sheets/Drive connector to this account first. CSV export is the current way to get data out.
- Offline entries stay on the one browser and device that logged them; they aren't shared or merged into the live database. Export them as CSV to move them.
- Names, notes and comments that people type are shown exactly as entered; only the page's own text is translated. CSV exports keep English column names and values.
- Demo data is generated in the browser each time and never written to the live or offline database.

## Credits

Built for Sunway University's "(L) Community Service" assignment, Theme 6: Waste-to-Community Value.

References used in the mini-proposal: Khumalo et al. (2026); Moazzem et al. (2020), *Resources, Conservation and Recycling*; SWITCH-Asia (2024).
