import type { ExternalPathString } from 'expo-router';

import site from '@/constants/site.json';

/** Address and e-mail come from site.json, which `scripts/build-site.mjs` also reads. */
export const SUPPORT_EMAIL = site.supportEmail;
export const PRIVACY_URL = `${site.siteUrl}/gizlilik.html` as ExternalPathString;
export const TERMS_URL = `${site.siteUrl}/kosullar.html` as ExternalPathString;
export const FORGOT_PASSWORD_URL = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Tabirci: Şifremi unuttum')}`;
