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

const MAX_IMAGE_BYTES = 100 * 1024 * 1024;
const MAX_CHUNK_BYTES = 5 * 1024 * 1024;

function isValidBridgeUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'script.google.com' ||
        parsed.hostname.endsWith('.googleusercontent.com'))
    );
  } catch {
    return false;
  }
}

function isValidDriveUploadUri(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'www.googleapis.com' &&
      parsed.pathname.startsWith('/upload/drive/v3/files')
    );
  } catch {
    return false;
  }
}

function signUploadToken(payloadObj: Record<string, unknown>): string {
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyUploadToken(token: string): {
  sessionUri: string;
  mimeType: string;
  fileSize: number;
  fileName: string;
  exp: number;
} | null {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  if (!timingSafeCompareText(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sessionUri?: string;
      mimeType?: string;
      fileSize?: number;
      fileName?: string;
      exp?: number;
    };
    if (
      !parsed ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now() ||
      !parsed.sessionUri ||
      !parsed.mimeType ||
      !parsed.fileSize ||
      !parsed.fileName
    ) {
      return null;
    }
    return {
      sessionUri: parsed.sessionUri,
      mimeType: parsed.mimeType,
      fileSize: parsed.fileSize,
      fileName: parsed.fileName,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function escapeHtmlTitle(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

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

  // Intermediary Google Drive endpoints (keep folder IDs & credentials strictly on server)
  app.post('/api/drive/init-image', async (req, res) => {
    try {
      const body = req.body || {};
      const record = findContractByCodeAndEmail(body.code, body.email);
      if (!record) {
        res.status(401).json({ error: 'Mã hợp đồng hoặc email chưa đúng.' });
        return;
      }

      const bridgeUrl = (process.env.DRIVE_BRIDGE_URL || '').trim();
      if (!isValidBridgeUrl(bridgeUrl)) {
        res.status(503).json({
          error:
            'Cầu nối lưu trữ trung gian chưa được cấu hình (thiếu DRIVE_BRIDGE_URL trên máy chủ/Worker).',
        });
        return;
      }

      const mimeType =
        body.mimeType === 'image/png'
          ? 'image/png'
          : body.mimeType === 'image/jpeg'
            ? 'image/jpeg'
            : '';
      const fileSize = Number(body.fileSize || 0);
      const fileName = sanitizeString(body.fileName, 120).replace(/[\\/:*?"<>|]/g, '_');
      if (!mimeType || !fileName || !Number.isFinite(fileSize) || fileSize <= 0 || fileSize >= MAX_IMAGE_BYTES) {
        res.status(400).json({ error: 'Tệp phải là ảnh PNG hoặc JPG có dung lượng dưới 100 MB.' });
        return;
      }

      const bridgeRes = await fetch(bridgeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'initImage',
          secret: (process.env.DRIVE_BRIDGE_SECRET || '').trim(),
          fileName,
          mimeType,
          fileSize,
        }),
      });
      const bridgeJson = (await bridgeRes.json().catch(() => ({}))) as {
        ok?: boolean;
        sessionUri?: string;
        error?: string;
      };
      if (!bridgeRes.ok || !bridgeJson.ok || !bridgeJson.sessionUri || !isValidDriveUploadUri(bridgeJson.sessionUri)) {
        res.status(502).json({
          error: bridgeJson.error || 'Không khởi tạo được phiên lưu ảnh qua hệ thống trung gian.',
        });
        return;
      }

      const uploadToken = signUploadToken({
        sessionUri: bridgeJson.sessionUri,
        mimeType,
        fileSize,
        fileName,
        exp: Date.now() + 30 * 60 * 1000,
      });

      res.json({ uploadToken, fileName });
    } catch (error) {
      console.error('Drive init-image error:', error);
      res.status(500).json({ error: 'Lỗi hệ thống khi khởi tạo phiên tải ảnh.' });
    }
  });

  app.put(
    '/api/drive/upload-chunk',
    express.raw({ type: ['image/png', 'image/jpeg', 'application/octet-stream'], limit: '5mb' }),
    async (req, res) => {
      try {
        const token = sanitizeString(req.header('X-Upload-Token'), 2000);
        const contentRange = sanitizeString(req.header('X-Content-Range'), 100);
        const session = verifyUploadToken(token);
        if (!session || !isValidDriveUploadUri(session.sessionUri)) {
          res.status(401).json({ error: 'Phiên tải ảnh không hợp lệ hoặc đã hết hạn.' });
          return;
        }

        const rangeMatch = contentRange.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
        if (!rangeMatch) {
          res.status(400).json({ error: 'Thông tin mảnh dữ liệu không hợp lệ.' });
          return;
        }
        const start = Number(rangeMatch[1]);
        const end = Number(rangeMatch[2]);
        const total = Number(rangeMatch[3]);
        if (total !== session.fileSize || start > end || end >= total) {
          res.status(400).json({ error: 'Kích thước mảnh ảnh không khớp phiên tải lên.' });
          return;
        }

        const chunkBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (chunkBuf.byteLength <= 0 || chunkBuf.byteLength > MAX_CHUNK_BYTES) {
          res.status(413).json({ error: 'Kích thước mỗi phần tải lên vượt giới hạn cho phép.' });
          return;
        }

        const driveRes = await fetch(session.sessionUri, {
          method: 'PUT',
          headers: {
            'Content-Type': session.mimeType,
            'Content-Range': contentRange,
          },
          body: new Uint8Array(chunkBuf),
        });

        if (driveRes.status === 308) {
          res.json({ ok: true, done: false });
          return;
        }
        if (driveRes.ok) {
          const parsed = (await driveRes.json().catch(() => ({}))) as { name?: string };
          res.json({ ok: true, done: true, name: parsed.name || session.fileName });
          return;
        }
        res.status(502).json({ error: `Đẩy mảnh ảnh lên lưu trữ thất bại (mã ${driveRes.status}).` });
      } catch (error) {
        console.error('Drive chunk upload error:', error);
        res.status(500).json({ error: 'Lỗi hệ thống khi đẩy ảnh lên lưu trữ.' });
      }
    }
  );

  app.post('/api/drive/save-contract-doc', async (req, res) => {
    try {
      const body = req.body || {};
      const record = findContractByCodeAndEmail(body.code, body.email);
      if (!record) {
        res.status(401).json({ error: 'Mã hợp đồng hoặc email chưa đúng.' });
        return;
      }

      const bridgeUrl = (process.env.DRIVE_BRIDGE_URL || '').trim();
      if (!isValidBridgeUrl(bridgeUrl)) {
        res.status(503).json({
          error:
            'Cầu nối lưu trữ trung gian chưa được cấu hình (thiếu DRIVE_BRIDGE_URL trên máy chủ/Worker).',
        });
        return;
      }

      const fileName = sanitizeString(body.fileName, 140).replace(/[\\/:*?"<>|]/g, ' ').trim();
      const bodyHtml = String(body.bodyHtml || '');
      if (!fileName || !bodyHtml || bodyHtml.length > 150000) {
        res.status(400).json({ error: 'Nội dung bản sao hợp đồng không hợp lệ.' });
        return;
      }

      const fullHtml = `<!DOCTYPE html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtmlTitle(fileName)}</title>
    <style>
      body { font-family: "Times New Roman", Times, serif; font-size: 12pt; line-height: 1.5; color: #000000; }
      h1 { font-size: 15pt; font-weight: bold; text-align: center; margin: 0 0 6pt; }
      h2 { font-size: 13pt; font-weight: bold; margin: 14pt 0 6pt; }
      h3 { font-size: 12pt; font-weight: bold; margin: 10pt 0 4pt; }
      p { margin: 4pt 0; text-align: justify; }
      table { width: 100%; border-collapse: collapse; margin: 8pt 0; }
      th, td { border: 1px solid #000000; padding: 5pt 7pt; vertical-align: top; text-align: left; }
      th { font-weight: bold; background-color: #eeeeee; }
      ul { margin: 4pt 0; padding-left: 18pt; }
    </style>
  </head>
  <body>${bodyHtml}</body>
</html>`;

      const bridgeRes = await fetch(bridgeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        redirect: 'follow',
        body: JSON.stringify({
          action: 'saveContractDoc',
          secret: (process.env.DRIVE_BRIDGE_SECRET || '').trim(),
          fileName,
          fullHtml,
        }),
      });
      const bridgeJson = (await bridgeRes.json().catch(() => ({}))) as {
        ok?: boolean;
        name?: string;
        error?: string;
      };
      if (!bridgeRes.ok || !bridgeJson.ok) {
        res.status(502).json({
          error: bridgeJson.error || 'Không lưu được bản sao hợp đồng qua hệ thống trung gian.',
        });
        return;
      }

      res.json({ ok: true, name: bridgeJson.name || fileName });
    } catch (error) {
      console.error('Drive save-contract-doc error:', error);
      res.status(500).json({ error: 'Lỗi hệ thống khi gửi bản sao hợp đồng.' });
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
