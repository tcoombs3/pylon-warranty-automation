# Pylon Warranty Automation

A backend service that adds a **"Create Warranty Claim"** button to the Pylon issue sidebar. When clicked, it automates the full Shopify warranty replacement flow:

1. **Find or create** the customer in Shopify by email
2. **Create a draft order** with the selected product and quantity
3. **Apply a 100% discount** (product cost = $0)
4. **Set free shipping** ($0)
5. **Send the invoice** to the customer via email

Results are written back to the Pylon issue as custom fields and an internal note.

---

## Quick Start

```bash
# 1. Clone the repo
git clone https://github.com/tcoombs3/pylon-warranty-automation.git
cd pylon-warranty-automation

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env with your Shopify and Pylon credentials

# 4. Update product mapping
# Edit src/config/productMap.js with your real Shopify variant IDs

# 5. Start the server
npm run dev     # development (auto-restart on changes)
npm start       # production
```

The server starts on `http://localhost:3000` by default.

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Health check |
| `GET` | `/api/pylon-app` | Pylon Custom App sidebar (returns JSON component tree) |
| `POST` | `/api/warranty-claim` | Create a warranty claim (full flow) |
| `GET` | `/api/warranty-claim/products` | List available products |

### POST /api/warranty-claim

```json
{
  "pylonIssueId": "iss_abc123",
  "customerEmail": "jane@example.com",
  "firstName": "Jane",
  "lastName": "Doe",
  "productKey": "MYSA-V2-BB",
  "quantity": 1,
  "shippingAddress": {
    "firstName": "Jane",
    "lastName": "Doe",
    "address1": "123 Main St",
    "city": "Ottawa",
    "province": "ON",
    "country": "CA",
    "zip": "K1A 0B1"
  }
}
```

---

## Pylon Setup

1. Go to **Pylon Settings → Apps → Create App**
2. Set the API endpoint to: `https://your-deployed-url.com/api/pylon-app`
3. Pylon will call this endpoint with `?issue_id=...&contact_id=...`
4. The sidebar renders a card with customer info and a **"Create Warranty Claim"** button

---

## Shopify Requirements

- **API Version:** 2026-01
- **Access Scopes:** `write_customers`, `write_draft_orders`, `read_products`
- Create a [custom app](https://shopify.dev/docs/apps/build/authentication/access-tokens/generate-app-access-tokens-admin) in Shopify Admin to get the API token

---

## Project Structure

```
src/
├── index.js                 # Express server entry point
├── routes/
│   ├── pylonApp.js          # GET — Pylon sidebar component tree
│   └── warrantyClaim.js     # POST — full warranty claim flow
├── services/
│   ├── shopify.js           # Shopify GraphQL client + all mutations
│   └── pylon.js             # Pylon API client + webhook verification
├── graphql/
│   ├── findCustomer.graphql
│   ├── createCustomer.graphql
│   ├── createDraftOrder.graphql
│   └── sendInvoice.graphql
└── config/
    └── productMap.js        # Device model → Shopify variant ID mapping
```

---

## Environment Variables

| Variable | Description |
|----------|-------------|
| `SHOPIFY_STORE_DOMAIN` | Your Shopify store domain (e.g. `mysa-inc.myshopify.com`) |
| `SHOPIFY_ADMIN_API_TOKEN` | Shopify Admin API access token |
| `SHOPIFY_API_VERSION` | API version (default: `2026-01`) |
| `PYLON_API_TOKEN` | Pylon API token for reading/writing issue data |
| `PYLON_WEBHOOK_SECRET` | HMAC secret to verify incoming Pylon webhooks |
| `PORT` | Server port (default: `3000`) |
| `BASE_URL` | Public URL of this service (used in Pylon webhook URLs) |
