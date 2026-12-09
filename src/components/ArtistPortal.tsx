import React, { useEffect, useRef, useState } from 'react';
import {
  BASIC_QUESTIONS,
  calculatePackageAmount,
  CONDITIONAL_INPUTS,
  formatVnd,
  INITIAL_FORM_STATE,
  normalizeCodeInput,
  normalizeText,
  PACKAGES,
  parseServicesList,
  PLATFORM_LINKS,
  PLUS_QUESTIONS,
  PROFILE_KEYS,
  REGISTRATION_SERVICE_OPTIONS,
  type OrderRecord,
  type PackageKey,
  type PortalFormState,
  type PublicConfig,
  type RegistrationOptionKey,
  type ServiceKey,
} from '../data/contractData';
import {
  createServiceOrder,
  loginWithContractCode,
  registerArtistContract,
} from '../utils/apiClient';
import {
  buildContractDocFileName,
  CONTRACT_DRIVE_FOLDER_URL,
  getAccessToken,
  getCurrentDriveUser,
  googleSignIn,
  initAuth,
  uploadContractDocToDriveFolder,
} from '../utils/googleDrive';
import { exportContractPdf } from '../utils/pdfExport';
import { CoverUploadCard } from './CoverUploadCard';
import { LegalContractDocument } from './LegalContractDocument';
import { type LegalModalType } from './LegalModals';

interface ArtistPortalProps {
  data: PortalFormState;
  setData: React.Dispatch<React.SetStateAction<PortalFormState>>;
  step: number;
  setStep: React.Dispatch<React.SetStateAction<number>>;
  questionIdx: number;
  setQuestionIdx: React.Dispatch<React.SetStateAction<number>>;
  config: PublicConfig;
  existingOrders: OrderRecord[];
  onLoginOrdersLoaded: (orders: OrderRecord[]) => void;
  onOrderCreated: (order: OrderRecord) => void;
  onOpenModal: (modal: LegalModalType) => void;
  onOpenMultiService: (service?: Exclude<ServiceKey, 'artist-profile'>) => void;
}

export const ArtistPortal: React.FC<ArtistPortalProps> = ({
  data,
  setData,
  step,
  setStep,
  questionIdx,
  setQuestionIdx,
  config,
  existingOrders,
  onLoginOrdersLoaded,
  onOrderCreated,
  onOpenModal,
  onOpenMultiService,
}) => {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [hasDriveToken, setHasDriveToken] = useState<boolean>(() => Boolean(getAccessToken()));
  const [driveEmail, setDriveEmail] = useState<string>(() => getCurrentDriveUser()?.email || '');
  const [driveSigningIn, setDriveSigningIn] = useState(false);
  const [contractDocLink, setContractDocLink] = useState('');
  const [completionNotice, setCompletionNotice] = useState<{
    code: string;
    docLink: string;
    docName: string;
  } | null>(null);
  const docRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setHasDriveToken(Boolean(token));
        setDriveEmail(user.email || '');
      },
      () => {
        setHasDriveToken(Boolean(getAccessToken()));
        setDriveEmail(getCurrentDriveUser()?.email || '');
      }
    );
    return () => unsubscribe();
  }, []);

  const updateField = <K extends keyof PortalFormState>(key: K, value: PortalFormState[K]) => {
    setError('');
    setCompletionNotice(null);
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const toggleMultiOption = (key: 'b_content' | 'p_areas', option: string) => {
    setError('');
    setData((prev) => {
      const current = prev[key] || [];
      const exists = current.includes(option);
      return {
        ...prev,
        [key]: exists ? current.filter((x) => x !== option) : [...current, option],
      };
    });
  };

  const toggleServiceOption = (service: RegistrationOptionKey) => {
    setError('');
    setData((prev) => {
      const current = prev.selectedServices || ['artist-profile'];
      const exists = current.includes(service);
      return {
        ...prev,
        selectedServices: exists
          ? current.filter((item) => item !== service)
          : [...current, service],
      };
    });
  };

  const goStep = (nextStep: number, jumpLastQuestion = false) => {
    setError('');
    setStatusMessage('');
    setStep(nextStep);
    if (jumpLastQuestion) {
      if (nextStep === 3) {
        const count =
          data.pkg === 'basic'
            ? BASIC_QUESTIONS.length +
              (data.b_cover === 'Sử dụng ảnh tôi cung cấp' ? 1 : 0)
            : PLUS_QUESTIONS.length + (data.pkg === 'sig' ? 1 : 0);
        setQuestionIdx(Math.max(0, count - 1));
      } else if (nextStep === 4) {
        setQuestionIdx(PLATFORM_LINKS.length - 1);
      } else {
        setQuestionIdx(0);
      }
    } else {
      setQuestionIdx(0);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStep0Continue = async () => {
    setError('');
    if (data.has === 'new') {
      goStep(1);
      return;
    }

    const code = normalizeCodeInput(data.loginCode);
    if (!code) {
      setError('Hãy nhập số seri mã hợp đồng.');
      return;
    }
    if (!data.loginEmail.trim()) {
      setError('Hãy nhập email đã đăng ký để xác nhận.');
      return;
    }

    setBusy(true);
    try {
      const json = await loginWithContractCode({ code, email: data.loginEmail.trim() });

      setData((prev) => ({
        ...prev,
        ...json.profile,
        ...json.links,
        selectedServices: parseServicesList(json.profile?.services),
        reqId: prev.reqId || 'logged-in',
        short: json.code || code,
        code: json.fullCode || `${code}/HĐHT-VSL`,
        terms: true,
        savedOrderId: null,
      }));
      onLoginOrdersLoaded(json.orders || []);
      goStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không kết nối được máy chủ, vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async () => {
    setError('');
    if (
      !data.fullName.trim() ||
      !data.artist.trim() ||
      !data.email.trim() ||
      !data.phone.trim() ||
      !data.addr.trim() ||
      !data.role ||
      !data.site ||
      !data.src ||
      !data.affil
    ) {
      setError('Vui lòng điền đủ các mục còn trống.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(data.email.trim())) {
      setError('Email chưa đúng định dạng.');
      return;
    }
    if (
      (data.site === 'Có' && !data.siteUrl.trim()) ||
      (data.src === 'Khác' && !data.srcOther.trim()) ||
      (data.affil.startsWith('Trực') && !data.affilName.trim())
    ) {
      setError('Vui lòng điền thông tin ở mục bạn vừa chọn.');
      return;
    }
    if (!data.selectedServices || data.selectedServices.length === 0) {
      setError('Vui lòng chọn ít nhất một dịch vụ bạn muốn sử dụng với mã hợp đồng này.');
      return;
    }
    if (!data.terms) {
      setError('Bạn cần đồng ý với điều khoản đính kèm và chính sách quyền riêng tư.');
      return;
    }

    const proceedAfterRegister = () => {
      if (data.selectedServices.includes('artist-profile')) {
        goStep(2);
      } else {
        onOpenMultiService('distribution');
      }
    };

    if (data.reqId && data.code) {
      proceedAfterRegister();
      return;
    }

    const requestId = data.reqId || crypto.randomUUID();
    if (!data.reqId) {
      setData((prev) => ({ ...prev, reqId: requestId }));
    }

    const profilePayload = Object.fromEntries(
      PROFILE_KEYS.map((k) => {
        if (k === 'services') {
          return ['services', data.selectedServices.join(', ')];
        }
        return [k, data[k as keyof PortalFormState]];
      }).filter(([, v]) => v !== undefined && v !== '')
    ) as Record<string, string>;

    setBusy(true);
    try {
      const json = await registerArtistContract({
        requestId,
        terms: true,
        profile: profilePayload,
      });
      setData((prev) => ({
        ...prev,
        reqId: requestId,
        short: json.code,
        code: json.fullCode || `${json.code}/HĐHT-VSL`,
      }));
      proceedAfterRegister();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không kết nối được máy chủ, vui lòng thử lại.');
    } finally {
      setBusy(false);
    }
  };

  const handlePackageContinue = () => {
    setError('');
    if (!data.pkg) {
      setError('Hãy chọn một gói dịch vụ.');
      return;
    }
    goStep(3);
  };

  type Step3Item =
    | { kind: 'question'; def: (typeof BASIC_QUESTIONS)[number] }
    | { kind: 'cover_upload' }
    | { kind: 'sig_details' };

  const step3Items: Step3Item[] = [];
  if (data.pkg === 'basic') {
    for (const q of BASIC_QUESTIONS) {
      step3Items.push({ kind: 'question', def: q });
      if (q.key === 'b_cover' && data.b_cover === 'Sử dụng ảnh tôi cung cấp') {
        step3Items.push({ kind: 'cover_upload' });
      }
    }
  } else {
    for (const q of PLUS_QUESTIONS) {
      step3Items.push({ kind: 'question', def: q });
    }
    if (data.pkg === 'sig') {
      step3Items.push({ kind: 'sig_details' });
    }
  }

  const totalStep3Questions = step3Items.length;
  const safeQuestionIdx = Math.min(questionIdx, Math.max(0, totalStep3Questions - 1));
  const activeStep3Item = step3Items[safeQuestionIdx];

  const handleStep3Next = () => {
    setError('');
    if (!activeStep3Item) return;

    if (activeStep3Item.kind === 'question') {
      const q = activeStep3Item.def;
      const rawVal = data[q.key];
      const values = Array.isArray(rawVal) ? rawVal : rawVal ? [String(rawVal)] : [];
      if (values.length === 0) {
        setError('Hãy chọn một đáp án cho câu này.');
        return;
      }
      const conditionalSelected = values.find((v) => CONDITIONAL_INPUTS[v]);
      if (conditionalSelected) {
        const subField = CONDITIONAL_INPUTS[conditionalSelected].field;
        if (!String(data[subField] || '').trim()) {
          setError(`Vui lòng điền thông tin ở mục «${conditionalSelected}».`);
          return;
        }
      }
    } else if (activeStep3Item.kind === 'cover_upload') {
      if (!data.coverDriveFiles || data.coverDriveFiles.length === 0) {
        setError(
          'Vui lòng đẩy ít nhất 1 ảnh PNG hoặc JPG lên Google Drive trước khi tiếp tục (hoặc bấm Quay lại để chọn Không hiển thị hình ảnh).'
        );
        return;
      }
    } else if (!data.sigConcept.trim()) {
      setError('Vui lòng mô tả concept và yêu cầu thiết kế riêng.');
      return;
    }

    if (safeQuestionIdx < totalStep3Questions - 1) {
      setQuestionIdx(safeQuestionIdx + 1);
    } else {
      goStep(4);
    }
  };

  const handleStep4Next = () => {
    setError('');
    const currentLink = PLATFORM_LINKS[questionIdx];
    if (currentLink.key !== 'others') {
      const urlVal = String(data[currentLink.key] || '').trim();
      if (urlVal && !/^https?:\/\//i.test(urlVal)) {
        setError('Đường dẫn cần bắt đầu bằng https://');
        return;
      }
    }
    if (questionIdx < PLATFORM_LINKS.length - 1) {
      setQuestionIdx((prev) => prev + 1);
    } else {
      handleSkipAllLinks();
    }
  };

  const handleSkipAllLinks = () => {
    setError('');
    for (const item of PLATFORM_LINKS) {
      if (item.key !== 'others') {
        const val = String(data[item.key] || '').trim();
        if (val && !/^https?:\/\//i.test(val)) {
          setError(`${item.label} cần bắt đầu bằng https://`);
          return;
        }
      }
    }
    goStep(5);
  };

  const ensureOrderSaved = async () => {
    if (data.savedOrderId) return data.savedOrderId;

    setStatusMessage('Đang lưu đơn lên hệ thống…');
    const answerKeys = [
      ...BASIC_QUESTIONS.map((q) => q.key),
      ...PLUS_QUESTIONS.map((q) => q.key),
      'coverDriveFiles',
      'plusStyleOther',
      'hex',
      'ref',
      'sigConcept',
      'sigDomain',
      'sigAssets',
    ] as Array<keyof PortalFormState>;

    const answers = Object.fromEntries(
      answerKeys
        .map((k) => [k, data[k]])
        .filter(([, v]) => (Array.isArray(v) ? v.length > 0 : Boolean(v)))
    );
    const links = Object.fromEntries(
      PLATFORM_LINKS.map((l) => [l.key, data[l.key]]).filter(([, v]) => Boolean(v))
    );

    const json = await createServiceOrder({
      code: data.short,
      email: data.email,
      service: 'artist-profile',
      package: data.pkg || 'basic',
      months: data.mo || 1,
      signName: data.signName.trim(),
      answers,
      links,
    });

    setData((prev) => ({ ...prev, savedOrderId: json.orderId }));
    onOrderCreated({
      id: json.orderId,
      seq: Number(data.short.split('-').pop() || 0),
      service: 'artist-profile',
      package: data.pkg || 'basic',
      months: data.mo || 1,
      amount: json.amount,
      answers: JSON.stringify(answers),
      sign_name: data.signName.trim(),
      status: json.status || 'pending_payment',
      created_at: new Date().toISOString(),
    });
    return json.orderId;
  };

  const ensureContractDocUploaded = async (): Promise<{ name: string; webViewLink: string }> => {
    const shortCode = data.short || `${config.codePrefix}-1`;
    const fileName = buildContractDocFileName(shortCode, data.artist || data.fullName);
    if (contractDocLink) {
      return { name: fileName, webViewLink: contractDocLink };
    }
    if (!docRef.current) {
      throw new Error('Không đọc được nội dung hợp đồng để xuất bản sao.');
    }

    const clone = docRef.current.cloneNode(true) as HTMLElement;
    const sigEl = clone.querySelector('.sgn');
    if (sigEl && !sigEl.textContent?.trim()) {
      sigEl.textContent = `Đã xác nhận điện tử ngày ${new Date().toLocaleDateString('vi-VN')}`;
    }

    const uploaded = await uploadContractDocToDriveFolder({
      fileName,
      bodyHtml: clone.innerHTML,
    });
    setContractDocLink(uploaded.webViewLink);
    return { name: uploaded.name, webViewLink: uploaded.webViewLink };
  };

  const handleStep5GoogleSignIn = async () => {
    setError('');
    setDriveSigningIn(true);
    try {
      const { user, accessToken } = await googleSignIn();
      setHasDriveToken(Boolean(accessToken));
      setDriveEmail(user.email || '');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không kết nối được tài khoản Google. Vui lòng thử lại.'
      );
    } finally {
      setDriveSigningIn(false);
    }
  };

  const handleSignAndDownloadPdf = async () => {
    setError('');
    if (!data.agree || normalizeText(data.signName) !== normalizeText(data.fullName)) {
      setError('Hãy tích xác nhận và gõ đúng họ tên đã đăng ký để ký.');
      return;
    }
    if (!docRef.current) return;

    setBusy(true);
    try {
      await ensureOrderSaved();

      setStatusMessage('Đang tạo PDF…');
      await exportContractPdf(docRef.current, data.short);

      let docSavedNote = '';
      if (getAccessToken() && !contractDocLink) {
        try {
          setStatusMessage('Đang gửi bản sao hợp đồng (file Doc) lên Google Drive…');
          await ensureContractDocUploaded();
          docSavedNote = ' Bản sao hợp đồng (file Doc) cũng đã được gửi lên Google Drive.';
        } catch {
          docSavedNote = '';
        }
      }

      setStatusMessage(
        `Đã tạo hợp đồng PDF.${docSavedNote} Gửi tệp này cùng tư liệu (ảnh, Biography…) và chứng từ thanh toán tới vietnamesesoundteam@gmail.com để Vietnamese Sound Label thiết lập hồ sơ.`
      );
    } catch (err) {
      setError(`Không tạo được PDF: ${err instanceof Error ? err.message : String(err)}`);
      setStatusMessage('');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteAndGoHome = async () => {
    setError('');
    if (!data.agree || normalizeText(data.signName) !== normalizeText(data.fullName)) {
      setError('Hãy tích xác nhận và gõ đúng họ tên đã đăng ký để hoàn tất hợp đồng.');
      return;
    }

    if (!getAccessToken()) {
      setDriveSigningIn(true);
      try {
        const { user, accessToken } = await googleSignIn();
        setHasDriveToken(Boolean(accessToken));
        setDriveEmail(user.email || '');
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Vui lòng kết nối Google Drive để gửi bản sao hợp đồng (file Doc) khi hoàn tất.'
        );
        return;
      } finally {
        setDriveSigningIn(false);
      }
    }

    setCompleting(true);
    try {
      await ensureOrderSaved();
      setStatusMessage('Đang gửi bản sao hợp đồng (file Doc) lên Google Drive…');
      const uploadedDoc = await ensureContractDocUploaded();
      const finishedCode = data.code || `${data.short || `${config.codePrefix}-1`}/HĐHT-VSL`;

      setCompletionNotice({
        code: finishedCode,
        docLink: uploadedDoc.webViewLink,
        docName: uploadedDoc.name,
      });
      setContractDocLink('');
      setStatusMessage('');
      onLoginOrdersLoaded([]);
      setData({ ...INITIAL_FORM_STATE });
      setQuestionIdx(0);
      setStep(0);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể gửi bản sao hợp đồng lên Google Drive, vui lòng thử lại.'
      );
      if (!getAccessToken()) {
        setHasDriveToken(false);
      }
      setStatusMessage('');
    } finally {
      setCompleting(false);
    }
  };

  const renderOptions = (
    key: keyof PortalFormState,
    options: string[],
    multi = false,
    vertical = false
  ) => (
    <div className={`vsl-opts${vertical ? ' col' : ''}`}>
      {options.map((opt) => {
        const raw = data[key];
        const isChecked = multi
          ? Array.isArray(raw) && (raw as string[]).includes(opt)
          : String(raw) === opt;
        const sub = CONDITIONAL_INPUTS[opt];

        return (
          <React.Fragment key={opt}>
            <label className="vsl-opt">
              <input
                type={multi ? 'checkbox' : 'radio'}
                name={String(key)}
                checked={isChecked}
                onChange={() => {
                  if (multi) {
                    toggleMultiOption(key as 'b_content' | 'p_areas', opt);
                  } else {
                    updateField(key, opt as never);
                    if (key === 'b_cover' && opt === 'Sử dụng ảnh tôi cung cấp') {
                      setQuestionIdx(safeQuestionIdx + 1);
                    }
                  }
                }}
              />
              <span>{opt}</span>
            </label>
            {sub && isChecked && (
              <div className="vsl-sub">
                <label className="vsl-fld">
                  <input
                    className="vsl-input"
                    type="text"
                    value={String(data[sub.field] || '')}
                    onChange={(e) => updateField(sub.field, e.target.value as never)}
                    placeholder={sub.placeholder}
                  />
                </label>
              </div>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );

  return (
    <>
      {step === 0 && (
        <>
          <section className="vsl-hero">
            <img className="vsl-logo-big" src="./vsl-logo.jpg" alt="Vietnamese Sound Label" />
            <h1>
              Xin chào, chào mừng bạn đến với{' '}
              <span className="vsl-gt">Vietnamese Sound Label</span>.
            </h1>
            <p className="vsl-mut">Trước khi bắt đầu, xin hãy đăng nhập theo nội dung sau.</p>
          </section>

          {completionNotice && (
            <div
              className="vsl-box"
              style={{
                borderColor: 'color-mix(in srgb, #10b981 55%, var(--ln))',
                background: 'color-mix(in srgb, #10b981 10%, var(--card))',
              }}
            >
              <p style={{ margin: '0 0 4px', fontWeight: 700 }}>
                ✓ Đã hoàn tất hợp đồng {completionNotice.code}
              </p>
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--mut)' }}>
                Bản sao hợp đồng (file Doc):{' '}
                <a
                  href={completionNotice.docLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vsl-lnk"
                >
                  {completionNotice.docName}
                </a>
              </p>
            </div>
          )}

          <fieldset className="vsl-fieldset">
            <legend>Bạn đã có mã hợp đồng chưa?</legend>
            <div className="vsl-opts col">
              <label className="vsl-opt">
                <input
                  type="radio"
                  name="has"
                  checked={data.has === 'new'}
                  onChange={() => updateField('has', 'new')}
                />
                <span>Chưa có</span>
              </label>

              <label className="vsl-opt">
                <input
                  type="radio"
                  name="has"
                  checked={data.has === 'old'}
                  onChange={() => updateField('has', 'old')}
                />
                <span>Tôi đã có mã hợp đồng</span>
              </label>

              {data.has === 'old' && (
                <div className="vsl-sub">
                  <label className="vsl-fld">
                    <input
                      className="vsl-input"
                      type="text"
                      value={data.loginCode}
                      onChange={(e) => updateField('loginCode', e.target.value)}
                      placeholder={`Nhập số seri mã hợp đồng của bạn (VD: ${config.codePrefix}-1)`}
                    />
                  </label>
                  <label className="vsl-fld">
                    <input
                      className="vsl-input"
                      type="email"
                      value={data.loginEmail}
                      onChange={(e) => updateField('loginEmail', e.target.value)}
                      placeholder="Email đã dùng khi đăng ký (để xác nhận)"
                    />
                  </label>
                </div>
              )}
            </div>
          </fieldset>

          {error && <div className="vsl-err">{error}</div>}
          <button type="button" className="vsl-btn" disabled={busy} onClick={handleStep0Continue}>
            {busy ? 'Đang kiểm tra…' : 'Tiếp tục'}
          </button>
        </>
      )}

      {step === 1 && (
        <>
          <h2 className="vsl-h2">Đăng ký thông tin nghệ sĩ</h2>
          <p className="vsl-mut">Khai báo một lần, tự động áp dụng cho những lần sau.</p>

          <label className="vsl-fld">
            <span>Họ và tên của bạn</span>
            <input
              className="vsl-input"
              type="text"
              value={data.fullName}
              onChange={(e) => updateField('fullName', e.target.value)}
            />
          </label>
          <label className="vsl-fld">
            <span>Nghệ danh (Artist Name)</span>
            <input
              className="vsl-input"
              type="text"
              value={data.artist}
              onChange={(e) => updateField('artist', e.target.value)}
            />
          </label>
          <label className="vsl-fld">
            <span>Email liên hệ</span>
            <input
              className="vsl-input"
              type="email"
              value={data.email}
              onChange={(e) => updateField('email', e.target.value)}
            />
          </label>
          <label className="vsl-fld">
            <span>Số điện thoại/Zalo</span>
            <input
              className="vsl-input"
              type="tel"
              value={data.phone}
              onChange={(e) => updateField('phone', e.target.value)}
            />
          </label>
          <label className="vsl-fld">
            <span>Địa chỉ thường trú</span>
            <input
              className="vsl-input"
              type="text"
              value={data.addr}
              onChange={(e) => updateField('addr', e.target.value)}
            />
          </label>

          <fieldset className="vsl-fieldset">
            <legend>Bạn đang đăng ký với tư cách nào?</legend>
            {renderOptions('role', ['Nghệ sĩ cá nhân', 'Đại diện nghệ sĩ'])}
          </fieldset>

          <fieldset className="vsl-fieldset">
            <legend>Bạn đã có trang Artist Profile hoặc website riêng chưa?</legend>
            {renderOptions('site', ['Có', 'Chưa'])}
          </fieldset>

          <fieldset className="vsl-fieldset">
            <legend>Bạn biết đến Artist Profile thông qua đâu?</legend>
            {renderOptions('src', ['Facebook', 'TikTok', 'Bạn bè', 'Khác'])}
          </fieldset>

          <fieldset className="vsl-fieldset">
            <legend>Bạn đang hoạt động độc lập hay trực thuộc một đơn vị quản lý/label nào?</legend>
            {renderOptions('affil', ['Độc lập', 'Trực thuộc đơn vị quản lý/label'])}
          </fieldset>

          <fieldset className="vsl-fieldset">
            <legend>Bạn muốn đăng ký dịch vụ nào?</legend>
            <div className="vsl-opts col">
              {REGISTRATION_SERVICE_OPTIONS.map((opt) => (
                <label key={opt.id} className="vsl-opt">
                  <input
                    type="checkbox"
                    checked={(data.selectedServices || ['artist-profile']).includes(opt.id)}
                    onChange={() => toggleServiceOption(opt.id)}
                  />
                  <span style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <span>{opt.label}</span>
                    {opt.note && (
                      <small
                        style={{
                          fontSize: '12.5px',
                          color: 'var(--mut)',
                          fontWeight: 400,
                          lineHeight: 1.45,
                        }}
                      >
                        {opt.note}
                      </small>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="vsl-opt vsl-chk">
            <input
              type="checkbox"
              checked={data.terms}
              onChange={(e) => updateField('terms', e.target.checked)}
            />
            <span>
              Tôi đồng ý với{' '}
              <button type="button" className="vsl-lnk" onClick={() => onOpenModal('terms')}>
                điều khoản đính kèm
              </button>{' '}
              và{' '}
              <button type="button" className="vsl-lnk" onClick={() => onOpenModal('privacy')}>
                chính sách quyền riêng tư
              </button>
              .
            </span>
          </label>

          {error && <div className="vsl-err">{error}</div>}
          <div className="vsl-nav">
            <button type="button" className="vsl-btn ghost" onClick={() => goStep(0)}>
              Quay lại
            </button>
            <button type="button" className="vsl-btn" disabled={busy} onClick={handleRegister}>
              {busy ? 'Đang tạo mã…' : data.code ? 'Tiếp tục' : 'Tạo mã hợp đồng'}
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <h2 className="vsl-h2">Chọn gói dịch vụ</h2>
          <div className="vsl-promo">
            <b>✦ Tháng đầu chỉ 28.000đ – bước chân đầu tiên lên sân khấu số của bạn</b>
            <span>
              Mở khóa Artist Basic với ưu đãi mở màn. Chọn gói 3, 6 hoặc 12 tháng để giữ trọn
              28.000đ mỗi tháng: đi càng xa, bạn càng tiết kiệm.
            </span>
          </div>

          <div className="vsl-pk">
            {(Object.keys(PACKAGES) as PackageKey[]).map((pkgKey) => {
              const p = PACKAGES[pkgKey];
              return (
                <label key={pkgKey} className="vsl-card">
                  <input
                    type="radio"
                    name="pkg"
                    checked={data.pkg === pkgKey}
                    onChange={() => updateField('pkg', pkgKey)}
                  />
                  <h3>{p.name}</h3>
                  <em>{p.subtitle}</em>
                  <div className="vsl-pr">
                    {pkgKey === 'basic' ? (
                      <>
                        <s>{formatVnd(49000)}</s>
                        <b>28.000đ</b>
                      </>
                    ) : (
                      <b>{formatVnd(p.listPrice)}</b>
                    )}
                    <small>/tháng</small>
                  </div>
                  <p>{p.summary}</p>
                  <ul>
                    {p.features.map((feat) => (
                      <li key={feat}>{feat}</li>
                    ))}
                  </ul>
                </label>
              );
            })}
          </div>

          <fieldset className="vsl-fieldset">
            <legend>Thời hạn đăng ký</legend>
            <div className="vsl-opts">
              {[1, 3, 6, 12].map((months) => {
                const isSelected = data.mo === months;
                const pkgInfo = data.pkg ? PACKAGES[data.pkg] : null;
                const listTotal = pkgInfo ? pkgInfo.listPrice * months : 0;
                const finalTotal = pkgInfo ? calculatePackageAmount(data.pkg, months) : 0;
                const hasDiscount = Boolean(pkgInfo && finalTotal < listTotal);

                return (
                  <label key={months} className="vsl-opt">
                    <input
                      type="radio"
                      name="mo"
                      checked={isSelected}
                      onChange={() => updateField('mo', months)}
                    />
                    <span>
                      {months} tháng
                      {isSelected && pkgInfo && (
                        <small
                          className="font-mono-tabular"
                          style={{ marginLeft: '8px', fontWeight: 600 }}
                        >
                          {hasDiscount ? (
                            <>
                              <s style={{ color: 'var(--mut)', marginRight: '6px' }}>
                                {formatVnd(listTotal)}
                              </s>
                              <span style={{ color: 'var(--hot)' }}>{formatVnd(finalTotal)}</span>
                            </>
                          ) : (
                            <span style={{ color: 'var(--acc)' }}>{formatVnd(finalTotal)}</span>
                          )}
                        </small>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {data.pkg && (() => {
            const pkgInfo = PACKAGES[data.pkg];
            const listTotal = pkgInfo.listPrice * data.mo;
            const finalTotal = calculatePackageAmount(data.pkg, data.mo);
            const hasDiscount = finalTotal < listTotal;

            return (
              <div className="vsl-sum">
                <b>
                  {pkgInfo.name} · {data.mo} tháng
                </b>
                <br />
                {hasDiscount ? (
                  <>
                    <s
                      className="font-mono-tabular"
                      style={{ color: 'var(--mut)', fontSize: '18px', marginRight: '10px' }}
                    >
                      {formatVnd(listTotal)}
                    </s>
                    <span className="vsl-tot font-mono-tabular">{formatVnd(finalTotal)}</span>
                    <small>
                      Tiết kiệm {formatVnd(listTotal - finalTotal)} so với giá gốc{' '}
                      {formatVnd(listTotal)}
                    </small>
                  </>
                ) : (
                  <span className="vsl-tot font-mono-tabular">{formatVnd(finalTotal)}</span>
                )}
              </div>
            );
          })()}

          {existingOrders.length > 0 && (
            <p className="vsl-mut" style={{ fontSize: '14px' }}>
              Mã này đã có {existingOrders.length} đơn trước đó.{' '}
              <button type="button" className="vsl-lnk" onClick={() => onOpenMultiService()}>
                Xem lịch sử đơn hoặc đăng ký dịch vụ khác
              </button>
            </p>
          )}
          {data.selectedServices.includes('membership') && (
            <p className="vsl-mut" style={{ fontSize: '14px' }}>
              Bạn đã chọn đăng ký thành viên Vietnamese Sound Label.{' '}
              <button
                type="button"
                className="vsl-lnk"
                onClick={() => onOpenMultiService('distribution')}
              >
                Mở đăng ký Phát hành nhạc số / Sản xuất âm nhạc trực tuyến
              </button>
            </p>
          )}

          {error && <div className="vsl-err">{error}</div>}
          <div className="vsl-nav">
            <button
              type="button"
              className="vsl-btn ghost"
              onClick={() => goStep(data.code && data.has === 'old' ? 0 : 1)}
            >
              Quay lại
            </button>
            <button type="button" className="vsl-btn" onClick={handlePackageContinue}>
              Tiếp tục
            </button>
          </div>
        </>
      )}

      {step === 3 && data.pkg && (
        <>
          <h2 className="vsl-h2">
            {PACKAGES[data.pkg].name} –{' '}
            {data.pkg === 'basic'
              ? 'Thiết lập hồ sơ'
              : data.pkg === 'plus'
                ? 'Cá nhân hóa nâng cao'
                : 'Thiết kế riêng'}
          </h2>
          <div className="vsl-pg">
            <span>
              Câu {safeQuestionIdx + 1}/{totalStep3Questions}
            </span>
            <i>
              <b
                style={{
                  width: `${((safeQuestionIdx + 1) / totalStep3Questions) * 100}%`,
                }}
              />
            </i>
          </div>

          <div key={safeQuestionIdx} className="vsl-qa">
            {activeStep3Item?.kind === 'question' ? (
              <fieldset className="vsl-fieldset">
                <legend>{activeStep3Item.def.question}</legend>
                {renderOptions(
                  activeStep3Item.def.key,
                  activeStep3Item.def.options,
                  Boolean(activeStep3Item.def.multi),
                  true
                )}
              </fieldset>
            ) : activeStep3Item?.kind === 'cover_upload' ? (
              <CoverUploadCard
                contractShortCode={data.short || `${config.codePrefix}-1`}
                uploadedFiles={data.coverDriveFiles || []}
                onUploadedFilesChange={(files) => updateField('coverDriveFiles', files)}
                onError={setError}
                onUploadBusyChange={setUploadBusy}
              />
            ) : (
              <fieldset className="vsl-fieldset">
                <legend>Thông tin thiết kế riêng</legend>
                <p className="vsl-mut">Hai bên sẽ trao đổi chi tiết hơn khi tư vấn.</p>
                <label className="vsl-fld">
                  <span>Concept, định hướng thương hiệu và yêu cầu thiết kế riêng</span>
                  <textarea
                    className="vsl-input"
                    rows={3}
                    value={data.sigConcept}
                    onChange={(e) => updateField('sigConcept', e.target.value)}
                  />
                </label>
                <label className="vsl-fld">
                  <span>Tên miền riêng mong muốn (nếu có)</span>
                  <input
                    className="vsl-input"
                    type="text"
                    value={data.sigDomain}
                    onChange={(e) => updateField('sigDomain', e.target.value)}
                  />
                </label>
                <label className="vsl-fld">
                  <span>Tư liệu nhận diện sẵn có (logo, bảng màu, phông chữ)</span>
                  <textarea
                    className="vsl-input"
                    rows={3}
                    value={data.sigAssets}
                    onChange={(e) => updateField('sigAssets', e.target.value)}
                  />
                </label>
              </fieldset>
            )}
          </div>

          {error && <div className="vsl-err">{error}</div>}
          <div className="vsl-nav">
            <button
              type="button"
              className="vsl-btn ghost"
              disabled={uploadBusy}
              onClick={() => {
                if (safeQuestionIdx > 0) setQuestionIdx(safeQuestionIdx - 1);
                else goStep(2);
              }}
            >
              Quay lại
            </button>
            <button
              type="button"
              className="vsl-btn"
              disabled={uploadBusy}
              onClick={handleStep3Next}
            >
              {safeQuestionIdx === totalStep3Questions - 1 ? 'Tiếp tục' : 'Câu tiếp theo'}
            </button>
          </div>
        </>
      )}

      {step === 4 && (
        <>
          <h2 className="vsl-h2">Âm nhạc và các nền tảng liên kết</h2>
          <div className="vsl-pg">
            <span>
              Mục {questionIdx + 1}/{PLATFORM_LINKS.length}
            </span>
            <i>
              <b style={{ width: `${((questionIdx + 1) / PLATFORM_LINKS.length) * 100}%` }} />
            </i>
          </div>

          <div key={questionIdx} className="vsl-qa">
            <p className="vsl-mut">
              Không bắt buộc: chỉ dán nền tảng bạn có, mục nào chưa có cứ bỏ qua nhé.
            </p>
            {(() => {
              const current = PLATFORM_LINKS[questionIdx];
              return (
                <label className="vsl-fld">
                  <span>{current.label}</span>
                  {current.key === 'others' ? (
                    <textarea
                      className="vsl-input"
                      rows={3}
                      value={String(data[current.key] || '')}
                      onChange={(e) => updateField(current.key, e.target.value as never)}
                    />
                  ) : (
                    <input
                      className="vsl-input"
                      type="url"
                      placeholder="https://"
                      value={String(data[current.key] || '')}
                      onChange={(e) => updateField(current.key, e.target.value as never)}
                    />
                  )}
                </label>
              );
            })()}
          </div>

          {error && <div className="vsl-err">{error}</div>}
          <div className="vsl-nav">
            <button
              type="button"
              className="vsl-btn ghost"
              onClick={() => {
                if (questionIdx > 0) setQuestionIdx((prev) => prev - 1);
                else goStep(3, true);
              }}
            >
              Quay lại
            </button>
            <button type="button" className="vsl-btn" onClick={handleStep4Next}>
              {(() => {
                const hasValue = Boolean(String(data[PLATFORM_LINKS[questionIdx].key] || '').trim());
                const isLast = questionIdx === PLATFORM_LINKS.length - 1;
                if (hasValue) return isLast ? 'Xem hợp đồng' : 'Tiếp theo';
                return isLast ? 'Bỏ qua và xem hợp đồng' : 'Bỏ qua mục này';
              })()}
            </button>
          </div>
          <p style={{ textAlign: 'center', margin: '16px 0 0' }}>
            <button type="button" className="vsl-lnk" onClick={handleSkipAllLinks}>
              Bỏ qua các mục còn lại và xem hợp đồng
            </button>
          </p>
        </>
      )}

      {step === 5 && data.pkg && (
        <>
          <h2 className="vsl-h2">Hợp đồng của bạn</h2>
          <div className="vsl-box no-print">
            <p>
              <b>Số hợp đồng:</b> {data.code}
            </p>
            <p>
              <b>Gói:</b> {PACKAGES[data.pkg].name} · {data.mo} tháng ·{' '}
              <b>{formatVnd(calculatePackageAmount(data.pkg, data.mo))}</b>
            </p>
            <p>
              <b>Thanh toán:</b> chuyển khoản trước, nội dung ghi <b>{data.code}</b>
              {config.bankNo
                ? ` · ${config.bankNo} – ${config.bankName} – ${config.bankOwner}`
                : ''}
            </p>
          </div>

          <div className="vsl-docwrap">
            <LegalContractDocument data={data} config={config} docRef={docRef} />
          </div>

          <div className="vsl-box no-print">
            <label className="vsl-opt vsl-chk">
              <input
                type="checkbox"
                checked={data.agree}
                onChange={(e) => updateField('agree', e.target.checked)}
              />
              <span>
                Tôi đã đọc và đồng ý với hợp đồng, điều khoản đính kèm và chính sách quyền riêng tư.
              </span>
            </label>

            <label className="vsl-fld">
              <span>Gõ đúng họ tên của bạn để ký xác nhận</span>
              <input
                className="vsl-input"
                type="text"
                value={data.signName}
                onChange={(e) => updateField('signName', e.target.value)}
                placeholder={data.fullName}
              />
            </label>

            <div
              style={{
                marginTop: '14px',
                marginBottom: '14px',
                padding: '12px 14px',
                borderRadius: '12px',
                border: '1px solid var(--ln)',
                background: 'color-mix(in srgb, var(--soft) 45%, var(--card))',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              {!hasDriveToken ? (
                <>
                  <div style={{ fontSize: '13.5px', color: 'var(--mut)', flex: '1 1 240px' }}>
                    Kết nối Google Drive để gửi tự động bản sao hợp đồng (file Doc) vào{' '}
                    <a
                      href={CONTRACT_DRIVE_FOLDER_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="vsl-lnk"
                    >
                      thư mục lưu trữ
                    </a>{' '}
                    khi hoàn tất:
                  </div>
                  <button
                    type="button"
                    className="gsi-material-button"
                    disabled={driveSigningIn || busy || completing}
                    onClick={handleStep5GoogleSignIn}
                  >
                    <div className="gsi-material-button-state" />
                    <div className="gsi-material-button-content-wrapper">
                      <div className="gsi-material-button-icon">
                        <svg
                          version="1.1"
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 48 48"
                          style={{ display: 'block' }}
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          />
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          />
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          />
                          <path fill="none" d="M0 0h48v48H0z" />
                        </svg>
                      </div>
                      <span className="gsi-material-button-contents">
                        {driveSigningIn ? 'Đang kết nối…' : 'Sign in with Google'}
                      </span>
                      <span style={{ display: 'none' }}>Sign in with Google</span>
                    </div>
                  </button>
                </>
              ) : (
                <div style={{ fontSize: '13.5px' }}>
                  ✓ Đã kết nối Google Drive{driveEmail ? ` (${driveEmail})` : ''} — khi hoàn tất,
                  bản sao hợp đồng (file Doc) sẽ được lưu vào{' '}
                  <a
                    href={CONTRACT_DRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vsl-lnk"
                  >
                    thư mục Drive
                  </a>
                  .
                  {contractDocLink && (
                    <>
                      {' '}
                      <a
                        href={contractDocLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="vsl-lnk"
                        style={{ fontWeight: 700 }}
                      >
                        Mở bản sao đã gửi ›
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>

            {error && <div className="vsl-err">{error}</div>}
            <div className="vsl-nav">
              <button
                type="button"
                className="vsl-btn ghost"
                disabled={busy || completing}
                onClick={() => goStep(4, true)}
              >
                Quay lại
              </button>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="vsl-btn ghost"
                  disabled={busy || completing}
                  onClick={() => window.print()}
                >
                  In hợp đồng
                </button>
                <button
                  type="button"
                  className="vsl-btn"
                  disabled={busy || completing}
                  onClick={handleSignAndDownloadPdf}
                >
                  {busy ? 'Đang tạo PDF…' : 'Tải hợp đồng PDF'}
                </button>
              </div>
            </div>
            {statusMessage && (
              <p className="vsl-mut" style={{ marginTop: '12px', marginBottom: 0 }}>
                {statusMessage}
              </p>
            )}
            {data.selectedServices.includes('membership') && (
              <p className="vsl-mut" style={{ marginTop: '10px', marginBottom: 0, fontSize: '14px' }}>
                Tiếp tục với mã {data.code}:{' '}
                <button
                  type="button"
                  className="vsl-lnk"
                  onClick={() => onOpenMultiService('distribution')}
                >
                  Đăng ký Phát hành nhạc số / Sản xuất âm nhạc trực tuyến
                </button>
              </p>
            )}
          </div>

          <button
            type="button"
            className="vsl-btn no-print"
            disabled={busy || completing || driveSigningIn}
            onClick={handleCompleteAndGoHome}
            style={{ width: '100%', padding: '15px 20px', fontSize: '16px', marginTop: '4px' }}
          >
            {completing
              ? 'Đang hoàn tất & gửi bản sao hợp đồng…'
              : 'Hoàn tất & Quay lại trang chủ'}
          </button>
        </>
      )}
    </>
  );
};
