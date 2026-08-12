import { MotifBase, type MotifArtworkProps } from '@/components/motifs/motif-base';
import { THRESHOLD_SEAL_XML } from '@/components/motifs/motif-xml';

/** Primary Tabirci brand seal — insight / onboarding / analysis. */
export function ThresholdSealArtwork({ size = 32, ...props }: MotifArtworkProps) {
  return (
    <MotifBase
      xml={THRESHOLD_SEAL_XML}
      name="threshold-seal"
      viewBoxWidth={48}
      viewBoxHeight={48}
      size={size}
      {...props}
    />
  );
}
