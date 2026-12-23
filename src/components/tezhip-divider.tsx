import Svg, { Circle, G, Path } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';

const WIDTH = 120;
const HEIGHT = 16;

/** Left half of the rumi ornament; mirrored for symmetry. */
function RumiHalf({ color }: { color: string }) {
  return (
    <G stroke={color} strokeWidth={0.8} strokeLinecap="round" fill="none">
      <Path d="M9 8 H28" strokeWidth={0.6} />
      <Path d="M28 8 C33 8 36 3.5 41 3.5 C44.5 3.5 46.6 5.1 45.7 6.3 C45 7.2 43.5 6.9 43.6 5.9" />
      <Path d="M28 8 C33 8 36 12.5 41 12.5 C44.5 12.5 46.6 10.9 45.7 9.7 C45 8.8 43.5 9.1 43.6 10.1" />
      <Path d="M44 8 H54" strokeWidth={0.6} />
      <Circle cx={5.5} cy={8} r={1} fill={color} stroke="none" />
    </G>
  );
}

export function TezhipDivider() {
  const theme = useTheme();

  return (
    <Svg
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <RumiHalf color={theme.gold} />
      <G transform={`translate(${WIDTH} 0) scale(-1 1)`}>
        <RumiHalf color={theme.gold} />
      </G>
      <Path
        d="M60 3.5 L64 8 L60 12.5 L56 8 Z"
        stroke={theme.gold}
        strokeWidth={0.8}
        strokeLinejoin="round"
        fill="none"
      />
      <Circle cx={60} cy={8} r={1.2} fill={theme.gold} />
    </Svg>
  );
}
