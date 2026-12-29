import { Link } from 'react-router'
import { Badge } from '../../components/ui/Badge'
import { formatDateTime } from '../../lib/dates'
import type { WorkRow } from './studentHomework'
import { isOverdue, workStatuses } from './workStatus'

/** Мітки стану роботи, зокрема «Прострочено». */
export function WorkBadges({
  work,
}: {
  work: Pick<WorkRow, 'status'> & { assignments: { due_at: string | null } }
}) {
  const { label, tone } = workStatuses[work.status]
  return (
    <div className="flex flex-wrap gap-2">
      <Badge tone={tone}>{label}</Badge>
      {isOverdue(work) && <Badge tone="peach">Прострочено</Badge>}
    </div>
  )
}

export function WorkCard({ work }: { work: WorkRow }) {
  const { title, due_at } = work.assignments
  const returned = work.status === 'returned'
  return (
    <li>
      <Link
        to={`/student/homework/${work.id}`}
        className={`flex flex-wrap items-center justify-between gap-3 rounded-14 border-2 bg-white p-4 hover:bg-tab ${returned ? 'border-redt' : 'border-line'}`}
      >
        <span className="min-w-0">
          <span className="block text-lead font-bold wrap-anywhere">
            {title}
          </span>
          <span className="block text-small text-dim">
            {due_at ? `Здати до: ${formatDateTime(due_at)}` : 'Без терміну'}
          </span>
          {returned && (
            <span className="block text-small font-medium text-redt">
              Подивися коментар викладача й надішли ще раз
            </span>
          )}
        </span>
        <WorkBadges work={work} />
      </Link>
    </li>
  )
}
