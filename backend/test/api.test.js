const test = require("node:test");
const assert = require("node:assert/strict");

test("project configuration exposes the expected API routes", () => {
  const fs = require("node:fs");
  const source = fs.readFileSync(require("node:path").join(__dirname, "../src/server.js"), "utf8");
  assert.match(source, /app\.get\("\/api\/health"/);
  assert.match(source, /app\.get\("\/api\/products"/);
  assert.match(source, /app\.post\("\/api\/orders"/);
  assert.match(source, /app\.get\("\/metrics"/);
});
