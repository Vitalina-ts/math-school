import type { ComponentProps } from 'react'
import type { Field as FieldName, Problem } from '../authoring/problems'
import { MathText } from '../math/MathText'
import { hasMath } from '../math/parseMath'
import { Field } from '../ui/Field'
import { ScrollBox } from '../ui/ScrollBox'

/** Поле, під яким видно запис так, як його побачить учень. */
export function MathField({
  name,
  value,
  problems,
  always = false,
  ...props
}: Omit<ComponentProps<typeof Field>, 'error' | 'warning' | 'value'> & {
  name: FieldName
  value: string
  problems: Problem[]
  /** Показувати вигляд і без формул. */
  always?: boolean
}) {
  const own = problems.filter(({ field }) => field === name)
  const find = (level: Problem['level']) =>
    own.find((problem) => problem.level === level)?.message
  return (
    <div className="grid min-w-0 content-start gap-2">
      <Field
        {...props}
        data-math=""
        data-field={name}
        autoComplete="off"
        value={value}
        error={find('error')}
        warning={find('warning')}
      />
      {value.trim() && (always || hasMath(value)) && (
        <div className="min-w-0 rounded-[9px] bg-soft px-3.5 py-2">
          <p className="text-sm text-dim">
            {always ? 'Так побачить учень' : 'Вигляд'}
          </p>
          <div className={always ? 'text-xl font-semibold' : 'font-semibold'}>
            <ScrollBox className="wrap-anywhere">
              <MathText>{value}</MathText>
            </ScrollBox>
          </div>
        </div>
      )}
    </div>
  )
}
