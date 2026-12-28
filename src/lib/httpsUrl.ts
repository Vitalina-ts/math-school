/** Те саме правило, що й у базі, плюс перевірка, що адреса справжня. */
export const isHttpsUrl = (value: string) =>
  /^https:\/\/\S+$/.test(value) && URL.canParse(value)
