import "dotenv/config";
import http from "http";
import path from "path";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import morgan from "morgan";
import { enqueueAccessLog } from "./src/pkg/requestLogQueue";
import { attachInboxSocket } from "./src/ws/inboxSocket";
import { connectMongo } from "./src/config/mongodb";
import { ensureAudioBucket, ensureTrackerBucket, ensureIssueAttachmentsBucket, ensureInboxAttachmentsBucket } from "./src/config/minio";

import { sql } from "drizzle-orm";
import { docsRouter } from "./src/openapi/docs.routes";
import routes from "./src/routes";
import { db } from "./src/config/database";
import { renewWebhookChannelIfNeeded } from "./src/services/googleCalendar";
import * as meetingRoomScheduler from "./src/services/meetingRoomScheduler";
import * as weeklyReminder from "./src/services/weeklyReminder";
import * as shiftAutoClose from "./src/services/shiftAutoClose";
import * as logPartitions from "./src/pkg/maintainLogPartitions";
import errorHandler from "./src/middleware/errorHandler";
import { authenticate, requireRole } from "./src/middleware/auth";
import { RequestContext } from "./src/pkg/requestContext";
import { trace } from "./src/middleware/trace";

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
    // This is a JSON API — no HTML is served, so a strict CSP is unnecessary.
    // The /uploads/profile/photo static route serves images consumed by the
    // frontend origin, which enforces its own CSP. Keeping this disabled
    // avoids blocking legitimate cross-origin image fetches.
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
    // Prevent browsers from MIME-sniffing responses away from the declared Content-Type
    noSniff: true,
    // Disallow iframe embedding of API responses
    frameguard: { action: "deny" },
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

      // When the client drops the connection before a response is sent (React Query
      // cancelling a request, navigating away), morgan's status and response-time tokens
      // are undefined. Number(undefined) is NaN, which MySQL rejects, failing the whole
      // batch. Log those as 499 ("client closed request") with no duration.
      const status = Number(tokens.status(req, res));
      const duration = Number(tokens["response-time"](req, res));

      enqueueAccessLog({
        traceId: ctx?.traceId ?? "-",
        employeeId: ctx?.employeeId ?? null,
        method: tokens.method(req, res),
        endpoint: path,
        responseStatus: Number.isFinite(status) ? status : 499,
        responseDurationMs: Number.isFinite(duration) ? Math.round(duration) : null,
        ipAddress: tokens["remote-addr"](req, res),
        requestTimestamp: new Date(),
        userAgent: tokens["user-agent"](req, res),
      });
      return null; // returning null/undefined suppresses Morgan's own console output
    },
    { skip: (req) => req.method === "OPTIONS" },
  ),
);

// credentials: true + an explicit/reflected origin (never "*") is required for the
// browser to actually send back the trustedDevice cookie set by the 2FA login flow.
//
// CORS origin resolution order:
//   1. FRONTEND_URL env var (single origin, e.g. production domain)
//   2. CORS_EXTRA_ORIGINS env var (comma-separated list of additional origins)
//   3. Any localhost / 127.x / 192.168.x.x / 10.x.x.x origin is always allowed
//      so LAN devices and dev machines can reach the API without touching .env.
const _pinnedOrigin = process.env.FRONTEND_URL;
const _extraOrigins = (process.env.CORS_EXTRA_ORIGINS ?? '')
  .split(',').map(s => s.trim()).filter(Boolean);

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true; // non-browser requests (curl, mobile, Postman)
  if (_pinnedOrigin && origin === _pinnedOrigin) return true;
  if (_extraOrigins.includes(origin)) return true;
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === 'localhost' ||
      /^127\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^10\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
    );
  } catch { return false; }
}

app.use(cors({
  origin: (origin, cb) => cb(null, isAllowedOrigin(origin) ? (origin ?? true) : false),
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization', 'x-trace-id'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
}));

const uploadsDir = path.join(process.cwd(), "uploads");
//for profile images -- no auth
app.use(
  "/uploads/profile/photo",
  express.static(path.join(uploadsDir, "profile/photo")),
);
//for other docs --require auth
app.use("/uploads", authenticate, express.static(uploadsDir));

app.use(
  express.json({
    limit: "1mb",
    verify: (req: any, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);
app.use(cookieParser());
app.use("/api", trace, routes);

app.get("/api/health", (req, res) =>
  res.json({ status: "ok", timestamp: new Date() }),
);
// zod-to-openapi docs — see src/openapi/modules.ts for the full set of registered modules.
app.use("/api/swagger", docsRouter);

app.use(errorHandler);

async function start() {
  try {
    await db.execute(sql`SELECT 1`);
    console.log(
      `✔ Database connected  →  ${ENV.DB_HOST}:${ENV.DB_PORT} / ${ENV.DB_NAME}`,
    );
  } catch (err: any) {
    console.error("✘ Database connection failed");
    console.error(`  Host     : ${ENV.DB_HOST}:${ENV.DB_PORT}`);
    console.error(`  Database : ${ENV.DB_NAME}`);
    console.error(`  User     : ${ENV.DB_USER}`);
    console.error(`  Error    : ${err.message}`);
    process.exit(1);
  }

  await connectMongo()
    .then(() => console.log("✔ MongoDB connected"))
    .catch((err: Error) => console.log("✘ MongoDB connection failed:", err.message));
  await ensureAudioBucket().catch((err: Error) =>
    console.warn("[minio] Bucket init skipped:", err.message),
  );
  await ensureTrackerBucket().catch((err: Error) =>
    console.warn("[minio] Tracker bucket init skipped:", err.message),
  );
  await ensureIssueAttachmentsBucket().catch((err: Error) =>
    console.warn("[minio] Issue attachments bucket init skipped:", err.message),
  );
  await ensureInboxAttachmentsBucket().catch((err: Error) =>
    console.warn("[minio] Inbox attachments bucket init skipped:", err.message),
  );

  const httpServer = http.createServer(app);

  /* Attach Socket.IO for Inbox real-time events */
  const io = attachInboxSocket(httpServer);
  app.set('io', io);
  meetingRoomScheduler.setIo(io);
  console.log(`✔ Inbox WebSocket     →  ws://localhost:${ENV.PORT}/ws/inbox`);

  httpServer.listen(ENV.PORT, () => {
    console.log(`✔ Backend running     →  http://localhost:${ENV.PORT}`);
    console.log(
      `✔ API docs            →  http://localhost:${ENV.PORT}/api/swagger`,
    );
  });

  renewWebhookChannelIfNeeded().catch((err: Error) =>
    console.warn("[google] Channel renewal skipped:", err.message),
  );
  setInterval(
    () => {
      renewWebhookChannelIfNeeded().catch((err: Error) =>
        console.warn("[google] Channel renewal failed:", err.message),
      );
    },
    12 * 60 * 60 * 1000,
  );

  weeklyReminder.start();
  shiftAutoClose.start();
  logPartitions.start();
  meetingRoomScheduler.start();
}

start();
