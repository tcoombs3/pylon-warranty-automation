require("dotenv").config();

const express = require("express");
const app = express();

// ── Middleware ─────────────────────────────────────────────────────────
app.use(express.json());

// Simple request logger
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// ── Routes ────────────────────────────────────────────────────────────

// Pylon Custom App sidebar — Pylon calls GET /api/pylon-app
app.use("/api/pylon-app", require("./routes/pylonApp"));

// Warranty claim creation — POST /api/warranty-claim
app.use("/api/warranty-claim", require("./routes/warrantyClaim"));

// ── Health check ──────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    version: require("../package.json").version,
  });
});

// ── 404 fallback ──────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// ── Error handler ─────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error(`[server] Unhandled error: ${err.message}`);
  res.status(500).json({ error: "Internal server error" });
});

// ── Start ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🔧 Pylon Warranty Automation running on port ${PORT}`);
  console.log(`   Health:   http://localhost:${PORT}/health`);
  console.log(`   Sidebar:  http://localhost:${PORT}/api/pylon-app`);
  console.log(`   Claim:    POST http://localhost:${PORT}/api/warranty-claim`);
  console.log(`   Products: http://localhost:${PORT}/api/warranty-claim/products\n`);
});
