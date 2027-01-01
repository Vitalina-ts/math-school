const rules = new Intl.PluralRules('uk')

/** 1 помилку, 2 помилки, 5 помилок. */
export function plural(count: number, [one, few, many]: string[]) {
  const rule = rules.select(count)
  return rule === 'one' ? one : rule === 'few' ? few : many
}
