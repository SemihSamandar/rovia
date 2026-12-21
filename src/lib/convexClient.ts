import { ConvexHttpClient } from 'convex/browser';
import { auth } from './firebase';

const CONVEX_URL = process.env.EXPO_PUBLIC_CONVEX_URL;

/** Firebase oturumuyla yetkilendirilmiş Convex istemcisi; adres ya da oturum yoksa hata. */
export async function convexClient(): Promise<ConvexHttpClient> {
  const token = await auth?.currentUser?.getIdToken();
  if (!CONVEX_URL || !token) throw new Error('Convex adresi ya da oturum yok');
  const client = new ConvexHttpClient(CONVEX_URL);
  client.setAuth(token);
  return client;
}
