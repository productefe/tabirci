import { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';

export type MotifTone = 'plum' | 'ink' | 'gold' | 'sage';

export type MotifArtworkProps = {
  size?: number;
  width?: number;
  height?: number;
  color?: string;
  tone?: MotifTone;
  opacity?: number;
  /** Decorative marks are hidden from accessibility and ignore touches. */
  decorative?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

type MotifBaseProps = MotifArtworkProps & {
  xml: string;
  name: string;
  viewBoxWidth: number;
  viewBoxHeight: number;
};

export function resolveMotifColor(
  theme: ReturnType<typeof useTheme>,
  tone: MotifTone = 'plum',
  override?: string,
): string {
  if (override) return override;
  switch (tone) {
    case 'gold':
      return theme.gold;
    case 'sage':
      return theme.secondary;
    case 'ink':
      return theme.ink;
    case 'plum':
    default:
      return theme.primary;
  }
}

function tintXml(xml: string, color: string): string {
  return xml.split('currentColor').join(color);
}

/**
 * Renders exact supplied SVG XML via SvgXml — no Metro/SVGR required.
 * On failure to prepare XML, renders nothing (dev warning only).
 */
export function MotifBase({
  xml,
  name,
  viewBoxWidth,
  viewBoxHeight,
  size,
  width,
  height,
  color,
  tone = 'plum',
  opacity = 1,
  decorative = true,
  testID,
  style,
}: MotifBaseProps) {
  const theme = useTheme();
  const resolved = resolveMotifColor(theme, tone, color);

  const dims = useMemo(() => {
    if (width != null && height != null) {
      return { width, height };
    }
    if (width != null) {
      return { width, height: (width * viewBoxHeight) / viewBoxWidth };
    }
    if (height != null) {
      return { width: (height * viewBoxWidth) / viewBoxHeight, height };
    }
    const s = size ?? Math.max(viewBoxWidth, viewBoxHeight);
    return {
      width: s,
      height: (s * viewBoxHeight) / viewBoxWidth,
    };
  }, [size, width, height, viewBoxWidth, viewBoxHeight]);

  const tinted = useMemo(() => {
    if (!xml?.trim()) {
      if (__DEV__) {
        console.warn(`[motifs] Missing artwork for ${name}`);
      }
      return null;
    }
    return tintXml(xml, resolved);
  }, [xml, resolved, name]);

  if (!tinted) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'auto'}
      testID={testID}
      style={[
        styles.box,
        { width: dims.width, height: dims.height, opacity },
        style,
      ]}>
      <SvgXml xml={tinted} width={dims.width} height={dims.height} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
