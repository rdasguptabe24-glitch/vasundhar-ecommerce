# Vasundhara

An Indian ethnic wear storefront with a shared Node.js service for the catalogue, shopper accounts, order tracking and staff tools. The frontend uses HTML, CSS and browser JavaScript. Express and Mongoose serve the API, MongoDB stores inventory and orders, and Razorpay handles online payments.

## Run locally

Use Node.js 24 and a MongoDB replica set, such as an isolated Atlas development cluster. Order settlement uses multi-document transactions. The server checks the database topology before accepting traffic.

```sh
cd backend
npm ci
cp .env.example .env
node -p "require('node:crypto').randomBytes(48).toString('hex')"
```

On Windows PowerShell use `Copy-Item .env.example .env`. Paste the generated random value into JWT_SECRET in the local environment file. Set MONGO_URI to the development database connection string including the database name. Keep credentials out of Git and browser scripts.

```sh
npm start
```

Open [the store](http://localhost:5000/) and [the health check](http://localhost:5000/health). Serve the HTML and API from the same origin. Opening the pages from disk or publishing only the HTML to a static host will break API requests.

| Variable | Purpose |
| --- | --- |
| MONGO_URI | Required connection string for a transaction-capable MongoDB deployment |
| JWT_SECRET | Required random signing key of at least 32 characters |
| PORT | Defaults to 5000. Use the platform-provided port in production |
| RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET | Matching checkout credentials for one payment environment |
| RAZORPAY_LIVE_ENABLED | Set to `true` only for approved live transactions using live keys |
| RAZORPAY_WEBHOOK_SECRET | Separate secret configured for the capture webhook |
| TRUST_PROXY_HOPS | Leave unset for direct connections. Set only to the verified proxy hop count for the hosting topology |

Without all three payment settings the store runs with checkout disabled. The health endpoint reports database connectivity and whether the payment client is configured. It does not validate provider credentials.

## First catalogue

1. Register a dedicated staff account at `/signup.html`. Verify the account owner and database before granting privileges.
2. In the selected database, use the staff member's actual ID in mongosh. Check that exactly one account matched.

   ```js
   db.users.updateOne({ _id: ObjectId("REPLACE_WITH_STAFF_ID") }, { $set: { role: "admin" } })
   ```

3. Sign in again and open `/admin.html`. Add a product with a category, positive whole-rupee price, stock and a JPEG, PNG or WebP image up to 5 MB. New images are converted to WebP and saved in MongoDB. Existing files in `backend/uploads` remain readable.
4. Use a separate customer account to check the shop, saved items, bag and order history. The wishlist and bag are stored on the current browser. No sample products are automatically added.

## Checkout and fulfilment

The server reloads prices and stock for each checkout. ELEGANCE10 gives 10% off the merchandise subtotal rounded to whole rupees. Shipping is ₹150 below ₹2,499 and free from ₹2,499 before discount. Delivery fields currently accept Indian addresses.

| Stage | Behaviour |
| --- | --- |
| Pending | A Razorpay order exists. Abandoned checkouts can remain pending. Do not dispatch them. |
| Paid | A capture matched the saved order, currency and amount. Inventory was deducted once. |
| Review | Payment was captured after stock became unavailable. Reconcile manually with the customer and payment provider before fulfilment or refund. |
| Processing → Shipped → Delivered | Staff can advance verified orders one step at a time from `/admin-orders.html`. |

Stock is checked at checkout and deducted at capture. There is no advance reservation or automated refund. The dashboard shows gross captured amounts, including Review orders. It excludes legacy records without a verified payment timestamp. Reconcile historical payments separately.

## Test

From the backend directory run `npm test` and `npm audit --omit=dev`. The suite starts a disposable MongoDB 7.0.24 replica set and uses a simulated Razorpay client. Its first run downloads a MongoDB binary. It exercises authorisation, pricing, signed callbacks and webhooks, duplicate notifications, competing purchases, uploads and stock edits. It does not contact the live store.

## Stage on Railway

Test keys allow only admins to check out. Test orders go to `test_orders` and never affect inventory, sales, or fulfilment. Use fictitious delivery information. On Netlify use `/api/webhooks/razorpay` for the capture webhook.

1. Back up the existing database and any uploads outside Git. Use a separate Railway staging service, database and Razorpay test credentials. Connect this repository at its root. The [Dockerfile](Dockerfile) builds both storefront and API. [railway.json](railway.json) selects the Docker build and checks `/health`. Clear any previous backend-only root or custom start command.
2. Configure the environment variables in the service. Allow the service to reach MongoDB using restricted network access. Deploy, enable an HTTPS domain and verify `/health` returns HTTP 200. Check the proxy configuration before relying on per-IP rate limits.
3. Enable automatic capture in Razorpay test mode. Register `https://YOUR-STAGING-DOMAIN/webhooks/razorpay` for `payment.captured` with the matching webhook secret. Follow the [checkout guide](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [webhook validation guide](https://razorpay.com/docs/webhooks/validate-test/).
4. Test a successful payment, dismissal, failed payment and duplicate webhook. Verify the amount in Razorpay, order history, inventory and staff dashboard. Confirm an order still settles if the browser closes before the callback.
5. Before launch, check existing product stock, prices, categories, image paths, legacy orders and case-insensitive email duplicates. Confirm store contact details, shipping rules, return terms, privacy disclosures and tax handling. The contact link opens an email draft. Set up monitoring, backup recovery and a process for pending payments, stock reviews and refunds.
6. After staging approval, deploy the reviewed commit with separate production variables and webhook. Keep the prior deployment available. If settlement fails, disable new checkout, retain webhook processing and reconcile captured payments against the database before rollback. Never restore an old inventory snapshot over newer payments.

For a local container check, build from the repository root with `docker build -t vasundhara .` and run `docker run --rm --env-file backend/.env -p 5000:5000 vasundhara` with a database reachable from the container.

### Verify a release candidate

Run `npm run smoke` from `backend` to launch the production entry point against a temporary replica set. This verifies database readiness, HTML pages, local assets, the empty catalogue and private file boundaries with checkout disabled. It requires no store credentials.

On a Linux Docker host, build the same image used for deployment from the repository root and run the identical checks inside the container network.

```sh
docker build -t vasundhara-check .
cd backend
npm run smoke -- --docker
```

The Docker check uses Linux host networking so the container can reach the disposable MongoDB instance on loopback. The GitHub Actions workflow runs the integration suite, Docker checks and a production dependency audit on pushes to main or store-improvements and pull requests targeting main. These checks do not deploy the store.

## Free Render preview

[Deploy this branch to Render](https://render.com/deploy?repo=https://github.com/rdasguptabe24-glitch/vasundhar-ecommerce/tree/store-improvements)

1. Create a separate preview database on MongoDB Atlas. Grant the app user read and write permissions only on that database. Include the database name in the connection string.
2. Open the link and verify the Free plan and Singapore region. Enter the connection string in Render's MONGO_URI field. Render generates JWT_SECRET. Leave payment credentials unset.
3. Add the service's outbound IP ranges to the Atlas IP access list using [Render's Atlas connection guide](https://render.com/docs/connect-to-mongodb-atlas). If the first startup failed while waiting for network access, redeploy after saving the ranges.
4. Visit the assigned service URL and check that /health returns connected true and checkout false. The catalogue starts empty on a fresh database. Follow the First catalogue section above to add sample inventory.

The preview is public. Use fictitious data. Deploy updates manually. Free services sleep when idle, so use an always-on service before accepting real payments.

## Netlify Free preview

Import this existing repository on Netlify and select the **netlify-free** branch. Use the Free plan. The root netlify.toml sets the base to backend, the build command to node scripts/build-static.js, the publish folder to dist and the functions folder to functions. Publishing only the static folder manually will leave the API unavailable.

Set MONGO_URI and JWT_SECRET as private runtime environment variables in Netlify before deployment. Use a separate MongoDB Atlas Free database with a dedicated database user. Configure Atlas network access for your function environment. Verify connectivity before using real data. Generate the signing key locally as shown above. Leave the payment keys unset.

After deploying, check /api/health for connected true and checkout false. Add inventory through the admin panel. Use images up to 4 MB. The API runs in serverless functions with per-instance rate limiting. Free usage is capped, so monitor the project's credit usage and keep this deployment for preview purposes.

### Admin password recovery

Open /admin-reset.html on the production site. Enter the admin email and keep the tab open. Only approve a value generated in your own tab. Set ADMIN_RESET_APPROVAL for production Functions in Netlify and deploy. Within 30 minutes return to the original tab, set a new password, then remove the variable and redeploy. A successful reset consumes the approval and invalidates older sessions for that account. The browser keeps a random nonce in tab storage. The deployment receives only its email-bound, time-bound digest as configuration. No email delivery is required.

### Order confirmations

Sending defaults to off. Set the following only in Netlify production Functions and deploy to apply changes. Keep the provider key private.

* To test with Razorpay test keys, use a sending-only Resend API key in `RESEND_API_KEY`, the Resend account's email in `ORDER_TEST_INBOX`, and `ORDER_EMAIL_MODE=test`. Only that inbox receives simulated order confirmations from onboarding@resend.dev. Complete a new admin test purchase to trigger one. Opening Launch review never sends mail.
* For a separately approved production launch, verify a sending domain with Resend, supply a plain email address on it as `ORDER_EMAIL_FROM`, and use `ORDER_EMAIL_MODE=live` with live checkout enabled. The recipient is the purchasing account's email. Account email ownership is currently unverified. Address this before customer sending. Disclose the email provider and review retention before enabling.
* To disable, set `ORDER_EMAIL_MODE=off` and redeploy. Orders paid while off will not be backfilled. Review and pending orders never enqueue confirmations.

The payment transaction records the email state before sending. Checkout and signed capture notifications share one atomic claim and a stable provider idempotency key. The admin view shows accepted when Resend accepts a request, which does not guarantee inbox placement. If a send fails, another verified payment notification for that order can retry within 23 hours. There is no scheduled retry worker. Review failed or stuck sends manually against provider logs. Never ask the buyer to pay again for a missing email.
