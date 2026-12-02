Counter POS for Windows

Open Release\1.4.2\Counter-POS-Setup-1.4.2.exe to install the React desktop app.
The installer lets you pick an installation folder and adds a desktop shortcut.
The installer is unsigned. Windows may show an unknown publisher message.
Demo sign-in uses admin for both username and password.

Close older versions before upgrading. Counter POS 1.3.1 and newer share a
single desktop instance for each register database. Opening the app again
brings the existing window forward.

Open POS settings using the gear tile. Select a preset or a custom accent,
enter the receipt business name, phone, email and address, then save appearance
and receipt details. Newly completed sales keep a copy of their receipt header.
Open Reprint to view the receipt and open the Windows print dialog.

In the same settings screen, browse to a folder on any available drive and
click Save backup location. The register updates its SQLite backup after saves
and retries while open when the backup drive is unavailable.

BACK OFFICE

Sign in and select Back office from the register header. Start with Categories
and Suppliers, then create an item with a selling price and unit cost. Item
Registration assigns six-digit codes starting at 000001. Use the full code
or barcode at the register. Load demo items adds a sample for each category
and subcategory, assigned to Demo Supplier with zero opening stock.
Use the left sidebar to switch pages. Hide it from the header or pin it open.
GRN and stock forms place transaction details beside the item entry and list.
The Payments tab records supplier bills, payments and operating expenses.
Overview and Sales show the completed sales from this register. Select a date
range to compare sales, known cost and profit after recorded expenses.

New sales retain their selling price and cost from checkout. Historical
invoices with missing costs are flagged. Returns are valued using the original
selling price where available and reported under the original invoice date.
The back office database is erp.sqlite3 in the same local data folder. An
automatic Counter-ERP-<deviceId>.sqlite3 copy uses the POS backup location.
This release is local to one register. The back office does not aggregate
sales from other machines.

Item details open the existing item registration form for editing. Deleted
items are removed from the register and catalog while historical invoices
retain their item codes. Reconcile positive stock before removing an item.
Categories can have linked subcategories.

Register credit customers in Customers, then select their accounts at the
register. Credit tenders create outstanding balances. Record full or partial
settlements from Customers. Returns do not automatically reverse credit.

Assign an item to a supplier in Item registration. GRN shows that supplier's
items and captures invoice number, received date, line discounts, invoice
discount and delivery charges. The net landed cost is allocated to receipt
lots. Checkout uses FIFO by received date, and recorded invoice costs are
kept. Stock without a known cost is shown as incomplete in profit reports.
Supplier bills are recorded separately.
Stock balance counts receipts, sales, returns and physical count adjustments.
Use Stock count to establish opening quantities or reconcile a discrepancy.
Stock count, stock adjustments and wastage support adding multiple items
before posting. Credit customer documents are stored in the local Back
office database, including its backups. Use Credit customers to search NIC
and view linked invoices.
Sales can be filtered by item, and Profit has its own date-filtered view.

Overview defaults to today's business date in Sri Lanka. Wastage records
reduce available stock and appear in the daily overview. Voucher sales activate
the voucher after payment and are excluded from merchandise revenue. Redeem
active vouchers at checkout by entering their number. Users can be created
under Back office > Users. Set a password for admin there to replace the
default demo password.

POS Settings can export either database to SQL and stage a SQLite backup
for restore. Restart to apply a staged restore. The previous database remains
in the register data folder with a before-restore suffix.

For GitHub updates, configure owner/repository in POS Settings. The update
button opens the latest release for that repository. Push a matching version
tag such as v1.3.0 to trigger the Windows release workflow from the project root.

For ERP sync, place erp-sync.json under %LOCALAPPDATA%\Counter POS and restart
the app. The endpoint and authentication contract is in the parent README.

Rebuild from this folder with npm ci and npm run dist. Source in the sibling
Source directory supplies the local SQLite service shared with the legacy POS.
