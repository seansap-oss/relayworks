# RelayWorks

A Next.js storefront and password-protected admin. It uses Node 24 and a local SQLite database. The pricing and package copy are starter content for you to edit.

## Provider setup

Open Admin → Connections and select a provider. Use the provider link and webhook URL in that panel. Confirm the admin password when saving or disabling a service. Saved fields are write-only. A saved group takes precedence over the environment for that provider, including when disabled. A saved status indicates that fields are populated. Confirm each integration with its provider before launch.

For a new deployment set INTEGRATION_ENCRYPTION_KEY to 32 random bytes encoded as 64 hexadecimal characters, stored separately from the database. Preserve this key when moving encrypted settings. Vercel sensitive values cannot be read back. When migrating without access to the key, re-enter the credentials in a fresh integrations table after backing up the database. CRON_SECRET stays on the server for the scheduler.

Under Ad studio, choose a package and audience. Edit the starter copy or use a connected AI model. Save to create a tracked checkout URL. Download the search and social copy for review in your advertising platform. Campaign revenue counts confirmed orders that include the campaign ID at checkout. Ad spend and impressions are managed by the ad platform.

## Run locally

### RelayWorks guides

Admin → Search & guides lets you draft, edit, publish and unpublish native Markdown guides. The three starter guides are editable. Native slugs use the reserved rw- prefix. The guide’s package link tags orders with the referring guide and the dashboard aggregates confirmed payments separately for each currency. Attribution is based on the URL and does not establish the original search source.

### Optional Polar Rank publishing

Set `APP_URL` to the public site origin. In Polar Rank, select Website → Next.js blog and enter the public URL ending in `/blog`. Set `POLARRANK_READ_TOKEN` in the server environment and redeploy. The reader fetches published articles server-side and caches them for 30 minutes. For immediate refresh, set a random `POLARRANK_REVALIDATE_SECRET` on the server and use the same secret for Polar Rank’s webhook at `/api/revalidate`. Test the connection, then check the first published article and `/sitemap.xml`. Native guides work independently of this integration.

### Growth integrations

Admin → Growth creates private reports. Anyone with a report link can read its answers. Replace the link to revoke access. Enter answers manually or connect OpenAI or Gemini under Connections. OpenAI visibility checks enable the web search tool. The dashboard counts literal, case-insensitive brand mentions in sampled answers and groups the latest 365 entries by UTC month. Use an existing recurring Stripe Payment Link or create a monthly price and link on a client report. Stripe manages recurring billing, cancellations and subscription receipts separately from storefront orders.

Growth compares two 28-day Search Console periods ending three days ago. The optional weekly draft setting prepares one guide per run for an active service without an existing guide. Review drafts under Search & guides before publishing. Weekly checks and drafts are off until enabled.

For Search Console, enable the API, grant the service account read access to your property, set GSC_SERVICE_ACCOUNT to the complete JSON credential and GSC_SITE_URL to the exact property identifier. In Search & guides, import queries or paste a spreadsheet. Draft generation sends the selected package and search phrase to the chosen provider. Review and save the text before scheduling. Publication uses the server clock on page requests.

For optional weekly API checks set a private random CRON_SECRET, then enable a provider per report. Vercel calls /api/weekly on Mondays at 04:00 UTC. On another host, schedule an authenticated GET with the same bearer secret. Provider calls can incur charges. The integrations are disabled in demo mode.

### Publisher outreach

Open Growth → Sources & outreach on a client report. Links from the latest 365 recorded answers are grouped by page. Publisher search uses the configured OpenAI model with web search and keeps its latest citations separate from visibility measurements. You can also add a page manually. Select a resource, prepare the pitch, edit it and save a draft. Review and approve each recipient and message before sending through Resend. With an external mailbox, mark the draft contacted after you send it.

Contacted entries show a follow-up reminder after seven days. Record replies and manually confirm a placement after checking the page. Only the placement URL is added to the client report. Closing an entry removes that placement. Check Resend when delivery is uncertain. Retries use the original message identifier and stop after 23 hours.

### Development setup

1. Install Node.js 24 and run `npm ci` in this folder.
2. Copy `.env.example` to `.env.local`. Keep `DEMO_MODE=1` for design and checkout testing. Set your own `ADMIN_PASSWORD` (16 or more characters) and a separate random `ADMIN_SESSION_SECRET` (32 or more characters). A secret can be generated with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
3. Run `npm run dev -- --hostname 127.0.0.1` and open <http://127.0.0.1:3000>. Use the precise origin configured in `APP_URL`.
4. Open `/admin` to edit the package, its checkout type, visibility, and separate currency prices. **Buy now** uses the saved price and opens guest checkout from the storefront or a public package link. **Request a custom quote** collects a brief for admin pricing. Leave a currency blank to omit it from a package's checkout.
5. Place a simulated order in the storefront. In **Admin → Orders & quotes**, verify it with an invented credit reference (for example `DEMO-0001`) and the displayed amount. Refresh the order in the storefront to see the sample receipt. Demo mode prevents outbound payment and email calls.

## Connect real payments and email

Run `npm run build` and `npm run start` on a Node.js host with a persistent, backed-up disk. Set `APP_URL` to your public HTTPS origin and provide a fresh persistent database path. Deploy behind a reverse proxy that overwrites the client IP header for login and checkout rate limits. Remove `DEMO_MODE=1` for provider testing and launch. Keep demo, provider test and live data in separate databases. For Vercel, connect a Turso database as described below.

- **Australian bank transfer in AUD.** Register your PayID with your Australian bank. In Admin → Payment settings enter the registered payee name and PayID, BSB plus account number, or both. For each order, match the actual credit to the order ID, exact amount, and original payee before choosing Confirm bank credit. Use the unique credit reference from the bank. A customer redirect or supplied reference does not confirm payment.
- **Stripe for AUD, USD and EUR card payments.** Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` from the same Stripe account and environment. Register `/api/webhook/stripe` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Configure and verify the Australian payout account in Stripe. The charge currency and settlement currency can differ.
- **Razorpay for INR.** Set the key ID, key secret, webhook secret and account ID for the same approved Razorpay merchant account. Register `/api/webhook/razorpay` for `payment_link.paid`. Razorpay decides which payment methods, including UPI where eligible, appear on its hosted checkout. The Razorpay settlement account is configured in Razorpay.
- **Receipt email.** In Resend, verify the sending domain, configure `RECEIPT_FROM` as a verified sender address, and set `RESEND_API_KEY`. After verified payment, the site sends a RelayWorks PDF to the checkout email and copies the optional second address. Direct UPI and Australian transfers can be enabled independently of email configuration. The paid PDF is available to download from the private order page. The admin can retry a pending receipt within the email provider’s idempotency window. If the app shows “needs review,” check delivery in the provider before sending anything again.
- Confirm the payout destinations and run provider test checkouts before accepting live orders. Starter prices are editable values, not exchange rates. Monthly and annual labels buy one term at a time. Hosting provisioning, domain availability and registration, and product delivery are fulfilled manually from the admin order list.

Keep secrets in environment variables and use the bank and payment dashboards to enter account credentials. Never commit `.env.local`, the SQLite database, or its sidecar files.

## Consulting service tiers

RelayWorks charges for sourcing, planning, configuration, testing, and handover. The Basic and Medium tiers have starter service fees. Custom scopes can be quoted or given fixed prices in Admin → Packages. Provider charges for hosting, domains, software, or equipment are separate. A registration, provider order, provisioning, or product delivery is fulfilled by RelayWorks staff. Guest checkout collects a name, receipt email, optional second email, and the domain when the package requests it. The domestic Indian GST fields appear for INR packages configured to collect GST.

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

## Turn a custom request into a payable quote

Open the request in Admin → Orders & quotes, enter the final GST-inclusive amount and approved scope, and choose **Create private quote**. Copy its private link and send it to the customer through your usual channel. The customer accepts the quote and pays through one of the enabled methods without an account. A revision replaces the previous link. You can withdraw a quote before payment starts. The payment receipt includes the approved scope, your notes, and the original order reference.

## Move to a commercial host

Use a Node.js 24 host that supports long-running Next.js apps, or a Docker-capable host. Serve the app over HTTPS behind the host's reverse proxy. A static-only hosting plan cannot run the order, admin and webhook endpoints.

- **Keep existing data.** Point the new deployment at the same Turso database by supplying its server URL and a Turso access token from your provider. It keeps packages, orders and settings together. Keep the same server-side session secret if you want the admin to continue reopening previously issued quote links. If starting fresh on a single Node instance, omit the Turso variables and use SQLite on persistent, backed-up disk. Never run multiple replicas against independent local SQLite files.
- **Deploy.** On a Node host, run `npm ci`, `npm run build`, then `npm run start`. For Docker, build with `docker build -t relayworks .` and run with `docker run --env-file .env.production -p 127.0.0.1:3000:3000 -v relayworks-data:/app/data relayworks`. Set a distinct `RELAYWORKS_DB` path in any demo environment using the same volume. Keep credentials out of the image and repository.
- **Switch the domain.** Set `APP_URL` to the new canonical HTTPS address. Update Stripe or Razorpay webhook destinations if those methods are enabled. Keep the previous deployment available until in-flight payments and old order links are accounted for.
- **Activate live payments.** Set a private admin password and session secret, verify your Resend sending domain, and add `RESEND_API_KEY` and `RECEIPT_FROM`. Sign in to Admin → Payment settings to enter your registered PayID or merchant UPI details. For direct transfers, reconcile the credit manually. The Admin payment screen shows which currencies have an enabled payment route.
- **Verify before taking public orders.** In a separate demo database, run a package purchase and a private quote through the receipt flow. For live setup, verify the displayed bank payee, confirm payment only after the bank reports the credit, and check your receipt inbox and PDF. Keep provider test keys separate from live keys.

## Issue an INR or AUD payment request from admin

In **Admin → Packages**, edit the price for each currency and set the storefront default. In **Admin → Payment requests**, offer INR, AUD, or both and select the packages for domain registration, hosting, or backend work. Set the final price in each offered currency for every line. Edit the scope, descriptions, and domain term as needed. Clients can enter their own receipt email if you leave it blank.

The client chooses an offered currency and enters their billing details without signing in. The final amounts include applicable GST, which is itemised using the seller profile and package tax settings saved with the request. Share the private link or a payment request PDF for the chosen currency. Edit or withdraw the request before the client starts payment. Editing replaces the private link. Treat both the link and PDF as private because they grant access to that order.

In **Payment settings**, configure the verified merchant UPI ID and display name for INR, and the Australian bank details or PayID for AUD. Configure the production Resend sender for emailed receipts. The optional merchant QR is checked against the UPI ID. Checkout creates an exact-amount QR and mobile UPI link from the order. The client checks the recipient and amount in their payment app. For direct UPI or bank transfer, an admin verifies the matching bank credit and records its unique reference before RelayWorks marks the order paid. Razorpay checkout uses its configured gateway and signed capture events.

Admin prices, payee settings and verification require an authenticated admin session. A client link is scoped to one order and uses a server-generated token verified via SHA-256. Provider webhook signatures use HMAC-SHA256. Keep merchant keys and the admin signing secret server-side. Test the approved merchant destination, exact-amount payment, and receipt delivery with your provider before sharing a live link. The prepayment PDF is a payment request. The paid PDF records the payment and applicable GST breakdown. Use your accounting workflow when a statutory India GST invoice or IRN is required.

## Groq or Grok first, Gemini backup

Under Admin → AI & API settings, check saved keys, then confirm the monthly reserves with your existing admin password. Split mode limits each provider separately and disables OpenAI. GroqCloud (GPT-OSS 20B) and xAI Grok use separate credentials. A Groq key entered in the legacy Grok slot is only used for GroqCloud until a dedicated Groq entry exists. Drafts may send the same brief to Gemini when the primary provider is unavailable, out of allowance, or returns HTTP 400, 401, 402, 403, 429, 502, 503 or 504. Ambiguous transport failures do not retry. Order limits still apply to each attempt. Explicit Gemini drafts and provider-specific observations keep their chosen provider. These reserves do not control provider invoices. Set billing limits separately.
