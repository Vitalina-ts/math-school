import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { formatDateTime } from '../../lib/dates'
import { shownVersions, type SiteVersion } from './siteApi'

/** Опубліковані версії, новіші вище. Перша — та, що зараз на сайті. */
export function SiteVersions({
  versions,
  onRestore,
}: {
  versions: SiteVersion[]
  onRestore: (version: SiteVersion) => void
}) {
  return (
    <Card>
      <h2 className="font-heading text-h3">Попередні версії</h2>
      {versions.length === 0 ? (
        <p className="mt-3">
          Ще нічого не опубліковано. На сайті — початкові тексти.
        </p>
      ) : (
        <ul className="mt-3">
          {versions.map((version, index) => {
            const when = formatDateTime(version.published_at!)
            return (
              <li
                key={version.id}
                className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-line py-3 text-label first:border-0"
              >
                <div className="min-w-0">
                  <p className="font-bold">{when}</p>
                  {version.author && (
                    <p className="wrap-anywhere text-dim">
                      {version.author.first_name} {version.author.last_name}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {index === 0 && <Badge tone="mint">Зараз на сайті</Badge>}
                  <Button
                    variant="outline"
                    aria-label={`Повернути версію: ${when}`}
                    onClick={() => onRestore(version)}
                  >
                    Повернути
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {versions.length >= shownVersions - 1 && (
        <p className="mt-3 text-label text-dim">Показано лише останні.</p>
      )}
    </Card>
  )
}
