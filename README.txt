COUNTER POS · WINDOWS

For the current application, start with README.md and the guides in docs/.
Installers are available from:
https://github.com/yohandananjaya16/dextop-simpul-pos/releases/latest

The instructions below describe the legacy launcher and optional external ERP
sync payload. Local Host/Terminal sync is documented in docs/network-and-backup.md.

POS.exe in this folder now opens the current desktop build or brings an
already-open Counter POS window forward.

Double-click POS.exe. The register opens in a dedicated Microsoft Edge window.
Demo sign-in: admin / admin
The password is masked by default. Use the eye button to show or hide it.
Windows needs Microsoft Edge, Windows SQLite, and .NET Framework 4.7.2 or newer.

Register data is saved under %LOCALAPPDATA%\Counter POS\register.sqlite3.
It includes completed invoices, payments, returns, held sales, cash movements,
shift/day closes and loyalty customers. On the first launch after updating,
the app imports the existing register.json. The original JSON is preserved.
The old browser preview and the desktop register use separate data stores.

LIVE BACKUP

In POS settings, enter an existing folder such as E:\POS-Backup under Backup
location and click Save backup location. Prefer a separate physical drive.
The app updates Counter-POS-<deviceId>.sqlite3 after saving register changes.
If the drive is unavailable, the app continues saving locally and retries
the backup while open. The header displays the backup status.

To restore, close the POS and save a separate copy of the current register
database. Copy the selected backup into the register data folder using the
name register.sqlite3. Keep the same device ID for the same register.
The live backup is the latest snapshot. It does not keep historical versions.

ERP SYNC

The register works offline. Enter the ERP's HTTPS snapshot endpoint in
erp-sync.json next to POS.exe. If required, set COUNTER_POS_ERP_TOKEN as a
Windows user environment variable and relaunch the app. Keep the token private.
Sync runs while the application is open. Pending data survives a restart.
The header shows whether ERP setup is needed, sync is pending, or ERP accepted it.

Endpoint contract:
  Method: POST
  Content-Type: application/json
  Authorization: Bearer <token> (when configured)
  Idempotency-Key: <deviceId>:<revision>
  Body: { "schemaVersion": 1, "deviceId": "...", "revision": 1,
          "updatedAt": "<ISO UTC time>", "state": { ... } }

Each request carries the latest full register snapshot. The ERP must upsert
by device ID, accept a retry of the same revision without duplicating sales,
and ignore older revisions. Return HTTP 2xx only after accepting the snapshot
durably. Connection errors and non-2xx responses are retried with backoff.
The receiver should keep register-local IDs scoped to the device ID.
The package leaves the endpoint blank until the ERP receiver is available.

The bundled product catalog, cashier login, card workflow and voucher/coupon
entry are demo implementations. Real authentication, terminal processing and
provider validation require their respective integrations.

Source and rebuild script are in Source.
