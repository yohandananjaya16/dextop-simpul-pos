# Dextop Simpul POS

Windows desktop point-of-sale application with a React interface, an Electron desktop shell, a C# local register service and SQLite storage.

## Windows installation

Download the installer from this repository's Releases page. The current version is 1.6.0.

The initial demo sign-in is `admin` / `admin`. User accounts can be managed in Back office.

## Build and run

Use Windows with Node.js 24 or newer, npm and the .NET Framework 4 compiler.

```powershell
cd ReactDesktop
npm ci
npm run build
npm start
```

Build the Windows installer with:

```powershell
npm run dist
```

The installer is written to `ReactDesktop/Release/1.6.0/Counter-POS-Setup-1.6.0.exe`.

## Features

- Local sales, split payments, returns, held invoices and reprints.
- Opening cash, partial cash-outs, multiple shifts and business-date day end.
- Item, category, unit, supplier, distributor and credit-customer management.
- Purchase orders, partial PO-based GRNs, free quantities and discounts.
- Supplier and customer settlements, stock counts, adjustments and wastage.
- Sales and profit reports, PDF previews and formatted Excel exports.
- Outlet and receipt details, single/bulk price changes and timed promotions.
- Optional local-IP sync for sales, price changes and promotions.
- Configurable database backups and SQL exports.

## Local data and network setup

The register stores its data under `%LOCALAPPDATA%\Counter POS`. Choose the backup location in POS settings.

For local-network sync, open **Back office → Administration → Connections and sync**. Configure one POS as Host and the others as Terminals with the host IP, port and the same connection key. Use matching item codes on connected POS machines. Network sync can be switched on or off in POS settings.

Overlapping item/category promotions use the largest matching discount. The best qualifying bill discount is applied after item promotions.

## Releases

The Windows release workflow builds and publishes installers for version tags such as `v1.6.0`. The tag version must match `ReactDesktop/package.json`.

The Windows installer is unsigned. Cross-machine network setup should be verified on the intended local network.
