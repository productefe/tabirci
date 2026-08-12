import { MotifBase, type MotifArtworkProps } from '@/components/motifs/motif-base';
import { DREAM_TRACE_ALT_XML } from '@/components/motifs/motif-xml';

/** Memory trace / editorial divider — prefers dream-trace-alt.svg. */
export function DreamTraceArtwork({ width = 160, ...props }: MotifArtworkProps) {
  return (
    <MotifBase
      xml={DREAM_TRACE_ALT_XML}
      name="dream-trace-alt"
      viewBoxWidth={160}
      viewBoxHeight={32}
      width={width}
      {...props}
    />
  );
}
