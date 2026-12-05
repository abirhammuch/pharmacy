# Wereb Pharmacy: App User Guide

This guide explains how to use Wereb Pharmacy for daily sales and stock
management.

## Sign in

1. Open the Wereb Pharmacy website or desktop app.
2. Choose the correct sign-in type:
   - **Seller login**: sell medicines and view your sales.
   - **Admin login**: access every part of the application.
3. Enter your email and password.
4. Select **Sign in**.

On the desktop app, an internet connection is only required for online sign-in
and cloud synchronization. An administrator or seller may use local offline
access after the account has been authorized online on that computer.

## Admin features

Admins can open these pages from the left menu:

| Page | Use |
| --- | --- |
| Dashboard | Review sales, revenue, stock, and recent activity. |
| Inventory | Search medicines and view or update stock details. |
| Drugs | Review drugs that are out of stock. |
| Purchase | Record medicines received from a supplier. |
| Sell Medicine | Add medicines to a sale cart and complete a sale. |
| Sold Drugs | Search and review completed sales. |
| Expiry Tracker | Check medicines that are expired or near expiry. |
| Expenses | Record and review pharmacy expenses. |
| Seller Management | Create and manage seller accounts. |
| Reports | Review reporting data and date ranges. |
| Settings | Change the password and configure desktop cloud synchronization. |

Sellers have access only to **Dashboard**, **Sell Medicine**, and
**Sold Drugs**.

## Record a purchase

Use **Purchase** when medicine stock is received.

1. Select **Add Purchase**.
2. Enter the medicine name, category, medicine type, strength, manufacturer,
   batch number, and expiry date.
3. Enter the supplier, purchase price, selling price, quantity, unit, and
   minimum stock level.
4. Select the purchase payment type.
5. Select **Save Purchase**.

Check that the batch number and expiry date are correct. These details help the
application detect expiry and stock issues later.

## Make a sale

Use **Sell Medicine**.

1. Search for a medicine by name, generic name, brand name, or batch number.
2. Select **Add** to place the medicine in the sale cart.
3. Adjust the quantity with **+** or **-**.
4. Choose **Cash**, or another available payment method.
5. Review the total.
6. Select **Complete Sale**.

The quantity is reduced from inventory when the sale is completed. Do not
process a sale again if the application has already shown it as completed.
The sale history is available in **Sold Drugs**.

## Review inventory

Use **Inventory** to search and manage medicine records. The inventory shows
stock quantity, category, batch, pricing, and expiry information. Use the
**Drugs** page to focus on medicines with no stock.

Use **Expiry Tracker** to find medicines that have expired or need attention
soon.

## Record an expense

Use **Expenses**.

1. Select **Add Expense**.
2. Enter the expense name or description.
3. Enter the amount in ETB.
4. Select the category and date.
5. Save the expense.

Use search and date filters to find an expense in the list.

## Manage sellers

An admin can use **Seller Management** to:

- Create a seller account.
- Search the seller or customer list.
- Update account details when editing is available.
- Review account status and assigned role.

Give seller accounts only to authorized pharmacy personnel.

## Change the password

1. Open **Settings**.
2. Under **Change admin password**, enter the current password.
3. Enter the new password and confirm it.
4. Select **Update password**.

The new password must be at least six characters. Use a unique password that
only authorized staff know.

## Desktop cloud synchronization

Cloud synchronization is available in **Settings** on the Windows desktop app.

To connect:

1. Enter a cloud administrator email and password.
2. Select **Connect / reconnect**.
3. Use **Sync now** to start a synchronization check.

The status panel shows whether the device is connected, the last successful
sync, pending operations, and any last error.

Desktop sales are sent to the cloud as soon as they are recorded and the
internet connection is available. Sales made online are also copied into the
desktop's local sales history during synchronization. The desktop retries
pending operations immediately when connectivity returns; periodic retries
remain enabled as a fallback.

If an operation requires review, open the **Operations needing admin review**
section. Read the displayed error before selecting a retry option. Inventory
and expense conflicts may ask for confirmation before local data is applied
over cloud data.

To stop synchronization, select **Disconnect**.

## Troubleshooting

### “Cannot reach the server”

- Check that the internet connection is available for a hosted website.
- On a desktop app, confirm that the local application and its bundled backend
  are running.
- Ask the administrator to check the server or cloud API status.

### Sign-in fails

- Confirm that the email belongs to the selected account type.
- Check that the password is correct.
- Sellers must use **Seller login**; administrators must use **Admin login**.
- For desktop offline sign-in, ensure the account was previously authorized
  online on that computer. Offline authorization expires after 72 hours.

### A sale is not showing

- Open **Sold Drugs** and use the search or date filters.
- Refresh or restart the app if the list is stale.
- Check **Settings** on desktop for synchronization errors.

### Synchronization reports a conflict

Do not retry repeatedly without reading the conflict. Cloud stock and prices
are checked before offline sales are accepted. Resolve inventory or pricing
differences first, then use **Sync now** or the reviewed retry action.

## Safe daily use

- Verify medicine name, batch number, quantity, and expiry date before saving.
- Do not share administrator credentials.
- Check low-stock and expiry reports regularly.
- Keep at least one backup or hosted copy of important pharmacy data.
- Review synchronization conflicts instead of ignoring them.
- Sign out or lock the computer when the workstation is unattended.
