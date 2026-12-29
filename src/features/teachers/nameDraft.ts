export type NameDraft = { firstName: string; lastName: string }

export function checkName(draft: NameDraft): {
  name?: { first_name: string; last_name: string }
  errors: Partial<NameDraft>
} {
  const first_name = draft.firstName.trim()
  const last_name = draft.lastName.trim()
  const errors: Partial<NameDraft> = {}
  if (!first_name) errors.firstName = 'Введіть імʼя'
  else if (first_name.length > 100) errors.firstName = 'Текст задовгий'
  if (!last_name) errors.lastName = 'Введіть прізвище'
  else if (last_name.length > 100) errors.lastName = 'Текст задовгий'
  return errors.firstName || errors.lastName
    ? { errors }
    : { errors, name: { first_name, last_name } }
}
