import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { ArcoBoardSyncButton, ArcoBoardSyncFailure } from './ArcoBoardSync'

const inPortuguese = { settings: { ...getDefaultSettings('/tmp'), uiLanguage: 'pt' as const } }
const minutesAgo = (minutes: number) => Date.now() - minutes * 60_000

export const states = defineFixture({
  width: 720,
  store: inPortuguese,
  render: () => (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex gap-2">
        <ArcoBoardSyncButton
          state={{ status: 'idle', lastRunAt: minutesAgo(40) }}
          onStart={() => undefined}
        />
        <ArcoBoardSyncButton
          state={{ status: 'running', startedAt: minutesAgo(3) }}
          onStart={() => undefined}
        />
      </div>
      <ArcoBoardSyncFailure
        state={{
          status: 'failed',
          lastRunAt: minutesAgo(5),
          error: 'API Error: 401 {"type":"error","error":{"type":"authentication_error"}}'
        }}
        onRetry={() => undefined}
      />
    </div>
  )
})
