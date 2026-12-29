import { plural } from '../accounts/accountText'

/** Майбутні уроки не переходять до нового викладача самі. */
export function LessonsWarning({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <p className="font-bold">
      За попереднім викладачем ще{' '}
      {plural(count, 'майбутній урок', 'майбутні уроки', 'майбутніх уроків')}.
      Самі вони не перейдуть: змініть у них викладача або скасуйте їх у
      календарі.
    </p>
  )
}
