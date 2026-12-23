const SYNODIC_MONTH_DAYS = 29.530588853;
/** Reference new moon: 2000-01-06 18:14 UTC. */
const REFERENCE_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);
const DAY_MS = 86_400_000;

export type MoonPhase =
  | 'new'
  | 'waxingCrescent'
  | 'firstQuarter'
  | 'waxingGibbous'
  | 'full'
  | 'waningGibbous'
  | 'lastQuarter'
  | 'waningCrescent';

const PHASES: readonly MoonPhase[] = [
  'new',
  'waxingCrescent',
  'firstQuarter',
  'waxingGibbous',
  'full',
  'waningGibbous',
  'lastQuarter',
  'waningCrescent',
];

const PHASE_LABELS: Record<MoonPhase, string> = {
  new: 'Yeni ay',
  waxingCrescent: 'Hilal',
  firstQuarter: 'İlk dördün',
  waxingGibbous: 'Şişkin ay',
  full: 'Dolunay',
  waningGibbous: 'Şişkin ay',
  lastQuarter: 'Son dördün',
  waningCrescent: 'Hilal',
};

/** Days since the most recent new moon, in [0, synodic month). */
export function moonAgeDays(date: Date): number {
  const days = (date.getTime() - REFERENCE_NEW_MOON_MS) / DAY_MS;
  return ((days % SYNODIC_MONTH_DAYS) + SYNODIC_MONTH_DAYS) % SYNODIC_MONTH_DAYS;
}

/** Eight equal bins, each centred on its principal phase. */
export function moonPhase(date: Date): MoonPhase {
  const index = Math.floor((moonAgeDays(date) / SYNODIC_MONTH_DAYS) * 8 + 0.5) % 8;
  return PHASES[index];
}

/** Local midnight that closed the previous night. */
export function lastNight(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

export function moonPhaseLabel(phase: MoonPhase): string {
  return PHASE_LABELS[phase];
}

export function lastNightMoonLabel(now: Date): string {
  return moonPhaseLabel(moonPhase(lastNight(now)));
}
