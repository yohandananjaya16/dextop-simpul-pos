# Installation and first setup

[Documentation home](../README.md#documentation)

## Install

1. Open [GitHub Releases](https://github.com/yohandananjaya16/dextop-simpul-pos/releases/latest).
2. Download the `.exe` installer. For version 1.6.0 it is `Counter-POS-Setup-1.6.0.exe`.
3. Run it and select the installation folder.
4. Open Counter POS from its desktop shortcut.
5. Click **Open Counter POS** and sign in.

The initial demo username and password are both `admin`. The password eye button changes its visibility. An on-screen keyboard is available on the sign-in screen and register.

The installer is unsigned. Windows can display an unknown-publisher notice.

## Configure the store

| Step | Back-office page | Setup |
| --- | --- | --- |
| 1 | Administration → Outlet details | Outlet name, address, contact, email, printed number, invoice prefix and footer |
| 2 | Administration → Users | Administrator password and cashier accounts |
| 3 | Catalog → Categories | Categories and linked subcategories |
| 4 | Catalog → Units of measure | Units used in item registration |
| 5 | Purchasing → Supplier registration | Supplier details and BR number |
| 6 | Purchasing → Distributor registration | Distributor and account details |
| 7 | Catalog → Item registration | Name, category, unit, supplier, distributor, cost, selling price and barcode |
| 8 | Purchasing → GRN or Inventory → Stock count | Received or opening quantities |
| 9 | POS settings | Appearance, backup folder and optional network controls |

New item codes use six numeric characters starting at `000001`. Supplier and distributor codes begin at `S000001` and `D000001`. Historical item codes retain their original identifiers.

## Start billing

Return to the register and record **Cash in** with the opening amount and a reason. Scan a barcode or enter the complete item code. Continue with the [cashier guide](cashier-guide.md).

## Upgrade

1. Complete or hold the current invoice.
2. Check the backup status and close Counter POS.
3. Run the newer installer.
4. Reopen and verify the outlet, catalog and recent invoices.

The data directory under `%LOCALAPPDATA%\Counter POS` is separate from the installation directory. Existing SQLite schemas are migrated at startup.

## GitHub update checks

Under **POS settings → GitHub updates**, save the repository value:

```text
yohandananjaya16/dextop-simpul-pos
```

**Check for updates** opens the latest release page. Download and run the desired installer from that page.
