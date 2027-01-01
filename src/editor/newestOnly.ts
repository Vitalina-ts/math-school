/** Кілька вкладок — кілька чернеток. У списку досить однієї, найновішої. */
export const newestOnly = <T extends { id: string }>(drafts: T[]) =>
  drafts.filter((one, i) => drafts.findIndex(({ id }) => id === one.id) === i)
