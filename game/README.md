# NBA GM: Franchise Architect

A single-page NBA front-office simulation. You play as the GM; the owner, head coach, players, agents and the other 29 teams are independent AI.

## How to run

- **Play**: open `dist/nba-gm.html` in a browser (one file, works offline except for web fonts).
- **Build**: `npm run build` → `dist/app.js`, `dist/index.html` (Artifact page), `dist/nba-gm.html` (standalone)
- **Regenerate data**: `npm run data` (parses `../ㅇㅇ/로스터`, `../ㅇㅇ/드래프트`, and `../ㅇㅇ/add_stats.js` into `src/seed-data.js`)
- **Tests**: `npm test` (19 engine tests, ~20s) · `npm run test:long` (10-season sim) · `npm run test:ui` (Playwright UI smoke test in headless Chromium)

## Structure

| File | Role |
|---|---|
| `src/core.js` | Seeded RNG (sfc32, savable state), confirmed-event ledger, news |
| `src/cba.js` | CbaRulesEngine: per-season rules, payroll/tax/aprons, trade and signing legality |
| `src/players.js` | Skill vector (30 attributes), OVR summary (observation only), archetypes, player generation |
| `src/scouting.js` | Information asymmetry: per-team observed estimates, potential range, medical view |
| `src/value.js` | Market value, team-specific (strategy-dependent) player and pick value, contract surplus |
| `src/match.js` | Possession-based match engine, coach rotation, box-score invariant checks |
| `src/season.js` | 82-game schedule (NBA formula), standings and tiebreaks, play-in, playoffs |
| `src/injury.js` | Body-part injuries, recurrence, diagnosis uncertainty, return rust |
| `src/development.js` | Growth, separate athletic and skill aging curves, retirement, season rollover |
| `src/draft.js` | Prospect classes, lottery (2019 odds), pick protections, AI boards, rookie contracts |
| `src/fa.js` | FA offers, player/agent decisions, RFA matching, extensions, waivers |
| `src/trade.js` | Trade negotiation, counter-offers, owner approval, atomic execution and rollback, AI-to-AI market |
| `src/ai.js` | Team strategy, roster management, coaching carousel, owner goals and GM evaluation |
| `src/history.js` | Awards, finances, season archive |
| `src/validate.js` / `src/save.js` | Integrity checks; IndexedDB save slots, JSON import/export, migrations |
| `src/game.js` | Phase controller |
| `ui/*` | UI (vanilla JS, dark theme, responsive) |

Development history, completion status, known issues and test results: [DEVLOG.md](DEVLOG.md)
