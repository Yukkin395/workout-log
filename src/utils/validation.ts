export function decimal(value: number, places: number, minimum = 0) {
  return Number.isFinite(value) && value >= minimum && Number(value.toFixed(places)) === value
}
export const workoutWeight = (value: number) => decimal(value, 2)
export const bodyWeight = (value: number) => decimal(value, 1, 0.1)
export const count = (value: number) => Number.isSafeInteger(value) && value >= 1
export const normalizeName = (value: string) => value.trim()
export const searchKey = (value: string) => value.normalize('NFKC').trim().toLocaleLowerCase('ja-JP')

export function parseNumber(raw: string, places: number) {
  const value = raw.normalize('NFKC').trim().replace(',', '.')
  const pattern = places === 0 ? /^\d+$/ : new RegExp('^(?:\\d+(?:\\.\\d{1,' + places + '})?|\\.\\d{1,' + places + '})$')
  return pattern.test(value) ? Number(value) : NaN
}
