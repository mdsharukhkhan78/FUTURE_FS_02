const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const secret = require("node:crypto").randomUUID();
const app = spawn(process.execPath, [__dirname + "/server.js"], {
  env: {
    ...process.env,
    PORT: "43821",
    ADMIN_KEY: secret,
    MONGODB_URI: "",
    SMTP_URL: "",
  },
  cwd: require("node:fs").mkdtempSync(require("node:os").tmpdir() + "/folio-"),
});
app.stderr.pipe(process.stderr);
app.on("exit", (code) => {
  if (code) process.exitCode = 1;
});
app.stdout.once("data", async () => {
  try {
    const url = "http://127.0.0.1:43821/api/leads",
      headers = {
        Authorization: "Bearer " + secret,
        "Content-Type": "application/json",
      };
    assert.equal((await fetch(url)).status, 401);
    assert.equal(
      (await fetch(url, { method: "POST", headers, body: "{}" })).status,
      400,
    );
    assert.equal(
      (
        await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify({
            name: "Sample",
            email: "test@example.com",
            source: "Portfolio",
          }),
        })
      ).status,
      201,
    );
    const list = () => fetch(url, { headers }).then((r) => r.json());
    const [x] = await list();
    assert.equal(x.source, "Portfolio");
    const path = url + "/" + x._id;
    assert.equal(
      (
        await fetch(path, {
          headers,
          method: "PATCH",
          body: JSON.stringify({
            status: "Contacted",
            notes: "Discuss",
            due: "2027-01-01",
          }),
        })
      ).status,
      204,
    );
    assert.equal((await list())[0].notes, "Discuss");
    assert.equal(
      (await fetch(path, { method: "DELETE", headers })).status,
      204,
    );
    assert.equal((await list()).length, 0);
    console.log("PASS: access, validation, create, read, update, delete");
  } finally {
    app.kill();
  }
});
