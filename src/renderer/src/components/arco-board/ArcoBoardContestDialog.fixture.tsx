import { getDefaultSettings } from '../../../../shared/orca-profiles/constants'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { ArcoBoardContestDialog } from './ArcoBoardContestDialog'

export const contest = defineFixture({
  width: 720,
  store: { settings: { ...getDefaultSettings('/tmp'), uiLanguage: 'pt' as const } },
  render: () => (
    <div className="h-[420px]">
      <ArcoBoardContestDialog
        todo={{
          id: 'fixtureContest0000000',
          title: '[REVIEW] PR 12870 criar novas questões manualmente',
          completed: false,
          tags: ['review'],
          priority: 'high',
          kind: 'review',
          status: 'review_pending',
          createdAt: 1
        }}
        open
        onOpenChange={() => undefined}
        onContest={async () => null}
      />
    </div>
  )
})
