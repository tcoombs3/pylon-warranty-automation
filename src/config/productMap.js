/**
 * Maps Mysa device model identifiers to their Shopify product variant IDs.
 *
 * HOW TO FIND VARIANT IDs:
 *   1. Shopify Admin → Products → select product → select variant
 *   2. The URL will contain the variant ID, e.g. /variants/12345678901234
 *   3. Prefix with "gid://shopify/ProductVariant/" for GraphQL
 *
 * Update this map whenever new products are added to the Shopify store.
 */

const PRODUCT_MAP = {
  // ── Baseboard Heaters ─────────────────────────────
  "MYSA-V2-BB": {
    name: "Mysa for Baseboard Heaters V2",
    variantId: "gid://shopify/ProductVariant/REPLACE_ME",
  },
  "MYSA-V3-BB": {
    name: "Mysa for Baseboard Heaters V3",
    variantId: "gid://shopify/ProductVariant/REPLACE_ME",
  },

  // ── In-Floor Heating ──────────────────────────────
  "MYSA-V2-IF": {
    name: "Mysa for In-Floor Heating",
    variantId: "gid://shopify/ProductVariant/REPLACE_ME",
  },

  // ── Mini Split / Heat Pump ────────────────────────
  "MYSA-AC": {
    name: "Mysa for Mini Splits & Window AC",
    variantId: "gid://shopify/ProductVariant/REPLACE_ME",
  },

  // ── Mysa Lite ─────────────────────────────────────
  "MYSA-LITE": {
    name: "Mysa Lite",
    variantId: "gid://shopify/ProductVariant/REPLACE_ME",
  },
};

/**
 * Look up a product by its model key.
 * @param {string} modelKey – e.g. "MYSA-V2-BB"
 * @returns {{ name: string, variantId: string } | null}
 */
function getProduct(modelKey) {
  return PRODUCT_MAP[modelKey] ?? null;
}

/**
 * Returns all product keys for building dropdowns / selection UIs.
 * @returns {Array<{ key: string, name: string }>}
 */
function listProducts() {
  return Object.entries(PRODUCT_MAP).map(([key, val]) => ({
    key,
    name: val.name,
  }));
}

module.exports = { PRODUCT_MAP, getProduct, listProducts };
