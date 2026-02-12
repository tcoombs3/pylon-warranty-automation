/**
 * Pylon API client.
 *
 * Used to read issue/contact context and write back results
 * (e.g. Shopify draft order ID) to Pylon custom fields.
 *
 * Docs: https://docs.usepylon.com/pylon-docs/developer/api
 */

const PYLON_BASE = "https://api.usepylon.com";

/**
 * Make an authenticated request to the Pylon API.
 */
async function pylonFetch(path, options = {}) {
  const token = process.env.PYLON_API_TOKEN;
  if (!token) throw new Error("Missing PYLON_API_TOKEN in env");

  const url = `${PYLON_BASE}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Pylon API ${res.status}: ${text}`);
  }

  return res.json();
}

// ── Read operations ───────────────────────────────────────────────────

/**
 * Get a Pylon issue by ID.
 * @param {string} issueId
 * @returns {Promise<object>}
 */
async function getIssue(issueId) {
  return pylonFetch(`/issues/${issueId}`);
}

/**
 * Get a Pylon contact by ID.
 * @param {string} contactId
 * @returns {Promise<object>}
 */
async function getContact(contactId) {
  return pylonFetch(`/contacts/${contactId}`);
}

// ── Write operations ──────────────────────────────────────────────────

/**
 * Update custom fields on a Pylon issue.
 *
 * Use this to write back the Shopify draft order ID, invoice URL, etc.
 *
 * @param {string} issueId
 * @param {Record<string, any>} customFields – key/value pairs to set
 * @returns {Promise<object>}
 */
async function updateIssueCustomFields(issueId, customFields) {
  return pylonFetch(`/issues/${issueId}`, {
    method: "PATCH",
    body: JSON.stringify({ custom_fields: customFields }),
  });
}

/**
 * Add an internal note / comment to a Pylon issue.
 * Useful for logging what the automation did.
 *
 * @param {string} issueId
 * @param {string} body – markdown-formatted note
 * @returns {Promise<object>}
 */
async function addIssueNote(issueId, body) {
  return pylonFetch(`/issues/${issueId}/notes`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

// ── Webhook signature verification ───────────────────────────────────

const crypto = require("node:crypto");

/**
 * Verify that an incoming request was signed by Pylon.
 *
 * @param {string} rawBody   – the raw request body string
 * @param {string} signature – value of the X-Pylon-Signature header
 * @returns {boolean}
 */
function verifyWebhookSignature(rawBody, signature) {
  const secret = process.env.PYLON_WEBHOOK_SECRET;
  if (!secret) {
    console.warn("[pylon] PYLON_WEBHOOK_SECRET not set — skipping verification");
    return true; // allow in dev; enforce in production
  }

  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  return crypto.timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(signature, "hex")
  );
}

module.exports = {
  getIssue,
  getContact,
  updateIssueCustomFields,
  addIssueNote,
  verifyWebhookSignature,
};
