# LUMIVO payment mode (current submission build)

The storefront now displays selectable payment modes:
- UPI (Google Pay, PhonePe, Paytm, BHIM)
- Credit/debit cards
- Net banking
- Digital wallets
- Cash on delivery (subject to business/location policy)

## Current status
This is a payment-method selection interface only. It does not collect money, create a payment order, display a QR code, scan a QR code, or store card/bank credentials. The selected method is shown to the customer as a checkout preview.

## Later integration checklist
1. Confirm merchant/business details and COD policy.
2. Select and configure a payment gateway (for example, Razorpay).
3. Add gateway keys only to the API server environment; never place secret keys in storefront code or commit them.
4. Create payment orders on the server and verify gateway signatures/webhooks on the server.
5. Add the merchant UPI QR/UPI ID and QR scanner flow if required.
6. Test successful, failed, cancelled, and refunded payments in gateway test mode before enabling live payments.

No live payment credentials are included in this project archive.
