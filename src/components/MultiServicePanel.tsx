import React, { useState } from 'react';
import {
  ADDITIONAL_SERVICES,
  formatVnd,
  normalizeCodeInput,
  normalizeText,
  ORDER_STATUS_LABELS,
  type OrderRecord,
  type PortalFormState,
  type ServiceKey,
} from '../data/contractData';

interface MultiServicePanelProps {
  data: PortalFormState;
  existingOrders: OrderRecord[];
  initialService?: Exclude<ServiceKey, 'artist-profile'>;
  onLoginSuccess: (payload: {
    code: string;
    fullCode: string;
    profile: Record<string, string>;
    links: Record<string, string>;
    orders: OrderRecord[];
  }) => void;
  onOrderCreated: (order: OrderRecord) => void;
  onGoRegisterNew: () => void;
}

export const MultiServicePanel: React.FC<MultiServicePanelProps> = ({
  data,
  existingOrders,
  initialService = 'distribution',
  onLoginSuccess,
  onOrderCreated,
  onGoRegisterNew,
}) => {
  const [loginCode, setLoginCode] = useState(data.loginCode || data.short || '');
  const [loginEmail, setLoginEmail] = useState(data.loginEmail || data.email || '');
  const [loginErr, setLoginErr] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [selectedService, setSelectedService] =
    useState<Exclude<ServiceKey, 'artist-profile'>>(initialService);
  const [selectedPkg, setSelectedPkg] = useState('single_release');
  const [projectTitle, setProjectTitle] = useState('');
  const [releaseDate, setReleaseDate] = useState('');
  const [notes, setNotes] = useState('');
  const [signName, setSignName] = useState(data.fullName || '');
  const [agree, setAgree] = useState(false);
  const [submitErr, setSubmitErr] = useState('');
  const [submitOk, setSubmitOk] = useState('');
  const [submitBusy, setSubmitBusy] = useState(false);

  const activeServiceDef =
    ADDITIONAL_SERVICES.find((s) => s.service === selectedService) || ADDITIONAL_SERVICES[0];

  const handleSelectService = (svc: Exclude<ServiceKey, 'artist-profile'>) => {
    setSelectedService(svc);
    const def = ADDITIONAL_SERVICES.find((s) => s.service === svc);
    if (def && def.packages[0]) {
      setSelectedPkg(def.packages[0].id);
    }
    setSubmitErr('');
    setSubmitOk('');
  };

  const handleQuickLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginErr('');
    const code = normalizeCodeInput(loginCode);
    if (!code || !loginEmail.trim()) {
      setLoginErr('Vui lòng nhập đầy đủ mã hợp đồng và email đã đăng ký.');
      return;
    }
    setLoginBusy(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, email: loginEmail.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Không thể đăng nhập.');
      onLoginSuccess(json);
      setSignName(json.profile?.fullName || '');
    } catch (err) {
      setLoginErr(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitErr('');
    setSubmitOk('');
    if (!projectTitle.trim()) {
      setSubmitErr('Vui lòng nhập tên sản phẩm / dự án âm nhạc.');
      return;
    }
    if (!agree || normalizeText(signName) !== normalizeText(data.fullName)) {
      setSubmitErr('Hãy tích xác nhận và nhập đúng họ tên đã đăng ký để gửi yêu cầu.');
      return;
    }

    setSubmitBusy(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: data.short,
          email: data.email,
          service: selectedService,
          package: selectedPkg,
          months: 1,
          signName,
          answers: {
            projectTitle: projectTitle.trim(),
            releaseDate: releaseDate.trim(),
            notes: notes.trim(),
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Không thể lưu đơn dịch vụ.');

      onOrderCreated({
        id: json.orderId,
        seq: Number(data.short.split('-').pop() || 0),
        service: selectedService,
        package: selectedPkg,
        months: 1,
        amount: json.amount,
        answers: JSON.stringify({ projectTitle, releaseDate, notes }),
        sign_name: signName,
        status: json.status || 'pending_payment',
        created_at: new Date().toISOString(),
      });

      setSubmitOk(
        `Đã ghi nhận đơn #${json.orderId} (${formatVnd(json.amount)}) cho mã hợp đồng ${data.code}. Vui lòng chuyển khoản kèm nội dung ${data.code}.`
      );
      setProjectTitle('');
      setReleaseDate('');
      setNotes('');
    } catch (err) {
      setSubmitErr(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setSubmitBusy(false);
    }
  };

  if (!data.code) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-8 space-y-5">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Đăng ký dịch vụ mở rộng bằng mã hợp đồng
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Mỗi nghệ sĩ chỉ cần cấp mã hợp đồng một lần. Đăng nhập bằng mã hiện có để đăng ký thêm
            Phát hành nhạc (Distribution) hoặc Mixing & Mastering.
          </p>
        </div>

        <form onSubmit={handleQuickLogin} className="space-y-4">
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Mã hợp đồng của bạn
            </span>
            <input
              type="text"
              value={loginCode}
              onChange={(e) => setLoginCode(e.target.value)}
              placeholder="VD: 071226-1"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </label>
          <label className="block">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Email đã đăng ký
            </span>
            <input
              type="email"
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="artist@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </label>
          {loginErr && <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{loginErr}</p>}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={loginBusy}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {loginBusy ? 'Đang kiểm tra…' : 'Đăng nhập bằng mã hợp đồng'}
            </button>
            <button
              type="button"
              onClick={onGoRegisterNew}
              className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              Chưa có mã? Đăng ký hồ sơ mới
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="text-xs text-indigo-700 dark:text-indigo-300 font-medium">
            Hồ sơ đang sử dụng · {data.artist}
          </div>
          <div className="text-base font-bold font-mono-tabular text-slate-900 dark:text-slate-50">
            {data.code}
          </div>
        </div>
        <div className="text-xs text-slate-600 dark:text-slate-300">
          {data.fullName} · {data.email}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Đăng ký phụ lục dịch vụ mới
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Không cần khai báo lại thông tin cá nhân; đơn mới gắn trực tiếp vào mã hợp đồng của
              bạn.
            </p>
          </div>

          <div className="flex gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            {ADDITIONAL_SERVICES.map((svc) => (
              <button
                key={svc.service}
                type="button"
                onClick={() => handleSelectService(svc.service)}
                className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  selectedService === svc.service
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {svc.title}
              </button>
            ))}
          </div>

          <form onSubmit={handleOrderSubmit} className="space-y-4">
            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Chọn hạng mục
              </span>
              <div className="space-y-2">
                {activeServiceDef.packages.map((item) => (
                  <label
                    key={item.id}
                    className={`flex items-start justify-between gap-4 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                      selectedPkg === item.id
                        ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 dark:border-indigo-500'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="multiPkg"
                        checked={selectedPkg === item.id}
                        onChange={() => setSelectedPkg(item.id)}
                        className="mt-1 accent-indigo-600"
                      />
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {item.detail}
                        </div>
                      </div>
                    </div>
                    <span className="text-sm font-bold font-mono-tabular text-slate-900 dark:text-slate-100 shrink-0">
                      {formatVnd(item.price)}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block">
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tên sản phẩm / dự án
                </span>
                <input
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="VD: Đêm nay không ngủ (Single)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
              <label className="block">
                <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Ngày dự kiến phát hành / bàn giao
                </span>
                <input
                  type="text"
                  value={releaseDate}
                  onChange={(e) => setReleaseDate(e.target.value)}
                  placeholder="VD: 20/12/2026"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </label>
            </div>

            <label className="block">
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Link tư liệu / ghi chú kỹ thuật
              </span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Dán link Google Drive audio, artwork hoặc yêu cầu cụ thể…"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>

            <label className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
                className="mt-1 accent-indigo-600"
              />
              <span>
                Tôi xác nhận phụ lục dịch vụ này tuân theo Master Agreement{' '}
                <strong className="font-mono-tabular">{data.code}</strong> đã ký.
              </span>
            </label>

            <label className="block">
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Gõ đúng họ tên đã đăng ký ({data.fullName}) để ký xác nhận
              </span>
              <input
                type="text"
                value={signName}
                onChange={(e) => setSignName(e.target.value)}
                placeholder={data.fullName}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </label>

            {submitErr && (
              <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{submitErr}</p>
            )}
            {submitOk && (
              <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
                {submitOk}
              </p>
            )}

            <button
              type="submit"
              disabled={submitBusy}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitBusy ? 'Đang gửi yêu cầu…' : 'Xác nhận đăng ký dịch vụ'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 self-start">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">
            Lịch sử đơn trên mã {data.short}
          </h3>
          {existingOrders.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Chưa có đơn dịch vụ nào được ghi nhận cho mã hợp đồng này.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {existingOrders.map((order) => (
                <div key={order.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      #{order.id} · {order.service} ({order.package})
                    </span>
                    <span className="text-sm font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                      {formatVnd(order.amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>{ORDER_STATUS_LABELS[order.status] || order.status}</span>
                    <span className="font-mono-tabular">
                      {new Date(order.created_at).toLocaleDateString('vi-VN')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
