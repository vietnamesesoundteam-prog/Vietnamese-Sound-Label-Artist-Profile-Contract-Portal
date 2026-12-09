-- Chạy một lần: npx wrangler d1 execute vsl-contracts --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS contracts (
  seq        INTEGER PRIMARY KEY AUTOINCREMENT,
  req_id     TEXT NOT NULL UNIQUE,
  email      TEXT NOT NULL,
  profile    TEXT NOT NULL,
  links      TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contracts_email ON contracts (lower(email));

CREATE TABLE IF NOT EXISTS orders (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  seq        INTEGER NOT NULL REFERENCES contracts (seq),
  service    TEXT NOT NULL DEFAULT 'artist-profile',
  package    TEXT,
  months     INTEGER,
  amount     INTEGER,
  answers    TEXT,
  sign_name  TEXT,
  status     TEXT NOT NULL DEFAULT 'pending_payment',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_seq ON orders (seq);
