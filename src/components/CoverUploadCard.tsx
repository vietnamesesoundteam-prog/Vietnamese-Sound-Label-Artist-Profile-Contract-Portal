import React, { useEffect, useRef, useState } from 'react';
import {
  buildContractImageFileName,
  uploadCoverImageViaApp,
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
}

interface CoverUploadCardProps {
  contractShortCode: string;
  contractEmail: string;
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
  contractEmail,
  uploadedFiles,
  onUploadedFilesChange,
  onError,
  onUploadBusyChange,
}) => {
  const [queuedImages, setQueuedImages] = useState<QueuedImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const queuedRef = useRef<QueuedImage[]>([]);
  queuedRef.current = queuedImages;

  useEffect(() => {
    return () => {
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

  const handleUploadAll = async () => {
    onError('');
    const pendingItems = queuedImages.filter((item) => item.status !== 'done');
    if (pendingItems.length === 0) {
      if (uploadedFiles.length === 0) {
        onError('Vui lòng chọn ít nhất một tệp ảnh PNG hoặc JPG dưới 100 MB.');
      }
      return;
    }

    setUploading(true);
    onUploadBusyChange(true);

    const newlyUploadedNames: string[] = [...uploadedFiles];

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
            q.id === item.id ? { ...q, status: 'uploading', progress: 3, error: undefined } : q
          )
        );

        try {
          const uploaded = await uploadCoverImageViaApp({
            code: contractShortCode,
            email: contractEmail,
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
                  }
                : q
            )
          );

          if (!newlyUploadedNames.includes(uploaded.name)) {
            newlyUploadedNames.push(uploaded.name);
          }
        } catch (err) {
          const message =
            err instanceof Error ? err.message : 'Tải ảnh lên hệ thống thất bại.';
          setQueuedImages((prev) =>
            prev.map((q) =>
              q.id === item.id ? { ...q, status: 'error', error: message } : q
            )
          );
          onError(message);
          break;
        }
      }

      onUploadedFilesChange(newlyUploadedNames);
    } finally {
      setUploading(false);
      onUploadBusyChange(false);
    }
  };

  return (
    <fieldset className="vsl-fieldset">
      <legend>Tải lên hình ảnh cá nhân / logo</legend>
      <p className="vsl-mut" style={{ marginTop: 0, marginBottom: '14px' }}>
        Chọn ảnh định dạng <b>PNG</b> hoặc <b>JPG</b> với kích thước <b>dưới 100 MB</b>. Tên tệp
        sẽ tự động được đặt theo mã đăng ký{' '}
        <b className="font-mono-tabular">{contractShortCode || '071226-1'}</b> và gửi tiếp nhận qua
        hệ thống của Vietnamese Sound Label.
      </p>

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
                  {item.status === 'done' && ' · Đã gửi lên hệ thống'}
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
              disabled={uploading}
              onClick={handleUploadAll}
              style={{ justifySelf: 'start' }}
            >
              {uploading ? 'Đang gửi ảnh lên hệ thống…' : 'Tải ảnh lên hệ thống'}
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
            ✓ Ảnh đã gửi lên hệ thống ({uploadedFiles.length} tệp):
          </div>
          <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '4px' }}>
            {uploadedFiles.map((fileName) => (
              <li key={fileName} className="font-mono-tabular">
                {fileName}
              </li>
            ))}
          </ul>
        </div>
      )}
    </fieldset>
  );
};
