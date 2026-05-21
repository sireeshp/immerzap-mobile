/**
 * Schema → renderer dispatcher.
 *
 * Decision order:
 *   1. user override (toggle in detail screen)
 *   2. canEnableAR + arDefaultMode    → AR renderer
 *   3. projection string              → spherical / cubemap / stereo
 *   4. is360 / is180 flags            → sphere fallback
 *   5. default                        → flat 2D
 */

import type { ContentInfo } from '@/types/content';

export type PlayerKind =
  | 'flat'
  | 'sphere360'
  | 'sphere180'
  | 'cubemap'
  | 'stereo_tb'
  | 'stereo_sbs'
  | 'ar_giant'
  | 'ar_palm'
  | 'ar_table'
  | 'ar_drop';

export interface ResolveOptions {
  /** User-picked mode overrides everything. */
  override?: PlayerKind;
  /** When false (no AR support detected on device) AR modes degrade. */
  arCapable?: boolean;
}

export function resolvePlayer(info: ContentInfo, opts: ResolveOptions = {}): PlayerKind {
  if (opts.override) return opts.override;

  if (info.canEnableAR && info.arDefaultMode && opts.arCapable !== false) {
    return `ar_${info.arDefaultMode}` as PlayerKind;
  }

  const p = (info.projection ?? '').toLowerCase();
  if (p === 'cubemap' || p.includes('cube')) return 'cubemap';
  if (p === 'stereo_tb') return 'stereo_tb';
  if (p === 'stereo_sbs') return 'stereo_sbs';
  if (p === 'equirect180' || p.includes('180')) return 'sphere180';
  if (info.is360 || p === 'equirectangular' || p === 'equirect360' || p.includes('equirect'))
    return 'sphere360';
  if (info.is180) return 'sphere180';
  return 'flat';
}

/** Convenience: does this content have ANY immersive option to surface? */
export function hasImmersive(info: ContentInfo): boolean {
  return Boolean(
    info.is360 || info.is180 || info.isSpatial || info.canEnableAR ||
    (info.projection && info.projection.toLowerCase() !== 'flat'),
  );
}

/** Convenience: list the player modes this content actually supports. */
export function availableModes(info: ContentInfo, arCapable = true): PlayerKind[] {
  const out: PlayerKind[] = ['flat'];
  const p = (info.projection ?? '').toLowerCase();
  if (info.is360 || p.includes('equirect') || p === 'equirectangular') out.push('sphere360');
  if (info.is180 || p === 'equirect180') out.push('sphere180');
  if (p === 'cubemap' || p.includes('cube')) out.push('cubemap');
  if (info.canEnableAR && arCapable) {
    out.push('ar_giant', 'ar_table');
    // palm/drop reserved for content that explicitly defaults to them
    if (info.arDefaultMode === 'palm') out.push('ar_palm');
    if (info.arDefaultMode === 'drop') out.push('ar_drop');
  }
  return Array.from(new Set(out));
}
