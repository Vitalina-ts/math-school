import { ResourceCard, type Resource } from '../features/resources/ResourceCard'

const resources: Resource[] = [
  {
    title: 'Math Studio',
    description:
      'Створюйте математичні завдання, інтерактивні тести та ігри для учнів',
    actionLabel: 'Перейти до Math Studio',
    url: 'https://studio-development.math-school-6l9.pages.dev',
    testVersion: true,
  },
  {
    title: 'Інтерактивна дошка',
    description:
      'Пояснюйте математичні теми, будуйте графіки, геометричні фігури та проводьте інтерактивні заняття',
    actionLabel: 'Відкрити дошку',
  },
]

export function TeacherResourcesPage() {
  return (
    <section className="@container grid gap-5 rounded-14 dark:bg-ink/90 dark:p-4 dark:text-white">
      <h1 className="font-heading text-h2">Додаткові ресурси</h1>
      <ul className="grid gap-5 @min-[38rem]:grid-cols-2">
        {resources.map((resource) => (
          <li key={resource.title} className="min-w-0">
            <ResourceCard resource={resource} />
          </li>
        ))}
      </ul>
    </section>
  )
}
