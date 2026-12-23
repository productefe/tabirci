import { Redirect } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BorderStripArtwork } from '@/components/motifs/border-strip';
import { DreamTraceArtwork } from '@/components/motifs/dream-trace';
import {
  MotifBase,
  type MotifTone,
} from '@/components/motifs/motif-base';
import {
  BRANDMARK_STAR_XML,
  DREAM_TRACE_XML,
} from '@/components/motifs/motif-xml';
import { ThresholdArchArtwork } from '@/components/motifs/threshold-arch';
import { ThresholdSealArtwork } from '@/components/motifs/threshold-seal';
import { TracePortalArtwork } from '@/components/motifs/trace-portal';
import { TraditionalLensMark } from '@/components/motifs/traditional-lens-mark';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { Colors, Spacing } from '@/constants/theme';

const SIZES = [24, 48, 96, 160] as const;
const TONES: MotifTone[] = ['plum', 'ink', 'gold'];
const MIST = Colors.mist;

type GalleryItem = {
  file: string;
  role: string;
  production: boolean;
  render: (size: number, tone: MotifTone) => ReactNode;
};

const ITEMS: GalleryItem[] = [
  {
    file: 'threshold-seal.svg',
    role: 'Brand seal · insight marker',
    production: true,
    render: (size, tone) => <ThresholdSealArtwork size={size} tone={tone} />,
  },
  {
    file: 'threshold-arch.svg',
    role: 'Empty / entrance composition',
    production: true,
    render: (size, tone) => <ThresholdArchArtwork size={size} tone={tone} />,
  },
  {
    file: 'dream-trace-alt.svg',
    role: 'Memory trace · editorial divider (preferred)',
    production: true,
    render: (size, tone) => <DreamTraceArtwork width={size * 2.5} tone={tone} />,
  },
  {
    file: 'dream-trace.svg',
    role: 'Alternate trace — unused in production (prefer alt)',
    production: false,
    render: (size, tone) => (
      <MotifBase
        xml={DREAM_TRACE_XML}
        name="dream-trace"
        viewBoxWidth={160}
        viewBoxHeight={32}
        width={size * 2.5}
        tone={tone}
      />
    ),
  },
  {
    file: 'brandmark-star-threshold.svg',
    role: 'Traditional / Sufi lens only',
    production: true,
    render: (size, tone) => <TraditionalLensMark size={size} tone={tone} />,
  },
  {
    file: 'brandmark-star.svg',
    role: 'Star without threshold — unused in production',
    production: false,
    render: (size, tone) => (
      <MotifBase
        xml={BRANDMARK_STAR_XML}
        name="brandmark-star"
        viewBoxWidth={48}
        viewBoxHeight={48}
        size={size}
        tone={tone}
      />
    ),
  },
  {
    file: 'border-strip.svg',
    role: 'Rare ceremonial divider',
    production: true,
    render: (size, tone) => <BorderStripArtwork width={Math.max(120, size * 2)} tone={tone} />,
  },
  {
    file: 'trace-portal.svg',
    role: 'NOT APPROVED FOR PRODUCTION',
    production: false,
    render: (size, tone) => <TracePortalArtwork variant="static" size={size} tone={tone} />,
  },
  {
    file: 'trace-portal-anim.svg',
    role: 'NOT APPROVED FOR PRODUCTION · anim candidate',
    production: false,
    render: (size, tone) => <TracePortalArtwork variant="anim" size={size} tone={tone} />,
  },
];

function PortalScalePreview() {
  const scales = [48, 96, 160] as const;
  return (
    <View style={styles.portalBlock}>
      <AppText variant="subtitle">Trace portal scale review</AppText>
      <AppText variant="caption" tone="mist">
        Not approved for production — compare static vs anim at three sizes.
      </AppText>
      {(['light', 'dark'] as const).map((bg) => (
        <View
          key={bg}
          style={[
            styles.portalBg,
            { backgroundColor: bg === 'light' ? Colors.background : Colors.ink },
          ]}>
          <AppText
            variant="label"
            style={{ color: bg === 'light' ? Colors.ink : Colors.background }}>
            {bg} background
          </AppText>
          <View style={styles.portalRow}>
            {scales.map((size) => (
              <View key={`static-${bg}-${size}`} style={styles.portalCell}>
                <TracePortalArtwork
                  variant="static"
                  size={size}
                  color={bg === 'light' ? Colors.primary : Colors.secondary}
                />
                <AppText
                  variant="caption"
                  style={{ color: bg === 'light' ? MIST : Colors.secondary }}>
                  static {size}
                </AppText>
              </View>
            ))}
          </View>
          <View style={styles.portalRow}>
            {scales.map((size) => (
              <View key={`anim-${bg}-${size}`} style={styles.portalCell}>
                <TracePortalArtwork
                  variant="anim"
                  size={size}
                  color={bg === 'light' ? Colors.primary : Colors.secondary}
                />
                <AppText
                  variant="caption"
                  style={{ color: bg === 'light' ? MIST : Colors.secondary }}>
                  anim {size}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Development-only motif gallery — inaccessible in production builds. */
export default function MotifGalleryScreen() {
  if (!__DEV__) {
    return <Redirect href="/" />;
  }

  return (
    <Screen edges={['bottom']} padded={false} style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <AppText variant="brand">Motif gallery</AppText>
        <AppText variant="body" tone="mist">
          Exact assets from assets/motifs · SvgXml · __DEV__ only
        </AppText>

        {ITEMS.map((item) => (
          <View key={item.file} style={styles.card}>
            <AppText variant="bodyBold">{item.file}</AppText>
            <AppText variant="caption" tone="mist">
              {item.role}
            </AppText>
            {!item.production ? (
              <AppText variant="label" tone="primary">
                Not for production
              </AppText>
            ) : null}

            {TONES.map((tone) => (
              <View key={`${item.file}-${tone}`} style={styles.toneBlock}>
                <AppText variant="meta" tone="mist">
                  {tone}
                </AppText>
                <View style={styles.sizeRow}>
                  {SIZES.map((size) => (
                    <View key={`${item.file}-${tone}-${size}`} style={styles.sizeCell}>
                      <View style={[styles.swatch, { backgroundColor: Colors.background }]}>
                        {item.render(size, tone)}
                      </View>
                      <View style={[styles.swatch, { backgroundColor: Colors.ink }]}>
                        {item.render(size, tone)}
                      </View>
                      <AppText variant="caption" tone="mist">
                        {size}px
                      </AppText>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        ))}

        <PortalScalePreview />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    padding: Spacing.four,
    gap: Spacing.four,
    paddingBottom: Spacing.six,
  },
  card: {
    gap: Spacing.two,
    paddingBottom: Spacing.four,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  toneBlock: {
    gap: Spacing.two,
  },
  sizeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  sizeCell: {
    alignItems: 'center',
    gap: Spacing.one,
  },
  swatch: {
    padding: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 72,
    minHeight: 72,
  },
  portalBlock: {
    gap: Spacing.three,
  },
  portalBg: {
    padding: Spacing.three,
    gap: Spacing.two,
    borderRadius: 8,
  },
  portalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
  },
  portalCell: {
    alignItems: 'center',
    gap: Spacing.one,
  },
});
