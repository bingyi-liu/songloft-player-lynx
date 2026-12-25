/**
 * Music platforms exposed by the lxmusic (落雪音源) plugin.
 *
 * The plugin's own frontend hardcodes the same five platform ids (wy / tx / kg /
 * kw / mg) — `/sources` is the *custom URL resolver* list, NOT the music
 * platforms. Keep this order: the tab row is QQ → 网易 → 酷狗 → 酷我 → 咪咕.
 */
export type PlatformId = 'tx' | 'wy' | 'kg' | 'kw' | 'mg'

export interface Platform {
  id: PlatformId
  /** Short label used beside covers / in source badges. */
  short: string
  /** i18n key of the tab label. */
  labelKey: string
}

export const PLATFORMS: readonly Platform[] = [
  { id: 'tx', short: 'QQ', labelKey: 'discover.platformQQ' },
  { id: 'wy', short: '网易', labelKey: 'discover.platformWy' },
  { id: 'kg', short: '酷狗', labelKey: 'discover.platformKg' },
  { id: 'kw', short: '酷我', labelKey: 'discover.platformKw' },
  { id: 'mg', short: '咪咕', labelKey: 'discover.platformMg' },
]

export const DEFAULT_PLATFORM: PlatformId = 'tx'

const PLATFORM_IDS = new Set<string>(PLATFORMS.map(p => p.id))

export function isPlatformId(value: unknown): value is PlatformId {
  return typeof value === 'string' && PLATFORM_IDS.has(value)
}

/** Coerce a route param / stored value back to a known platform id. */
export function platformIdOf(value: unknown): PlatformId {
  return isPlatformId(value) ? value : DEFAULT_PLATFORM
}

/** Short label for a platform id; unknown ids fall back to upper-case. */
export function platformShort(id: string | undefined): string {
  if (!id) return ''
  const known = PLATFORMS.find(p => p.id === id)
  return known ? known.short : id.toUpperCase()
}
