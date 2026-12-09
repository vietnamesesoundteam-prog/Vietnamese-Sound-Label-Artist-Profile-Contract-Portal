// Vietnamese Sound Label – API cấp mã hợp đồng & quản trị (Cloudflare Worker + D1)
const SERVICE_PRICING = {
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

const PF = [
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
];

const VALID_STATUSES = new Set(['pending_payment', 'paid', 'in_progress', 'active', 'cancelled']);

const J = (obj, status = 200, headers = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json;charset=utf-8', ...headers },
  });

const S = (v, n = 500) => String(v ?? '').trim().slice(0, n);

const free = (o) =>
  Object.fromEntries(
    Object.entries(o || {})
      .slice(0, 40)
      .filter(([k]) => /^\w{1,30}$/.test(k))
      .map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 20).map((x) => S(x, 300)) : S(v, 1500)])
  );

const seqOf = (code, env) => {
  const prefix = (env.CODE_PREFIX || '071226').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = S(code, 40)
    .toUpperCase()
    .replace(/\s/g, '')
    .replace(/\/.*$/, '')
    .match(new RegExp('^' + prefix + '-(\\d{1,9})$'));
  return m ? Number(m[1]) : 0;
};

const findContract = (env, code, email) =>
  env.DB.prepare('SELECT seq, email, profile, links FROM contracts WHERE seq = ? AND lower(email) = lower(?)')
    .bind(seqOf(code, env), S(email, 200))
    .first();

function isAuthorizedAdmin(req, env) {
  return Boolean(env.ADMIN_TOKEN) && req.headers.get('authorization') === 'Bearer ' + env.ADMIN_TOKEN;
}

const MAX_IMAGE_BYTES = 100 * 1024 * 1024;
const MAX_CHUNK_BYTES = 5 * 1024 * 1024;

function isValidBridgeUrl(url) {
  try {
    const parsed = new URL(String(url || '').trim());
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'script.google.com' ||
        parsed.hostname.endsWith('.googleusercontent.com'))
    );
  } catch {
    return false;
  }
}

function isValidDriveUploadUri(url) {
  try {
    const parsed = new URL(String(url || '').trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'www.googleapis.com' &&
      parsed.pathname.startsWith('/upload/drive/v3/files')
    );
  } catch {
    return false;
  }
}

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function importHmacKey(secret) {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signUploadToken(payloadObj, secret) {
  const enc = new TextEncoder();
  const payloadB64 = toBase64Url(enc.encode(JSON.stringify(payloadObj)));
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

async function verifyUploadToken(token, secret) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  try {
    const enc = new TextEncoder();
    const key = await importHmacKey(secret);
    const ok = await crypto.subtle.verify('HMAC', key, fromBase64Url(sigB64), enc.encode(payloadB64));
    if (!ok) return null;
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64)));
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function escapeHtmlTitle(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allow = (env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const okOrigin = !allow.length || !origin || allow.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': allow.length ? (okOrigin ? origin || allow[0] : allow[0]) : '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,OPTIONS',
      'Access-Control-Allow-Headers': 'content-type,authorization,x-upload-token,x-content-range',
      Vary: 'Origin',
    };

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!okOrigin) return J({ error: 'Forbidden' }, 403, cors);

    const path = new URL(req.url).pathname;

    try {
      if (req.method === 'GET' && path === '/api/config') {
        return J(
          {
            codePrefix: env.CODE_PREFIX || '071226',
            bankNo: env.BANK_NO || '',
            bankName: env.BANK_NAME || '',
            bankOwner: env.BANK_OWNER || '',
            vat: env.VAT_STATUS || '',
            penalty: env.PENALTY_AMOUNT || '',
            zalo: env.SUPPORT_ZALO || '',
          },
          200,
          cors
        );
      }

      if (req.method === 'GET' && path === '/api/admin/status') {
        return J({ mode: 'env' }, 200, cors);
      }

      if (req.method === 'GET' && path === '/api/admin/export') {
        return adminExport(req, env, cors);
      }

      if (req.method === 'PUT' && path === '/api/drive/upload-chunk') {
        return handleDriveChunkUpload(req, env, cors);
      }

      const raw = await req.text();
      const maxJsonBytes = path === '/api/drive/save-contract-doc' ? 220000 : 50000;
      if (raw.length > maxJsonBytes) return J({ error: 'Dữ liệu quá lớn' }, 413, cors);
      let b = {};
      if (raw) {
        try {
          b = JSON.parse(raw);
        } catch {
          return J({ error: 'Dữ liệu không hợp lệ' }, 400, cors);
        }
      }

      if (req.method === 'PATCH' && /^\/api\/admin\/orders\/\d+\/status$/.test(path)) {
        if (!isAuthorizedAdmin(req, env)) return J({ error: 'Unauthorized' }, 401, cors);
        const orderId = Number(path.split('/')[4]);
        const status = S(b.status, 40);
        if (!VALID_STATUSES.has(status)) return J({ error: 'Trạng thái không hợp lệ' }, 400, cors);
        await env.DB.prepare('UPDATE orders SET status = ? WHERE id = ?').bind(status, orderId).run();
        return J({ ok: true, id: orderId, status }, 200, cors);
      }

      if (req.method !== 'POST') return J({ error: 'Not found' }, 404, cors);

      if (path === '/api/register') return register(b, env, cors);
      if (path === '/api/login') return login(b, env, cors);
      if (path === '/api/orders') return createOrder(b, env, cors);
      if (path === '/api/drive/init-image') return handleDriveInitImage(b, env, cors);
      if (path === '/api/drive/save-contract-doc') return handleDriveSaveContractDoc(b, env, cors);
      if (path === '/api/admin/login') {
        const passcode = S(b.passcode, 128);
        if (!env.ADMIN_TOKEN || passcode !== env.ADMIN_TOKEN) {
          return J({ error: 'Mã quản trị không chính xác.' }, 401, cors);
        }
        return J({ token: env.ADMIN_TOKEN }, 200, cors);
      }

      return J({ error: 'Not found' }, 404, cors);
    } catch (e) {
      console.error(e);
      return J({ error: 'Lỗi hệ thống, vui lòng thử lại.' }, 500, cors);
    }
  },
};

async function register(b, env, cors) {
  const p = b.profile || {};
  const profile = Object.fromEntries(PF.map((k) => [k, S(p[k])]));
  if (
    !S(b.requestId, 80) ||
    !b.terms ||
    ['fullName', 'artist', 'email', 'phone', 'addr', 'role', 'site', 'src', 'affil'].some((k) => !profile[k])
  ) {
    return J({ error: 'Vui lòng điền đủ thông tin.' }, 400, cors);
  }
  if (!/^\S+@\S+\.\S+$/.test(profile.email)) {
    return J({ error: 'Email chưa đúng định dạng.' }, 400, cors);
  }

  const rid = S(b.requestId, 80);
  const queryByReq = () => env.DB.prepare('SELECT seq FROM contracts WHERE req_id = ?').bind(rid).first();
  let row = await queryByReq();
  if (!row) {
    try {
      row = await env.DB.prepare(
        'INSERT INTO contracts (req_id, email, profile, created_at) VALUES (?, ?, ?, ?) RETURNING seq'
      )
        .bind(rid, profile.email, JSON.stringify(profile), new Date().toISOString())
        .first();
    } catch (e) {
      row = await queryByReq();
      if (!row) throw e;
    }
  }
  const shortCode = `${env.CODE_PREFIX || '071226'}-${row.seq}`;
  return J({ code: shortCode, fullCode: `${shortCode}/HĐHT-VSL` }, 200, cors);
}

async function login(b, env, cors) {
  const r = await findContract(env, b.code, b.email);
  if (!r) return J({ error: 'Mã hợp đồng hoặc email chưa đúng.' }, 401, cors);
  const ordersRes = await env.DB.prepare('SELECT * FROM orders WHERE seq = ? ORDER BY id DESC LIMIT 100')
    .bind(r.seq)
    .all();
  const shortCode = `${env.CODE_PREFIX || '071226'}-${r.seq}`;
  return J(
    {
      code: shortCode,
      fullCode: `${shortCode}/HĐHT-VSL`,
      profile: JSON.parse(r.profile),
      links: JSON.parse(r.links || '{}'),
      orders: ordersRes.results || [],
    },
    200,
    cors
  );
}

async function createOrder(b, env, cors) {
  const r = await findContract(env, b.code, b.email);
  if (!r) return J({ error: 'Mã hợp đồng hoặc email chưa đúng.' }, 401, cors);
  const service = S(b.service, 40) || 'artist-profile';
  const pkg = S(b.package, 40);
  const months = Number(b.months || 1);
  const svcRule = SERVICE_PRICING[service];
  if (!svcRule || !svcRule.prices[pkg] || !svcRule.months.includes(months)) {
    return J({ error: 'Dịch vụ, gói hoặc thời hạn không hợp lệ.' }, 400, cors);
  }

  const amount = svcRule.prices[pkg] * months;
  const links = free(b.links);
  const now = new Date().toISOString();
  const statements = [
    env.DB.prepare(
      'INSERT INTO orders (seq, service, package, months, amount, answers, sign_name, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id'
    ).bind(
      r.seq,
      service,
      pkg,
      months,
      amount,
      JSON.stringify(free(b.answers)),
      S(b.signName, 200),
      'pending_payment',
      now
    ),
  ];
  if (Object.keys(links).length > 0) {
    statements.push(env.DB.prepare('UPDATE contracts SET links = ? WHERE seq = ?').bind(JSON.stringify(links), r.seq));
  }
  const results = await env.DB.batch(statements);
  return J({ ok: true, orderId: results[0].results[0].id, amount, status: 'pending_payment' }, 200, cors);
}

async function adminExport(req, env, cors) {
  if (!isAuthorizedAdmin(req, env)) return J({ error: 'Unauthorized' }, 401, cors);
  const c = await env.DB.prepare(
    'SELECT seq, email, profile, links, created_at FROM contracts ORDER BY seq DESC LIMIT 500'
  ).all();
  const o = await env.DB.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 500').all();
  return J(
    {
      codePrefix: env.CODE_PREFIX || '071226',
      config: {
        codePrefix: env.CODE_PREFIX || '071226',
        bankNo: env.BANK_NO || '',
        bankName: env.BANK_NAME || '',
        bankOwner: env.BANK_OWNER || '',
        vat: env.VAT_STATUS || '',
        penalty: env.PENALTY_AMOUNT || '',
        zalo: env.SUPPORT_ZALO || '',
      },
      contracts: c.results || [],
      orders: o.results || [],
    },
    200,
    cors
  );
}

async function handleDriveInitImage(b, env, cors) {
  const record = await findContract(env, b.code, b.email);
  if (!record) return J({ error: 'Mã hợp đồng hoặc email chưa đúng.' }, 401, cors);

  if (!isValidBridgeUrl(env.DRIVE_BRIDGE_URL)) {
    return J(
      {
        error:
          'Cầu nối lưu trữ trung gian chưa được cấu hình (thiếu DRIVE_BRIDGE_URL trên máy chủ/Worker).',
      },
      503,
      cors
    );
  }

  const signingSecret = env.DRIVE_BRIDGE_SECRET || env.ADMIN_TOKEN;
  if (!signingSecret) {
    return J({ error: 'Thiếu khoá bảo mật phiên tải lên trên máy chủ.' }, 503, cors);
  }

  const mimeType = b.mimeType === 'image/png' ? 'image/png' : b.mimeType === 'image/jpeg' ? 'image/jpeg' : '';
  const fileSize = Number(b.fileSize || 0);
  const fileName = S(b.fileName, 120).replace(/[\\/:*?"<>|]/g, '_');
  if (!mimeType || !fileName || !Number.isFinite(fileSize) || fileSize <= 0 || fileSize >= MAX_IMAGE_BYTES) {
    return J({ error: 'Tệp phải là ảnh PNG hoặc JPG có dung lượng dưới 100 MB.' }, 400, cors);
  }

  const bridgeRes = await fetch(String(env.DRIVE_BRIDGE_URL).trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'follow',
    body: JSON.stringify({
      action: 'initImage',
      secret: env.DRIVE_BRIDGE_SECRET || '',
      fileName,
      mimeType,
      fileSize,
    }),
  });

  const bridgeJson = await bridgeRes.json().catch(() => ({}));
  if (!bridgeRes.ok || !bridgeJson.ok || !isValidDriveUploadUri(bridgeJson.sessionUri)) {
    return J(
      { error: bridgeJson.error || 'Không khởi tạo được phiên lưu ảnh qua hệ thống trung gian.' },
      502,
      cors
    );
  }

  const uploadToken = await signUploadToken(
    {
      sessionUri: bridgeJson.sessionUri,
      mimeType,
      fileSize,
      fileName,
      exp: Date.now() + 30 * 60 * 1000,
    },
    signingSecret
  );

  return J({ uploadToken, fileName }, 200, cors);
}

async function handleDriveChunkUpload(req, env, cors) {
  const signingSecret = env.DRIVE_BRIDGE_SECRET || env.ADMIN_TOKEN;
  if (!signingSecret) {
    return J({ error: 'Thiếu khoá bảo mật phiên tải lên.' }, 503, cors);
  }

  const token = req.headers.get('X-Upload-Token') || '';
  const contentRange = req.headers.get('X-Content-Range') || '';
  const session = await verifyUploadToken(token, signingSecret);
  if (!session || !isValidDriveUploadUri(session.sessionUri)) {
    return J({ error: 'Phiên tải ảnh không hợp lệ hoặc đã hết hạn.' }, 401, cors);
  }

  const rangeMatch = contentRange.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
  if (!rangeMatch) {
    return J({ error: 'Thông tin mảnh dữ liệu không hợp lệ.' }, 400, cors);
  }
  const start = Number(rangeMatch[1]);
  const end = Number(rangeMatch[2]);
  const total = Number(rangeMatch[3]);
  if (total !== session.fileSize || start > end || end >= total) {
    return J({ error: 'Kích thước mảnh ảnh không khớp phiên tải lên.' }, 400, cors);
  }

  const chunkBuf = await req.arrayBuffer();
  if (chunkBuf.byteLength <= 0 || chunkBuf.byteLength > MAX_CHUNK_BYTES) {
    return J({ error: 'Kích thước mỗi phần tải lên vượt giới hạn cho phép.' }, 413, cors);
  }

  const driveRes = await fetch(session.sessionUri, {
    method: 'PUT',
    headers: {
      'Content-Type': session.mimeType,
      'Content-Range': contentRange,
    },
    body: chunkBuf,
  });

  if (driveRes.status === 308) {
    return J({ ok: true, done: false }, 200, cors);
  }

  if (driveRes.ok) {
    const parsed = await driveRes.json().catch(() => ({}));
    return J({ ok: true, done: true, name: parsed.name || session.fileName }, 200, cors);
  }

  return J({ error: `Đẩy mảnh ảnh lên lưu trữ thất bại (mã ${driveRes.status}).` }, 502, cors);
}

async function handleDriveSaveContractDoc(b, env, cors) {
  const record = await findContract(env, b.code, b.email);
  if (!record) return J({ error: 'Mã hợp đồng hoặc email chưa đúng.' }, 401, cors);

  if (!isValidBridgeUrl(env.DRIVE_BRIDGE_URL)) {
    return J(
      {
        error:
          'Cầu nối lưu trữ trung gian chưa được cấu hình (thiếu DRIVE_BRIDGE_URL trên máy chủ/Worker).',
      },
      503,
      cors
    );
  }

  const fileName = S(b.fileName, 140).replace(/[\\/:*?"<>|]/g, ' ').trim();
  const bodyHtml = String(b.bodyHtml || '');
  if (!fileName || !bodyHtml || bodyHtml.length > 150000) {
    return J({ error: 'Nội dung bản sao hợp đồng không hợp lệ.' }, 400, cors);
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

  const bridgeRes = await fetch(String(env.DRIVE_BRIDGE_URL).trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'follow',
    body: JSON.stringify({
      action: 'saveContractDoc',
      secret: env.DRIVE_BRIDGE_SECRET || '',
      fileName,
      fullHtml,
    }),
  });

  const bridgeJson = await bridgeRes.json().catch(() => ({}));
  if (!bridgeRes.ok || !bridgeJson.ok) {
    return J(
      { error: bridgeJson.error || 'Không lưu được bản sao hợp đồng qua hệ thống trung gian.' },
      502,
      cors
    );
  }

  return J({ ok: true, name: bridgeJson.name || fileName }, 200, cors);
}
