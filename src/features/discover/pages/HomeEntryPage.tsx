import { HomePage } from '../../home/pages/HomePage.js'
import { usePluginsQuery } from '../../jsplugin/data/jsplugin-query.js'
import { LXMUSIC_ENTRY_PATH } from '../api/lxmusic-api.js'
import { DiscoverHomePage } from './DiscoverHomePage.js'

/**
 * Route `/` entry: when the lxmusic (落雪音源) plugin is installed and active the
 * home page becomes the online discovery feed it provides; otherwise the legacy
 * local-home page renders unchanged.
 *
 * No loading gate here on purpose: ShellLayout already resolves the same
 * `['jsplugin','list']` query before it renders the outlet, so by the time this
 * mounts `plugins.data` is normally available. Rendering the local home when the
 * list is unavailable (offline / tests) also keeps the app usable without
 * plugins instead of hanging on a spinner.
 */
export function HomeEntryPage() {
  const plugins = usePluginsQuery()
  const lxmusic = plugins.data?.plugins.find(p => p.entryPath === LXMUSIC_ENTRY_PATH && p.isActive)
  if (lxmusic) return <DiscoverHomePage />
  return <HomePage />
}
