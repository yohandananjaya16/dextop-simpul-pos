# Developer guide

[Documentation home](../README.md#documentation)

## Environment and commands

Use Windows x64, Node.js 24 with npm, the Windows SQLite library and the .NET Framework compiler at `%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`.

```powershell
git clone https://github.com/yohandananjaya16/dextop-simpul-pos.git
cd dextop-simpul-pos/ReactDesktop
npm ci
npm run build
npm start
```

| Command | Result |
| --- | --- |
| `npm ci` | Install locked dependencies |
| `npm run build` | Bundle React/reports and compile the C# service |
| `npm start` | Run Electron with the built local backend |
| `npm run dist` | Rebuild and create the Windows NSIS installer |

Generated `backend/`, `reports.cjs` and `Release/` outputs are ignored by Git.

## Source map

Paths below are relative to `ReactDesktop/`, except the final Source entries.

| File | Responsibility |
| --- | --- |
| `main.cjs`, `preload.cjs` | Electron lifecycle, authorized desktop API, printing and export |
| `register.jsx`, `controller.js` | Register UI, cashier interactions and state persistence |
| `shifts.js` | Business dates, cash, shifts and day end |
| `back-office.jsx`, `office-additions.jsx` | Navigation, catalog, purchasing and administration |
| `trading-pages.jsx` | Outlet, pricing, promotions, settlements and sale modes |
| `erp.cjs` | Schemas, migrations, inventory/account queries and reports |
| `commerce.cjs` | Prices, promotions, outlet profile and supplier GRN settlements |
| `inventory.cjs` | FIFO allocation and integer cost proration |
| `pricing.js` | Item/category discounts and bill-discount allocation |
| `pos-network.cjs` | Authenticated local HTTP exchange |
| `report-source.cjs`, `report-ui.jsx` | PDF HTML, Excel workbooks and page exports |
| `maintenance.cjs` | SQL export and staged SQLite restore |
| `build.cjs` | Bundling and C# compilation |
| `../Source/Program.cs`, `../Source/RegisterDatabase.cs` | Local register HTTP service, lock, SQLite persistence and backup |
| `../Source/Launcher.cs`, `../Source/pos.html` | Legacy launcher/interface sources |

## Runtime flow

1. Electron starts the C# service with a data directory and readiness file.
2. The service opens the register lock, applies staged restores and serves the renderer on loopback.
3. The renderer saves snapshots with a revision and per-session request key.
4. Authorized Electron IPC performs back-office operations against `erp.sqlite3`.
5. Optional network exchange transfers peer sales, price events and promotions.
6. Shutdown closes the network, ERP connection and register service before exit.

Amounts use integer cents. Quantities use whole numbers. Business dates use `Asia/Colombo`.

## Isolated development data

```powershell
$env:COUNTER_POS_DATA_DIR = Join-Path $env:TEMP 'counter-pos-dev'
New-Item -ItemType Directory -Force -Path $env:COUNTER_POS_DATA_DIR | Out-Null
npm start
```

Open a fresh PowerShell session or remove this task-specific variable to return to the default data directory.

## Releases

1. Update `package.json` and the root/package version entries in `package-lock.json`.
2. Update `build.directories.output` for the release directory.
3. Build and verify the installer with isolated data.
4. Commit/push the source and a matching version tag.

For example, when the package version is `1.6.1`:

```powershell
git tag v1.6.1
git push origin v1.6.1
```

The [Windows release workflow](../.github/workflows/windows-release.yml) checks the tag/package version, builds on `windows-latest` and publishes the installer. The current `v1.6.0` release also includes its locally built installer and blockmap.

Documentation-only changes can be pushed to `main` without an application tag.

## Verification

The implementation was exercised with isolated SQLite fixtures and packaged Windows UI flows for PO/free units, partial GRNs, settlement limits, promotions/returns, PDF/Excel, test-register price sync and closing/reopening with a PDF preview.

The source currently provides build/start/dist scripts. Keep further verification focused on changed operations and persistence. Physical printers, provider integrations and two-PC deployment need environment-specific checks.
