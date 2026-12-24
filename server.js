const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { randomUUID, timingSafeEqual } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { MongoClient } = require("mongodb");
const app = express();
const {
  ADMIN_KEY,
  MONGODB_URI,
  PORT = 3000,
  PORTFOLIO_ORIGIN,
  SMTP_URL,
  MAIL_FROM,
  MAIL_TO,
} = process.env;
if (!ADMIN_KEY || ADMIN_KEY.length < 16)
  throw Error("Set ADMIN_KEY to a random secret of at least 16 characters");
async function storage() {
  if (MONGODB_URI) {
    const client = await new MongoClient(MONGODB_URI).connect();
    const c = client.db("folio").collection("leads");
    return {
      list: () => c.find().sort({ created: -1 }).toArray(),
      add: (x) => c.insertOne(x),
      update: async (id, x) =>
        (await c.updateOne({ _id: id }, { $set: x })).matchedCount,
      remove: async (id) => (await c.deleteOne({ _id: id })).deletedCount,
    };
  }
  const db = new DatabaseSync("leads.sqlite");
  db.exec(
    "CREATE TABLE IF NOT EXISTS leads(id TEXT PRIMARY KEY, data TEXT NOT NULL)",
  );
  return {
    list: () =>
      db
        .prepare("SELECT data FROM leads ORDER BY rowid DESC")
        .all()
        .map((x) => JSON.parse(x.data)),
    add: (x) =>
      db.prepare("INSERT INTO leads VALUES(?,?)").run(x._id, JSON.stringify(x)),
    update: (id, x) =>
      db
        .prepare("UPDATE leads SET data=json_patch(data,?) WHERE id=?")
        .run(JSON.stringify(x), id).changes,
    remove: (id) => db.prepare("DELETE FROM leads WHERE id=?").run(id).changes,
  };
}
async function main() {
  const db = await storage();
  app.disable("x-powered-by");
  app.get("/", (_, res) => res.sendFile(__dirname + "/index.html"));
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      PORTFOLIO_ORIGIN &&
      req.get("Origin") === PORTFOLIO_ORIGIN &&
      req.path === "/leads"
    ) {
      res.set({
        "Access-Control-Allow-Origin": PORTFOLIO_ORIGIN,
        "Access-Control-Allow-Methods": "POST",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      if (req.method === "OPTIONS") return res.sendStatus(204);
    }
    next();
  });
  app.get("/api/health", (_, res) =>
    res.json({ app: "folio", database: MONGODB_URI ? "MongoDB" : "SQLite" }),
  );
  app.use(express.json({ limit: "16kb" }));
  const valid = (v, n) => typeof v === "string" && v.length <= n;
  app.post(
    "/api/leads",
    rateLimit({ windowMs: 60000, limit: 20 }),
    async (req, res) => {
      const { name, email, message = "", source } = req.body || {};
      if (
        !valid(name, 90) ||
        !name.trim() ||
        !valid(email, 150) ||
        !/^\S+@\S+\.\S+$/.test(email) ||
        !valid(message, 1500)
      )
        return res.sendStatus(400);
      const lead = {
        _id: randomUUID(),
        created: new Date().toISOString(),
        name: name.trim(),
        email,
        message,
        source: source === "Portfolio" ? "Portfolio" : "Website",
        status: "New",
        notes: "",
        due: "",
      };
      await db.add(lead);
      res.status(201).json({ saved: true });
      if (SMTP_URL && MAIL_TO && MAIL_FROM) {
        try {
          await require("nodemailer")
            .createTransport(SMTP_URL)
            .sendMail({
              from: MAIL_FROM,
              to: MAIL_TO,
              subject: "New " + lead.source + " enquiry",
              text: [lead.name, email, message].join("\n"),
            });
        } catch {
          console.error(
            "Lead saved but notification failed. Check SMTP settings.",
          );
        }
      }
    },
  );
  app.use(
    "/api",
    rateLimit({ windowMs: 60000, limit: 60, skipSuccessfulRequests: true }),
    (req, res, next) => {
      const a = Buffer.from(req.get("authorization") || ""),
        b = Buffer.from("Bearer " + ADMIN_KEY);
      if (a.length !== b.length || !timingSafeEqual(a, b))
        return res.sendStatus(401);
      next();
    },
  );
  app.get("/api/leads", async (_, res) => res.json(await db.list()));
  app.patch("/api/leads/:id", async (req, res) => {
    const { status, notes, due } = req.body || {};
    if (
      !["New", "Contacted", "Converted"].includes(status) ||
      !valid(notes, 3000) ||
      !valid(due, 10) ||
      (due && !/^\d{4}-\d{2}-\d{2}$/.test(due))
    )
      return res.sendStatus(400);
    res.sendStatus(
      (await db.update(req.params.id, { status, notes, due })) ? 204 : 404,
    );
  });
  app.delete("/api/leads/:id", async (req, res) =>
    res.sendStatus((await db.remove(req.params.id)) ? 204 : 404),
  );
  app.use((err, req, res, next) =>
    res.status(err.status || 500).json({ error: "Request failed" }),
  );
  app.listen(PORT, () => console.log("http://localhost:" + PORT));
}
main().catch(() => {
  console.error("Cannot start. Check database access.");
  process.exit(1);
});
