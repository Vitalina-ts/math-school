import { type ComponentProps } from 'react'
import { Button } from '../../../components/ui/Button'
import { TextField } from '../../../components/ui/Field'
import { hasMath } from '../math/parseMath'
import { MathText } from '../math/MathText'
import type { DraftQuestion, QuestionErrors } from './draft'

/** Поле, під яким видно формулу так, як її побачить учень. */
function MathField({
  value,
  onValue,
  ...props
}: Omit<ComponentProps<typeof TextField>, 'value' | 'onChange'> & {
  value: string
  onValue: (value: string) => void
}) {
  return (
    <div className="min-w-0">
      <TextField
        {...props}
        data-math
        autoComplete="off"
        value={value}
        onChange={(event) => onValue(event.target.value)}
      />
      {hasMath(value) && (
        <p className="mt-1.5 overflow-x-auto rounded-7 bg-paper px-3 py-2">
          <span className="sr-only">Вигляд: </span>
          <MathText>{value}</MathText>
        </p>
      )}
    </div>
  )
}

export function QuestionFields({
  question,
  number,
  total,
  errors = {},
  focused,
  canAdd,
  onChange,
  onMove,
  onCopy,
  onRemove,
}: {
  question: DraftQuestion
  number: number
  total: number
  errors?: QuestionErrors
  /** Щойно додане: курсор одразу в ньому. */
  focused: boolean
  canAdd: boolean
  onChange: (change: Partial<DraftQuestion>) => void
  onMove: (by: -1 | 1) => void
  onCopy: () => void
  onRemove: () => void
}) {
  const { text, correct, wrong, hint, explanation } = question
  return (
    <fieldset className="grid min-w-0 gap-4 border-t-2 border-line pt-5">
      <legend className="float-left font-heading text-h3">
        Завдання {number}
      </legend>
      <div className="grid gap-4 lg:grid-cols-2">
        <MathField
          label="Умова"
          placeholder="6 × 9 = ?"
          maxLength={200}
          autoFocus={focused}
          value={text}
          error={errors.text}
          onValue={(value) => onChange({ text: value })}
        />
        <MathField
          label="Правильна відповідь"
          placeholder="54"
          maxLength={60}
          value={correct}
          error={errors.correct}
          onValue={(value) => onChange({ correct: value })}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {wrong.map((value, i) => (
          <MathField
            key={i}
            label={i ? `Неправильна ${i + 1}` : 'Неправильна'}
            maxLength={60}
            value={value}
            error={errors.wrong?.[i]}
            onValue={(next) =>
              onChange({ wrong: wrong.map((old, j) => (i === j ? next : old)) })
            }
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <MathField
          label="Підказка, якщо потрібна"
          maxLength={500}
          value={hint}
          onValue={(value) => onChange({ hint: value })}
        />
        <MathField
          label="Пояснення після помилки, якщо потрібне"
          maxLength={500}
          value={explanation}
          onValue={(value) => onChange({ explanation: value })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="soft"
          disabled={number === 1}
          aria-label={`Завдання ${number}: вище`}
          onClick={() => onMove(-1)}
        >
          ↑
        </Button>
        <Button
          variant="soft"
          disabled={number === total}
          aria-label={`Завдання ${number}: нижче`}
          onClick={() => onMove(1)}
        >
          ↓
        </Button>
        <Button
          variant="soft"
          disabled={!canAdd}
          aria-label={`Копіювати завдання ${number}`}
          onClick={onCopy}
        >
          Копіювати
        </Button>
        <Button
          variant="danger"
          disabled={total === 1}
          aria-label={`Видалити завдання ${number}`}
          onClick={onRemove}
        >
          Видалити
        </Button>
      </div>
    </fieldset>
  )
}
