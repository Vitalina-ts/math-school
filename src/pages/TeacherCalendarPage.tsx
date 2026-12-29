import { LessonCalendar } from '../features/lessons/LessonCalendar'

export function TeacherCalendarPage() {
  return (
    <>
      <h1 className="mb-6 font-heading text-h2">Календар</h1>
      <LessonCalendar
        onlyOwn
        withNotes
        canEdit
        hoursOf="mine"
        moveRole="teacher"
      />
    </>
  )
}
