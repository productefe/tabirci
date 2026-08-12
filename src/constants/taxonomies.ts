/** Controlled taxonomies — keep in code, not in DB tables (PRD §3). */

export const EMOTIONS = [
  'korku',
  'kaygı',
  'huzur',
  'mutluluk',
  'üzüntü',
  'öfke',
  'şaşkınlık',
  'utanç',
  'özlem',
  'suçluluk',
  'heyecan',
  'kafa karışıklığı',
] as const;

export type Emotion = (typeof EMOTIONS)[number];

export const THEMES = [
  'kovalanma',
  'düşme',
  'yetişememe',
  'kontrol kaybı',
  'geçmişe dönüş',
  'kayıp',
  'ölüm',
  'sınav/değerlendirilme',
  'aile',
  'aşk/yakınlık',
  'ihanet',
  'yolculuk',
  'sıkışmışlık',
  'uçma/özgürlük',
  'belirsizlik',
] as const;

export type Theme = (typeof THEMES)[number];

export const INTERPRETATION_PREFERENCES = [
  'traditional',
  'psychological',
  'balanced',
  'patterns',
] as const;

export type InterpretationPreference = (typeof INTERPRETATION_PREFERENCES)[number];

export const INTERPRETATION_PREFERENCE_LABELS: Record<InterpretationPreference, string> = {
  traditional: 'Geleneksel',
  psychological: 'Psikolojik',
  balanced: 'Dengeli',
  patterns: 'Desen odaklı',
};
