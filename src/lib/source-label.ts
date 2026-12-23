import type { AnalysisSource } from '@/lib/traditions';

/** Display name of a source; compilation titles are never shown. */
export function sourceName(source: AnalysisSource): string {
  switch (source.source_type) {
    case 'klasik_metin':
    case 'akademik':
      return source.source_name;
    case 'cerceve':
      return `${source.source_name} çerçevesinden esinlenen yorum`;
    default:
      return 'Geleneksel tabir derlemesi';
  }
}

/** Reference (work, page…) shown next to the name, if the type allows one. */
export function sourceRef(source: AnalysisSource): string | null {
  return source.source_type === 'derleme' ? null : source.source_ref?.trim() || null;
}

/** Single card line: "Kaynak: Nablusî, Ta'tîrü'l-enâm · …" */
export function sourceLine(sources: AnalysisSource[]): string {
  const labels = sources.map((source) => {
    const ref = source.source_type === 'cerceve' ? null : sourceRef(source);
    return ref ? `${sourceName(source)}, ${ref}` : sourceName(source);
  });
  return `Kaynak: ${[...new Set(labels)].join(' · ')}`;
}
