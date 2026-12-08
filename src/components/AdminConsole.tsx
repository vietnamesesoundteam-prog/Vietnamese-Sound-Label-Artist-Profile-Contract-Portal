import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Lock, RefreshCw, Save, Search } from 'lucide-react';
import {
  formatVnd,
  ORDER_STATUS_LABELS,
  type ContractRecord,
  type OrderRecord,
  type PublicConfig,
} from '../data/contractData';
import { apiUrl, getApiBase, getLocalAdminSnapshot } from '../utils/apiClient';

interface AdminConsoleProps {
  onConfigUpdated: () => void;
}

interface AdminExportPayload {
  codePrefix: string;
  config: PublicConfig;
  contracts: ContractRecord[];
  orders: OrderRecord[];
}

export const AdminConsole: React.FC<AdminConsoleProps> = ({ onConfigUpdated }) => {
  const [authStatus, setAuthStatus] = useState<'loading' | 'env' | 'claimed' | 'unclaimed' | 'static-local'>('loading');
  const [token, setToken] = useState<string>('');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [data, setData] = useState<AdminExportPayload | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [activeTab, setActiveTab] = useState<'orders' | 'contracts' | 'settings'>('orders');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedContract, setSelectedContract] = useState<ContractRecord | null>(null);

  const [configDraft, setConfigDraft] = useState<PublicConfig>({
    codePrefix: '071226',
    bankNo: '',
    bankName: '',
    bankOwner: '',
    vat: '',
    penalty: '',
    zalo: '',
  });
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMessage, setConfigMessage] = useState('');

  useEffect(() => {
    if (!getApiBase() && typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io')) {
      setAuthStatus('static-local');
      setToken('local');
      setData(getLocalAdminSnapshot());
      return;
    }

    fetch(apiUrl('/api/admin/status'))
      .then(async (res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          if (getApiBase()) {
            setAuthStatus('env');
          } else {
            setAuthStatus('static-local');
            setToken('local');
            setData(getLocalAdminSnapshot());
          }
          return;
        }
        const json = (await res.json()) as { mode?: 'env' | 'claimed' | 'unclaimed' };
        setAuthStatus(json.mode || 'env');
      })
      .catch(() => setAuthStatus('env'));
  }, []);

  const fetchAdminData = useCallback(async (bearer: string) => {
    if (bearer === 'local') {
      setData(getLocalAdminSnapshot());
      return;
    }
    setLoadingData(true);
    setDataError('');
    try {
      const res = await fetch(apiUrl('/api/admin/export'), {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      if (res.status === 401) {
        setToken('');
        setData(null);
        setAuthError('Phiên quản trị đã hết hạn, vui lòng đăng nhập lại.');
        return;
      }
      const json = (await res.json()) as AdminExportPayload & { error?: string };
      if (!res.ok) throw new Error(json.error || 'Không thể tải dữ liệu quản trị.');
      setData({
        codePrefix: json.codePrefix || '071226',
        config: json.config || {
          codePrefix: '071226',
          bankNo: '',
          bankName: '',
          bankOwner: '',
          vat: '',
          penalty: '',
          zalo: '',
        },
        contracts: json.contracts || [],
        orders: json.orders || [],
      });
      if (json.config) setConfigDraft(json.config);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!passcode.trim()) {
      setAuthError('Vui lòng nhập mật khẩu hoặc ADMIN_TOKEN.');
      return;
    }
    if (authStatus === 'unclaimed') {
      if (passcode.trim().length < 8) {
        setAuthError('Mật khẩu quản trị cần tối thiểu 8 ký tự.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setAuthError('Xác nhận mật khẩu chưa khớp.');
        return;
      }
    }

    setAuthBusy(true);
    try {
      const endpoint = authStatus === 'unclaimed' ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      if (res.status === 404 && getApiBase()) {
        // Cloudflare Worker uses Bearer ADMIN_TOKEN directly on /api/admin/export
        const directToken = passcode.trim();
        setToken(directToken);
        setPasscode('');
        setConfirmPasscode('');
        await fetchAdminData(directToken);
        return;
      }
      const json = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !json.token) {
        throw new Error(json.error || 'Xác thực không thành công.');
      }
      setToken(json.token);
      setPasscode('');
      setConfirmPasscode('');
      if (authStatus === 'unclaimed') setAuthStatus('claimed');
      await fetchAdminData(json.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Lỗi xác thực.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOrderStatusChange = async (orderId: number, status: string) => {
    if (!token || token === 'local') return;
    try {
      const res = await fetch(apiUrl(`/api/admin/orders/${orderId}/status`), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) return;
      setData((prev) =>
        prev
          ? {
              ...prev,
              orders: prev.orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
            }
          : null
      );
    } catch {
      // Ignore transient error
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || token === 'local') return;
    setSavingConfig(true);
    setConfigMessage('');
    try {
      const res = await fetch(apiUrl('/api/admin/config'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(configDraft),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error || 'Không thể lưu cấu hình.');
      setConfigMessage('Đã lưu cấu hình Bên A. Các hợp đồng mới sẽ tự động hiển thị thông tin này.');
      onConfigUpdated();
    } catch (err) {
      setConfigMessage(err instanceof Error ? err.message : 'Lỗi lưu cấu hình.');
    } finally {
      setSavingConfig(false);
    }
  };

  const exportJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vsl-export-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    if (!data) return;
    const contractMap = new Map<number, Record<string, string>>();
    data.contracts.forEach((c) => {
      try {
        contractMap.set(c.seq, JSON.parse(c.profile));
      } catch {
        contractMap.set(c.seq, {});
      }
    });
    const rows = [
      ['Order ID', 'Contract Code', 'Artist', 'Full Name', 'Email', 'Service', 'Package', 'Months', 'Amount (VND)', 'Status', 'Created At'],
      ...data.orders.map((o) => {
        const p = contractMap.get(o.seq) || {};
        return [
          String(o.id),
          `${data.codePrefix}-${o.seq}`,
          p.artist || '',
          p.fullName || '',
          p.email || '',
          o.service,
          o.package || '',
          String(o.months || 1),
          String(o.amount || 0),
          o.status,
          o.created_at,
        ];
      }),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vsl-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const contractBySeq = useMemo(() => {
    const map = new Map<number, { email: string; profile: Record<string, string> }>();
    (data?.contracts || []).forEach((c) => {
      try {
        map.set(c.seq, { email: c.email, profile: JSON.parse(c.profile) });
      } catch {
        map.set(c.seq, { email: c.email, profile: {} });
      }
    });
    return map;
  }, [data]);

  const filteredContracts = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.contracts;
    return data.contracts.filter((c) => {
      const code = `${data.codePrefix}-${c.seq}`.toLowerCase();
      return (
        code.includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.profile.toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery]);

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      const code = `${data.codePrefix}-${o.seq}`.toLowerCase();
      const info = contractBySeq.get(o.seq);
      const artist = (info?.profile.artist || '').toLowerCase();
      const email = (info?.email || '').toLowerCase();
      return (
        code.includes(q) ||
        artist.includes(q) ||
        email.includes(q) ||
        o.service.toLowerCase().includes(q) ||
        (o.package || '').toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, statusFilter, contractBySeq]);

  const metrics = useMemo(() => {
    const orders = data?.orders || [];
    const contracts = data?.contracts || [];
    const pendingCount = orders.filter((o) => o.status === 'pending_payment').length;
    const totalRevenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((acc, o) => acc + (o.amount || 0), 0);
    return {
      contractsCount: contracts.length,
      ordersCount: orders.length,
      pendingCount,
      totalRevenue,
    };
  }, [data]);

  if (!token) {
    return (
      <div className="max-w-md mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              {authStatus === 'unclaimed'
                ? 'Thiết lập mật khẩu quản trị'
                : 'Đăng nhập Quản trị VSL'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {authStatus === 'unclaimed'
                ? 'Thiết lập một lần để bảo vệ bảng điều khiển và xuất dữ liệu.'
                : 'Nhập ADMIN_TOKEN hoặc mật khẩu quản trị đã thiết lập.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleAuthSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              {authStatus === 'unclaimed' ? 'Tạo mật khẩu quản trị (tối thiểu 8 ký tự)' : 'Mã quản trị'}
            </span>
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>

          {authStatus === 'unclaimed' && (
            <label className="block">
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nhập lại mật khẩu quản trị
              </span>
              <input
                type="password"
                value={confirmPasscode}
                onChange={(e) => setConfirmPasscode(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
          )}

          {authError && (
            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{authError}</p>
          )}

          <button
            type="submit"
            disabled={authBusy || authStatus === 'loading'}
            className="w-full px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {authBusy
              ? 'Đang xác thực…'
              : authStatus === 'unclaimed'
                ? 'Lưu mật khẩu và mở bảng điều khiển'
                : 'Đăng nhập'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Quản trị Hợp đồng & Đơn dịch vụ
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Tiền tố mã hiện tại: <span className="font-mono-tabular">{data?.codePrefix || '071226'}</span> ·{' '}
            {authStatus === 'static-local'
              ? 'Chế độ tĩnh (dữ liệu lưu tạm trên trình duyệt, chưa gắn Cloudflare Worker VITE_API_BASE)'
              : 'Dữ liệu lưu trực tiếp trên máy chủ'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchAdminData(token)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất CSV
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất JSON
          </button>
          <button
            type="button"
            onClick={() => {
              setToken('');
              setData(null);
            }}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
          >
            Đăng xuất
          </button>
        </div>
      </div>

      {/* Metrics summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Hồ sơ nghệ sĩ</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50">
            {metrics.contractsCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng đơn dịch vụ</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50">
            {metrics.ordersCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Chờ thanh toán</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-amber-600 dark:text-amber-400">
            {metrics.pendingCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng giá trị đơn</div>
          <div className="mt-1 text-2xl font-bold font-mono-tabular text-indigo-600 dark:text-indigo-400">
            {formatVnd(metrics.totalRevenue)}
          </div>
        </div>
      </div>

      {/* Tabs & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'orders'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Đơn dịch vụ ({data?.orders.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('contracts')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'contracts'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Hợp đồng ({data?.contracts.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'settings'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Cấu hình Bên A
          </button>
        </div>

        {activeTab !== 'settings' && (
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã HĐ, nghệ danh, email…"
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 w-64"
              />
            </div>
            {activeTab === 'orders' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="all">Tất cả trạng thái</option>
                {Object.entries(ORDER_STATUS_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {dataError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-700 dark:text-rose-300">
          {dataError}
        </div>
      )}

      {loadingData ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
          Đang tải dữ liệu…
        </div>
      ) : activeTab === 'orders' ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          {filteredOrders.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Chưa có đơn dịch vụ nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-semibold">Đơn</th>
                  <th className="py-3 px-4 font-semibold">Mã hợp đồng</th>
                  <th className="py-3 px-4 font-semibold">Nghệ sĩ</th>
                  <th className="py-3 px-4 font-semibold">Dịch vụ & Gói</th>
                  <th className="py-3 px-4 font-semibold text-right">Số tiền</th>
                  <th className="py-3 px-4 font-semibold">Trạng thái</th>
                  <th className="py-3 px-4 font-semibold">Ngày tạo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredOrders.map((order) => {
                  const info = contractBySeq.get(order.seq);
                  return (
                    <tr
                      key={order.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono-tabular text-slate-500">#{order.id}</td>
                      <td className="py-3 px-4 font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {data?.codePrefix}-{order.seq}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {info?.profile.artist || order.sign_name}
                        </div>
                        <div className="text-xs text-slate-500">{info?.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-900 dark:text-slate-100">
                          {order.service} · {order.package}
                        </div>
                        <div className="text-xs text-slate-500">{order.months} tháng</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {formatVnd(order.amount || 0)}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={order.status}
                          onChange={(e) => handleOrderStatusChange(order.id, e.target.value)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-200"
                        >
                          {Object.entries(ORDER_STATUS_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500">
                        {new Date(order.created_at).toLocaleDateString('vi-VN')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : activeTab === 'contracts' ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          {filteredContracts.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Chưa có hợp đồng nào được cấp mã.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-semibold">Mã hợp đồng</th>
                  <th className="py-3 px-4 font-semibold">Nghệ danh</th>
                  <th className="py-3 px-4 font-semibold">Họ và tên</th>
                  <th className="py-3 px-4 font-semibold">Liên hệ</th>
                  <th className="py-3 px-4 font-semibold">Tư cách</th>
                  <th className="py-3 px-4 font-semibold">Ngày cấp mã</th>
                  <th className="py-3 px-4 font-semibold text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredContracts.map((contract) => {
                  let profile: Record<string, string> = {};
                  try {
                    profile = JSON.parse(contract.profile);
                  } catch {
                    profile = {};
                  }
                  return (
                    <tr
                      key={contract.seq}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                        {data?.codePrefix}-{contract.seq}/HĐHT-VSL
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {profile.artist}
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        {profile.fullName}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-900 dark:text-slate-100">{contract.email}</div>
                        <div className="text-xs text-slate-500">{profile.phone}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{profile.role}</td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500">
                        {new Date(contract.created_at).toLocaleDateString('vi-VN')}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedContract(contract)}
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Xem hồ sơ
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSaveConfig}
          className="max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              Thông tin Bên A hiển thị trên hợp đồng
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Để trống bất kỳ mục nào nếu muốn hợp đồng giữ nguyên dấu ngoặc mẫu như bản gốc.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Số tài khoản nhận thanh toán
              </span>
              <input
                type="text"
                value={configDraft.bankNo}
                onChange={(e) => setConfigDraft({ ...configDraft, bankNo: e.target.value })}
                placeholder="VD: 1903..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ngân hàng
              </span>
              <input
                type="text"
                value={configDraft.bankName}
                onChange={(e) => setConfigDraft({ ...configDraft, bankName: e.target.value })}
                placeholder="VD: Techcombank"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Chủ tài khoản
              </span>
              <input
                type="text"
                value={configDraft.bankOwner}
                onChange={(e) => setConfigDraft({ ...configDraft, bankOwner: e.target.value })}
                placeholder="VD: NGUYEN MINH HUY"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Trạng thái thuế GTGT (Điều 2.3)
              </span>
              <input
                type="text"
                value={configDraft.vat}
                onChange={(e) => setConfigDraft({ ...configDraft, vat: e.target.value })}
                placeholder="VD: đã hoặc chưa"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Mức phạt vi phạm (Điều 6.2)
              </span>
              <input
                type="text"
                value={configDraft.penalty}
                onChange={(e) => setConfigDraft({ ...configDraft, penalty: e.target.value })}
                placeholder="VD: 5.000.000 VNĐ"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Zalo / kênh hỗ trợ bổ sung (Điều 5.2)
              </span>
              <input
                type="text"
                value={configDraft.zalo}
                onChange={(e) => setConfigDraft({ ...configDraft, zalo: e.target.value })}
                placeholder="VD: Zalo 09xx.xxx.xxx"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>
          </div>

          {configMessage && (
            <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
              {configMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={savingConfig}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {savingConfig ? 'Đang lưu…' : 'Lưu cấu hình Bên A'}
          </button>
        </form>
      )}

      {selectedContract && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedContract(null);
          }}
        >
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50 font-mono-tabular">
              Hồ sơ {data?.codePrefix}-{selectedContract.seq}/HĐHT-VSL
            </h3>
            <pre className="text-xs font-mono bg-slate-50 dark:bg-slate-950 p-4 rounded-xl overflow-x-auto text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800">
              {JSON.stringify(
                {
                  profile: JSON.parse(selectedContract.profile),
                  links: JSON.parse(selectedContract.links || '{}'),
                },
                null,
                2
              )}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedContract(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
