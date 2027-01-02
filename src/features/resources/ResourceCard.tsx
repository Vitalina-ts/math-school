import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'

export type Resource = {
  title: string
  description: string
  actionLabel: string
} & ({ url: `https://${string}`; testVersion?: boolean } | { url?: never })

export function ResourceCard({ resource }: { resource: Resource }) {
  const { title, description, actionLabel, url } = resource

  return (
    <Card className="flex h-full flex-col gap-3 dark:border-dim dark:bg-ink">
      <h2 className="font-heading text-h3">{title}</h2>
      <p className="text-dim dark:text-soft">{description}</p>
      <div className="mt-auto flex flex-col items-start gap-3 pt-2">
        {url ? (
          <>
            {resource.testVersion && <Badge>Тестова версія</Badge>}
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center justify-center rounded-10 border-2 border-blue bg-blue px-4.5 py-2.5 text-center text-label font-bold text-white hover:brightness-95 dark:border-lav dark:bg-lav dark:text-ink dark:focus-visible:outline-lav"
            >
              {actionLabel}
              <span className="sr-only"> (відкриється нова вкладка)</span>
            </a>
          </>
        ) : (
          <>
            <Badge tone="line">Незабаром</Badge>
            <Button variant="soft" disabled>
              {actionLabel}
            </Button>
          </>
        )}
      </div>
    </Card>
  )
}
