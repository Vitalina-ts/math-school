import type { ReactNode } from 'react'

export type Column<T> = {
  id: string
  label: string
  cell: (row: T) => ReactNode
}

type TableProps<T> = {
  /** Назва таблиці для програм зчитування з екрана. */
  label: string
  /** Перший стовпець — назва рядка, на телефоні це заголовок картки. */
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
}

/** Таблиця, а на телефоні — картки з тими самими даними. */
export function Table<T>({ label, columns, rows, rowKey }: TableProps<T>) {
  const [title, ...rest] = columns
  return (
    <>
      <div className="hidden overflow-hidden rounded-14 border-2 border-line bg-white lg:block">
        <table aria-label={label} className="w-full text-left text-label">
          <thead className="bg-tab">
            <tr>
              {columns.map((column) => (
                <th key={column.id} scope="col" className="p-4 font-bold">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-t-2 border-line">
                <th scope="row" className="px-4 py-2.5 font-bold wrap-anywhere">
                  {title.cell(row)}
                </th>
                {rest.map((column) => (
                  <td key={column.id} className="px-4 py-2.5 wrap-anywhere">
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul aria-label={label} className="space-y-3 lg:hidden">
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            className="rounded-14 border-2 border-line bg-white p-4 text-label"
          >
            <div className="font-bold wrap-anywhere">{title.cell(row)}</div>
            <dl className="mt-2 space-y-2">
              {rest.map((column) => (
                <div key={column.id} className="flex justify-between gap-4">
                  <dt className="shrink-0 text-dim">{column.label}</dt>
                  <dd className="min-w-0 text-right wrap-anywhere">
                    {column.cell(row)}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  )
}
