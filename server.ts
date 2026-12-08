import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const CODE_PREFIX = (process.env.CODE_PREFIX || '071226').trim() || '071226';
const SESSION_SIGNING_KEY = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const SERVICE_PRICING: Record<string, { prices: Record<string, number>; months: number[] }> = {
  'artist-profile': {
    prices: { basic: 28000, plus: 99000, sig: 199000 },
    months: [1, 3, 6, 12],
  },
  distribution: {
    prices: { single_release: 199000, ep_release: 499000, album_release: 899000 },
    months: [1],
  },
  mixing: {
    prices: { mix_standard: 500000, mix_master_pro: 1200000, full_production: 2500000 },
    months: [1],
  },
};

const PROFILE_KEYS = [
  'fullName',
  'artist',
  'email',
  'phone',
  'addr',
  'role',
  'site',
  'siteUrl',
  'src',
  'srcOther',
  'affil',
  'affilName',
  'services',
] as const;

const VALID_ORDER_STATUSES = new Set(['pending_payment', 'paid', 'in_progress', 'active', 'cancelled']);

interface ContractConfig {
  bankNo: string;
  bankName: string;
  bankOwner: string;
  vat: string;
  penalty: string;
  zalo: string;
}

const DEFAULT_CONTRACT_CONFIG: ContractConfig = {
  bankNo: '',
  bankName: '',
  bankOwner: '',
  vat: '',
  penalty: '',
  zalo: '',
};

// Initialize persistent SQLite database matching schema.sql
const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(path.join(dataDir, 'vsl-contracts.db'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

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

  CREATE TABLE IF NOT EXISTS app_settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

function sanitizeString(value: unknown, maxLen = 500): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function sanitizeFreeObject(obj: unknown): Record<string, string | string[]> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const result: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(obj).slice(0, 40)) {
    if (!/^\w{1,30}$/.test(k)) continue;
    if (Array.isArray(v)) {
      result[k] = v.slice(0, 20).map((item) => sanitizeString(item, 300));
    } else {
      result[k] = sanitizeString(v, 1500);
    }
  }
  return result;
}

function parseSeqFromCode(code: unknown): number {
  const cleaned = sanitizeString(code, 40)
    .toUpperCase()
    .replace(/\s/g, '')
    .replace(/\/.*$/, '');
  const escapedPrefix = CODE_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = cleaned.match(new RegExp(`^${escapedPrefix}-(\\d{1,9})$`));
  return match ? Number(match[1]) : 0;
}

function formatCode(seq: number): string {
  return `${CODE_PREFIX}-${seq}`;
}

function getContractConfig(): ContractConfig {
  const row = db
    .prepare('SELECT value FROM app_settings WHERE key = ?')
    .get('contract_config') as { value: string } | undefined;
  if (!row) return { ...DEFAULT_CONTRACT_CONFIG };
  try {
    const parsed = JSON.parse(row.value) as Partial<ContractConfig>;
    return {
      bankNo: sanitizeString(parsed.bankNo, 60),
      bankName: sanitizeString(parsed.bankName, 80),
      bankOwner: sanitizeString(parsed.bankOwner, 100),
      vat: sanitizeString(parsed.vat, 30),
      penalty: sanitizeString(parsed.penalty, 40),
      zalo: sanitizeString(parsed.zalo, 120),
    };
  } catch {
    return { ...DEFAULT_CONTRACT_CONFIG };
  }
}

function timingSafeCompareText(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function getEnvAdminToken(): string {
  return (process.env.ADMIN_TOKEN || '').trim();
}

function getClaimedAdminCredential(): { salt: string; hash: string } | null {
  const row = db
    .prepare('SELECT value FROM app_settings WHERE key = ?')
    .get('admin_credential') as { value: string } | undefined;
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.value) as { salt?: string; hash?: string };
    if (parsed.salt && parsed.hash) {
      return { salt: parsed.salt, hash: parsed.hash };
    }
    return null;
  } catch {
    return null;
  }
}

function verifyAdminSecret(passcode: string): boolean {
  const envToken = getEnvAdminToken();
  if (envToken) {
    return timingSafeCompareText(passcode, envToken);
  }
  const claimed = getClaimedAdminCredential();
  if (!claimed) return false;
  const derived = crypto.scryptSync(passcode, claimed.salt, 64);
  const stored = Buffer.from(claimed.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function createAdminSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + SESSION_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminSessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payload)
    .digest('base64url');
  if (!timingSafeCompareText(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Vui lòng đăng nhập quản trị.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Thiếu mã xác thực quản trị.' });
    return;
  }
  const envToken = getEnvAdminToken();
  const matchesEnv = Boolean(envToken && timingSafeCompareText(token, envToken));
  const matchesSession = verifyAdminSessionToken(token);
  if (!matchesEnv && !matchesSession) {
    res.status(401).json({ error: 'Phiên quản trị không hợp lệ hoặc đã hết hạn.' });
    return;
  }
  next();
}

// Simple in-memory rate limiter for login endpoints
const loginAttempts = new Map<string, number[]>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (loginAttempts.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Quá nhiều lần thử. Vui lòng đợi ít phút rồi thử lại.' });
      return;
    }
    recent.push(now);
    loginAttempts.set(ip, recent);
    next();
  };
}

function findContractByCodeAndEmail(code: unknown, email: unknown) {
  const seq = parseSeqFromCode(code);
  const normalizedEmail = sanitizeString(email, 200);
  if (!seq || !normalizedEmail) return null;
  return db
    .prepare('SELECT seq, email, profile, links, created_at FROM contracts WHERE seq = ? AND lower(email) = lower(?)')
    .get(seq, normalizedEmail) as
    | { seq: number; email: string; profile: string; links: string | null; created_at: string }
    | undefined;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  // Public config for contract defaults and pricing
  app.get('/api/config', (_req, res) => {
    res.json({
      codePrefix: CODE_PREFIX,
      ...getContractConfig(),
      pricing: SERVICE_PRICING,
    });
  });

  // Register artist profile & issue sequential contract code
  app.post('/api/register', (req, res) => {
    try {
      const body = req.body || {};
      const requestId = sanitizeString(body.requestId, 80);
      const terms = Boolean(body.terms);
      const rawProfile = (body.profile && typeof body.profile === 'object' ? body.profile : {}) as Record<
        string,
        unknown
      >;
      const profile = Object.fromEntries(PROFILE_KEYS.map((k) => [k, sanitizeString(rawProfile[k])])) as Record<
        string,
        string
      >;

      const requiredFields = ['fullName', 'artist', 'email', 'phone', 'addr', 'role', 'site', 'src', 'affil'];
      if (!requestId || !terms || requiredFields.some((k) => !profile[k])) {
        res.status(400).json({ error: 'Vui lòng điền đủ thông tin bắt buộc.' });
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(profile.email)) {
        res.status(400).json({ error: 'Email chưa đúng định dạng.' });
        return;
      }
      if (
        (profile.site === 'Có' && !profile.siteUrl) ||
        (profile.src === 'Khác' && !profile.srcOther) ||
        (profile.affil.startsWith('Trực') && !profile.affilName)
      ) {
        res.status(400).json({ error: 'Vui lòng điền thông tin chi tiết ở mục bạn vừa chọn.' });
        return;
      }

      const findByReq = db.prepare('SELECT seq FROM contracts WHERE req_id = ?');
      let row = findByReq.get(requestId) as { seq: number } | undefined;
      if (!row) {
        try {
          row = db
            .prepare(
              'INSERT INTO contracts (req_id, email, profile, created_at) VALUES (?, ?, ?, ?) RETURNING seq'
            )
            .get(requestId, profile.email, JSON.stringify(profile), new Date().toISOString()) as { seq: number };
        } catch (err) {
          row = findByReq.get(requestId) as { seq: number } | undefined;
          if (!row) throw err;
        }
      }

      const shortCode = formatCode(row.seq);
      res.json({
        code: shortCode,
        fullCode: `${shortCode}/HĐHT-VSL`,
      });
    } catch (error) {
      console.error('Register error:', error);
      res.status(500).json({ error: 'Lỗi hệ thống khi tạo mã hợp đồng, vui lòng thử lại.' });
    }
  });

  // Artist login by contract code + registered email
  app.post('/api/login', rateLimit(20, 5 * 60 * 1000), (req, res) => {
    try {
      const body = req.body || {};
      const record = findContractByCodeAndEmail(body.code, body.email);
      if (!record) {
        res.status(401).json({ error: 'Mã hợp đồng hoặc email chưa đúng.' });
        return;
      }

      const orders = db
        .prepare(
          'SELECT id, service, package, months, amount, sign_name, status, created_at FROM orders WHERE seq = ? ORDER BY id DESC'
        )
        .all(record.seq);

      const shortCode = formatCode(record.seq);
      res.json({
        code: shortCode,
        fullCode: `${shortCode}/HĐHT-VSL`,
        profile: JSON.parse(record.profile),
        links: JSON.parse(record.links || '{}'),
        orders,
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Lỗi hệ thống khi đăng nhập.' });
    }
  });

  // Submit a service order (artist-profile or other Vietnamese Sound Team services)
  app.post('/api/orders', (req, res) => {
    try {
      const body = req.body || {};
      const record = findContractByCodeAndEmail(body.code, body.email);
      if (!record) {
        res.status(401).json({ error: 'Mã hợp đồng hoặc email chưa đúng.' });
        return;
      }

      const service = sanitizeString(body.service, 40) || 'artist-profile';
      const serviceSpec = SERVICE_PRICING[service];
      if (!serviceSpec) {
        res.status(400).json({ error: 'Dịch vụ không được hỗ trợ.' });
        return;
      }

      const pkg = sanitizeString(body.package, 40);
      const months = Number(body.months);
      const unitPrice = serviceSpec.prices[pkg];
      if (!unitPrice || !serviceSpec.months.includes(months)) {
        res.status(400).json({ error: 'Gói dịch vụ hoặc thời hạn không hợp lệ.' });
        return;
      }

      const signName = sanitizeString(body.signName, 200);
      if (!signName) {
        res.status(400).json({ error: 'Vui lòng nhập họ tên xác nhận ký kết.' });
        return;
      }

      const amount = unitPrice * months;
      const answers = sanitizeFreeObject(body.answers);
      const links = body.links ? sanitizeFreeObject(body.links) : JSON.parse(record.links || '{}');
      const now = new Date().toISOString();

      db.exec('BEGIN');
      let orderRow: { id: number };
      try {
        orderRow = db
          .prepare(
            'INSERT INTO orders (seq, service, package, months, amount, answers, sign_name, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id'
          )
          .get(
            record.seq,
            service,
            pkg,
            months,
            amount,
            JSON.stringify(answers),
            signName,
            'pending_payment',
            now
          ) as { id: number };

        if (body.links) {
          db.prepare('UPDATE contracts SET links = ? WHERE seq = ?').run(JSON.stringify(links), record.seq);
        }
        db.exec('COMMIT');
      } catch (txErr) {
        db.exec('ROLLBACK');
        throw txErr;
      }

      res.json({
        ok: true,
        orderId: orderRow.id,
        amount,
        status: 'pending_payment',
      });
    } catch (error) {
      console.error('Order error:', error);
      res.status(500).json({ error: 'Lỗi hệ thống khi lưu đơn dịch vụ.' });
    }
  });

  // Admin auth status
  app.get('/api/admin/status', (_req, res) => {
    const hasEnv = Boolean(getEnvAdminToken());
    const hasClaimed = Boolean(getClaimedAdminCredential());
    res.json({
      configured: hasEnv || hasClaimed,
      mode: hasEnv ? 'env' : hasClaimed ? 'claimed' : 'unclaimed',
    });
  });

  // First-run atomic admin setup when ADMIN_TOKEN env var is not configured
  app.post('/api/admin/claim', rateLimit(10, 5 * 60 * 1000), (req, res) => {
    if (getEnvAdminToken()) {
      res.status(409).json({ error: 'Hệ thống đã cấu hình ADMIN_TOKEN từ biến môi trường.' });
      return;
    }
    const passcode = sanitizeString(req.body?.passcode, 128);
    if (passcode.length < 8) {
      res.status(400).json({ error: 'Mật khẩu quản trị cần ít nhất 8 ký tự.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
    const result = db
      .prepare('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)')
      .run('admin_credential', JSON.stringify({ salt, hash }));
    if (result.changes === 0) {
      res.status(409).json({ error: 'Mật khẩu quản trị đã được thiết lập trước đó.' });
      return;
    }
    res.json({ token: createAdminSessionToken() });
  });

  // Admin login
  app.post('/api/admin/login', rateLimit(20, 5 * 60 * 1000), (req, res) => {
    const passcode = sanitizeString(req.body?.passcode, 128);
    if (!passcode || !verifyAdminSecret(passcode)) {
      res.status(401).json({ error: 'Mã quản trị không chính xác.' });
      return;
    }
    res.json({ token: createAdminSessionToken() });
  });

  // Admin export contracts & orders (compatible with Cloudflare Worker /api/admin/export)
  app.get('/api/admin/export', requireAdmin, (_req, res) => {
    const contracts = db
      .prepare('SELECT seq, email, profile, links, created_at FROM contracts ORDER BY seq DESC LIMIT 500')
      .all();
    const orders = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 500').all();
    res.json({
      codePrefix: CODE_PREFIX,
      config: getContractConfig(),
      contracts,
      orders,
    });
  });

  // Update order payment/activation status
  app.patch('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
    const orderId = Number(req.params.id);
    const status = sanitizeString(req.body?.status, 40);
    if (!Number.isInteger(orderId) || orderId <= 0 || !VALID_ORDER_STATUSES.has(status)) {
      res.status(400).json({ error: 'Trạng thái hoặc mã đơn không hợp lệ.' });
      return;
    }
    const result = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, orderId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy đơn dịch vụ.' });
      return;
    }
    res.json({ ok: true, id: orderId, status });
  });

  // Update contract payment & default legal variables (Side A bank account, VAT, penalty, Zalo)
  app.put('/api/admin/config', requireAdmin, (req, res) => {
    const body = req.body || {};
    const nextConfig: ContractConfig = {
      bankNo: sanitizeString(body.bankNo, 60),
      bankName: sanitizeString(body.bankName, 80),
      bankOwner: sanitizeString(body.bankOwner, 100),
      vat: sanitizeString(body.vat, 30),
      penalty: sanitizeString(body.penalty, 40),
      zalo: sanitizeString(body.zalo, 120),
    };
    db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)').run(
      'contract_config',
      JSON.stringify(nextConfig)
    );
    res.json({ ok: true, config: nextConfig });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vietnamese Sound Label portal running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
