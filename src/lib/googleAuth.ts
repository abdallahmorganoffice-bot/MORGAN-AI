import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  'https://www.googleapis.com/auth/user.phonenumbers.read',
  'https://www.googleapis.com/auth/drive.file',
];

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_OAUTH_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

// Keep Google OAuth access token STRICTLY in JS memory (never localStorage/sessionStorage).
let cachedGoogleAccessToken: string | null = null;
let isSigningIn = false;

export function initGoogleAuthListener(onCleared?: () => void): () => void {
  return onAuthStateChanged(firebaseAuth, (user: User | null) => {
    if (!user && !isSigningIn) {
      cachedGoogleAccessToken = null;
      onCleared?.();
    }
  });
}

export function getGoogleAccessToken(): string | null {
  return cachedGoogleAccessToken;
}

export function clearGoogleAccessToken(): void {
  cachedGoogleAccessToken = null;
}

function mapGooglePopupError(err: unknown, lang: 'ar' | 'en' = 'en'): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code?: string }).code) : '';
  if (code === 'auth/popup-blocked') {
    return lang === 'ar'
      ? 'تم حظر نافذة تسجيل الدخول بجوجل من المتصفح. اسمح بالنوافذ المنبثقة لهذا الموقع ثم حاول مرة أخرى.'
      : 'Your browser blocked the Google sign-in pop-up. Please allow pop-ups for this site and try again.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return lang === 'ar'
      ? 'تم إغلاق نافذة تسجيل الدخول بجوجل قبل إتمام التحقق.'
      : 'The Google sign-in pop-up was closed before completing verification.';
  }
  if (code === 'auth/unauthorized-domain') {
    return lang === 'ar'
      ? 'نطاق هذا الرابط غير مضاف بعد ضمن النطاقات المصرح بها في Firebase Authentication. أضف النطاق ثم أعد المحاولة.'
      : 'This domain is not authorized in Firebase Authentication yet. Add this hostname to Authorized Domains and retry.';
  }
  if (code === 'auth/network-request-failed') {
    return lang === 'ar'
      ? 'تعذر الاتصال بخدمة جوجل. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.'
      : 'Network error while contacting Google sign-in. Check your connection and try again.';
  }
  if (err instanceof Error && err.message) return err.message;
  return lang === 'ar'
    ? 'تعذر إتمام تسجيل الدخول بجوجل. يرجى المحاولة مرة أخرى.'
    : 'Unable to complete Google sign-in. Please try again.';
}

export async function signInWithGooglePopup(lang: 'ar' | 'en' = 'en'): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(firebaseAuth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        lang === 'ar'
          ? 'تعذر الحصول على رمز الدخول من جوجل. يرجى الموافقة على الصلاحيات والمحاولة مجدداً.'
          : 'Could not obtain Google access token. Please approve permissions and try again.',
      );
    }
    cachedGoogleAccessToken = credential.accessToken;
    return { user: result.user, accessToken: credential.accessToken };
  } catch (err) {
    throw new Error(mapGooglePopupError(err, lang));
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogle(): Promise<void> {
  cachedGoogleAccessToken = null;
  try {
    await firebaseSignOut(firebaseAuth);
  } catch {
    // Ignore sign-out errors if user was not signed in via Firebase
  }
}

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export async function listGoogleDriveAppFiles(accessToken: string): Promise<DriveFileSummary[]> {
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=files(id,name,mimeType,modifiedTime,webViewLink)&pageSize=20&orderBy=modifiedTime%20desc',
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    throw new Error('Google Drive access failed. Please reconnect your Google account.');
  }
  const data = (await res.json()) as { files?: DriveFileSummary[] };
  return data.files ?? [];
}

export async function uploadTextFileToGoogleDrive(params: {
  accessToken: string;
  fileName: string;
  content: string;
  mimeType?: string;
}): Promise<DriveFileSummary> {
  const metadata = {
    name: params.fileName.replace(/[^\w.\-\u0600-\u06FF ]/g, '_').slice(0, 120),
    mimeType: params.mimeType || 'text/markdown',
  };
  const boundary = 'morgan_ai_drive_boundary';
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${metadata.mimeType}; charset=UTF-8`,
    '',
    params.content,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );
  if (!res.ok) {
    throw new Error('Upload to Google Drive failed. Please reconnect your Google account.');
  }
  return (await res.json()) as DriveFileSummary;
}

export async function deleteGoogleDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error('Could not delete file from Google Drive.');
  }
}
