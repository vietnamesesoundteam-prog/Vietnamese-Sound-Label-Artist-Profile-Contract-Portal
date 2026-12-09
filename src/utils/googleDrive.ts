import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const DRIVE_FOLDER_ID = '1RgaapuxVWiZ7aTJLEGNtefvARgTIE02H';
export const DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1RgaapuxVWiZ7aTJLEGNtefvARgTIE02H?usp=sharing';
export const CONTRACT_DRIVE_FOLDER_ID = '17g_lVU4cTApZpPSeaJjDE6HC0ifBQsek';
export const CONTRACT_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/17g_lVU4cTApZpPSeaJjDE6HC0ifBQsek?usp=sharing';
export const MAX_IMAGE_BYTES = 100 * 1024 * 1024; // 100 MB

export const SCOPES = ['https://www.googleapis.com/auth/drive'];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) {
        cachedAccessToken = null;
      }
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Không lấy được quyền truy cập Google Drive. Vui lòng thử lại.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const getCurrentDriveUser = (): User | null => auth.currentUser;

export const logoutGoogleDrive = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};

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
  const safeCode = (contractShortCode || '071226-1')
    .replace(/\/.*$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '') || '071226-1';
  const nameLower = originalFile.name.toLowerCase();
  const ext = originalFile.type === 'image/png' || nameLower.endsWith('.png') ? 'png' : 'jpg';
  if (total <= 1) {
    return `${safeCode}.${ext}`;
  }
  return `${safeCode}_${index + 1}.${ext}`;
}

export interface UploadedDriveFile {
  id: string;
  name: string;
  webViewLink: string;
}

export async function uploadImageToDriveFolder(params: {
  file: File;
  fileName: string;
  onProgress?: (percent: number) => void;
}): Promise<UploadedDriveFile> {
  const token = cachedAccessToken;
  if (!token) {
    throw new Error('Vui lòng đăng nhập Google trước khi tải ảnh lên Google Drive.');
  }

  const mimeType =
    params.file.type === 'image/png' || params.file.name.toLowerCase().endsWith('.png')
      ? 'image/png'
      : 'image/jpeg';

  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(params.file.size),
      },
      body: JSON.stringify({
        name: params.fileName,
        parents: [DRIVE_FOLDER_ID],
      }),
    }
  );

  if (initRes.status === 401) {
    cachedAccessToken = null;
    throw new Error('Phiên đăng nhập Google đã hết hạn. Vui lòng đăng nhập lại.');
  }

  if (!initRes.ok) {
    let detail = '';
    try {
      const errJson = (await initRes.json()) as { error?: { message?: string } };
      detail = errJson.error?.message || '';
    } catch {
      detail = '';
    }
    if (initRes.status === 403 || initRes.status === 404) {
      throw new Error(
        `Không có quyền ghi vào thư mục Google Drive đích (${detail || initRes.status}). Hãy đảm bảo thư mục Drive đã bật quyền chỉnh sửa cho tài khoản Google này.`
      );
    }
    throw new Error(`Không khởi tạo được phiên tải lên Drive (${detail || initRes.status}).`);
  }

  const uploadUrl = initRes.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('Không nhận được đường dẫn tải lên từ Google Drive.');
  }

  return await new Promise<UploadedDriveFile>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', mimeType);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && params.onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        params.onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as {
            id?: string;
            name?: string;
            webViewLink?: string;
          };
          const fileId = parsed.id || '';
          resolve({
            id: fileId,
            name: parsed.name || params.fileName,
            webViewLink:
              parsed.webViewLink || `https://drive.google.com/file/d/${fileId}/view`,
          });
        } catch {
          reject(new Error('Phản hồi từ Google Drive không hợp lệ.'));
        }
      } else if (xhr.status === 401) {
        cachedAccessToken = null;
        reject(new Error('Phiên đăng nhập Google đã hết hạn. Vui lòng đăng nhập lại.'));
      } else {
        reject(new Error(`Tải ảnh lên thất bại (mã ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Lỗi mạng khi đẩy ảnh lên Google Drive.'));
    };

    xhr.send(params.file);
  });
}

function escapeHtmlTitle(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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

export async function uploadContractDocToDriveFolder(params: {
  fileName: string;
  bodyHtml: string;
}): Promise<UploadedDriveFile> {
  const token = cachedAccessToken;
  if (!token) {
    throw new Error('Vui lòng đăng nhập Google trước khi lưu bản sao hợp đồng lên Google Drive.');
  }

  const fullHtml = `<!DOCTYPE html>
<html lang="vi">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtmlTitle(params.fileName)}</title>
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
  <body>${params.bodyHtml}</body>
</html>`;

  const boundary = `vsl_doc_${crypto.randomUUID().replace(/-/g, '')}`;
  const metadata = JSON.stringify({
    name: params.fileName,
    parents: [CONTRACT_DRIVE_FOLDER_ID],
    mimeType: 'application/vnd.google-apps.document',
  });

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    '',
    fullHtml,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('Phiên đăng nhập Google đã hết hạn. Vui lòng đăng nhập lại.');
  }

  if (!res.ok) {
    let detail = '';
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      detail = errJson.error?.message || '';
    } catch {
      detail = '';
    }
    if (res.status === 403 || res.status === 404) {
      throw new Error(
        `Không có quyền gửi bản sao hợp đồng vào thư mục Google Drive đích (${detail || res.status}). Hãy đảm bảo thư mục Drive đã bật quyền chỉnh sửa cho tài khoản Google này.`
      );
    }
    throw new Error(`Không gửi được bản sao hợp đồng lên Google Drive (${detail || res.status}).`);
  }

  const parsed = (await res.json()) as {
    id?: string;
    name?: string;
    webViewLink?: string;
  };
  const fileId = parsed.id || '';
  return {
    id: fileId,
    name: parsed.name || params.fileName,
    webViewLink: parsed.webViewLink || `https://docs.google.com/document/d/${fileId}/edit`,
  };
}
