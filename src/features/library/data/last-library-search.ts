import type { LibraryTab } from '../domain/library-tabs.js'

type LibrarySearch = { tab?: LibraryTab }

let last: LibrarySearch = {}

export function getLastLibrarySearch(): LibrarySearch {
  return last
}

export function setLastLibrarySearch(search: LibrarySearch): void {
  last = search
}
