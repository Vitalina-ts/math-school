import { AverageScore } from '../features/homework/AverageScore'
import { NearestWorks } from '../features/homework/NearestWorks'
import { NextLesson } from '../features/lessons/NextLesson'

/** Головна учня та викладача. */
export function CabinetHomePage({ role }: { role: 'student' | 'teacher' }) {
  return (
    <>
      <h1 className="mb-6 font-heading text-h2">Головна</h1>
      <NextLesson role={role} />
      {role === 'student' && (
        <>
          <AverageScore />
          <NearestWorks />
        </>
      )}
    </>
  )
}
