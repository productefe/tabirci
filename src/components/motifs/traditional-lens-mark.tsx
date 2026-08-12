import { MotifBase, type MotifArtworkProps } from '@/components/motifs/motif-base';
import { BRANDMARK_STAR_THRESHOLD_XML } from '@/components/motifs/motif-xml';

/** Traditional / Sufi lens mark only — not a global logo. */
export function TraditionalLensMark({ size = 22, ...props }: MotifArtworkProps) {
  return (
    <MotifBase
      xml={BRANDMARK_STAR_THRESHOLD_XML}
      name="brandmark-star-threshold"
      viewBoxWidth={48}
      viewBoxHeight={48}
      size={size}
      {...props}
    />
  );
}
