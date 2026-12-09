import React, { useEffect, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  buildContractImageFileName,
  DRIVE_FOLDER_URL,
  getAccessToken,
  getCurrentDriveUser,
  googleSignIn,
  initAuth,
  logoutGoogleDrive,
  uploadImageToDriveFolder,
  validateCoverImageFile,
} from '../utils/googleDrive';

interface QueuedImage {
  id: string;
  file: File;
  previewUrl: string;
  targetName: string;
  progress: number;
  status: 'pending' | 'uploading' | 'done' | 'error';
  error?: string;
  driveLink?: string;
}

interface CoverUploadCardProps {
  contractShortCode: string;
  uploadedFiles: string[];
  onUploadedFilesChange: (files: string[]) => void;
  onError: (msg: string) => void;
  onUploadBusyChange: (busy: boolean) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const CoverUploadCard: React.FC<CoverUploadCardProps> = ({
  contractShortCode,
  uploadedFiles,
  onUploadedFilesChange,
  onError,
  onUploadBusyChange,
}) => {
  const [driveUser, setDriveUser] = useState<User | null>(() => getCurrentDriveUser());
  const [hasToken, setHasToken] = useState<boolean>(() => Boolean(getAccessToken()));
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [queuedImages, setQueuedImages] = useState<QueuedImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const queuedRef = useRef<QueuedImage[]>([]);
  queuedRef.current = queuedImages;

  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setDriveUser(user);
        setHasToken(Boolean(token));
      },
      () => {
        setDriveUser(getCurrentDriveUser());
        setHasToken(Boolean(getAccessToken()));
      }
    );
    return () => {
      unsubscribe();
      for (const item of queuedRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const recomputeNames = (items: QueuedImage[]): QueuedImage[] =>
    items.map((item, index) => ({
      ...item,
      targetName: buildContractImageFileName(contractShortCode, item.file, index, items.length),
    }));

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onError('');

    const rejected: string[] = [];
    const accepted: QueuedImage[] = [];

    for (const file of Array.from(fileList)) {
      const invalidMsg = validateCoverImageFile(file);
      if (invalidMsg) {
        rejected.push(invalidMsg);
        continue;
      }
      accepted.push({
        id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
        file,
        previewUrl: URL.createObjectURL(file),
        targetName: '',
        progress: 0,
        status: 'pending',
      });
    }

    if (rejected.length > 0) {
      onError(rejected.join(' '));
    }

    if (accepted.length > 0) {
      setQueuedImages((prev) => recomputeNames([...prev, ...accepted]));
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveQueued = (id: string) => {
    setQueuedImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return recomputeNames(prev.filter((item) => item.id !== id));
    });
  };

  const handleGoogleSignIn = async () => {
    onError('');
    setIsLoggingIn(true);
    try {
      const { user, accessToken } = await googleSignIn();
      setDriveUser(user);
      setHasToken(Boolean(accessToken));
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : 'Không thể đăng nhập Google. Vui lòng thử lại.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutGoogleDrive();
    setDriveUser(null);
    setHasToken(false);
  };

  const handleUploadAll = async () => {
    onError('');
    if (!getAccessToken()) {
      onError('Vui lòng bấm «Sign in with Google» để kết nối Google Drive trước khi tải ảnh lên.');
      return;
    }

    const pendingItems = queuedImages.filter((item) => item.status !== 'done');
    if (pendingItems.length === 0) {
      if (uploadedFiles.length === 0) {
        onError('Vui lòng chọn ít nhất một tệp ảnh PNG hoặc JPG dưới 100 MB.');
      }
      return;
    }

    setUploading(true);
    onUploadBusyChange(true);

    const newlyUploadedLabels: string[] = [...uploadedFiles];

    try {
      for (const item of pendingItems) {
        const finalName = buildContractImageFileName(
          contractShortCode,
          item.file,
          queuedImages.findIndex((q) => q.id === item.id),
          queuedImages.length
        );

        setQueuedImages((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'uploading', progress: 5, error: undefined } : q
          )
        );

        try {
          const uploaded = await uploadImageToDriveFolder({
            file: item.file,
            fileName: finalName,
            onProgress: (pct) => {
              setQueuedImages((prev) =>
                prev.map((q) => (q.id === item.id ? { ...q, progress: pct } : q))
              );
            },
          });

          setQueuedImages((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? {
                    ...q,
                    targetName: uploaded.name,
                    progress: 100,
                    status: 'done',
                    driveLink: uploaded.webViewLink,
                  }
                : q
            )
          );

          const entry = `${uploaded.name} (${uploaded.webViewLink})`;
          if (!newlyUploadedLabels.includes(entry)) {
            newlyUploadedLabels.push(entry);
          }
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Tải ảnh lên Google Drive thất bại.';
          setQueuedImages((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, status: 'error', error: message } : q
            )
          );
          if (!getAccessToken()) {
            setHasToken(false);
          }
          onError(message);
          break;
        }
      }

      onUploadedFilesChange(newlyUploadedLabels);
    } finally {
      setUploading(false);
      onUploadBusyChange(false);
    }
  };

  return (
    <fieldset className="vsl-fieldset">
      <legend>Tải lên hình ảnh cá nhân / logo</legend>
      <p className="vsl-mut" style={{ marginTop: 0, marginBottom: '14px' }}>
        Chọn ảnh định dạng <b>PNG</b> hoặc <b>JPG</b> với kích thước <b>dưới 100 MB</b>. Tệp sẽ tự
        động được đặt tên theo mã đăng ký{' '}
        <b className="font-mono-tabular">{contractShortCode || '071226-1'}</b> và đẩy vào{' '}
        <a
          href={DRIVE_FOLDER_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="vsl-lnk"
        >
          thư mục Google Drive
        </a>
        .
      </p>

      <div
        className="vsl-box"
        style={{
          padding: '14px 16px',
          marginBottom: '14px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
        }}
      >
        {!hasToken ? (
          <>
            <div style={{ fontSize: '13.5px', color: 'var(--mut)', flex: '1 1 220px' }}>
              Kết nối tài khoản Google để đẩy ảnh trực tiếp lên thư mục Drive:
            </div>
            <button
              type="button"
              className="gsi-material-button"
              disabled={isLoggingIn}
              onClick={handleGoogleSignIn}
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
                  {isLoggingIn ? 'Đang kết nối…' : 'Sign in with Google'}
                </span>
                <span style={{ display: 'none' }}>Sign in with Google</span>
              </div>
            </button>
          </>
        ) : (
          <>
            <div style={{ fontSize: '13.5px' }}>
              Đã kết nối Google Drive:{' '}
              <b>{driveUser?.email || 'Tài khoản Google đã xác thực'}</b>
            </div>
            <button
              type="button"
              className="vsl-lnk"
              style={{ fontSize: '13px' }}
              disabled={uploading}
              onClick={handleLogout}
            >
              Đổi tài khoản
            </button>
          </>
        )}
      </div>

      <label
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          padding: '22px 16px',
          borderRadius: '14px',
          border: '1.5px dashed var(--acc)',
          background: 'color-mix(in srgb, var(--soft) 50%, var(--card))',
          cursor: uploading ? 'not-allowed' : 'pointer',
          textAlign: 'center',
          marginBottom: '14px',
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,.png,.jpg,.jpeg"
          multiple
          disabled={uploading}
          onChange={(e) => handleFilesSelected(e.target.files)}
          style={{ display: 'none' }}
        />
        <span style={{ fontWeight: 700, fontSize: '15px', color: 'var(--acc)' }}>
          + Chọn ảnh PNG hoặc JPG từ thiết bị
        </span>
        <span style={{ fontSize: '13px', color: 'var(--mut)' }}>
          Hỗ trợ chọn 1 hoặc nhiều ảnh · Dung lượng tối đa dưới 100 MB/tệp
        </span>
      </label>

      {queuedImages.length > 0 && (
        <div style={{ display: 'grid', gap: '10px', marginBottom: '14px' }}>
          {queuedImages.map((item) => (
            <div
              key={item.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '10px 12px',
                borderRadius: '12px',
                border: '1px solid var(--ln)',
                background: 'var(--card)',
              }}
            >
              <img
                src={item.previewUrl}
                alt={item.targetName}
                style={{
                  width: '48px',
                  height: '48px',
                  objectFit: 'cover',
                  borderRadius: '8px',
                  flex: 'none',
                  border: '1px solid var(--ln)',
                }}
              />
              <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                <div
                  className="font-mono-tabular"
                  style={{
                    fontWeight: 700,
                    fontSize: '13.5px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.targetName}
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--mut)' }}>
                  {item.file.name} · {formatFileSize(item.file.size)}
                  {item.status === 'uploading' && ` · Đang tải ${item.progress}%`}
                  {item.status === 'done' && ' · Đã lưu lên Google Drive'}
                </div>
                {item.status === 'uploading' && (
                  <div
                    style={{
                      marginTop: '6px',
                      height: '5px',
                      borderRadius: '99px',
                      background: 'var(--ln)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${item.progress}%`,
                        height: '100%',
                        background: 'var(--acc)',
                        transition: 'width 0.15s ease',
                      }}
                    />
                  </div>
                )}
                {item.status === 'error' && item.error && (
                  <div style={{ fontSize: '12.5px', color: 'var(--hot)', marginTop: '4px' }}>
                    {item.error}
                  </div>
                )}
              </div>
              {item.status !== 'uploading' && (
                <button
                  type="button"
                  className="vsl-lnk"
                  style={{ fontSize: '13px', flex: 'none' }}
                  onClick={() => handleRemoveQueued(item.id)}
                >
                  Xoá
                </button>
              )}
            </div>
          ))}

          {queuedImages.some((q) => q.status !== 'done') && (
            <button
              type="button"
              className="vsl-btn"
              disabled={uploading || !hasToken}
              onClick={handleUploadAll}
              style={{ justifySelf: 'start' }}
            >
              {uploading ? 'Đang đẩy ảnh lên Google Drive…' : 'Đẩy ảnh lên Google Drive'}
            </button>
          )}
        </div>
      )}

      {uploadedFiles.length > 0 && (
        <div
          style={{
            padding: '12px 14px',
            borderRadius: '12px',
            border: '1px solid color-mix(in srgb, #10b981 45%, var(--ln))',
            background: 'color-mix(in srgb, #10b981 10%, var(--card))',
            fontSize: '13.5px',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: '6px' }}>
            ✓ Ảnh đã đẩy lên thư mục Google Drive ({uploadedFiles.length} tệp):
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '4px' }}>
            {uploadedFiles.map((entry) => {
              const match = entry.match(/^(.+?)\s+\((https:\/\/.+)\)$/);
              const label = match ? match[1] : entry;
              const href = match ? match[2] : '';
              return (
                <li key={entry} className="font-mono-tabular">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="vsl-lnk"
                    >
                      {label}
                    </a>
                  ) : (
                    label
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </fieldset>
  );
};
