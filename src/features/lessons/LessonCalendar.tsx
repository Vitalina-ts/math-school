import FullCalendar, {
  useCalendarController,
  type EventDisplayInfo,
} from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import interactionPlugin from '@fullcalendar/react/interaction'
import listPlugin from '@fullcalendar/react/list'
import uk from '@fullcalendar/react/locales/uk'
import themePlugin from '@fullcalendar/react/themes/classic'
import timeGridPlugin from '@fullcalendar/react/timegrid'
import '@fullcalendar/react/skeleton.css'
import '@fullcalendar/react/themes/classic/theme.css'
import '@fullcalendar/react/themes/classic/palette.css'
import './calendar.css'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '../../components/ui/Button'
import { timeZone, toKyivFields } from '../../lib/dates'
import { plural } from '../accounts/accountText'
import type { Teacher } from '../accounts/accounts'
import { fetchSchedule } from '../hours/hours'
import { offPeriods, type Schedule } from '../hours/workingHours'
import { LessonReschedule } from '../reschedule/LessonReschedule'
import type { MoveRole } from '../reschedule/reschedule'
import { RescheduleForm } from '../reschedule/RescheduleForm'
import { canAsk } from '../reschedule/rescheduleRules'
import { ExtendSeries } from './ExtendSeries'
import { lessonColors } from './lessonColors'
import { newDraft, toDraft, type LessonDraft } from './lessonDraft'
import { LessonDetails } from './LessonDetails'
import { LessonForm } from './LessonForm'
import {
  fetchLessons,
  lessonTypes,
  type Lesson,
  type LessonScope,
  type Period,
} from './lessons'
import { visibleHours } from './visibleHours'

const views = {
  timeGridWeek: 'Тиждень',
  dayGridMonth: 'Місяць',
  listWeek: 'Список',
}
type View = keyof typeof views

const plugins = [
  dayGridPlugin,
  timeGridPlugin,
  listPlugin,
  interactionPlugin,
  themePlugin,
]
const weekTitle = { day: 'numeric', month: 'long', year: 'numeric' } as const
const viewOptions = {
  timeGridWeek: { titleFormat: weekTitle },
  listWeek: { titleFormat: weekTitle },
}
const timeFormat = { hour: '2-digit', minute: '2-digit' } as const

function LessonBlock({ event, timeText, view }: EventDisplayInfo) {
  const { line, status } = event.extendedProps as Pick<Lesson, 'status'> & {
    line: string | null
  }
  const cancelled = status === 'cancelled'
  const inWeek = view.type === 'timeGridWeek'
  const minutes = (Number(event.end) - Number(event.start)) / 60_000
  // Висота в тижні залежить від тривалості: короткому уроку — два рядки.
  // Повний текст завжди є у вікні з деталями.
  const nameClass = !inWeek
    ? 'wrap-anywhere'
    : minutes < 60
      ? ''
      : 'line-clamp-3 wrap-anywhere'
  return (
    <span
      className={`block min-w-0 text-left ${view.type === 'listWeek' ? 'p-1 text-label' : 'text-[0.8125rem]/[1.2]'} ${cancelled ? 'line-through' : ''}`}
    >
      <span className={inWeek && minutes < 60 ? 'block truncate' : 'block'}>
        <span className="font-bold">{timeText}</span>{' '}
        <span className={`font-medium ${nameClass}`}>{event.title}</span>
      </span>
      {line && (
        <span
          className={
            inWeek && minutes < 60 ? 'block truncate' : 'block wrap-anywhere'
          }
        >
          {line}
        </span>
      )}
      {cancelled && <span className="sr-only">Скасовано</span>}
    </span>
  )
}

type Props = LessonScope & {
  /** Чи можна додавати й змінювати уроки. База перевіряє це ще й сама. */
  canEdit?: boolean
  /**
   * Що на прямокутнику, крім часу: type — з ким і тип, teacher — з ким і
   * викладач, topic — лише тема, для учня.
   */
  show?: 'type' | 'teacher' | 'topic'
  /**
   * Чиї робочі години показати фоном: mine — власні, або id викладача для
   * адміністратора. Учневі їх не показуємо.
   */
  hoursOf?: string
  /** Фільтр. Немає — показуємо все. Передавайте сталу функцію. */
  matches?: (lesson: Lesson) => boolean
  /** Для адміністратора: у формі зʼявиться вибір викладача. */
  teachers?: Teacher[]
  /** Кого підставити в новий урок. */
  teacherId?: string
  /** Хто просить перенести урок і відповідає. Адміністратор змінює час сам. */
  moveRole?: MoveRole
}

const titleOf = (lesson: Lesson, show: Props['show']) =>
  show === 'topic' ? (lesson.topic ?? lessonTypes[lesson.type]) : lesson.name

/** Календар уроків для всіх ролей. Час завжди за Києвом. */
export function LessonCalendar({
  onlyOwn = false,
  withNotes = false,
  canEdit = false,
  teacherNames,
  show = 'type',
  matches,
  teachers,
  teacherId = '',
  hoursOf,
  moveRole,
}: Props) {
  const controller = useCalendarController()
  // Зі сповіщення відкриваємо одразу тиждень потрібного уроку: ?date=2027-01-04.
  const [params] = useSearchParams()
  const date = params.get('date') ?? ''
  const [initialDate] = useState(() =>
    /^\d{4}-\d\d-\d\d$/.test(date) && !Number.isNaN(Date.parse(date))
      ? date
      : undefined,
  )
  // На планшеті тиждень не вміщується поряд із меню: починаємо зі списку.
  const [initialView] = useState<View>(() =>
    window.matchMedia('(min-width: 64rem)').matches
      ? 'timeGridWeek'
      : 'listWeek',
  )
  const [shown, setShown] = useState<Period & { title: string; view: View }>()
  const [loaded, setLoaded] = useState<{
    key: string
    lessons: Lesson[] | null
  }>()
  const [attempt, setAttempt] = useState(0)
  const [openId, setOpenId] = useState<string>()
  // Відкрита форма. Без lesson — новий урок.
  const [form, setForm] = useState<{ draft: LessonDraft; lesson?: Lesson }>()

  // Урок, серію якого продовжуємо.
  const [extending, setExtending] = useState<Lesson>()
  // Урок, для якого вибирають новий час.
  const [moving, setMoving] = useState<{ lesson: Lesson; answerTo?: string }>()

  const start = shown?.start
  const end = shown?.end
  const key = `${start} ${end} ${attempt}`

  // Лише видимий період. Відповідь за попередній період уже не потрібна.
  useEffect(() => {
    if (!start || !end) return
    let current = true
    void fetchLessons(
      { start, end },
      { onlyOwn, withNotes, teacherNames },
    ).then((lessons) => {
      if (current) setLoaded({ key, lessons })
    })
    return () => {
      current = false
    }
  }, [key, start, end, onlyOwn, withNotes, teacherNames])

  // Фон — лише підказка: якщо години не завантажились, календар працює без неї.
  const [hoursLoaded, setHoursLoaded] = useState<{
    of: string
    schedule: Schedule | null
  }>()
  useEffect(() => {
    if (!hoursOf) return
    let current = true
    void fetchSchedule(hoursOf === 'mine' ? undefined : hoursOf).then(
      (schedule) => {
        if (current) setHoursLoaded({ of: hoursOf, schedule })
      },
    )
    return () => {
      current = false
    }
  }, [hoursOf, attempt])
  const schedule =
    hoursOf && hoursLoaded?.of === hoursOf ? hoursLoaded.schedule : null
  const view = shown?.view
  const background = useMemo(() => {
    if (!schedule || !start || !end) return []
    const month = view === 'dayGridMonth'
    return offPeriods(
      schedule,
      toKyivFields(start).date,
      toKyivFields(end).date,
      month,
    ).map((period) => ({
      ...period,
      id: `off-${period.start}`,
      allDay: month,
      display: 'background',
      color: 'var(--color-bline)',
    }))
  }, [schedule, start, end, view])

  const loading = loaded?.key !== key
  const all = loaded?.lessons
  const known = useMemo(
    () => (matches ? all?.filter(matches) : all),
    [all, matches],
  )
  // undefined — завантажуються, null — не вдалося.
  const lessons = loading ? undefined : all && known
  const events = useMemo(
    () =>
      (known ?? []).map((lesson) => {
        const { background, text } = lessonColors(
          lesson.color,
          lesson.status === 'cancelled',
        )
        return {
          id: lesson.id,
          title: titleOf(lesson, show),
          start: lesson.starts_at,
          end: lesson.ends_at,
          color: background,
          contrastColor: text,
          extendedProps: {
            line:
              show === 'type'
                ? lessonTypes[lesson.type]
                : show === 'teacher'
                  ? lesson.teacher
                  : null,
            status: lesson.status,
          },
        }
      }),
    [known, show],
  )
  const hours = useMemo(() => visibleHours(known ?? []), [known])
  const opened = known?.find(({ id }) => id === openId)

  function showSaved(date: string) {
    setForm(undefined)
    setExtending(undefined)
    // Урок могли поставити на інший тиждень: показуємо його.
    controller.gotoDate(date)
    setAttempt((value) => value + 1)
  }

  let summary = 'Завантаження…'
  if (lessons === null) summary = ''
  else if (lessons?.length === 0) {
    summary = all?.length
      ? 'За цими фільтрами уроків у цьому періоді немає.'
      : 'У цьому періоді уроків немає.'
  } else if (lessons) {
    summary = plural(lessons.length, 'урок', 'уроки', 'уроків')
  }

  return (
    <div className="lesson-calendar rounded-14 border-2 border-line bg-white p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            aria-label="Попередній період"
            onClick={() => controller.prev()}
          >
            ←
          </Button>
          <Button
            variant="outline"
            aria-label="Наступний період"
            onClick={() => controller.next()}
          >
            →
          </Button>
          <Button variant="outline" onClick={() => controller.today()}>
            Сьогодні
          </Button>
          {canEdit && (
            <Button
              onClick={() =>
                setForm({
                  draft: {
                    ...newDraft(toKyivFields(new Date()).date),
                    teacherId,
                  },
                })
              }
            >
              Додати урок
            </Button>
          )}
        </div>
        <div role="group" aria-label="Вигляд" className="flex flex-wrap gap-2">
          {Object.entries(views).map(([view, label]) => (
            <Button
              key={view}
              variant={(shown?.view ?? initialView) === view ? 'dark' : 'soft'}
              aria-pressed={(shown?.view ?? initialView) === view}
              onClick={() => controller.changeView(view)}
            >
              {label}
            </Button>
          ))}
        </div>
      </div>
      <h2
        aria-live="polite"
        className="mt-4 min-h-6 text-h3 first-letter:uppercase"
      >
        {shown?.title}
      </h2>
      <p role="status" className="mt-1 mb-4 min-h-5 text-label text-dim">
        {summary}
      </p>
      {background.length > 0 && shown?.view !== 'listWeek' && (
        <p className="mb-4 flex items-center gap-2 text-label">
          <span
            aria-hidden="true"
            className="size-5 shrink-0 rounded-7 border-2 border-line bg-bline/30"
          />
          Неробочий час
        </p>
      )}
      {lessons === null && (
        <div role="alert" className="mb-4">
          <p className="mb-4">
            Не вдалося завантажити уроки. Перевірте інтернет.
          </p>
          <Button onClick={() => setAttempt(attempt + 1)}>
            Спробувати ще раз
          </Button>
        </div>
      )}
      {/* Сім днів не вміщуються на телефоні: гортається календар, а не сторінка. */}
      <div aria-busy={loading} className="overflow-x-auto">
        <div className={shown?.view === 'listWeek' ? '' : 'min-w-176'}>
          <FullCalendar
            controller={controller}
            plugins={plugins}
            initialView={initialView}
            initialDate={initialDate}
            views={viewOptions}
            locale={uk}
            firstDay={1}
            timeZone={timeZone}
            headerToolbar={false}
            height="auto"
            events={[...events, ...background]}
            allDaySlot={false}
            slotMinTime={hours.min}
            slotMaxTime={hours.max}
            slotMinHeight={56}
            eventMinHeight={46}
            slotHeaderFormat={timeFormat}
            slotEventOverlap={false}
            nowIndicator
            eventDisplay="block"
            eventTimeFormat={timeFormat}
            displayEventEnd={false}
            eventContent={(info) => <LessonBlock {...info} />}
            eventClick={({ event }) => {
              if (event.display !== 'background') setOpenId(event.id)
            }}
            noEventsText={lessons?.length === 0 ? 'Уроків немає' : ' '}
            dateClick={
              canEdit
                ? ({ date, allDay }) => {
                    const fields = toKyivFields(date)
                    // У «Місяці» натискають на день, а не на годину.
                    const time = allDay ? '' : fields.time
                    setForm({
                      draft: { ...newDraft(fields.date, time), teacherId },
                    })
                  }
                : undefined
            }
            datesSet={({ start, end, view }) =>
              setShown({
                start: start.toISOString(),
                end: end.toISOString(),
                title: view.title,
                view: view.type as View,
              })
            }
          />
        </div>
      </div>
      {form && (
        <LessonForm
          initial={form.draft}
          lesson={form.lesson}
          teachers={teachers}
          onClose={() => setForm(undefined)}
          onSaved={showSaved}
        />
      )}
      {extending?.series_id && (
        <ExtendSeries
          seriesId={extending.series_id}
          name={extending.name}
          forAdmin={teachers !== undefined}
          onClose={() => setExtending(undefined)}
          onSaved={showSaved}
        />
      )}
      {opened && (
        <LessonDetails
          lesson={opened}
          title={titleOf(opened, show)}
          withNotes={withNotes}
          onEdit={
            // Урок закритої групи може виправити лише адміністратор.
            canEdit && (teachers || opened.group_active !== false)
              ? () => {
                  setOpenId(undefined)
                  setForm({ draft: toDraft(opened), lesson: opened })
                }
              : undefined
          }
          onExtend={
            canEdit && opened.series_id && opened.group_active !== false
              ? () => {
                  setOpenId(undefined)
                  setExtending(opened)
                }
              : undefined
          }
          onClose={() => setOpenId(undefined)}
        >
          {moveRole && canAsk(opened) !== 'no' && (
            <LessonReschedule
              lesson={opened}
              role={moveRole}
              onMove={(answerTo) => {
                setOpenId(undefined)
                setMoving({ lesson: opened, answerTo })
              }}
              onDone={() => {
                setOpenId(undefined)
                setAttempt((value) => value + 1)
              }}
            />
          )}
        </LessonDetails>
      )}
      {moving && moveRole && (
        <RescheduleForm
          lesson={moving.lesson}
          role={moveRole}
          answerTo={moving.answerTo}
          onClose={() => setMoving(undefined)}
          onSaved={() => setMoving(undefined)}
        />
      )}
    </div>
  )
}
