# Troubleshooting

[Documentation home](../README.md#documentation)

## Startup

| Symptom | Action |
| --- | --- |
| Another POS version is open | Complete/hold its invoice and close that instance before upgrading |
| Closed window but register is busy | Check Task Manager for the earlier Counter POS instance and close it before retrying |
| Register service failed | Check access to install/data folders and presence of the backend executable |
| Source checkout has no backend | Run `npm ci` and `npm run build` before `npm start` |
| C# compiler is missing | Verify the .NET Framework compiler path in the developer guide |

The register lock protects the current database. Keep the database files intact during diagnosis.

## Billing and closing

| Problem | Action |
| --- | --- |
| Cash in required | Record opening cash and a reason |
| Shift end requires cash out | Cash out the displayed remaining cash-in amount |
| Earlier date remains open | Complete its shift and Day end before starting the new date |
| Today's Day end is complete | Resume billing on the next business date |
| Cash out exceeds available cash | Compare cash in, Cash tenders and earlier cash-outs |
| Invoice blocks closing | Complete or hold that invoice |

Reprint saved reports from the respective close forms.

## Catalog and stock

| Problem | Check |
| --- | --- |
| Missing register item | Active status, full code and barcode |
| Missing PO/GRN item | Supplier/distributor allocation and Search all items |
| Missing PO in selector | Supplier and outstanding paid/free quantities |
| Receipt quantity rejected | Remaining paid/free PO balances |
| GRN deletion rejected | Subsequent sales, movements or settlements |
| Profit incomplete | Historical prices, costs and uncovered stock |
| Supplier payment rejected | Shared GRN outstanding after supplier/distributor payments |

## Network

Check mode, Host IP, port and shared key. Keep the Host open and make its port reachable from the Terminal. Use **Sync now** on a Terminal and review the last-successful-sync time.

The green dot represents recent exchange. Check matching item codes and category names when prices/promotions differ. Configure a connection in Back office before using the later POS settings on/off control.

## Documents and printers

Use the saved document's export actions for a commercial PO/GRN. Page-level export captures the current form/tables.

If saving fails, check the destination and whether the output is open elsewhere. For printing, check the Windows printer selection and queue. Shift/day reports remain saved after a failed print attempt.

## Backup

For pending backup, check the selected drive and folder access. Local saves continue and backup retries while open. Follow the [restore procedure](network-and-backup.md#restore-a-sqlite-backup) and verify both databases after recovery.

## Report an issue

Use [GitHub Issues](https://github.com/yohandananjaya16/dextop-simpul-pos/issues) with the application version, screen, steps and exact error. Use demo or redacted records for screenshots/exports.
