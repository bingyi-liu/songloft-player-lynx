/** Tabs of the library: 收藏 / 本地 / WebDAV. */
export type LibraryTab = 'favorites' | 'local' | 'dav'

export const LIBRARY_TABS: readonly LibraryTab[] = ['favorites', 'local', 'dav']

export function isLibraryTab(value: unknown): value is LibraryTab {
  return value === 'favorites' || value === 'local' || value === 'dav'
}

export function resolveLibraryTab(search: { tab?: unknown }): LibraryTab {
  return isLibraryTab(search.tab) ? search.tab : 'favorites'
}
