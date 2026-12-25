import { useSyncExternalStore } from '@lynx-js/react'

import { DEFAULT_PLATFORM, platformIdOf, type PlatformId } from '../domain/platforms.js'

/**
 * Session-level discover state shared by every discover page: the selected
 * music platform and the recent search keywords. Module-level (not persisted)
 * for the same reason as the library's last-view store: returning to Home from
 * a chart / playlist detail should keep the platform the user picked.
 */
let selectedPlatform: PlatformId = DEFAULT_PLATFORM
const platformListeners = new Set<() => void>()

export function getDiscoverPlatform(): PlatformId {
  return selectedPlatform
}

export function setDiscoverPlatform(next: unknown): void {
  const id = platformIdOf(next)
  if (id === selectedPlatform) return
  selectedPlatform = id
  platformListeners.forEach(listener => listener())
}

function subscribePlatform(listener: () => void): () => void {
  platformListeners.add(listener)
  return () => { platformListeners.delete(listener) }
}

export function useDiscoverPlatform(): [PlatformId, (next: unknown) => void] {
  const id = useSyncExternalStore(subscribePlatform, getDiscoverPlatform, getDiscoverPlatform)
  return [id, setDiscoverPlatform]
}

const MAX_HISTORY = 8
let searchHistory: string[] = []
const historyListeners = new Set<() => void>()

export function getSearchHistory(): readonly string[] {
  return searchHistory
}

export function pushSearchHistory(keyword: string): void {
  const k = keyword.trim()
  if (!k) return
  searchHistory = [k, ...searchHistory.filter(item => item !== k)].slice(0, MAX_HISTORY)
  historyListeners.forEach(listener => listener())
}

export function clearSearchHistory(): void {
  if (searchHistory.length === 0) return
  searchHistory = []
  historyListeners.forEach(listener => listener())
}

function subscribeHistory(listener: () => void): () => void {
  historyListeners.add(listener)
  return () => { historyListeners.delete(listener) }
}

export function useSearchHistory(): readonly string[] {
  return useSyncExternalStore(subscribeHistory, getSearchHistory, getSearchHistory)
}
