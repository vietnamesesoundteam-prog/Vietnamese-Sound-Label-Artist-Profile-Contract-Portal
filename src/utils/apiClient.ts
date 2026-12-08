import {
  calculatePackageAmount,
  normalizeCodeInput,
  ADDITIONAL_SERVICES,
  type ContractRecord,
  type OrderRecord,
  type PackageKey,
  type PublicConfig,
} from '../data/contractData';

const ENV_API_BASE = (import.meta.env.VITE_API_BASE || '').trim().replace(/\/+$/, '');

export const CODE_PREFIX_DEFAULT = '071226';

export function getApiBase(): string {
  return ENV_API_BASE;
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return ENV_API_BASE ? `${ENV_API_BASE}${normalized}` : normalized;
}

const LS_CONTRACTS_KEY = 'vsl-local-contracts-v1';
const LS_ORDERS_KEY = 'vsl-local-orders-v1';
const LS_CONFIG_KEY = 'vsl-local-config-v1';

interface LocalContractItem {
  seq: number;
  req_id: string;
  email: string;
  profile: Record<string, string>;
  links: Record<string, string>;
  created_at: string;
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function isStaticGithubPagesWithoutApi(): boolean {
  return (
    !ENV_API_BASE &&
    typeof window !== 'undefined' &&
    window.location.hostname.endsWith('.github.io')
  );
}

async function fetchJsonOrFallback<T>(
  path: string,
  init: RequestInit | undefined,
  fallbackFn: () => T
): Promise<{ data: T; usedLocalFallback: boolean }> {
  if (isStaticGithubPagesWithoutApi()) {
    return { data: fallbackFn(), usedLocalFallback: true };
  }

  try {
    const res = await fetch(apiUrl(path), init);
    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    if (!isJson && (res.status === 404 || res.status === 405)) {
      return { data: fallbackFn(), usedLocalFallback: true };
    }

    const json = (await res.json()) as T & { error?: string };
    if (!res.ok) {
      throw new Error(json.error || `Lỗi máy chủ (${res.status}).`);
    }
    return { data: json, usedLocalFallback: false };
  } catch (err) {
    if (err instanceof TypeError) {
      return { data: fallbackFn(), usedLocalFallback: true };
    }
    throw err;
  }
}

function parseSeqFromCode(code: string, prefix = CODE_PREFIX_DEFAULT): number {
  const cleaned = normalizeCodeInput(code);
  const match = cleaned.match(new RegExp(`^${prefix}-(\\d{1,9})$`, 'i'));
  return match ? Number(match[1]) : 0;
}

function getLocalConfig(): PublicConfig {
  return readJsonStorage<PublicConfig>(LS_CONFIG_KEY, {
    codePrefix: CODE_PREFIX_DEFAULT,
    bankNo: '',
    bankName: '',
    bankOwner: '',
    vat: '',
    penalty: '',
    zalo: '',
  });
}

export async function fetchPublicConfig(): Promise<PublicConfig> {
  const { data } = await fetchJsonOrFallback<PublicConfig>(
    '/api/config',
    undefined,
    () => getLocalConfig()
  );
  return data;
}

export interface RegisterResponse {
  code: string;
  fullCode?: string;
}

export async function registerArtistContract(payload: {
  requestId: string;
  terms: boolean;
  profile: Record<string, string>;
}): Promise<RegisterResponse> {
  const { data } = await fetchJsonOrFallback<RegisterResponse>(
    '/api/register',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    () => {
      const contracts = readJsonStorage<LocalContractItem[]>(LS_CONTRACTS_KEY, []);
      let existing = contracts.find((c) => c.req_id === payload.requestId);
      if (!existing) {
        const nextSeq = contracts.reduce((max, c) => Math.max(max, c.seq), 0) + 1;
        existing = {
          seq: nextSeq,
          req_id: payload.requestId,
          email: payload.profile.email || '',
          profile: payload.profile,
          links: {},
          created_at: new Date().toISOString(),
        };
        contracts.push(existing);
        writeJsonStorage(LS_CONTRACTS_KEY, contracts);
      }
      const cfg = getLocalConfig();
      const shortCode = `${cfg.codePrefix}-${existing.seq}`;
      return {
        code: shortCode,
        fullCode: `${shortCode}/HĐHT-VSL`,
      };
    }
  );
  return data;
}

export interface LoginResponse {
  code?: string;
  fullCode?: string;
  profile: Record<string, string>;
  links: Record<string, string>;
  orders?: OrderRecord[];
}

export async function loginWithContractCode(payload: {
  code: string;
  email: string;
}): Promise<LoginResponse> {
  const { data } = await fetchJsonOrFallback<LoginResponse>(
    '/api/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    () => {
      const cfg = getLocalConfig();
      const seq = parseSeqFromCode(payload.code, cfg.codePrefix);
      const contracts = readJsonStorage<LocalContractItem[]>(LS_CONTRACTS_KEY, []);
      const found = contracts.find(
        (c) => c.seq === seq && c.email.trim().toLowerCase() === payload.email.trim().toLowerCase()
      );
      if (!found) {
        throw new Error('Mã hợp đồng hoặc email chưa đúng.');
      }
      const orders = readJsonStorage<OrderRecord[]>(LS_ORDERS_KEY, []).filter((o) => o.seq === seq);
      const shortCode = `${cfg.codePrefix}-${found.seq}`;
      return {
        code: shortCode,
        fullCode: `${shortCode}/HĐHT-VSL`,
        profile: found.profile,
        links: found.links || {},
        orders,
      };
    }
  );
  return data;
}

export interface CreateOrderResponse {
  ok: boolean;
  orderId: number;
  amount: number;
  status?: string;
}

function computeOrderAmountLocal(service: string, pkgId: string, months: number): number {
  if (service === 'artist-profile' && (pkgId === 'basic' || pkgId === 'plus' || pkgId === 'sig')) {
    return calculatePackageAmount(pkgId as PackageKey, months);
  }
  const svc = ADDITIONAL_SERVICES.find((s) => s.service === service);
  const pkg = svc?.packages.find((p) => p.id === pkgId);
  return pkg ? pkg.price : 0;
}

export async function createServiceOrder(payload: {
  code: string;
  email: string;
  service: string;
  package: string;
  months: number;
  signName: string;
  answers: Record<string, unknown>;
  links?: Record<string, string>;
}): Promise<CreateOrderResponse> {
  const { data } = await fetchJsonOrFallback<CreateOrderResponse>(
    '/api/orders',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    () => {
      const cfg = getLocalConfig();
      const seq = parseSeqFromCode(payload.code, cfg.codePrefix);
      const contracts = readJsonStorage<LocalContractItem[]>(LS_CONTRACTS_KEY, []);
      const idx = contracts.findIndex(
        (c) => c.seq === seq && c.email.trim().toLowerCase() === payload.email.trim().toLowerCase()
      );
      if (idx >= 0 && payload.links) {
        contracts[idx] = { ...contracts[idx], links: payload.links };
        writeJsonStorage(LS_CONTRACTS_KEY, contracts);
      }

      const orders = readJsonStorage<OrderRecord[]>(LS_ORDERS_KEY, []);
      const nextId = orders.reduce((max, o) => Math.max(max, o.id), 0) + 1;
      const amount = computeOrderAmountLocal(payload.service, payload.package, payload.months);
      const record: OrderRecord = {
        id: nextId,
        seq: seq || 1,
        service: payload.service,
        package: payload.package,
        months: payload.months,
        amount,
        answers: JSON.stringify(payload.answers || {}),
        sign_name: payload.signName,
        status: 'pending_payment',
        created_at: new Date().toISOString(),
      };
      orders.unshift(record);
      writeJsonStorage(LS_ORDERS_KEY, orders);
      return {
        ok: true,
        orderId: nextId,
        amount,
        status: 'pending_payment',
      };
    }
  );
  return data;
}

export function getLocalAdminSnapshot(): {
  codePrefix: string;
  config: PublicConfig;
  contracts: ContractRecord[];
  orders: OrderRecord[];
} {
  const cfg = getLocalConfig();
  const contracts = readJsonStorage<LocalContractItem[]>(LS_CONTRACTS_KEY, []).map((c) => ({
    seq: c.seq,
    req_id: c.req_id,
    email: c.email,
    profile: JSON.stringify(c.profile),
    links: JSON.stringify(c.links || {}),
    created_at: c.created_at,
  }));
  const orders = readJsonStorage<OrderRecord[]>(LS_ORDERS_KEY, []);
  return {
    codePrefix: cfg.codePrefix,
    config: cfg,
    contracts,
    orders,
  };
}
