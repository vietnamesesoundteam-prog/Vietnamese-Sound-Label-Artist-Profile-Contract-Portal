import { apiUrl } from './apiClient';

export const MAX_IMAGE_BYTES = 100 * 1024 * 1024; // 100 MB
const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB (16 * 256 KiB exact multiple for Drive resumable upload)

export function validateCoverImageFile(file: File): string | null {
  const nameLower = file.name.toLowerCase();
  const isPng = file.type === 'image/png' || nameLower.endsWith('.png');
  const isJpg =
    file.type === 'image/jpeg' || nameLower.endsWith('.jpg') || nameLower.endsWith('.jpeg');

  if (!isPng && !isJpg) {
    return `Tệp «${file.name}» không đúng định dạng PNG hoặc JPG.`;
  }
  if (file.size <= 0) {
    return `Tệp «${file.name}» bị trống.`;
  }
  if (file.size >= MAX_IMAGE_BYTES) {
    return `Tệp «${file.name}» vượt quá giới hạn dưới 100 MB.`;
  }
  return null;
}

export function buildContractImageFileName(
  contractShortCode: string,
  originalFile: File,
  index: number,
  total: number
): string {
  const safeCode =
    (contractShortCode || '071226-1')
      .replace(/\/.*$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '') || '071226-1';
  const nameLower = originalFile.name.toLowerCase();
  const ext = originalFile.type === 'image/png' || nameLower.endsWith('.png') ? 'png' : 'jpg';
  if (total <= 1) {
    return `${safeCode}.${ext}`;
  }
  return `${safeCode}_${index + 1}.${ext}`;
}

export function buildContractDocFileName(
  contractShortCode: string,
  artistName?: string
): string {
  const safeCode =
    (contractShortCode || '071226-1')
      .replace(/\/.*$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '') || '071226-1';
  const cleanArtist = String(artistName || '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return cleanArtist
    ? `${safeCode} - Hợp đồng Artist Profile - ${cleanArtist}`
    : `${safeCode} - Hợp đồng Artist Profile`;
}

export interface IntermediaryUploadResult {
  name: string;
}

function sendChunkXhr(params: {
  uploadToken: string;
  chunk: Blob;
  contentType: string;
  contentRange: string;
  onChunkProgress: (loadedBytes: number) => void;
}): Promise<{ done: boolean; name?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', apiUrl('/api/drive/upload-chunk'), true);
    xhr.setRequestHeader('Content-Type', params.contentType);
    xhr.setRequestHeader('X-Upload-Token', params.uploadToken);
    xhr.setRequestHeader('X-Content-Range', params.contentRange);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        params.onChunkProgress(event.loaded);
      }
    };

    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText || '{}') as {
          ok?: boolean;
          done?: boolean;
          name?: string;
          error?: string;
        };
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve({ done: Boolean(json.done), name: json.name });
        } else {
          reject(new Error(json.error || `Tải ảnh lên thất bại (mã ${xhr.status}).`));
        }
      } catch {
        reject(new Error(`Phản hồi máy chủ không hợp lệ (mã ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Lỗi mạng khi đẩy ảnh lên hệ thống.'));
    };

    xhr.send(params.chunk);
  });
}

export async function uploadCoverImageViaApp(params: {
  code: string;
  email: string;
  file: File;
  fileName: string;
  onProgress?: (percent: number) => void;
}): Promise<IntermediaryUploadResult> {
  const mimeType =
    params.file.type === 'image/png' || params.file.name.toLowerCase().endsWith('.png')
      ? 'image/png'
      : 'image/jpeg';

  const initRes = await fetch(apiUrl('/api/drive/init-image'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: params.code,
      email: params.email,
      fileName: params.fileName,
      mimeType,
      fileSize: params.file.size,
    }),
  });

  const initJson = (await initRes.json()) as {
    uploadToken?: string;
    fileName?: string;
    error?: string;
  };
  if (!initRes.ok || !initJson.uploadToken) {
    throw new Error(initJson.error || `Không khởi tạo được phiên tải ảnh (${initRes.status}).`);
  }

  const totalSize = params.file.size;
  let offset = 0;
  let uploadedName = initJson.fileName || params.fileName;

  while (offset < totalSize) {
    const endExclusive = Math.min(offset + CHUNK_SIZE, totalSize);
    const chunk = params.file.slice(offset, endExclusive);
    const contentRange = `bytes ${offset}-${endExclusive - 1}/${totalSize}`;
    const currentOffset = offset;

    const result = await sendChunkXhr({
      uploadToken: initJson.uploadToken,
      chunk,
      contentType: mimeType,
      contentRange,
      onChunkProgress: (loadedBytes) => {
        if (params.onProgress) {
          const pct = Math.min(
            99,
            Math.round(((currentOffset + loadedBytes) / totalSize) * 100)
          );
          params.onProgress(pct);
        }
      },
    });

    offset = endExclusive;
    if (result.name) {
      uploadedName = result.name;
    }
    if (params.onProgress && offset >= totalSize) {
      params.onProgress(100);
    }
  }

  return { name: uploadedName };
}

export async function saveContractDocViaApp(params: {
  code: string;
  email: string;
  fileName: string;
  bodyHtml: string;
}): Promise<IntermediaryUploadResult> {
  const res = await fetch(apiUrl('/api/drive/save-contract-doc'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: params.code,
      email: params.email,
      fileName: params.fileName,
      bodyHtml: params.bodyHtml,
    }),
  });

  const json = (await res.json()) as { ok?: boolean; name?: string; error?: string };
  if (!res.ok || !json.ok) {
    throw new Error(json.error || `Không gửi được bản sao hợp đồng (${res.status}).`);
  }

  return { name: json.name || params.fileName };
}
