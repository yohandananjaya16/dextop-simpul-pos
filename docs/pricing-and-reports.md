# Prices, promotions and reports

[Documentation home](../README.md#documentation)

## Price changes

Under **Pricing → Price changes**, select an effective date/time, search for an item, enter its price and click **Add price change**. Save one line for a single change or multiple lines for a bulk change.

History records effective time, item, new price and originating POS. Connected machines exchange these events. Matching item codes identify the products on each machine.

New invoice lines take the available catalog price. Existing line price snapshots are retained while the cashier continues the invoice. Saved sales preserve historical pricing.

## Promotion forms

| Page | Target |
| --- | --- |
| Item promotions | One item code |
| Category promotions | Items in a selected category |
| Bill promotions | Bills meeting the minimum eligible value |

Enter a name, discount type/value, start and end time. Bill promotions also require a minimum value. History supports enabling/disabling a promotion.

### Calculation rules

- Amounts are entered in LKR. Percentages accept up to two decimal places.
- Overlapping item/category promotions use the largest matching per-unit discount.
- The best qualifying bill discount applies after item/category discounts.
- Bill thresholds use the eligible value after item/category discounts.
- Gift-voucher products are excluded from promotional discounts.
- A promotion runs from its start time up to, but excluding, its end time.

Date/time inputs use the Sri Lanka business time zone. Bill discounts are allocated to invoice lines so sales and returns reconcile with the paid value.

## Sales and payment modes

Overview defaults to today's business date. Sales and Profit support date ranges. **Sale modes** shows invoices with Cash, Card and other tender amounts and a payment-mode filter. Split payments retain their individual tenders.

Select an invoice in Sales to review its items and returns.

## Costs and profit

GRN receipts establish FIFO lots using received dates and landed costs. Completed invoices keep their cost allocations.

Profit reports identify missing historical prices/costs. Recorded-cost figures cover the known values; reconcile missing data before treating an incomplete report as a complete profit result.

Sales/profit reports value returns using the original invoice and show them against the original sale date. Shift reports associate recorded return events with their processing shift.

## PDF and Excel

Back-office pages provide **View PDF**, **Save PDF** and **Excel**. Page exports capture displayed fields/tables and date filters. A form snapshot can include current draft entries.

For a saved PO/GRN, use the document's own export actions. These use saved records and configured outlet details.

Commercial Excel exports preserve item codes as text, quantities as numbers and currency with decimal formatting. Line/document totals include formulas with saved calculated values.

PDF preview opens in a separate application window. Closing the main POS exits the application and its previews.

## Outlet information

Use **Administration → Outlet details** for name, contact, email, address, printed registration number, invoice prefix and footer. These details feed document exports and newly completed sales.
