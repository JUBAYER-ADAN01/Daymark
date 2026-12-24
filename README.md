# DAYMARK

Local-first desktop productivity application for daily planning, 6:00 AM & 11:00 AM check-ins, long-term analytics, and optional Gemini-powered Progress Intelligence.

## Architecture

- **Desktop Shell**: Electron (`electron/main.ts`, `electron/preload.ts`, `electron/scheduler.ts`) with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, system tray support, and OS keychain encryption (`safeStorage`).
- **Interface**: React 19 + TypeScript + Vite + Tailwind CSS v4 + Recharts + Lucide icons.
- **Database**: Local SQLite (`node:sqlite`, WAL mode, foreign keys, versioned schema migrations, task history audit log, and automatic daily JSON backups) stored on disk (`app.getPath('userData')/data/daymark.db` in Electron, `./data/daymark.db` in local preview).
- **Offline First**: All core features work without internet, accounts, subscriptions, or cloud databases.
- **Progress Intelligence**: Optional Gemini integration runs strictly in the local main process/server with explicit user consent before transmitting any date-range summary. Falls back automatically to deterministic local analytics when offline or when no API key is configured.

## Requirements

- **Node.js 22+** (built-in `node:sqlite` requires Node 22.5+, and Electron 35+ bundles Node 22)
- Windows 10/11 (primary target), macOS 12+, or Linux

## Quick Start (Development Preview)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Running Tests

```bash
npm test
```

Tests verify completion-rate math, zero-task handling, streak calculations, DST-safe local date arithmetic, recurring task generation, reminder scheduling/snooze/missed-reminder evaluation, multiple preserved check-ins, and real SQLite CRUD + backup/restore operations.

## Building the Windows Executable (.exe)

> Note: This project includes complete Electron main/preload code, `electron-builder.json5`, and one-command Windows build scripts. In Linux cloud sandboxes without Wine/Windows toolchains, a signed Windows `.exe` cannot be compiled directly—run one of the commands below on a Windows PC to generate both the NSIS installer and portable `.exe`.

**PowerShell (Windows):**
```powershell
./scripts/build-windows.ps1
```

**Command Prompt (Windows):**
```bat
scripts\build-windows.bat
```

Output artifacts are placed inside `release/`:
- `DAYMARK-1.0.0-x64.exe` (NSIS installer with Desktop & Start Menu shortcuts)
- Portable executable (no installation required)

**macOS / Linux:**
```bash
npm install -D electron@^35.0.0 electron-builder@^25.0.0
npm run build:mac   # DMG + ZIP
npm run build:linux # AppImage + deb
```

## Notification Behavior & Limitations

- Defaults: **6:00 AM** (`Good morning. It's time to set your goals for today.`) and **11:00 AM** (`Time for your progress check-in. What have you accomplished so far?`).
- Both reminders are independently configurable and toggleable in **Settings**.
- Calculations use your operating system's local timezone and local wall-clock parts so daylight saving transitions keep reminders at the intended local hour.
- **When minimized to the system tray (desktop app):** Native OS notifications fire automatically.
- **When fully quit or asleep:** The operating system cannot execute DAYMARK's scheduler while the process is terminated. Any missed reminder is detected and shown immediately the next time DAYMARK opens.
- **Launch at startup:** Supported on Windows and macOS via Electron `app.setLoginItemSettings`.

## Optional Gemini API Key

1. Open **Settings → Progress Intelligence**.
2. Enter your Gemini API key. It is encrypted locally using Electron `safeStorage` (Windows DPAPI / macOS Keychain) or local AES-256-GCM fallback in environments without an OS keyring.
3. The key is never bundled into frontend JavaScript, never logged, and never included in JSON/CSV exports or backups.
4. Note that any locally stored API key remains sensitive—protect your OS user account and remove it if sharing your computer.
5. Before sending any data to Gemini, DAYMARK displays a consent dialog listing the exact date range and record counts to be transmitted.

## Backups & Data Recovery

- Automatic daily JSON backups are saved to the `backups/` directory next to `daymark.db` (last 14 automatic backups retained).
- Use **Settings → Create backup now**, **Export JSON**, **Export CSV**, or **Restore from JSON** anytime.
- Clearing all data requires typing `DELETE` and saves a safety backup first.

## Troubleshooting

- **Windows SmartScreen warning on unsigned local builds:** Locally built installers are unsigned by default. Click *More info → Run anyway* for personal builds, or configure `CSC_LINK` / `WIN_CSC_LINK` code-signing credentials for distribution.
- **No `node:sqlite` found:** Verify `node -v` reports `v22.5.0` or newer (and use Electron 35+ for desktop packaging).
- **Notifications not showing on Windows:** Check *Windows Settings → System → Notifications* and ensure Focus Assist / Do Not Disturb is not suppressing DAYMARK.
