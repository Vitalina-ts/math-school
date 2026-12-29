import { Select, TextField } from '../../components/ui/Field'
import {
  kindNames,
  levelNames,
  sameTopic,
  topicsOf,
  type Material,
  type MaterialFilters,
} from './materials'

type Props = {
  materials: Material[]
  filters: MaterialFilters
  onChange: (name: keyof MaterialFilters, value: string) => void
  /** Поруч стільки полів, скільки вміщає місце: сторінка або вікно. */
  wide?: boolean
}

/** Пошук і фільтри, спільні для сторінок бібліотеки й вікна у формі домашки. */
export function MaterialSearch({ materials, filters, onChange, wide }: Props) {
  const topics = topicsOf(materials)
  const topic = filters.topic && sameTopic(topics, filters.topic)

  return (
    <div
      role="search"
      className={`grid grid-cols-1 items-start gap-4 sm:grid-cols-2 ${wide ? 'xl:grid-cols-5' : ''}`}
    >
      <TextField
        label="Пошук"
        type="search"
        autoComplete="off"
        maxLength={100}
        placeholder="Назва або тема"
        value={filters.q}
        onChange={(event) => onChange('q', event.target.value)}
      />
      <Select
        label="Тема"
        value={topic}
        onChange={(event) => onChange('topic', event.target.value)}
      >
        <option value="">Усі</option>
        {topic && !topics.includes(topic) && (
          <option value={topic}>{topic}</option>
        )}
        {topics.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </Select>
      <Select
        label="Клас"
        value={filters.grade}
        onChange={(event) => onChange('grade', event.target.value)}
      >
        <option value="">Усі</option>
        {Array.from({ length: 12 }, (_, index) => (
          <option key={index} value={index + 1}>
            {index + 1}
          </option>
        ))}
      </Select>
      <Select
        label="Тип"
        value={filters.kind}
        onChange={(event) => onChange('kind', event.target.value)}
      >
        <option value="">Усі</option>
        {Object.entries(kindNames).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </Select>
      <Select
        label="Складність"
        value={filters.level}
        onChange={(event) => onChange('level', event.target.value)}
      >
        <option value="">Усі</option>
        {Object.entries(levelNames).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </Select>
    </div>
  )
}
