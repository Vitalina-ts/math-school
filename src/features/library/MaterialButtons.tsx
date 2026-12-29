import { Button } from '../../components/ui/Button'
import { useToast } from '../../components/ui/Toast'
import { openHomeworkFile, viewHomeworkFile } from '../../lib/homeworkFiles'
import type { Material } from './materials'

type Props = {
  material: Pick<Material, 'id' | 'title' | 'file_name'>
}

/** Відкрити в новій вкладці або завантажити. */
export function MaterialButtons({ material }: Props) {
  const toast = useToast()
  const { id, title, file_name } = material
  const run = (action: Promise<void>) =>
    void action.catch((error: Error) => toast(error.message))

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        aria-label={`Відкрити: ${title}`}
        onClick={() => run(viewHomeworkFile(id, 'library'))}
      >
        Відкрити
      </Button>
      <Button
        variant="outline"
        aria-label={`Завантажити: ${title}`}
        onClick={() => run(openHomeworkFile(id, file_name, 'library'))}
      >
        Завантажити
      </Button>
    </div>
  )
}
