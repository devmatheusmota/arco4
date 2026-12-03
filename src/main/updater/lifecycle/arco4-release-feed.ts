import { app } from 'electron'

// Arco 4 has no release feed yet; the upstream feed would offer Orca builds.
const ARCO4_RELEASE_FEED_URL: string | null = null

export function canUsePackagedUpdater(): boolean {
  return app.isPackaged && ARCO4_RELEASE_FEED_URL !== null
}
