import { Link } from 'react-router'
import { examples } from '../data/games'
import { templates } from '../templates/registry'
import { buttonClass } from '../ui/buttonStyles'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'
import { PageShell } from '../ui/PageShell'

export function HomePage() {
  return (
    <PageShell>
      <title>Math Studio: математичні ігри</title>
      <div className="grid gap-10">
        <section>
          <h1 className="text-[1.75rem] leading-tight sm:text-4xl lg:text-[2.75rem]">
            Математичні ігри
          </h1>
          <p className="mt-4 max-w-[46ch] text-dim sm:text-lg">
            Введіть свої приклади й відповіді, оберіть гру, і вона готова. Ті
            самі завдання працюють у кожній грі. Реєстрація не потрібна.
          </p>
          <div className="mt-6 grid gap-2.5 sm:flex sm:flex-wrap">
            <Link to="/teach/games/new" className={buttonClass()}>
              <Icon name="plus" />
              Створити гру
            </Link>
            <Link to="/teach/games" className={buttonClass('outline')}>
              Мої ігри
            </Link>
            <Link to="/teach/sets" className={buttonClass('outline')}>
              Набори
            </Link>
          </div>
        </section>
        <section aria-labelledby="games">
          <h2 id="games" className="mb-4 text-xl">
            Спробуйте приклад
          </h2>
          <div className="grid gap-5 md:grid-cols-2">
            {templates.map(({ id, name, rule, Cover }) => (
              <Card key={id}>
                <Cover />
                <h3 className="mt-4 text-lg">{name}</h3>
                <p className="mt-1 text-dim">{rule}.</p>
                <ul className="mt-4 grid gap-2.5 sm:flex sm:flex-wrap">
                  {examples
                    .filter(({ template }) => template === id)
                    .map(({ code, title }) => (
                      <li key={code} className="grid">
                        <Link
                          to={`/play/${code}`}
                          className={buttonClass('outline')}
                        >
                          {title}
                          <span className="sr-only">: {name}</span>
                        </Link>
                      </li>
                    ))}
                </ul>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </PageShell>
  )
}
