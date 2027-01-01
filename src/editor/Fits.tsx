import type { QuestionSet } from '../authoring/model'
import {
  errorsOnly,
  templateProblems,
  type Problem,
} from '../authoring/problems'
import type { MathTools } from '../math/tools'
import type { Template } from '../templates/template'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'

/** «Підходить до ігор»: лише ті, що справді є. */
export function Fits({
  set,
  templates,
  tools,
}: {
  set: QuestionSet
  templates: Template[]
  tools?: MathTools
}) {
  return (
    <Card>
      <h2 className="text-lg">Підходить до ігор</h2>
      <ul className="mt-3 grid gap-3">
        {templates.map((template) => {
          const problems: Problem[] = tools
            ? errorsOnly(templateProblems(set, template, tools))
            : []
          return (
            <li key={template.id} className="flex gap-2.5">
              <span className={problems.length ? 'text-bad' : 'text-ok'}>
                <Icon name={problems.length ? 'x' : 'check'} />
              </span>
              <span>
                {template.name}
                {problems.length > 0 && (
                  <span className="block text-sm text-dim">
                    {problems[0].questionId
                      ? 'Є задовгі відповіді'
                      : problems[0].message}
                  </span>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
