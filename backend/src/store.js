const fs = require("node:fs");
const path = require("node:path");

const dataDir = path.join(__dirname, "..", "data");
const dbPath = path.join(dataDir, "db.json");

function ensureDb() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(dbPath)) {
    const initial = {
      products: [
        { id: "p-100", name: "Wireless Headphones", description: "Comfortable over-ear headphones", price: 2499, imageUrl: "https://placehold.co/480x320?text=Headphones", stock: 20 },
        { id: "p-101", name: "Smart Watch", description: "Everyday fitness and notification watch", price: 3999, imageUrl: "https://placehold.co/480x320?text=Smart+Watch", stock: 15 },
        { id: "p-102", name: "Laptop Backpack", description: "Water-resistant everyday backpack", price: 1299, imageUrl: "https://placehold.co/480x320?text=Backpack", stock: 30 }
      ],
      orders: []
    };
    fs.writeFileSync(dbPath, JSON.stringify(initial, null, 2));
  }
}

function readDb() {
  ensureDb();
  return JSON.parse(fs.readFileSync(dbPath, "utf8"));
}

function writeDb(db) {
  ensureDb();
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
}

module.exports = { readDb, writeDb };
