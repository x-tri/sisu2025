/**
 * A SISU edition is a year plus a semester. The year tables (`cut_scores`,
 * `course_weights`) keep one row per year, so for the years that had two
 * selections they hold only the second; the first lives in the `*_edicoes` tables.
 */
export interface EditionRow {
  year: number
  semestre?: number | null
}

/** Rows stored without a semester belong to the main selection, the first of the year. */
export function semesterOf(row: EditionRow): number {
  return row.semestre ?? 1
}

/** Appends the edition rows the year table lacks, newest edition first. */
export function withMissingEditions<T extends EditionRow>(
  yearRows: T[],
  editionRows: T[],
  identity: (row: T) => string | number = () => '',
): T[] {
  const key = (row: T) => `${row.year}-${semesterOf(row)}-${identity(row)}`
  const known = new Set(yearRows.map(key))

  return [...yearRows, ...editionRows.filter(row => !known.has(key(row)))]
    .sort((left, right) => right.year - left.year || semesterOf(right) - semesterOf(left))
}
