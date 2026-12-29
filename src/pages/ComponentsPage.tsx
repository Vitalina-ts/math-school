import { useState, type ReactNode } from 'react'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Checkbox, Select, TextArea, TextField } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { Table } from '../components/ui/Table'
import { Tabs } from '../components/ui/Tabs'
import { useToast } from '../components/ui/Toast'

const buttonVariants = [
  'primary',
  'accent',
  'outline',
  'danger',
  'dark',
  'soft',
] as const
const badgeTones = ['yel', 'mint', 'pink', 'peach', 'lav', 'line'] as const

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="font-heading text-h2">{title}</h2>
      {children}
    </section>
  )
}

export function ComponentsPage() {
  const [modalOpen, setModalOpen] = useState(false)
  const showToast = useToast()

  return (
    <div className="space-y-12">
      <h1 className="font-heading text-h2 sm:text-h1 wrap-anywhere">
        Компоненти
      </h1>

      <Section title="Кнопки">
        <div className="flex flex-wrap gap-4">
          {buttonVariants.map((variant) => (
            <Button key={variant} variant={variant}>
              Кнопка
            </Button>
          ))}
        </div>
        <p className="text-small text-dim">Вимкнено</p>
        <div className="flex flex-wrap gap-4">
          {buttonVariants.map((variant) => (
            <Button key={variant} variant={variant} disabled>
              Кнопка
            </Button>
          ))}
        </div>
        <p className="text-small text-dim">Завантаження</p>
        <div className="flex flex-wrap gap-4">
          {buttonVariants.map((variant) => (
            <Button key={variant} variant={variant} loading>
              Кнопка
            </Button>
          ))}
        </div>
      </Section>

      <Section title="Поля">
        <div className="grid gap-6 sm:grid-cols-2">
          <TextField label="Підпис" defaultValue="Значення" />
          <TextField
            label="Імʼя"
            hint="Як до вас звертатися"
            autoComplete="name"
          />
          <TextField
            label="Пошта"
            type="email"
            hint="Надішлемо сюди розклад"
            error="Введіть адресу у форматі name@example.com"
            defaultValue="name@"
          />
          <TextField label="Вимкнене поле" defaultValue="Значення" disabled />
          <TextArea label="Велике поле" defaultValue="Значення" />
          <TextArea label="Коментар" error="Напишіть хоча б одне речення" />
        </div>
      </Section>

      <Section title="Список і прапорець">
        <div className="grid gap-6 sm:grid-cols-2">
          <Select label="Клас" hint="Оберіть поточний клас">
            <option>9 клас</option>
            <option>10 клас</option>
            <option>11 клас</option>
          </Select>
          <Select label="Напрям" error="Оберіть напрям" defaultValue="">
            <option value="" disabled>
              Не вибрано
            </option>
            <option>Шкільна математика</option>
            <option>Підготовка до НМТ</option>
          </Select>
        </div>
        <Checkbox label="Нагадувати про заняття" defaultChecked />
        <Checkbox label="Погоджуюся з умовами" error="Потрібна ваша згода" />
        <Checkbox label="Вимкнений прапорець" disabled />
      </Section>

      <Section title="Мітки">
        <div className="flex flex-wrap gap-3">
          {badgeTones.map((tone) => (
            <Badge key={tone} tone={tone}>
              Мітка
            </Badge>
          ))}
        </div>
      </Section>

      <Section title="Картка">
        <Card>
          <h3 className="font-heading text-h3">Шкільна математика</h3>
          <p className="mt-2">
            Пояснюємо теми, які не вдалося зрозуміти на уроці.
          </p>
        </Card>
      </Section>

      <Section title="Таблиця">
        <Table
          label="Приклад таблиці"
          rows={[
            { id: '1', topic: 'Дроби', done: true },
            { id: '2', topic: 'Рівняння', done: false },
          ]}
          rowKey={(row) => row.id}
          columns={[
            { id: 'topic', label: 'Тема', cell: (row) => row.topic },
            {
              id: 'state',
              label: 'Стан',
              cell: (row) => (
                <Badge tone={row.done ? 'mint' : 'line'}>
                  {row.done ? 'Пройдено' : 'Попереду'}
                </Badge>
              ),
            },
          ]}
        />
      </Section>

      <Section title="Вкладки">
        <Tabs
          label="Приклад вкладок"
          tabs={[
            {
              id: 'schedule',
              label: 'Розклад',
              content: <p>Тут буде розклад.</p>,
            },
            {
              id: 'homework',
              label: 'Завдання',
              content: <p>Тут будуть завдання.</p>,
            },
            {
              id: 'grades',
              label: 'Оцінки',
              content: <p>Тут будуть оцінки.</p>,
            },
          ]}
        />
      </Section>

      <Section title="Вікно та повідомлення">
        <div className="flex flex-wrap gap-4">
          <Button onClick={() => setModalOpen(true)}>Відкрити вікно</Button>
          <Button variant="soft" onClick={() => showToast('Зміни збережено')}>
            Показати повідомлення
          </Button>
        </div>
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Скасувати заняття?"
          actions={
            <>
              <Button
                variant="danger"
                onClick={() => {
                  setModalOpen(false)
                  showToast('Заняття скасовано')
                }}
              >
                Скасувати заняття
              </Button>
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Залишити
              </Button>
            </>
          }
        >
          <p>Викладач отримає повідомлення про скасування.</p>
        </Modal>
      </Section>
    </div>
  )
}
