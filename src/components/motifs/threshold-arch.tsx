import { MotifBase, type MotifArtworkProps } from '@/components/motifs/motif-base';
import { THRESHOLD_ARCH_XML } from '@/components/motifs/motif-xml';

/** Full threshold arch — empty / entrance compositions only. */
export function ThresholdArchArtwork({ size = 96, ...props }: MotifArtworkProps) {
  return (
    <MotifBase
      xml={THRESHOLD_ARCH_XML}
      name="threshold-arch"
      viewBoxWidth={48}
      viewBoxHeight={56}
      size={size}
      {...props}
    />
  );
}
