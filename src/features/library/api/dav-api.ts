import { apiPrefix } from '../../../core/config/app-config.js'
import { getSharedClient } from '../../../core/network/api-client.js'

/**
 * Client for the WebDAV music-source plugin (`entryPath: 'dav'`).
 *
 * The plugin serves its management endpoints under
 * `/api/v1/jsplugin/dav/*` (the same paths its own HTML page calls relative to
 * `./`): `/lists`, `/sync-roots`, `/sync-roots/{configId}`, `/run`, `/status`.
 * The shared authenticated client supplies the bearer token the plugin frontend
 * also sent via `SongloftPlugin.getAuthToken()`.
 */
export const DAV_ENTRY_PATH = 'dav'

const BASE = `${apiPrefix}/jsplugin/${DAV_ENTRY_PATH}`

export interface DavSource {
  id: string
  name: string
  url: string
  username?: string
}

export interface DavSyncRoot {
  configId: string
  path: string
  taskId?: string
  status?: string
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function str(v: unknown): string {
  if (typeof v === 'string') return v
  if (typeof v === 'number' && Number.isFinite(v)) return String(v)
  return ''
}

export function normalizeDavSources(data: unknown): DavSource[] {
  const rawList = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.lists)
      ? data.lists
      : isRecord(data) && Array.isArray(data.list)
        ? data.list
        : []
  const out: DavSource[] = []
  for (const item of rawList) {
    if (!isRecord(item)) continue
    const id = str(item.id) || str(item.configId)
    const name = str(item.name) || str(item.title) || id
    if (!id || !name) continue
    out.push({
      id,
      name,
      url: str(item.url) || str(item.address) || str(item.endpoint) || '',
      username: str(item.username) || undefined,
    })
  }
  return out
}

export function normalizeDavRoots(data: unknown): DavSyncRoot[] {
  const rawList = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.roots)
      ? data.roots
      : isRecord(data) && Array.isArray(data.list)
        ? data.list
        : []
  const out: DavSyncRoot[] = []
  for (const item of rawList) {
    if (!isRecord(item)) continue
    const configId = str(item.configId) || str(item.id)
    if (!configId) continue
    out.push({
      configId,
      path: str(item.path) || '/',
      ...(str(item.taskId) ? { taskId: str(item.taskId) } : {}),
      ...(str(item.status) ? { status: str(item.status) } : {}),
    })
  }
  return out
}

export async function fetchDavSources(): Promise<DavSource[]> {
  const res = await getSharedClient().get<unknown>(`${BASE}/lists`)
  return normalizeDavSources(res.data)
}

export async function createDavSource(input: {
  name: string
  url: string
  username?: string
  password?: string
}): Promise<void> {
  await getSharedClient().post<unknown>(`${BASE}/lists`, {
    name: input.name.trim(),
    url: input.url.trim().replace(/\/+$/, ''),
    username: input.username?.trim() ?? '',
    password: input.password ?? '',
  })
}

export async function fetchDavSyncRoots(): Promise<DavSyncRoot[]> {
  const res = await getSharedClient().get<unknown>(`${BASE}/sync-roots`)
  return normalizeDavRoots(res.data)
}

/** Create (or reset) the sync root for a source at `path`. */
export async function startDavSync(configId: string, path = '/'): Promise<void> {
  await getSharedClient().post<unknown>(`${BASE}/sync-roots/${encodeURIComponent(configId)}`, { path })
}

/** Trigger a scan of the existing sync root. */
export async function runDavSync(configId: string): Promise<void> {
  await getSharedClient().post<unknown>(`${BASE}/sync-roots/${encodeURIComponent(configId)}/run`)
}
