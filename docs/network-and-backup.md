# Local network, backups and recovery

[Documentation home](../README.md#documentation)

## Data directory

The default directory is `%LOCALAPPDATA%\Counter POS`.

| File/folder | Purpose |
| --- | --- |
| `register.sqlite3` | Invoices, tenders, held sales, cash movements, loyalty records and closes |
| `erp.sqlite3` | Catalog, purchasing, stock, accounts, pricing, promotions and peer snapshots |
| `pos-network.json` | Local network configuration and shared key |
| `github-update.json` | Update repository configuration |
| `DesktopProfile/` | Electron browser profile |

Customer-uploaded documents are stored in the back-office database and its backups.

## Host setup

1. Connect the machines to the same local network.
2. Open **Administration → Connections and sync**.
3. Select **Host POS**, choose a port such as `8080`, and save.
4. Note the displayed local IPv4 address.
5. Use **Show connection key** to obtain the shared key for terminals.

The Host listens while Counter POS is open. Its port must be reachable under the store's Windows network/firewall settings.

## Terminal setup

1. Open Connections and sync on the other POS.
2. Select **Terminal POS**.
3. Enter the Host IP, port and shared key.
4. Save and use **Sync now**.
5. Review status and the received-device list.

Use matching item codes, category names and account identifiers on each machine. Host entry accepts local IPv4 ranges. Exchange uses HTTP on the configured port with the shared key.

## Sync scope and status

The network exchanges register sales snapshots, price events and promotions. Revisions prevent repeated snapshots from duplicating invoices. Pricing identifies products by code and promotions by their code/category target.

Set up item registrations, supplier/customer directories and outlet configuration on each machine. Each POS computes stock from its local receipts/adjustments and received sales snapshots.

Terminal exchange runs every 10 seconds while open. The green header dot indicates a successful exchange within the last 30 seconds. A Host becomes connected after a Terminal exchanges data with it.

After configuring a mode, use **POS settings** to switch network sync off/on. The previous mode/settings are retained for re-enabling.

Current checks used separate registers on one Windows machine. Verify connectivity and stock/account behavior on the intended physical PCs.

## Backups

Open **POS settings**, browse to an existing backup folder, save it and review the backup status. The application creates:

```text
Counter-POS-<deviceId>.sqlite3
Counter-ERP-<deviceId>.sqlite3
```

It retries while open if the destination is unavailable. Files represent the latest snapshots. Keep dated copies separately when historical recovery points are needed.

## Restore a SQLite backup

1. Complete or hold the invoice and retain recovery copies of current databases.
2. Open **POS settings → Database files → Restore SQLite backup…**.
3. Choose a register or back-office SQLite backup.
4. Confirm **Stage restore**.
5. Close and reopen Counter POS.
6. Verify invoices, catalog, stock and account balances.

The application checks the backup, stages it for startup and retains the replaced database with a `before-restore` suffix. A selected backup restores one database. Use corresponding register/ERP backups and check their dates for a full recovery.

Register backups contain device IDs. Use the intended register backup for a machine so network peers retain the correct identity.

## SQL export

POS settings exports either database as schema/data SQL statements. The restore picker accepts SQLite database backups. Importing exported SQL requires a SQLite database import workflow.

## Optional external receiver

The C# service retains a separate external HTTPS receiver integration using `erp-sync.json`. Its contract is in the [legacy integration notes](../README.txt). Local Host/Terminal sync is configured inside the POS.
