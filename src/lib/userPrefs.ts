// Firestore'u `firebase/firestore` yerine doğrudan `@firebase/firestore`tan al:
// paket dışa aktarımında "react-native" koşulu yok (bkz. firebase.ts'teki auth notu).
import { doc, getDoc, serverTimestamp, setDoc } from '@firebase/firestore';
import { LANG_CODES } from '../i18n/langs';
import type { Lang } from './types';
import { db } from './firebase';

/**
 * Kullanıcıya bağlı tercihler Firestore'da `users/{uid}` belgesinde durur.
 * Güvenlik kuralı: her kullanıcı yalnızca kendi belgesini okur/yazar
 * (bkz. firestore.rules).
 */
const TIMEOUT_MS = 6000;

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('Firestore zaman aşımı')), TIMEOUT_MS)),
  ]);
}

/** Hesapta kayıtlı dil; yoksa (ya da Firestore yapılandırılmadıysa) null. */
export async function loadUserLang(uid: string): Promise<Lang | null> {
  if (!db) return null;
  const snap = await withTimeout(getDoc(doc(db, 'users', uid)));
  const lang = snap.get('lang');
  return LANG_CODES.includes(lang) ? (lang as Lang) : null;
}

/** Dili hesaba yazar; belgedeki diğer alanlara dokunmaz. */
export async function saveUserLang(uid: string, lang: Lang): Promise<void> {
  if (!db) return;
  await withTimeout(setDoc(doc(db, 'users', uid), { lang, langUpdatedAt: serverTimestamp() }, { merge: true }));
}
