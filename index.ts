import "dotenv/config";
import http from "http";
import path from "path";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import morgan from "morgan";
import mysql from "mysql2/promise";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { enqueueAccessLog } from "./src/pkg/requestLogQueue";
import { attachInboxSocket } from "./src/ws/inboxSocket";
import { connectMongo } from "./src/config/mongodb";
import { ensureAudioBucket, ensureTrackerBucket, ensureIssueAttachmentsBucket } from "./src/config/minio";

import { sql } from "drizzle-orm";
import swaggerSpec from "./src/swagger";
import routes from "./src/routes";
import { db, pool } from "./src/config/database";
import { renewWebhookChannelIfNeeded } from "./src/services/googleCalendar";
import * as weeklyReminder from "./src/services/weeklyReminder";
import * as shiftAutoClose from "./src/services/shiftAutoClose";
import * as logPartitions from "./src/pkg/maintainLogPartitions";
import errorHandler from "./src/middleware/errorHandler";
import { authenticate, requireRole } from "./src/middleware/auth";
import { RequestContext } from "./src/pkg/requestContext";
import { trace } from "./src/middleware/trace";
import { uploadPath } from "./src/pkg/uploads";
import { corsOptions, resolveTenant } from "./src/middleware/tenant";
import { MULTI_TENANT } from "./src/config/tenancy";
import { forEachTenant } from "./src/services/tenant.service";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const journal = require("./drizzle/migrations/meta/_journal.json") as { entries: Array<{ when: number; tag: string }> };

const REQUIRED_ENV = [
  "DB_HOST",
  "DB_USER",
  "DB_PASSWORD",
  "DB_NAME",
  "JWT_SECRET",
  "TWO_FACTOR_ENCRYPTION_KEY",
];
const missing = REQUIRED_ENV.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`✘ Missing required env vars: ${missing.join(", ")}`);
  console.error("  Copy .env.example to .env and fill in the values.");
  process.exit(1);
}
if (process.env.TWO_FACTOR_ENCRYPTION_KEY!.length !== 64) {
  console.error("✘ TWO_FACTOR_ENCRYPTION_KEY must be a 64-char hex string (32 bytes).");
  console.error('  Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
  process.exit(1);
}

const ENV = {
  PORT: process.env.PORT || "6002",
  DB_HOST: process.env.DB_HOST as string,
  DB_PORT: process.env.DB_PORT || "3306",
  DB_USER: process.env.DB_USER as string,
  DB_PASSWORD: process.env.DB_PASSWORD as string,
  DB_NAME: process.env.DB_NAME as string,
};

const app = express();

app.set("trust proxy", 1);
// Every route here serves live application state, not cacheable resources —
// Express's default ETag turns a plain GET into a conditional request the
// moment a client's HTTP cache holds any prior response for that exact URL,
// which can come back as a bodyless 304 for data that has since changed.
app.set("etag", false);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

// morgan.token("employee_id", (req) => {
//   const id = req.user?.id;
//   return id != null ? String(id) : null;
// });
// morgan.token("trace_id", (req) => {
//   return req.trace_id;
// });

app.use(
  morgan(
    (tokens, req, res) => {
      const ctx = res.locals.ctx as RequestContext | undefined;

      // Strip the query string — signed media-token URLs (tracker
      // screenshots, inbox audio) run well past the endpoint column's
      // 255-char limit, and a single oversized row fails the whole
      // batched insert, silently dropping everything flushed with it.
      // Also keeps short-lived auth tokens out of a persisted log table.
      const path = (tokens.url(req, res) ?? "").split("?")[0].slice(0, 255);

      enqueueAccessLog({
        traceId: ctx?.traceId ?? "-",
        employeeId: ctx?.employeeId ?? null,
        method: tokens.method(req, res),
        endpoint: path,
        responseStatus: Number(tokens.status(req, res)),
        responseDurationMs: Number(tokens["response-time"](req, res)),
        ipAddress: tokens["remote-addr"](req, res),
        requestTimestamp: new Date(),
        userAgent: tokens["user-agent"](req, res),
      }, ctx?.tenant);
      return null; // returning null/undefined suppresses Morgan's own console output
    },
    { skip: (req) => req.method === "OPTIONS" },
  ),
);

// credentials: true + an explicit/reflected origin (never "*") is required for the
// browser to actually send back the trustedDevice cookie set by the 2FA login flow.
app.use(cors(corsOptions({
  origin: process.env.FRONTEND_URL || true,
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization', 'x-trace-id'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
})));

// Checking a login or finding a file needs to know the company, which /api requests get below.
if (MULTI_TENANT) app.use("/uploads", trace, resolveTenant);
const serveUploads = (folder = ""): express.RequestHandler =>
  MULTI_TENANT
    ? (req, res, next) => express.static(uploadPath(folder))(req, res, next)
    : express.static(uploadPath(folder));
//for profile images -- no auth
app.use(
  "/uploads/profile/photo",
  serveUploads("profile/photo"),
);
//for other docs --require auth
app.use("/uploads", authenticate, serveUploads());

app.use(
  express.json({
    limit: "1mb",
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);
app.use(cookieParser());
app.use("/api", trace, resolveTenant, routes);

app.get("/api/health", (req, res) =>
  res.json({ status: "ok", timestamp: new Date() }),
);
app.use("/api/swagger", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use(errorHandler);

async function runMigrations() {
  const migrationsFolder = path.join(__dirname, "drizzle/migrations");
  await migrate(db, { migrationsFolder });

  // Verify every journal entry was actually recorded in the tracking table.
  // Drizzle's migrator silently no-ops when a tracking row has a bad timestamp,
  // so we double-check here and abort startup if anything is missing.
  const [rows] = await pool.query<mysql.RowDataPacket[]>("SELECT created_at FROM __drizzle_migrations");
  const appliedTimestamps = new Set(rows.map((row) => Number(row.created_at)));
  const missing = journal.entries.filter((entry) => !appliedTimestamps.has(entry.when));
  if (missing.length > 0) {
    const tags = missing.map((entry) => entry.tag).join(", ");
    throw new Error(
      `Migration tracking is out of sync — never actually applied: ${tags}. ` +
        `Check __drizzle_migrations for a row with a bad created_at.`,
    );
  }

  console.log(`✔ Migrations          →  up to date (${journal.entries.length} applied)`);
}

async function start() {
  try {
    await forEachTenant(() => db.execute(sql`SELECT 1`));
    console.log(
      MULTI_TENANT
        ? "✔ Databases connected →  one per company"
        : `✔ Database connected  →  ${ENV.DB_HOST}:${ENV.DB_PORT} / ${ENV.DB_NAME}`,
    );
  } catch (err: any) {
    console.error("✘ Database connection failed");
    console.error(`  Host     : ${ENV.DB_HOST}:${ENV.DB_PORT}`);
    console.error(`  Database : ${ENV.DB_NAME}`);
    console.error(`  User     : ${ENV.DB_USER}`);
    console.error(`  Error    : ${err.message}`);
    process.exit(1);
  }

  try {
    await forEachTenant(runMigrations);
  } catch (err: any) {
    console.error("✘ Migration failed:", err.message);
    process.exit(1);
  }

  await connectMongo();
  await ensureAudioBucket().catch((err: Error) =>
    console.warn("[minio] Bucket init skipped:", err.message),
  );
  await ensureTrackerBucket().catch((err: Error) =>
    console.warn("[minio] Tracker bucket init skipped:", err.message),
  );
  await ensureIssueAttachmentsBucket().catch((err: Error) =>
    console.warn("[minio] Issue attachments bucket init skipped:", err.message),
  );

  const httpServer = http.createServer(app);

  /* Attach Socket.IO for Inbox real-time events */
  const io = attachInboxSocket(httpServer);
  app.set('io', io);
  console.log(`✔ Inbox WebSocket     →  ws://localhost:${ENV.PORT}/ws/inbox`);

  httpServer.listen(ENV.PORT, () => {
    console.log(`✔ Backend running     →  http://localhost:${ENV.PORT}`);
    console.log(
      `✔ Swagger UI          →  http://localhost:${ENV.PORT}/api/swagger`,
    );
  });

  forEachTenant(renewWebhookChannelIfNeeded).catch((err: Error) =>
    console.warn("[google] Channel renewal skipped:", err.message),
  );
  setInterval(
    () => {
      forEachTenant(renewWebhookChannelIfNeeded).catch((err: Error) =>
        console.warn("[google] Channel renewal failed:", err.message),
      );
    },
    12 * 60 * 60 * 1000,
  );

  weeklyReminder.start();
  shiftAutoClose.start();
  logPartitions.start();
}

start();
