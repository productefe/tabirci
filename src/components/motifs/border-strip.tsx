import { MotifBase, type MotifArtworkProps } from '@/components/motifs/motif-base';
import { BORDER_STRIP_XML } from '@/components/motifs/motif-xml';

/** Rare ceremonial / editorial divider. */
export function BorderStripArtwork({ width = 144, ...props }: MotifArtworkProps) {
  return (
    <MotifBase
      xml={BORDER_STRIP_XML}
      name="border-strip"
      viewBoxWidth={144}
      viewBoxHeight={16}
      width={width}
      {...props}
    />
  );
}
