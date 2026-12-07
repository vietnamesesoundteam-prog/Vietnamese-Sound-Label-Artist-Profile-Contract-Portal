-- Chạy một lần: npx wrangler d1 execute vsl-contracts --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS contracts (
  seq        INTEGER PRIMARY KEY AUTOINCREMENT,   -- 1, 2, 3… → mã 071226-1, 071226-2…
  req_id     TEXT NOT NULL UNIQUE,                -- chống tạo 2 mã khi bấm đúp / gửi lại
  email      TEXT NOT NULL,
  profile    TEXT NOT NULL,                       -- JSON thông tin nghệ sĩ
  links      TEXT,                                -- JSON liên kết nền tảng (lần lưu gần nhất)
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_contracts_email ON contracts (lower(email));
CREATE TABLE IF NOT EXISTS orders (               -- mỗi dịch vụ / lần đăng ký là một dòng, dùng chung mã khách hàng
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  seq        INTEGER NOT NULL REFERENCES contracts (seq),
  service    TEXT NOT NULL DEFAULT 'artist-profile',
  package    TEXT, months INTEGER, amount INTEGER,
  answers    TEXT, sign_name TEXT,
  status     TEXT NOT NULL DEFAULT 'pending_payment',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_seq ON orders (seq);
