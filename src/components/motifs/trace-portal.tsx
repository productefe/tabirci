import { MotifBase, type MotifArtworkProps } from '@/components/motifs/motif-base';
import { TRACE_PORTAL_ANIM_XML, TRACE_PORTAL_XML } from '@/components/motifs/motif-xml';

type TracePortalArtworkProps = MotifArtworkProps & {
  /** Static portal vs anim-ready path asset — neither is production-approved yet. */
  variant?: 'static' | 'anim';
};

/** Dev-only candidate — do not place on production screens yet. */
export function TracePortalArtwork({
  variant = 'static',
  size = 96,
  ...props
}: TracePortalArtworkProps) {
  return (
    <MotifBase
      xml={variant === 'anim' ? TRACE_PORTAL_ANIM_XML : TRACE_PORTAL_XML}
      name={variant === 'anim' ? 'trace-portal-anim' : 'trace-portal'}
      viewBoxWidth={72}
      viewBoxHeight={48}
      size={size}
      {...props}
    />
  );
}
