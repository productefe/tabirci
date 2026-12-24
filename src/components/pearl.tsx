import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';

export type PearlKind = 'dream' | 'dreamless' | 'empty' | 'open';

/** One bead: dark pearl, mother-of-pearl, a small gold ring, or today's open place. */
export function Pearl({ kind, size }: { kind: PearlKind; size: number }) {
  const theme = useTheme();
  const c = size / 2;
  const r = c - 1;
  return (
    <Svg width={size} height={size} pointerEvents="none">
      {kind === 'dream' ? (
        <>
          <Circle cx={c} cy={c} r={r} fill={theme.primary} />
          <Circle cx={c - r * 0.34} cy={c - r * 0.36} r={r * 0.2} fill={theme.surface} opacity={0.8} />
        </>
      ) : null}
      {kind === 'dreamless' ? (
        <>
          <Defs>
            <RadialGradient id="nacre" cx="36%" cy="32%" r="75%">
              <Stop offset="0" stopColor={theme.surface} />
              <Stop offset="0.55" stopColor={theme.secondaryMuted} />
              <Stop offset="1" stopColor={theme.secondary} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={r} fill="url(#nacre)" stroke={theme.gold} strokeWidth={1} />
        </>
      ) : null}
      {kind === 'empty' ? (
        <Circle cx={c} cy={c} r={r * 0.42} fill={theme.card} stroke={theme.gold} strokeWidth={1.2} />
      ) : null}
      {kind === 'open' ? (
        <Circle
          cx={c}
          cy={c}
          r={r}
          fill={theme.card}
          stroke={theme.primary}
          strokeWidth={1.2}
          strokeDasharray={[3, 3]}
        />
      ) : null}
    </Svg>
  );
}
