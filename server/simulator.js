// MDMS Phase 3 - live meter reading simulator process (npm run simulator).
//
// - Ticks every 10-30 s and advances every eligible meter in memory.
// - Persists changed hourlyReadings / dailyData rows and meter fields to JSON
//   Server in periodic checkpoints (default every 5 minutes) and on shutdown.
// - Serves GET /api/live-readings?userId=... so the End-user dashboard can
//   show readings between checkpoints.
//
// SECURITY - DEVELOPMENT / DEMO ONLY:
// MDMS has no server-issued session or token: login is checked in the browser
// against JSON Server, which itself serves every collection unauthenticated.
// The live endpoint therefore cannot verify who is asking. It is bound to
// localhost, restricted by CORS to FRONTEND_URL, read-only, and returns only the
// meters of the requested customer, but anyone who can reach it can request any
// userId. Do not expose it beyond a development machine. Real data isolation
// requires server-side authentication (e.g. a signed session/JWT issued by the
// auth server) that this endpoint and JSON Server would both enforce.

import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import {
  applyTick,
  buildCheckpoint,
  createDbClient,
  liveSnapshotForUser,
  loadState,
  persistCheckpoint,
  pruneState,
  refreshEligibility,
} from "./services/meterSimulator.js";
import { runAutomaticChecks } from "./services/alertEngine.js";

dotenv.config();

const config = {
  dbUrl: process.env.DB_URL || "http://localhost:3000",
  host: process.env.SIMULATOR_HOST || "127.0.0.1",
  port: Number(process.env.SIMULATOR_PORT || 4100),
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  minTickSeconds: Number(process.env.SIMULATOR_MIN_SECONDS || 10),
  maxTickSeconds: Number(process.env.SIMULATOR_MAX_SECONDS || 30),
  checkpointMs: Number(process.env.SIMULATOR_CHECKPOINT_MINUTES || 5) * 60 * 1000,
  liveApi: String(process.env.SIMULATOR_LIVE_API ?? "true").toLowerCase() !== "false",
  // Automatic meter alerts and due-date reminders (server/services/alertEngine.js)
  alerts: String(process.env.SIMULATOR_ALERTS ?? "true").toLowerCase() !== "false",
};

const db = createDbClient(config.dbUrl);
const log = (...args) => console.log(`[simulator ${new Date().toLocaleTimeString("en-IN")}]`, ...args);

let state = null;
let tickTimer = null;
let checkpointTimer = null;
let ticking = false;
let checkpointing = null;
let stopping = false;

const nextTickDelay = () => {
  const min = Math.max(1, config.minTickSeconds);
  const max = Math.max(min, config.maxTickSeconds);
  return Math.round((min + Math.random() * (max - min)) * 1000);
};

function scheduleTick() {
  if (stopping) return;
  tickTimer = setTimeout(runTick, nextTickDelay());
}

async function runTick() {
  if (ticking || stopping) return scheduleTick();
  ticking = true;
  try {
    const now = Date.now();
    try {
      const { added } = await refreshEligibility(db, state, now);
      if (added.length) log(`Started metering ${added.join(", ")}`);
    } catch (error) {
      log(`Could not refresh meter status (${error.message}); using last known status.`);
    }
    const summary = applyTick(state, now);
    log(
      `Tick: ${summary.meters} meters, ${summary.kwh.toFixed(3)} kWh` +
        (summary.spikes ? `, ${summary.spikes} spike(s)` : "") +
        (summary.capped ? `, ${summary.capped} meter(s) resumed after a pause` : "")
    );
  } finally {
    ticking = false;
    scheduleTick();
  }
}

function runCheckpoint(reason) {
  if (checkpointing) return checkpointing;
  checkpointing = (async () => {
    const ops = buildCheckpoint(state);
    if (ops.length === 0) return;
    const started = Date.now();
    const result = await persistCheckpoint(db, state, ops);
    pruneState(state);
    log(
      `Checkpoint (${reason}): ${result.written}/${ops.length} writes, ${result.created} new rows, ` +
        `${result.failed} failed, ${((Date.now() - started) / 1000).toFixed(1)} s` +
        (result.errors.length ? ` - ${result.errors.join("; ")}` : "")
    );
  })().finally(() => {
    checkpointing = null;
  });
  return checkpointing;
}

// Automatic alert checks run one at a time, after readings are saved.
let checkingAlerts = null;
function runAlertChecks(reason) {
  if (!config.alerts || stopping) return Promise.resolve();
  if (checkingAlerts) return checkingAlerts;
  checkingAlerts = runAutomaticChecks(db)
    .then((result) => {
      if (result.alerts || result.reminders || result.failed) {
        log(
          `Alert check (${reason}): ${result.alerts} new alert(s), ${result.notifications} alert notification(s), ` +
            `${result.reminders} due reminder(s), ${result.failed} failed` +
            (result.errors.length ? ` - ${result.errors.join("; ")}` : "")
        );
      }
    })
    .catch((error) => log(`Alert check (${reason}) skipped: ${error.message}`))
    .finally(() => {
      checkingAlerts = null;
    });
  return checkingAlerts;
}

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: config.frontendUrl, methods: ["GET"] }));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("X-MDMS-Data-Isolation", "development-only");
  next();
});

app.get("/health", (req, res) => {
  res.json({ status: state ? "running" : "starting", meters: state ? [...state.meters.values()].filter((m) => m.active).length : 0 });
});

app.get("/api/live-readings", (req, res) => {
  if (!config.liveApi) return res.status(404).json({ message: "Live readings API is disabled." });
  if (!state) return res.status(503).json({ message: "Simulator is starting." });
  const userId = String(req.query.userId ?? "");
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(userId)) return res.status(400).json({ message: "A valid userId is required." });
  const snapshot = liveSnapshotForUser(state, userId);
  if (snapshot.meters.length === 0) return res.status(404).json({ message: "No live meters for this customer." });
  return res.json(snapshot);
});

async function start() {
  // Binding the port first also prevents two simulators writing at once.
  const server = app.listen(config.port, config.host);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  }).catch((error) => {
    console.error(
      error.code === "EADDRINUSE"
        ? `Port ${config.port} is in use - is another simulator already running?`
        : `Unable to start simulator: ${error.message}`
    );
    process.exit(1);
  });

  log(`Live readings API at http://${config.host}:${config.port}/api/live-readings (DEVELOPMENT/DEMO ONLY - not authenticated)`);

  while (!state && !stopping) {
    try {
      const loaded = await loadState(db);
      state = loaded.state;
      const active = [...state.meters.values()];
      const fromHistory = active.filter((m) => m.baselineSource === "dailyData").length;
      log(
        `Metering ${active.length} meters for ${new Set(active.map((m) => m.userId)).size} active customers ` +
          `(baseline: ${fromHistory} from dailyData, ${active.length - fromHistory} from meters.lastReading). ` +
          `Skipped ${loaded.skipped.length}: ${loaded.skipped.join(", ")}`
      );
    } catch (error) {
      log(`Waiting for JSON Server at ${config.dbUrl} (${error.message})`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }

  scheduleTick();
  checkpointTimer = setInterval(
    () => void runCheckpoint("scheduled").then(() => runAlertChecks("scheduled")),
    config.checkpointMs
  );
  log(`Ticking every ${config.minTickSeconds}-${config.maxTickSeconds} s; checkpoint every ${config.checkpointMs / 60000} min`);
  log(config.alerts ? "Automatic alert checks run after each checkpoint (SIMULATOR_ALERTS=false disables them)" : "Automatic alert checks are disabled");
  void runAlertChecks("startup");

  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    log(`${signal} received - saving final checkpoint`);
    clearTimeout(tickTimer);
    clearInterval(checkpointTimer);
    try {
      if (state) {
        applyTick(state, Date.now());
        await checkpointing;
        await runCheckpoint("shutdown");
      }
    } catch (error) {
      log(`Final checkpoint failed: ${error.message}`);
    } finally {
      server.close();
      process.exit(0);
    }
  };
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => void shutdown(signal));
}

start();
