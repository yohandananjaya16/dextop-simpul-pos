# Dextop Simpul POS

**Counter POS 1.6.0** is a Windows x64 desktop point-of-sale application for local billing, purchasing and stock management. It uses React, Electron, a C# register service and SQLite databases.

[Download Windows installer](https://github.com/yohandananjaya16/dextop-simpul-pos/releases/latest) · [Installation](docs/installation.md) · [Cashier guide](docs/cashier-guide.md) · [සිංහල Quick Start](docs/quick-start-si.md)

## Start using the application

1. Download `Counter-POS-Setup-1.6.0.exe` from [Releases](https://github.com/yohandananjaya16/dextop-simpul-pos/releases).
2. Run the installer, choose the installation folder and open Counter POS.
3. Use the initial demo login `admin` / `admin`.
4. Open **Back office** to configure the outlet, users, categories, suppliers and items.
5. Enter stock through GRN or Stock count, then record **Cash in** before billing.

Use **Back office → Administration → Users** to replace the demo administrator password and create cashier accounts. The current installer is unsigned, so Windows may display an unknown-publisher notice.

## Features

| Area | Available functions |
| --- | --- |
| Cashier | Barcode/item-code entry, automatic/manual quantity, split payments, hold/recall, void, returns and reprints |
| Cash control | Cash in, partial cash out, multiple shifts, shift reports and business-date day end |
| Catalog | Items, categories, subcategories, units, suppliers, distributors and credit customers |
| Purchasing | Purchase orders, partial PO-based GRNs, free quantities, discounts and receipt expenses |
| Inventory | Stock balance, counts, adjustments, wastage and FIFO costing |
| Accounts | Supplier/distributor GRN settlements and credit-customer settlements |
| Pricing | Single/bulk price changes and timed item, category and bill-value promotions |
| Reports | Sales, payment modes, profit, PDF previews and formatted Excel exports |
| Network | Optional local-IP sync for sales, price changes and promotions |
| Data | SQLite storage, configurable backups, SQL export and staged restore |

Card and coupon entries record tender information. Card-terminal processing and coupon-provider integration are separate integration work.

## Documentation

| Guide | Contents |
| --- | --- |
| [Installation and setup](docs/installation.md) | Installer, login, outlet details and upgrades |
| [Cashier operations](docs/cashier-guide.md) | Billing, payments, returns, cash movements, shifts and day end |
| [Purchasing and stock](docs/purchasing-and-stock.md) | Registration, PO, GRN, inventory and settlements |
| [Pricing and reports](docs/pricing-and-reports.md) | Prices, promotions, PDF/Excel and report calculations |
| [Network, backups and recovery](docs/network-and-backup.md) | Host/Terminal setup, sync scope, databases and restore |
| [Developer guide](docs/development.md) | Build commands, source layout, runtime data flow and releases |
| [Troubleshooting](docs/troubleshooting.md) | Startup, billing gates, stock, printing and network problems |
| [සිංහල Quick Start](docs/quick-start-si.md) | මූලික setup සහ දෛනික භාවිතය |

## Build from source

The build runs on Windows. The release workflow uses Node.js 24. The build script calls the .NET Framework compiler at `%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`.

```powershell
git clone https://github.com/yohandananjaya16/dextop-simpul-pos.git
cd dextop-simpul-pos/ReactDesktop
npm ci
npm run build
npm start
```

Create the Windows installer with:

```powershell
npm run dist
```

Version 1.6.0 writes the installer to `ReactDesktop/Release/1.6.0/Counter-POS-Setup-1.6.0.exe`. See the [developer guide](docs/development.md) for packaging and release details.

## Data and verification

Application data is stored under `%LOCALAPPDATA%\Counter POS`. Configure its backup folder in **POS settings**. The [data guide](docs/network-and-backup.md) covers both databases and recovery.

Version 1.6.0 was checked with isolated Windows registers for purchasing, partial receipts, settlements, promotions, PDF/Excel exports, price sync and closing/reopening with a PDF preview open. Network checks used separate test registers on one machine. Two-computer deployments and physical printers require verification in the intended store environment.

## Repository structure

```text
.github/workflows/    Windows release workflow
docs/                Operator and developer guides
ReactDesktop/        Current React/Electron application
Source/              C# service and legacy launcher sources
README.md            Project overview and documentation entry point
```

Build outputs, dependencies, local databases and machine-specific configuration are excluded through `.gitignore`. Installers are distributed through GitHub Releases.
