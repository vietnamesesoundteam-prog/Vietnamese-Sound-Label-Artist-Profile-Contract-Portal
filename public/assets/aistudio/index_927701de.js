// Vietnamese Sound Label – API cấp mã hợp đồng (Cloudflare Worker + D1)
// Mã = CODE_PREFIX + "-" + số thứ tự tăng dần (AUTOINCREMENT của D1: bắt đầu từ 1, không bao giờ trùng hay tái sử dụng).
const PRICE = { basic: 28000, plus: 99000, sig: 199000 }; // đ/tháng, khớp trang đăng ký (Basic: giá khuyến mãi)
const MONTHS = [1, 3, 6, 12];
const PF = ['fullName', 'artist', 'email', 'phone', 'addr', 'role', 'site', 'siteUrl', 'src', 'srcOther', 'affil', 'affilName'];
const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json;charset=utf-8', ...h } });
const S = (v, n = 500) => String(v ?? '').trim().slice(0, n);
const free = (o) => Object.fromEntries(Object.entries(o || {}).slice(0, 40).filter(([k]) => /^\w{1,30}$/.test(k))
  .map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 20).map((x) => S(x, 300)) : S(v, 1500)]));
const seqOf = (code, env) => {
  const m = S(code, 40).toUpperCase().replace(/\s/g, '').replace(/\/.*$/, '').match(new RegExp('^' + (env.CODE_PREFIX || '071226') + '-(\\d{1,9})$'));
  return m ? +m[1] : 0;
};
const find = (env, code, email) => env.DB.prepare('SELECT seq, profile, links FROM contracts WHERE seq = ? AND lower(email) = lower(?)').bind(seqOf(code, env), S(email, 200)).first();

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allow = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const okOrigin = !allow.length || allow.includes(origin);
    const cors = { 'Access-Control-Allow-Origin': allow.length ? (okOrigin ? origin : allow[0]) : '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'content-type,authorization', Vary: 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const path = new URL(req.url).pathname;
    try {
      if (req.method === 'GET' && path === '/api/admin/export') return admin(req, env, cors);
      if (req.method !== 'POST') return J({ error: 'Not found' }, 404, cors);
      if (!okOrigin) return J({ error: 'Forbidden' }, 403, cors);
      const raw = await req.text();
      if (raw.length > 50000) return J({ error: 'Dữ liệu quá lớn' }, 413, cors);
      let b; try { b = JSON.parse(raw); } catch { return J({ error: 'Dữ liệu không hợp lệ' }, 400, cors); }
      if (path === '/api/register') return register(b, env, cors);
      if (path === '/api/login') return login(b, env, cors);
      if (path === '/api/orders') return order(b, env, cors);
      return J({ error: 'Not found' }, 404, cors);
    } catch (e) {
      console.error(e);
      return J({ error: 'Lỗi hệ thống, vui lòng thử lại.' }, 500, cors);
    }
  },
};

// Tạo mã mới. requestId (UUID do trang sinh ra) giúp bấm đúp / gửi lại vẫn chỉ ra MỘT mã.
async function register(b, env, cors) {
  const p = b.profile || {};
  const profile = Object.fromEntries(PF.map((k) => [k, S(p[k])]));
  if (!S(b.requestId, 80) || !b.terms || ['fullName', 'artist', 'email', 'phone', 'addr', 'role', 'site', 'src', 'affil'].some((k) => !profile[k])) return J({ error: 'Vui lòng điền đủ thông tin.' }, 400, cors);
  if (!/^\S+@\S+\.\S+$/.test(profile.email)) return J({ error: 'Email chưa đúng định dạng.' }, 400, cors);
  const rid = S(b.requestId, 80), q = () => env.DB.prepare('SELECT seq FROM contracts WHERE req_id = ?').bind(rid).first();
  let row = await q();
  if (!row) {
    try {
      row = await env.DB.prepare('INSERT INTO contracts (req_id, email, profile, created_at) VALUES (?, ?, ?, ?) RETURNING seq')
        .bind(rid, profile.email, JSON.stringify(profile), new Date().toISOString()).first();
    } catch (e) { row = await q(); if (!row) throw e; }
  }
  return J({ code: `${env.CODE_PREFIX || '071226'}-${row.seq}` }, 200, cors);
}

// Đăng nhập: mã + email đã đăng ký (mã tăng dần nên dễ đoán, cần thêm email để không lộ dữ liệu người khác).
async function login(b, env, cors) {
  const r = await find(env, b.code, b.email);
  if (!r) return J({ error: 'Mã hợp đồng hoặc email chưa đúng.' }, 401, cors);
  return J({ profile: JSON.parse(r.profile), links: JSON.parse(r.links || '{}') }, 200, cors);
}

// Lưu đơn dịch vụ. Một mã có thể có nhiều đơn (service khác nhau) → dùng chung cho các dịch vụ khác của hệ thống.
async function order(b, env, cors) {
  const r = await find(env, b.code, b.email);
  if (!r) return J({ error: 'Mã hợp đồng hoặc email chưa đúng.' }, 401, cors);
  const months = +b.months;
  if (!PRICE[b.package] || !MONTHS.includes(months)) return J({ error: 'Gói hoặc thời hạn không hợp lệ.' }, 400, cors);
  const amount = PRICE[b.package] * months; // luôn tính lại ở máy chủ
  const links = free(b.links), now = new Date().toISOString();
  const [o] = await env.DB.batch([
    env.DB.prepare('INSERT INTO orders (seq, service, package, months, amount, answers, sign_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
      .bind(r.seq, S(b.service, 40) || 'artist-profile', b.package, months, amount, JSON.stringify(free(b.answers)), S(b.signName, 200), now),
    env.DB.prepare('UPDATE contracts SET links = ? WHERE seq = ?').bind(JSON.stringify(links), r.seq),
  ]);
  return J({ ok: true, orderId: o.results[0].id, amount }, 200, cors);
}

// Xuất dữ liệu cho chủ hệ thống: Authorization: Bearer <ADMIN_TOKEN>
async function admin(req, env, cors) {
  if (!env.ADMIN_TOKEN || req.headers.get('authorization') !== 'Bearer ' + env.ADMIN_TOKEN) return J({ error: 'Unauthorized' }, 401, cors);
  const c = await env.DB.prepare('SELECT seq, profile, links, created_at FROM contracts ORDER BY seq DESC LIMIT 500').all();
  const o = await env.DB.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 500').all();
  return J({ contracts: c.results, orders: o.results }, 200, cors);
}
