const express = require("express");
const router = express.Router();

const pylon = require("../services/pylon");
const { listProducts } = require("../config/productMap");

/**
 * GET /api/pylon-app
 *
 * This is the endpoint Pylon calls to render the Custom App sidebar card.
 * Pylon sends issue context as query parameters:
 *   ?issue_id=iss_abc123&account_id=acc_xyz&contact_id=con_456
 *
 * We return a JSON component tree that Pylon renders natively.
 * Docs: https://docs.usepylon.com/pylon-docs/developer/custom-apps
 */
router.get("/", async (req, res) => {
  try {
    const { issue_id, contact_id } = req.query;

    // ── Gather context from Pylon ─────────────────────────────────
    let contactEmail = null;
    let contactName = null;

    if (contact_id) {
      try {
        const contact = await pylon.getContact(contact_id);
        contactEmail = contact?.email ?? null;
        contactName = [contact?.first_name, contact?.last_name]
          .filter(Boolean)
          .join(" ");
      } catch {
        // Contact lookup failed — not critical
      }
    }

    // ── Build the product list for display ─────────────────────────
    const products = listProducts();
    const productListText = products
      .map((p) => `• ${p.key} — ${p.name}`)
      .join("\n");

    // ── Build Pylon Custom App component tree ─────────────────────
    const components = [
      {
        type: "card",
        title: "Warranty Claim",
        components: [
          // Show customer context if available
          ...(contactEmail
            ? [
                {
                  type: "text",
                  label: "Customer",
                  value: contactName
                    ? `${contactName} (${contactEmail})`
                    : contactEmail,
                },
              ]
            : [
                {
                  type: "text",
                  label: "Customer",
                  value: "No contact email found — will need to provide one",
                },
              ]),

          // Show available products
          {
            type: "text",
            label: "Available Products",
            value: productListText,
          },

          // Status
          ...(issue_id
            ? [
                {
                  type: "badge",
                  label: "Status",
                  value: "Ready",
                  color: "green",
                },
              ]
            : [
                {
                  type: "badge",
                  label: "Status",
                  value: "No issue context",
                  color: "yellow",
                },
              ]),

          { type: "divider" },

          // Action button — triggers the warranty claim creation
          {
            type: "button",
            label: "Create Warranty Claim",
            style: "primary",
            action: {
              type: "webhook",
              url: `${getBaseUrl()}/api/warranty-claim`,
              method: "POST",
              body: {
                pylonIssueId: issue_id || null,
                customerEmail: contactEmail || "",
                productKey: products.length > 0 ? products[0].key : "",
                quantity: 1,
              },
            },
          },

          // Link to the full product list endpoint
          {
            type: "link",
            label: "View product mapping →",
            url: `${getBaseUrl()}/api/warranty-claim/products`,
          },
        ],
      },
    ];

    return res.json({ components });
  } catch (err) {
    console.error(`[pylon-app] Error building sidebar: ${err.message}`);

    // Return an error card so the agent sees something helpful
    return res.json({
      components: [
        {
          type: "card",
          title: "Warranty Claim — Error",
          components: [
            {
              type: "text",
              label: "Error",
              value: err.message,
            },
            {
              type: "badge",
              label: "Status",
              value: "Error",
              color: "red",
            },
          ],
        },
      ],
    });
  }
});

/**
 * Derive the public base URL from env or request context.
 * In production this should always be set explicitly in env.
 */
function getBaseUrl() {
  if (process.env.BASE_URL) return process.env.BASE_URL;
  const port = process.env.PORT || 3000;
  return `http://localhost:${port}`;
}

module.exports = router;
