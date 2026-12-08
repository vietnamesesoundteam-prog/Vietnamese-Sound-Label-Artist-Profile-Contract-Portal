import { useCallback, useEffect, useState } from 'react';
import { AdminConsole } from './components/AdminConsole';
import { ArtistPortal } from './components/ArtistPortal';
import { BackgroundWaves } from './components/BackgroundWaves';
import { LegalModals, type LegalModalType } from './components/LegalModals';
import { MultiServicePanel } from './components/MultiServicePanel';
import {
  INITIAL_FORM_STATE,
  parseServicesList,
  type OrderRecord,
  type PortalFormState,
  type PublicConfig,
  type ServiceKey,
} from './data/contractData';
import { ambientAudio } from './utils/ambientAudio';
import { fetchPublicConfig } from './utils/apiClient';

type AppView = 'portal' | 'services' | 'admin';

const STEP_LABELS = ['Đăng nhập', 'Thông tin', 'Gói dịch vụ', 'Hồ sơ', 'Nền tảng', 'Hợp đồng'];

const isEditingEnv =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  !window.location.hostname.startsWith('ais-pre-');

export default function App() {
  const [view, setView] = useState<AppView>('portal');
  const [initialMultiService, setInitialMultiService] =
    useState<Exclude<ServiceKey, 'artist-profile'>>('distribution');
  const [data, setData] = useState<PortalFormState>(INITIAL_FORM_STATE);
  const [step, setStep] = useState(0);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [existingOrders, setExistingOrders] = useState<OrderRecord[]>([]);
  const [activeModal, setActiveModal] = useState<LegalModalType>(null);
  const [musicOn, setMusicOn] = useState(false);
  const [showPreviewBar, setShowPreviewBar] = useState(isEditingEnv);
  const [themeOverride, setThemeOverride] = useState<'auto' | 'dark' | 'light'>('auto');

  const [config, setConfig] = useState<PublicConfig>({
    codePrefix: '071226',
    bankNo: '',
    bankName: '',
    bankOwner: '',
    vat: '',
    penalty: '',
    zalo: '',
  });

  const loadPublicConfig = useCallback(() => {
    fetchPublicConfig()
      .then((json) => {
        if (json.codePrefix) {
          setConfig(json);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadPublicConfig();
  }, [loadPublicConfig]);

  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      if (themeOverride === 'auto') {
        root.removeAttribute('data-theme');
        root.classList.toggle('dark', mq.matches);
      } else {
        root.setAttribute('data-theme', themeOverride);
        root.classList.toggle('dark', themeOverride === 'dark');
      }
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [themeOverride]);

  useEffect(() => {
    const startOnFirstInteraction = (e: Event) => {
      window.removeEventListener('click', startOnFirstInteraction);
      window.removeEventListener('keydown', startOnFirstInteraction);
      let pref: string | null = null;
      try {
        pref = localStorage.getItem('vsl-music');
      } catch {
        pref = null;
      }
      const target = e.target as HTMLElement | null;
      if (pref !== 'off' && !ambientAudio.getPlaying() && !target?.closest?.('.vsl-mu')) {
        const playing = ambientAudio.toggle(true);
        setMusicOn(playing);
      }
    };
    window.addEventListener('click', startOnFirstInteraction);
    window.addEventListener('keydown', startOnFirstInteraction);
    return () => {
      window.removeEventListener('click', startOnFirstInteraction);
      window.removeEventListener('keydown', startOnFirstInteraction);
      ambientAudio.dispose();
    };
  }, []);

  const handleToggleMusic = () => {
    const playing = ambientAudio.toggle();
    setMusicOn(playing);
    try {
      localStorage.setItem('vsl-music', playing ? 'on' : 'off');
    } catch {
      // ignore storage errors
    }
  };

  const handlePreviewJump = (targetStep: number) => {
    const next = Math.max(0, Math.min(5, targetStep));
    setData((prev) => {
      const updated = { ...prev };
      if (next > 1 && !updated.code) {
        updated.short = `${config.codePrefix}-1`;
        updated.code = `${updated.short}/HĐHT-VSL`;
      }
      if (next > 2 && !updated.pkg) {
        updated.pkg = 'basic';
      }
      return updated;
    });
    setStep(next);
    setQuestionIdx(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cycleTheme = () => {
    setThemeOverride((prev) => {
      if (prev === 'auto') {
        const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        return isDark ? 'light' : 'dark';
      }
      return prev === 'dark' ? 'light' : 'dark';
    });
  };

  return (
    <div className="vsl-shell">
      <BackgroundWaves />

      <header className="vsl-header">
        <div
          className="vsl-brand"
          style={{ cursor: 'pointer' }}
          onClick={() => setView('portal')}
        >
          <img className="vsl-logo" src="./vsl-logo.jpg" alt="Logo Vietnamese Sound Label" />
          <span>Vietnamese Sound Label x DaraNox</span>
        </div>

        {view === 'portal' && (
          <ol className="vsl-steps">
            {STEP_LABELS.map((label, idx) => {
              const cls = idx === step ? 'on' : idx < step ? 'done' : '';
              return (
                <li
                  key={label}
                  className={cls}
                  style={(isEditingEnv && showPreviewBar) || idx < step ? { cursor: 'pointer' } : undefined}
                  onClick={() => {
                    if (isEditingEnv && showPreviewBar) {
                      handlePreviewJump(idx);
                    } else if (idx < step) {
                      setStep(idx);
                      setQuestionIdx(0);
                    }
                  }}
                >
                  <i>{idx < step ? '✓' : idx + 1}</i>
                  <b>{label}</b>
                </li>
              );
            })}
          </ol>
        )}

        {view === 'portal' && data.code && step > 1 && (
          <div className="vsl-bn">
            Mã hợp đồng của bạn: <b>{data.code}</b>. Hãy lưu lại để đăng nhập ở những lần sau.
          </div>
        )}
      </header>

      <main className="vsl-main" style={view === 'admin' ? { maxWidth: '1040px' } : undefined}>
        {view === 'portal' && (
          <ArtistPortal
            data={data}
            setData={setData}
            step={step}
            setStep={setStep}
            questionIdx={questionIdx}
            setQuestionIdx={setQuestionIdx}
            config={config}
            existingOrders={existingOrders}
            onLoginOrdersLoaded={setExistingOrders}
            onOrderCreated={(order) => setExistingOrders((prev) => [order, ...prev])}
            onOpenModal={setActiveModal}
            onOpenMultiService={(service) => {
              if (service) setInitialMultiService(service);
              setView('services');
            }}
          />
        )}

        {view === 'services' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                className="vsl-lnk text-sm"
                onClick={() => setView('portal')}
              >
                ‹ Quay lại trang đăng ký Artist Profile
              </button>
            </div>
            <MultiServicePanel
              data={data}
              existingOrders={existingOrders}
              initialService={initialMultiService}
              onLoginSuccess={(payload) => {
                setData((prev) => ({
                  ...prev,
                  ...payload.profile,
                  ...payload.links,
                  selectedServices: parseServicesList(payload.profile?.services),
                  short: payload.code,
                  code: payload.fullCode,
                  terms: true,
                }));
                setExistingOrders(payload.orders || []);
              }}
              onOrderCreated={(order) => setExistingOrders((prev) => [order, ...prev])}
              onGoRegisterNew={() => {
                setData((prev) => ({
                  ...prev,
                  has: 'new',
                  selectedServices: Array.from(
                    new Set([...(prev.selectedServices || ['artist-profile']), 'membership'])
                  ),
                }));
                setView('portal');
                setStep(1);
              }}
            />
          </div>
        )}

        {isEditingEnv && view === 'admin' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <button
                type="button"
                className="vsl-lnk text-sm"
                onClick={() => setView('portal')}
              >
                ‹ Quay lại trang đăng ký
              </button>
            </div>
            <AdminConsole onConfigUpdated={loadPublicConfig} />
          </div>
        )}
      </main>

      <footer className="vsl-footer">
        Hỗ trợ: vietnamesesoundteam@gmail.com ·{' '}
        <button type="button" className="vsl-lnk" onClick={() => setActiveModal('terms')}>
          Điều khoản đính kèm
        </button>{' '}
        ·{' '}
        <button type="button" className="vsl-lnk" onClick={() => setActiveModal('privacy')}>
          Chính sách quyền riêng tư
        </button>{' '}
        ·{' '}
        <button
          type="button"
          className="vsl-lnk"
          onClick={() => setView(view === 'services' ? 'portal' : 'services')}
        >
          Dịch vụ khác
        </button>
        {isEditingEnv && (
          <>
            {' '}
            ·{' '}
            <button
              type="button"
              className="vsl-lnk"
              onClick={() => setView(view === 'admin' ? 'portal' : 'admin')}
            >
              Quản trị
            </button>
          </>
        )}{' '}
        ·{' '}
        <button type="button" className="vsl-lnk" onClick={cycleTheme}>
          Đổi màu nền
        </button>
        {isEditingEnv && (
          <>
            {' '}
            ·{' '}
            <button
              type="button"
              className="vsl-lnk"
              onClick={() => setShowPreviewBar((prev) => !prev)}
            >
              {showPreviewBar ? 'Ẩn xem thử' : 'Hiện xem thử'}
            </button>
          </>
        )}
      </footer>

      <button
        type="button"
        className="vsl-mu"
        onClick={handleToggleMusic}
        aria-pressed={musicOn}
        aria-label="Bật/tắt nhạc nền"
        title={musicOn ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
      >
        ♪
      </button>

      {isEditingEnv && view === 'portal' && showPreviewBar && (
        <div className="vsl-pv">
          <button
            type="button"
            className="vsl-btn ghost"
            disabled={step === 0}
            onClick={() => handlePreviewJump(step - 1)}
          >
            ‹ Trang trước
          </button>
          <span>
            Xem thử · {step + 1}/6 · {STEP_LABELS[step]}
          </span>
          <button
            type="button"
            className="vsl-btn"
            disabled={step === 5}
            onClick={() => handlePreviewJump(step + 1)}
          >
            Trang sau ›
          </button>
        </div>
      )}

      <LegalModals activeModal={activeModal} onClose={() => setActiveModal(null)} />
    </div>
  );
}
