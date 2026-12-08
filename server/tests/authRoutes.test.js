import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { after, before, beforeEach, mock, test } from "node:test";
import express from "express";

// Exercise the real router against an isolated in-memory HTTP database.
// Email is captured locally: no SMTP connection or project-db writes occur.
let users;
let tokens;
let emails;
let failEmail;
let failDatabase;
let apiServer;
let databaseServer;
let baseUrl;

mock.module("../services/emailService.js", {
  namedExports: {
    sendEmail: async (message) => {
      if (failEmail) throw new Error("Test SMTP failure");
      emails.push(message);
      return { messageId: "local-test" };
    },
  },
});

before(async () => {
  const db = express();
  db.use(express.json());
  db.use((_req, res, next) => failDatabase ? res.sendStatus(503) : next());
  db.get("/users", (req, res) => res.json(users.filter(u => u.email === req.query.email)));
  db.get("/passwordResetTokens", (req, res) => res.json(tokens.filter(t => t.tokenHash === req.query.tokenHash)));
  db.post("/passwordResetTokens", (req, res) => {
    const token = { ...req.body, id: String(tokens.length + 1) };
    tokens.push(token);
    res.status(201).json(token);
  });
  db.patch("/users/:id", (req, res) => {
    const user = users.find(u => u.id === req.params.id);
    if (!user) return res.sendStatus(404);
    Object.assign(user, req.body);
    res.json(user);
  });
  db.patch("/passwordResetTokens/:id", (req, res) => {
    const token = tokens.find(t => t.id === req.params.id);
    if (!token) return res.sendStatus(404);
    Object.assign(token, req.body);
    res.json(token);
  });
  databaseServer = db.listen(0, "127.0.0.1");
  await once(databaseServer, "listening");
  process.env.DB_URL = `http://127.0.0.1:${databaseServer.address().port}`;
  process.env.FRONTEND_URL = "http://localhost:5173";
  const { default: router } = await import("../routes/authRoutes.js");
  const app = express();
  app.use(express.json());
  app.use("/api/auth", router);
  apiServer = app.listen(0, "127.0.0.1");
  await once(apiServer, "listening");
  baseUrl = `http://127.0.0.1:${apiServer.address().port}/api/auth`;
});

beforeEach(() => {
  users = [{ id: "test-user", name: "Test User", email: "user@example.test", password: "Original123" }];
  tokens = [];
  emails = [];
  failEmail = false;
  failDatabase = false;
});

after(async () => {
  for (const server of [apiServer, databaseServer]) {
    if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

async function post(path, body) {
  const response = await fetch(`${baseUrl}/${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function requestReset() {
  const result = await post("forgot-password", { email: " USER@EXAMPLE.TEST " });
  assert.equal(result.status, 200);
  const match = emails[0].html.match(/\/reset-password\/([a-f0-9]{64})/);
  assert.ok(match, "Email contains a reset link");
  return match[1];
}

test("empty email is rejected without creating a token or sending email", async () => {
  assert.equal((await post("forgot-password", { email: " " })).status, 400);
  assert.equal(tokens.length, 0);
  assert.equal(emails.length, 0);
});

test("unknown and registered email receive the same success response", async () => {
  const unknown = await post("forgot-password", { email: "missing@example.test" });
  assert.equal(unknown.status, 200);
  assert.equal(tokens.length, 0);
  assert.equal(emails.length, 0);
  const known = await post("forgot-password", { email: "user@example.test" });
  assert.deepEqual(known, unknown);
});

test("reset stores a hashed expiring token, changes password, and rejects reuse", async () => {
  const token = await requestReset();
  assert.equal(tokens[0].tokenHash, createHash("sha256").update(token).digest("hex"));
  assert.ok(!JSON.stringify(tokens).includes(token));
  const remaining = Date.parse(tokens[0].expiresAt) - Date.now();
  assert.ok(remaining > 29 * 60 * 1000 && remaining <= 30 * 60 * 1000);
  assert.equal((await post("reset-password", { token, password: "Changed123" })).status, 200);
  assert.equal(users[0].password, "Changed123");
  assert.equal(tokens[0].used, true);
  assert.equal((await post("reset-password", { token, password: "Another123" })).status, 400);
  assert.equal(users[0].password, "Changed123");
});

test("missing values, weak passwords, and unknown tokens cannot update a password", async () => {
  for (const body of [{}, { token: "unknown", password: "weak" }, { token: "unknown", password: "Valid1234" }]) {
    assert.equal((await post("reset-password", body)).status, 400);
  }
  assert.equal(users[0].password, "Original123");
});

test("expired reset link is rejected without changing the user", async () => {
  const token = await requestReset();
  tokens[0].expiresAt = new Date(Date.now() - 1000).toISOString();
  assert.equal((await post("reset-password", { token, password: "Changed123" })).status, 400);
  assert.equal(users[0].password, "Original123");
  assert.equal(tokens[0].used, false);
});

test("database failure produces an error response", async () => {
  failDatabase = true;
  assert.equal((await post("forgot-password", { email: "user@example.test" })).status, 500);
  assert.equal(emails.length, 0);
});

test("SMTP failure is reported instead of claiming delivery", async () => {
  failEmail = true;
  assert.equal((await post("forgot-password", { email: "user@example.test" })).status, 500);
  assert.equal(users[0].password, "Original123");
});
