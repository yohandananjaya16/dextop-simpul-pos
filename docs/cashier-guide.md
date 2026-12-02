# Cashier operations

[Documentation home](../README.md#documentation)

## Start a shift

Sign in, select **Cash in**, and enter a positive opening amount and a reason. Billing requires an open shift with recorded cash in. Business dates use `Asia/Colombo`.

## Enter items

- Scan a barcode or type the full code in **Barcode / Item code**.
- **Auto qty** adds one unit per entry. **Manual qty** accepts the required whole-number quantity.
- Use **Tab**, **Shift + Tab** and **Enter** to move between fields and add items.
- The × beside a line removes that item. **Void** in the actions area clears the current bill.
- **Hold** saves an unfinished invoice. **Recall** loads a held invoice.

## Checkout

1. Click **Checkout** and choose a payment method.
2. Enter and apply the amount.
3. Apply additional methods until Remaining is zero.
4. Click **Complete sale**.

Methods include Cash, Card, Gift voucher, Coupon, Loyalty and Credit customer. A bill can be split between methods.

Card amounts are entered after approval on the store's terminal. Coupon entry captures a code. Provider-specific processing needs its respective integration.

Look up a loyalty customer by mobile number before redeeming points. Select the credit customer before applying a credit tender.

## Returns and reprints

Click **Invoice** to enter the return flow. Find the original invoice, choose items and enter return quantities. Returnable quantities account for earlier returns.

**Reprint** prints the last receipt or finds a bill from the current day. Saved receipts retain the business details recorded when the sale was completed.

## Gift vouchers

Create voucher codes and values in **Administration → Gift vouchers**. The register's **Gift voucher** action adds an available voucher to a bill. Payment activates it. At checkout, enter an active code to redeem its available balance.

## Cash out

Enter an amount and reason in **Cash out**. Multiple partial cash-outs are supported. The form shows the remaining cash-in amount and recorded cash available.

The recorded drawer calculation is cash in plus Cash tenders minus cash out. Return values are reported separately from that calculation.

## Shift end

1. Complete or hold the current invoice.
2. Cash out until the shift's cash-in amount has been covered.
3. Select **Shift end** and confirm.
4. Review Cash, Card and other tender totals, then complete the print dialog.

For an opening amount of Rs. 1,000, cash-outs of Rs. 400 and Rs. 600 cover the cash-in amount. Another **Cash in** can start a further shift on the same date.

The close form supports reprinting the last saved report.

## Day end

Close every open shift, then select **Day end**. The report combines the business date's shifts and tenders.

An outstanding earlier business date blocks new-day billing. Finish its cash out and Shift end as needed, then run Day end. The close is recorded against that earlier business date even when performed on a later calendar date.

After today's Day end is recorded, billing resumes on the next business date.
