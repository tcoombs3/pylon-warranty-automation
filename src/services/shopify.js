const fs = require("node:fs");
const path = require("node:path");

// ── Load GraphQL query files ──────────────────────────────────────────
const gqlDir = path.join(__dirname, "..", "graphql");

const FIND_CUSTOMER = fs.readFileSync(
  path.join(gqlDir, "findCustomer.graphql"),
  "utf-8"
);
const CREATE_CUSTOMER = fs.readFileSync(
  path.join(gqlDir, "createCustomer.graphql"),
  "utf-8"
);
const CREATE_DRAFT_ORDER = fs.readFileSync(
  path.join(gqlDir, "createDraftOrder.graphql"),
  "utf-8"
);
const SEND_INVOICE = fs.readFileSync(
  path.join(gqlDir, "sendInvoice.graphql"),
  "utf-8"
);

// ── Low-level GraphQL client ──────────────────────────────────────────

/**
 * Execute a Shopify Admin GraphQL query/mutation.
 * @param {string} query  – GraphQL document string
 * @param {object} variables
 * @returns {Promise<object>} – parsed JSON body
 */
async function shopifyGraphQL(query, variables = {}) {
  const { SHOPIFY_STORE_DOMAIN, SHOPIFY_ADMIN_API_TOKEN, SHOPIFY_API_VERSION } =
    process.env;

  if (!SHOPIFY_STORE_DOMAIN || !SHOPIFY_ADMIN_API_TOKEN) {
    throw new Error(
      "Missing SHOPIFY_STORE_DOMAIN or SHOPIFY_ADMIN_API_TOKEN in env"
    );
  }

  const version = SHOPIFY_API_VERSION || "2026-01";
  const url = `https://${SHOPIFY_STORE_DOMAIN}/admin/api/${version}/graphql.json`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": SHOPIFY_ADMIN_API_TOKEN,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Shopify API ${res.status}: ${text}`);
  }

  const json = await res.json();

  if (json.errors) {
    throw new Error(
      `Shopify GraphQL errors: ${JSON.stringify(json.errors, null, 2)}`
    );
  }

  return json.data;
}

// ── Customer operations ───────────────────────────────────────────────

/**
 * Search for an existing customer by email.
 * @param {string} email
 * @returns {Promise<object|null>} – customer node or null
 */
async function findCustomerByEmail(email) {
  const data = await shopifyGraphQL(FIND_CUSTOMER, {
    query: `email:${email}`,
  });

  const edges = data?.customers?.edges ?? [];
  return edges.length > 0 ? edges[0].node : null;
}

/**
 * Create a new Shopify customer.
 * @param {{ email: string, firstName?: string, lastName?: string, phone?: string }} input
 * @returns {Promise<object>} – created customer node
 */
async function createCustomer({ email, firstName, lastName, phone }) {
  const input = { email };
  if (firstName) input.firstName = firstName;
  if (lastName) input.lastName = lastName;
  if (phone) input.phone = phone;

  const data = await shopifyGraphQL(CREATE_CUSTOMER, { input });

  const errors = data?.customerCreate?.userErrors ?? [];
  if (errors.length > 0) {
    throw new Error(
      `Customer creation failed: ${errors.map((e) => e.message).join(", ")}`
    );
  }

  return data.customerCreate.customer;
}

/**
 * Find a customer by email, or create them if they don't exist.
 * @param {{ email: string, firstName?: string, lastName?: string, phone?: string }} params
 * @returns {Promise<object>} – customer node
 */
async function findOrCreateCustomer({ email, firstName, lastName, phone }) {
  const existing = await findCustomerByEmail(email);
  if (existing) {
    console.log(`[shopify] Found existing customer ${existing.id} for ${email}`);
    return existing;
  }

  console.log(`[shopify] No customer found for ${email}, creating...`);
  const created = await createCustomer({ email, firstName, lastName, phone });
  console.log(`[shopify] Created customer ${created.id}`);
  return created;
}

// ── Draft Order operations ────────────────────────────────────────────

/**
 * Create a draft order with a 100 % line-item discount and free shipping.
 *
 * @param {{
 *   customerId: string,
 *   variantId:  string,
 *   quantity:   number,
 *   note?:      string,
 *   shippingAddress?: object
 * }} params
 * @returns {Promise<object>} – draftOrder node
 */
async function createWarrantyDraftOrder({
  customerId,
  variantId,
  quantity,
  note,
  shippingAddress,
}) {
  const input = {
    customerId,
    note: note || "Warranty replacement",
    lineItems: [
      {
        variantId,
        quantity: quantity || 1,
        appliedDiscount: {
          title: "Warranty Replacement",
          description: "100% warranty discount — no charge",
          value: 100,
          valueType: "PERCENTAGE",
        },
      },
    ],
    shippingLine: {
      title: "Free Shipping — Warranty",
      price: 0,
    },
    // Tag for easy filtering in Shopify admin
    tags: ["warranty-replacement", "pylon-automated"],
  };

  // Shipping address is required for the shipping line to apply.
  // Use the customer's default address if none was supplied.
  if (shippingAddress) {
    input.shippingAddress = shippingAddress;
  }

  const data = await shopifyGraphQL(CREATE_DRAFT_ORDER, { input });

  const errors = data?.draftOrderCreate?.userErrors ?? [];
  if (errors.length > 0) {
    throw new Error(
      `Draft order creation failed: ${errors.map((e) => e.message).join(", ")}`
    );
  }

  const draftOrder = data.draftOrderCreate.draftOrder;
  console.log(`[shopify] Created draft order ${draftOrder.name} (${draftOrder.id})`);
  return draftOrder;
}

// ── Invoice ───────────────────────────────────────────────────────────

/**
 * Send the draft-order invoice email to the customer.
 *
 * @param {{
 *   draftOrderId: string,
 *   to?:          string,
 *   subject?:     string,
 *   customMessage?: string
 * }} params
 * @returns {Promise<object>} – draftOrder node after sending
 */
async function sendInvoice({ draftOrderId, to, subject, customMessage }) {
  const variables = { id: draftOrderId };

  // Optional: customise the invoice email
  if (to || subject || customMessage) {
    variables.email = {};
    if (to) variables.email.to = to;
    if (subject) variables.email.subject = subject;
    if (customMessage) variables.email.customMessage = customMessage;
  }

  const data = await shopifyGraphQL(SEND_INVOICE, variables);

  const errors = data?.draftOrderInvoiceSend?.userErrors ?? [];
  if (errors.length > 0) {
    throw new Error(
      `Invoice send failed: ${errors.map((e) => e.message).join(", ")}`
    );
  }

  const draftOrder = data.draftOrderInvoiceSend.draftOrder;
  console.log(`[shopify] Invoice sent for ${draftOrder.name}`);
  return draftOrder;
}

// ── Public API ────────────────────────────────────────────────────────

module.exports = {
  shopifyGraphQL,
  findCustomerByEmail,
  createCustomer,
  findOrCreateCustomer,
  createWarrantyDraftOrder,
  sendInvoice,
};
