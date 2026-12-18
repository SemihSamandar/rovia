import type { AuthConfig } from 'convex/server';

// Uygulama Firebase Auth kullanıyor; Convex, Firebase'in verdiği kimlik
// belirtecini (ID token) doğrular. Proje kimliği gizli değildir.
const FIREBASE_PROJECT_ID = 'rovia-fa6c4';

export default {
  providers: [
    {
      type: 'customJwt',
      applicationID: FIREBASE_PROJECT_ID,
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      jwks: 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
      algorithm: 'RS256',
    },
  ],
} satisfies AuthConfig;
