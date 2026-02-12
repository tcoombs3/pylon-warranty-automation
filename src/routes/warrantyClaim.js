const express = require("express");
const router = express.Router();

const shopify = require("../services/shopify");
const pylon = require("../services/pylon");
const { getProduct, listProducts } = require("../config/productMap");

/**
 * POST /api/warranty-claim
 *
 * Called when the CSP agent clicks "Create Warranty Claim" in Pylon.
 *
 * Expected JSON body:
 * {
 *   "pylonIssueId":  "iss_abc123",          // Pylon issue ID
 *   "customerEmail":  "jane@example.com",    // required
 *   "firstName":      "Jane",                // optional – used if creating customer
 *   "lastName":       "Doe",                 // optional
 *   "phone":          "+16135551234",         // optional
 *   "productKey":     "MYSA-V2-BB",          // key from productMap
 *   "quantity":       1,                      // defaults to 1
 *   "shippingAddress": {                      // optional – falls back to customer default
 *     "firstName": "Jane",
 *     "lastName":  "Doe",
 *     "address1":  "123 Main St",
 *     "city":      "Ottawa",
 *     "province":  "ON",
 *     "country":   "CA",
 *     "zip":       "K1A 0B1"
 *   }
 * }
 *
 * Response:
 * {
 *   "success": true,
 *   "draftOrderName": "#D1234",
 *   "draftOrderId":   "gid://shopify/DraftOrder/...",
 *   "invoiceUrl":     "https://...",
 *   "customerId":     "gid://shopify/Customer/...",
 *   "totalPrice":     "0.00"
 * }
 */
router.post("/", async (req, res) => {
  try {
    const {
      pylonIssueId,
      customerEmail,
      firstName,
      lastName,
      phone,
      productKey,
      quantity = 1,
      shippingAddress,
    } = req.body;

    // ── Validate required fields ────────────────────────────────────
    if (!customerEmail) {
      return res.status(400).json({ error: "customerEmail is required" });
    }
    if (!productKey) {
      return res.status(400).json({ error: "productKey is required" });
    }

    const product = getProduct(productKey);
    if (!product) {
      return res.status(400).json({
        error: `Unknown productKey "${productKey}". Valid keys: ${listProducts()
          .map((p) => p.key)
          .join(", ")}`,
      });
    }

    console.log(
      `[warranty] Starting claim: ${customerEmail} / ${productKey} x${quantity}` +
        (pylonIssueId ? ` (Pylon ${pylonIssueId})` : "")
    );

    // ── Step 1: Find or create the Shopify customer ─────────────────
    const customer = await shopify.findOrCreateCustomer({
      email: customerEmail,
      firstName,
      lastName,
      phone,
    });

    // Determine shipping address: explicit > customer default
    let resolvedAddress = shippingAddress;
    if (!resolvedAddress && customer.defaultAddress) {
      resolvedAddress = {
        firstName: customer.defaultAddress.firstName,
        lastName: customer.defaultAddress.lastName,
        address1: customer.defaultAddress.address1,
        address2: customer.defaultAddress.address2,
        city: customer.defaultAddress.city,
        province: customer.defaultAddress.province,
        country: customer.defaultAddress.country,
        zip: customer.defaultAddress.zip,
        phone: customer.defaultAddress.phone,
      };
    }

    if (!resolvedAddress) {
      return res.status(400).json({
        error:
          "No shipping address provided and customer has no default address on file. " +
          "Please provide a shippingAddress in the request body.",
      });
    }

    // ── Step 2: Create draft order (100% discount + free shipping) ──
    const draftOrder = await shopify.createWarrantyDraftOrder({
      customerId: customer.id,
      variantId: product.variantId,
      quantity,
      note: pylonIssueId
        ? `Warranty replacement — Pylon Ticket #${pylonIssueId}`
        : "Warranty replacement — manual",
      shippingAddress: resolvedAddress,
    });

    // ── Step 3: Send the invoice ────────────────────────────────────
    const invoiceResult = await shopify.sendInvoice({
      draftOrderId: draftOrder.id,
      subject: "Your Mysa Warranty Replacement Order",
      customMessage:
        "We've created a warranty replacement order for you at no charge. " +
        "Please click the link below to confirm your shipping details and complete the order.",
    });

    // ── Step 4: Write results back to Pylon ─────────────────────────
    if (pylonIssueId) {
      try {
        await pylon.updateIssueCustomFields(pylonIssueId, {
          shopify_draft_order: draftOrder.name,
          shopify_invoice_url: draftOrder.invoiceUrl,
          warranty_product: product.name,
          warranty_status: "invoice_sent",
        });

        await pylon.addIssueNote(
          pylonIssueId,
          `**Warranty Claim Created**\n\n` +
            `- Draft Order: ${draftOrder.name}\n` +
            `- Product: ${product.name} x${quantity}\n` +
            `- Customer: ${customerEmail}\n` +
            `- Total: $${draftOrder.totalPriceSet?.shopMoney?.amount ?? "0.00"}\n` +
            `- Invoice sent to customer\n` +
            `- [View Invoice](${draftOrder.invoiceUrl})`
        );

        console.log(`[warranty] Updated Pylon issue ${pylonIssueId}`);
      } catch (pylonErr) {
        // Don't fail the whole request if Pylon update fails
        console.error(`[warranty] Failed to update Pylon: ${pylonErr.message}`);
      }
    }

    // ── Respond ─────────────────────────────────────────────────────
    const result = {
      success: true,
      draftOrderName: draftOrder.name,
      draftOrderId: draftOrder.id,
      invoiceUrl: draftOrder.invoiceUrl,
      customerId: customer.id,
      customerEmail: customer.email,
      totalPrice: draftOrder.totalPriceSet?.shopMoney?.amount ?? "0.00",
      product: product.name,
      quantity,
    };

    console.log(`[warranty] Claim complete: ${draftOrder.name}`);
    return res.json(result);
  } catch (err) {
    console.error(`[warranty] Error: ${err.message}`);
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/warranty-claim/products
 *
 * Returns the list of available products for the dropdown.
 */
router.get("/products", (_req, res) => {
  res.json(listProducts());
});

module.exports = router;
