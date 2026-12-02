# Purchasing, inventory and settlements

[Documentation home](../README.md#documentation)

## Registrations

Create categories, linked subcategories and units before registering items. Select each item's supplier and distributor and enter cost, selling price and optional barcode. Item details open the registration form for editing.

Supplier registration records name, BR, email, contact and address with an automatic `S` code. Distributor registration records name, NIC, contact, email, account details and address with an automatic `D` code.

## Purchase orders

Open **Purchasing → Purchase Order**.

1. Select the supplier, distributor and order date.
2. Enter an optional supplier reference.
3. Search by item name, code or barcode.
4. Enter quantity, free quantity, unit cost and line discount, then add the item.
5. Add further lines, bill discount and other expenses as required.
6. Click **Save purchase order**.

With **Search all items** unchecked, the list follows the supplier allocation and distributor filter. Check it to search additional items. Items with no distributor allocation can also be selected under the chosen supplier.

Quantities use whole numbers. Line discounts support an amount or percentage. PO numbers follow `PO/MAIN/0000001`, using the configured branch code. A PO records the order; stock increases through GRN.

## PO-based GRN

1. Open **Purchasing → PO-based GRN** and select the supplier.
2. Select an open PO by number.
3. Review its distributor and remaining items.
4. Enter quantities actually received, including free units.
5. Review the suggested discount and enter the supplier invoice number.
6. Add the lines and post the GRN.

Partial receipts leave the remaining paid/free quantities available for later GRNs. Suggested line discounts use the remaining PO discount and received quantity.

## Direct GRN

Use **Purchasing → GRN** to receive goods directly or optionally link a PO. Select supplier, received date, distributor where applicable and supplier invoice number. Add items and post.

GRN numbers follow `GRN/MAIN/0000001`. Paid and free quantities increase stock. Line discounts, bill discounts and expenses determine landed receipt costs for FIFO allocation.

## Documents

PO history and GRN summary provide PDF preview, PDF download and Excel export. The PO document includes outlet/supplier details, codes, quantities, costs, discounts and totals.

GRN summary has date and supplier filters. Delete reverses an eligible receipt's stock. Subsequent sales, stock movements or settlements can prevent deletion, requiring correction through the relevant stock/account workflow.

## Stock pages

| Page | Purpose |
| --- | --- |
| Stock balance | Received, sold, returned and adjusted quantities |
| Stock count | Opening quantities or physical-count reconciliation |
| Stock adjustment | Add/remove quantities with a reason |
| Wastage | Discarded stock with a reason |
| Wastage report | Discarded quantities and recorded costs by date |

Stock counts and adjustments use today's business date. Wastage supports its recorded date. Transactions support adding multiple items before posting.

## Supplier and distributor settlements

In **Supplier payments**, select a supplier to see its GRNs, invoices, paid amounts and outstanding balances. Select a GRN and record date, amount, method and reference.

**Distributor settlements** provides the distributor view and payment entry. Supplier/distributor settlements against a GRN share its outstanding limit. Matching earlier manual supplier-bill payments are included in its supplier paid amount.

**Payments** retains manual supplier bills, payments and operating expenses.

## Credit customers

Register the account code, NIC, contact details, address and optional documents. Customer history shows linked purchases. **Customer settlements** supports full and partial payments.

Credit returns require separate account reconciliation. Current credit balances use credit tenders and recorded settlements.
