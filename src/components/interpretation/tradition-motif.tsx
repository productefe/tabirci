import Svg, { Circle, Path } from 'react-native-svg';

import { TraditionalLensMark } from '@/components/motifs/traditional-lens-mark';
import { useTheme } from '@/hooks/use-theme';
import type { OtherTraditionId } from '@/lib/traditions';

const SIZE = 36;

/** Small gold line drawing on each card. */
export function TraditionMotif({ tradition }: { tradition: OtherTraditionId }) {
  const theme = useTheme();
  if (tradition === 'mevlana') return <TraditionalLensMark size={SIZE} tone="gold" />;

  const line = {
    stroke: theme.gold,
    strokeWidth: 1.3,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    fill: 'none',
  } as const;

  return (
    <Svg
      width={SIZE}
      height={SIZE}
      viewBox="0 0 36 36"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {tradition === 'ibn_sina' ? (
        <>
          {/* A profile turned towards an inner spiral. */}
          <Path
            {...line}
            d="M14 32 V27 H10.5 C9 27 8.5 26 8.5 24.8 V21.5 L6 20.5 L8.5 15.5 C8.5 8.5 13.5 4 20 4 C26.5 4 31 8.8 31 15 C31 19.5 28.8 22 27 24.5 V32"
          />
          <Path
            {...line}
            d="M20 15 C20 13.8 21.8 13.8 21.8 15.4 C21.8 17.6 17.6 17.8 17.6 14.8 C17.6 11.2 24.4 10.8 24.4 15.6 C24.4 19.2 20.8 20.4 18.6 19.8"
          />
        </>
      ) : (
        <>
          {/* An open brush circle over still water. */}
          <Path {...line} d="M24.5 6.2 A13 13 0 1 0 30.4 14" />
          <Path {...line} d="M10 19 C12.7 16.8 15.3 16.8 18 19 C20.7 21.2 23.3 21.2 26 19" />
          <Path {...line} d="M13 24 C14.7 22.7 16.3 22.7 18 24 C19.7 25.3 21.3 25.3 23 24" />
          <Circle cx={18} cy={11.5} r={1.6} fill={theme.gold} />
        </>
      )}
    </Svg>
  );
}
