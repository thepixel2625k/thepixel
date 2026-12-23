import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

const runtimeRoot = process.env.VERCEL ? "/tmp" : process.cwd();
const dataDir = path.join(runtimeRoot, "data");
const uploadDir = path.join(runtimeRoot, "private_uploads");
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });

export const db = new Database(path.join(dataDir, "pixel.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    mobile TEXT NOT NULL,
    email TEXT NOT NULL,
    address TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price INTEGER,
    product_amount INTEGER,
    discount_amount INTEGER DEFAULT 0,
    delivery_amount INTEGER DEFAULT 0,
    final_amount INTEGER,
    delivery_method TEXT NOT NULL,
    delivery_confirmed INTEGER DEFAULT 0,
    instructions TEXT,
    transaction_ref TEXT,
    payment_status TEXT NOT NULL DEFAULT 'Pending',
    order_status TEXT NOT NULL DEFAULT 'Upcoming',
    internal_notes TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(customer_id) REFERENCES customers(id)
  );
  CREATE TABLE IF NOT EXISTS photographs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(order_id) REFERENCES orders(id)
  );
  CREATE TABLE IF NOT EXISTS status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(order_id) REFERENCES orders(id)
  );
  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS email_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id TEXT,
    recipient TEXT NOT NULL,
    subject TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    error TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT,
    google_sub TEXT,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    feedback TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS order_sequences (
    date_key TEXT PRIMARY KEY,
    next_number INTEGER NOT NULL DEFAULT 1
  );
`);

db.exec(`
  UPDATE orders
  SET order_status = CASE
    WHEN order_status IN (
      'Order Received', 'Order Confirmed', 'Payment Verified'
    ) THEN 'Upcoming'
    WHEN order_status IN (
      'Processing', 'Ready for Pickup', 'Dispatched', 'Out for Delivery'
    ) THEN 'In Progress'
    WHEN order_status = 'Cancelled' THEN 'Completed'
    ELSE order_status
  END
  WHERE order_status NOT IN ('Upcoming', 'In Progress', 'Completed', 'Delivered');
`);

const defaults: Record<string, string> = {
  businessName: "The Pixel",
  businessEmail: "thepixel2625k@gmail.com",
  businessPhone: "+91 6289961301",
  upiId: "roysnehasis2625@oksbi",
  regularPrice: "70",
  offerPrice1: "70",
  offerPrice2: "130",
  offerPrice3: "180",
  maxQuantity: "100",
  pickupAddress: "Configure pickup address in Admin Dashboard",
  pickupInstructions: "Please contact The Pixel before visiting.",
  localDeliveryCharge: "",
};

const setSetting = db.prepare(
  "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
);
for (const [key, value] of Object.entries(defaults)) setSetting.run(key, value);

export function getSettings() {
  const rows = db.prepare("SELECT key, value FROM settings").all() as {
    key: string;
    value: string;
  }[];
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export function setSettings(values: Record<string, string>) {
  const update = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  const transaction = db.transaction(() =>
    Object.entries(values).forEach(([key, value]) => update.run(key, value))
  );
  transaction();
}

export function createSerialOrderId(date = new Date()) {
  const dateKey = [
    String(date.getDate()).padStart(2, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getFullYear()),
  ].join("");
  const sequence = db.prepare(
    "SELECT next_number FROM order_sequences WHERE date_key = ?"
  ).get(dateKey) as { next_number: number } | undefined;
  const existing = db.prepare(
    "SELECT COALESCE(MAX(CAST(substr(id, instr(id, '-') + instr(substr(id, instr(id, '-') + 1), '-') + 1) AS INTEGER)), 0) AS serial FROM orders WHERE id LIKE ?"
  ).get(`TP-${dateKey}-%`) as { serial: number };

  let serial = Math.max(sequence?.next_number || 1, existing.serial + 1);
  while (
    db.prepare("SELECT 1 FROM orders WHERE id = ?").get(
      `TP-${dateKey}-${String(serial).padStart(3, "0")}`
    )
  ) {
    serial += 1;
  }

  db.prepare(`
    INSERT INTO order_sequences (date_key, next_number) VALUES (?, ?)
    ON CONFLICT(date_key) DO UPDATE SET next_number = excluded.next_number
  `).run(dateKey, serial + 1);

  return `TP-${dateKey}-${String(serial).padStart(3, "0")}`;
}

export { uploadDir };
