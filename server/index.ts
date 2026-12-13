import fs from "fs";
import path from "path";
import express from "express";
import cookieParser from "cookie-parser";
import { loadEnvLocalOnce } from "./env";
import { createAuthRouter } from "./routes/auth";
import { createAdminRouter } from "./routes/admin";
import { createCashierRouter } from "./routes/cashier";
import { createHardwareRouter } from "./routes/hardware";

loadEnvLocalOnce();

const app = express();
app.set("trust proxy", true);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

app.use(createAuthRouter());
app.use(createAdminRouter());
app.use(createCashierRouter());
app.use(createHardwareRouter());

const distDir = path.join(process.cwd(), "dist");
const indexHtml = path.join(distDir, "index.html");
const shouldServeStatic =
  process.env.NODE_ENV === "production" || process.env.SERVE_STATIC === "1";

if (shouldServeStatic && fs.existsSync(indexHtml)) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.path.startsWith("/api/") || req.path.startsWith("/auth/")) {
      return next();
    }
    return res.sendFile(indexHtml);
  });
}

const port = Number(process.env.API_PORT || process.env.PORT || 3001);
const server = app.listen(port, () => {
  console.log(`iComp API server http://localhost:${port} da ishga tushdi`);
});

process.on("SIGTERM", () => {
  server.close(() => process.exit(0));
});
process.on("SIGINT", () => {
  server.close(() => process.exit(0));
});
