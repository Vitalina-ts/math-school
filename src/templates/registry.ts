import { balloons } from './balloons'
import { maze } from './maze'
import { mole } from './mole'
import { race } from './race'
import type { Template } from './template'
import { train } from './train'

/** Усі ігри, які бачить відвідувач. Нова гра — ще один рядок. */
export const templates: Template[] = [balloons, train, maze, race, mole]

export const findTemplate = (id: string) =>
  templates.find((template) => template.id === id)
