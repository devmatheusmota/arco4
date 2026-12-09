import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { isBoardArea, projectArea } from '../../../../shared/arco-board/board-area'
import type { BoardProject } from '../../../../shared/arco-board/task-types'
import type { ArcoBoardFilters } from './arco-board-list-model'

type Area = ArcoBoardFilters['area']

const AREA_KEY = 'arco4.board.area'
const AREAS: readonly Area[] = ['work', 'personal', 'all']

/** The side he left the board on survives a restart; the other filters last one run. */
export function savedArcoBoardArea(): Area {
  try {
    const saved = window.localStorage.getItem(AREA_KEY)
    return isBoardArea(saved) ? saved : 'all'
  } catch {
    return 'all'
  }
}

function saveArea(area: Area): void {
  try {
    window.localStorage.setItem(AREA_KEY, area)
  } catch {
    // Storage refused: the choice still holds until the app closes.
  }
}

/** A project filter value (`all`, `none` or a project id) that the side shows. */
function projectFilterInArea(
  projects: readonly BoardProject[],
  projectId: string,
  area: Area
): boolean {
  if (area === 'all' || projectId === 'all') {
    return true
  }
  if (projectId === 'none') {
    return area === 'personal'
  }
  const project = projects.find((entry) => entry.id === projectId)
  return !project || projectArea(project) === area
}

/** A project from the other side would empty the list, so the switch lets go of it. */
export function filtersOnSide(
  filters: ArcoBoardFilters,
  projects: readonly BoardProject[],
  area: Area
): ArcoBoardFilters {
  const keeps = projectFilterInArea(projects, filters.project, area)
  return { ...filters, area, project: keeps ? filters.project : 'all' }
}

/** The project menu on one side: `none` only where a task without a project lands, no archive. */
export function projectFilterOptions(
  projects: readonly BoardProject[],
  area: Area,
  labels: { all: string; none: string }
): { value: string; label: string }[] {
  return [
    { value: 'all', label: labels.all },
    ...(projectFilterInArea(projects, 'none', area) ? [{ value: 'none', label: labels.none }] : []),
    ...projects
      .filter((project) => !project.archived && projectFilterInArea(projects, project.id, area))
      .map((project) => ({ value: project.id, label: project.name }))
  ]
}

export function ArcoBoardAreaSwitch({
  value,
  onChange
}: {
  value: Area
  onChange: (area: Area) => void
}): React.JSX.Element {
  const t = useTranslate()
  const label = (area: Area): string =>
    area === 'work'
      ? t('arcoBoard.areaWork', 'Work')
      : area === 'personal'
        ? t('arcoBoard.areaPersonal', 'Personal')
        : t('arcoBoard.areaAll', 'All')
  return (
    <div className="flex shrink-0 items-center pl-5">
      <ToggleGroup
        type="single"
        variant="segmented-pill"
        spacing={0.5}
        value={value}
        // Radix clears the value when the pressed item is pressed again; keep one side.
        onValueChange={(area) => {
          if (area === 'all' || isBoardArea(area)) {
            saveArea(area)
            onChange(area)
          }
        }}
        aria-label={t('arcoBoard.area', 'Work or personal')}
      >
        {AREAS.map((area) => (
          <ToggleGroupItem key={area} value={area}>
            {label(area)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}
