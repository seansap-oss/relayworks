# RelayWorks

A Next.js storefront and password-protected admin. It uses Node 24 and a local SQLite database. The pricing and package copy are starter content for you to edit.

## Run locally

1. Install Node.js 24 and run `npm ci` in this folder.
2. Copy `.env.example` to `.env.local`. Keep `DEMO_MODE=1` for design and checkout testing. Set your own `ADMIN_PASSWORD` (16 or more characters) and a separate random `ADMIN_SESSION_SECRET` (32 or more characters). A secret can be generated with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
3. Run `npm run dev -- --hostname 127.0.0.1` and open <http://127.0.0.1:3000>. Use the precise origin configured in `APP_URL`.
4. Open `/admin` to create or edit packages and their categories, subcategories, visibility and separate AUD, USD, INR and EUR prices. A blank price shows a quote option for that currency. Packages are shown under All services as well as their category.
5. Place a simulated order in the storefront. In **Admin → Orders & quotes**, verify it with an invented credit reference (for example `DEMO-0001`) and the displayed amount. Refresh the order in the storefront to see the sample receipt. Demo mode prevents outbound payment and email calls.

## Connect real payments and email

Run `npm run build` and `npm run start` on a Node.js host with a persistent, backed-up disk. Set `APP_URL` to your public HTTPS origin and provide a fresh persistent database path. Deploy behind a reverse proxy that overwrites the client IP header for login and checkout rate limits. Remove `DEMO_MODE=1` for provider testing and launch. Keep demo, provider test and live data in separate databases. For Vercel, connect a Turso database as described below.

- **Australian bank transfer in AUD.** Register your PayID with your Australian bank. In Admin → Payment settings enter the registered payee name and PayID, BSB plus account number, or both. For each order, match the actual credit to the order ID, exact amount, and original payee before choosing Confirm bank credit. Use the unique credit reference from the bank. A customer redirect or supplied reference does not confirm payment.
- **Stripe for AUD, USD and EUR card payments.** Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` from the same Stripe account and environment. Register `/api/webhook/stripe` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Configure and verify the Australian payout account in Stripe. The charge currency and settlement currency can differ.
- **Razorpay for INR.** Set the key ID, key secret, webhook secret and account ID for the same approved Razorpay merchant account. Register `/api/webhook/razorpay` for `payment_link.paid`. Razorpay decides which payment methods, including UPI where eligible, appear on its hosted checkout. The Razorpay settlement account is configured in Razorpay.
- **Receipt email.** In Resend, verify the sending domain, configure `RECEIPT_FROM` as a verified sender address, and set `RESEND_API_KEY`. Each method remains unavailable for live checkout until receipt email configuration is present. The site sends a RelayWorks receipt after a verified payment. The admin can retry a pending receipt within the email provider’s idempotency window. If the app shows “needs review,” check delivery in the provider before sending anything again.
- Confirm the payout destinations and run provider test checkouts before accepting live orders. Starter prices are editable values, not exchange rates. Monthly and annual labels buy one term at a time. Hosting provisioning, domain availability and registration, and product delivery are fulfilled manually from the admin order list.

Keep secrets in environment variables and use the bank and payment dashboards to enter account credentials. Never commit `.env.local`, the SQLite database, or its sidecar files.

## Consulting service tiers

RelayWorks charges for sourcing, planning, configuration, testing, and handover. The Basic and Medium tiers have starter service fees. Custom scopes can be quoted or given fixed prices in Admin → Packages. Provider charges for hosting, domains, software, or equipment are quoted for customer approval. A registration, provider order, provisioning, or product delivery is fulfilled by RelayWorks staff. Checkout requires a name and receipt email and works without a customer account.

The first start of this version adds new starter tiers to an older database while preserving existing packages and edits. To update the copy or price of a previously saved package, open Admin → Packages and edit that entry.

## India direct UPI and printable receipts

- In Admin → Payment settings, enter the registered merchant name and UPI ID. If you upload a merchant PNG, the app checks the QR against that ID. It generates a separate QR for each new INR order with the exact payee ID, amount, and order reference. Confirm the actual bank credit before marking the order paid. Use the bank's unique credit reference.
- Australian transfers and direct UPI preserve the receiving details from when the customer created the order. Remove the destination to stop accepting new orders on that route. Reconcile older orders against the original account.
- On a paid order, customers can download and print the RelayWorks PDF without signing in. The private order link uses a high-entropy access token. Resend attaches the same receipt PDF to the confirmation email. The customer can still download it while email delivery is pending.

## GST configuration

The listed package price is the final service fee, including GST when applicable. Configure the real registered seller, ABN or GSTIN, and address in Admin → GST & receipts. Then enable Australian GST or enter an approved Indian GST rate and SAC **per service**. Verify the billing and tax treatment with your accountant before configuring live profiles. The app leaves GST unconfigured by default.

- For a standard Australian taxable service to the Australian billing market, the receipt shows the 10% GST component of the AUD price and includes the seller's ABN and customer's name.
- For a standard domestic India taxable service priced in INR, the receipt shows the supplier GSTIN, SAC, place of supply, and applicable IGST or CGST plus SGST/UTGST breakdown. This uses the selected billing state as the place of supply for the configured domestic service. Where a different tax determination or statutory invoice is required, fulfil through your accounting workflow. The RelayWorks India payment receipt does not submit an e-invoice to an Invoice Registration Portal or issue an IRN.
- Cross-border tax, exemptions with special wording, and statutory India invoices are outside the automated receipt workflow. AUD or INR pricing is required for the corresponding enabled domestic GST workflow. Tax labels and supplier details are stored with the order, so later admin changes do not alter a past receipt.

The bundled PDF fonts support Latin and Devanagari. If you use another script in billing records, set `RECEIPT_FONT` to an absolute path to a TrueType font supporting your customers' scripts, and verify your PDF in demo mode.


## Deploy on Vercel

The deployment displays the storefront without accepting orders until a durable database is configured. Set the project to Node.js 24 and use the default Next.js build. For functional admin and checkout, provide a Turso database in the Vercel project with `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. The app creates its tables and starter catalog on the first database-backed request. Use separate databases for preview and production. Existing local SQLite records require a separate migration.

Set `APP_URL` to your canonical production HTTPS URL and configure the admin, payment and email variables documented above. Put production credentials only in the Production environment. Redeploy after changing Vercel environment variables. Keep demo mode enabled with separate data for non-live payment tests. Configure a Vercel plan that allows commercial use before accepting customer orders.

Hold the copyright symbol in the storefront footer for five seconds to open admin sign-in. Set the production admin password privately in Vercel, using a unique password of at least 16 characters. Package settings support a recommended provider link, a list of deliverables, optional domain/DNS fields, and per-package receipt notes. Set the shared PDF notes and footer in **GST & receipts**. Each order preserves the scope and receipt notes from checkout. Requested domain years record what the customer asks you to source. Third-party registration and recurring charges are quoted separately.
