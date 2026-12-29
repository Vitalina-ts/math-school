import { LessonCalendar } from '../features/lessons/LessonCalendar'

// Нотаток не запитуємо: база їх учневі й не віддала б.
export function StudentCalendarPage() {
  return (
    <>
      <h1 className="mb-6 font-heading text-h2">Календар</h1>
      <LessonCalendar teacherNames="mine" show="topic" moveRole="student" />
    </>
  )
}
