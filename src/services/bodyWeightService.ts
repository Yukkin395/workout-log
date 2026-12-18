import { db, settingsKey, stamp } from '../db/database'
import type { AppSettings, BodyWeight, ChartPeriod } from '../types'
import { dateToTime, isDate, shiftMonths, timeToDate, today } from '../utils/dates'
import { bodyWeight } from '../utils/validation'

export const listWeights = () => db.weights.orderBy('date').reverse().toArray()

export async function saveWeight(date: string, weight: number) {
  if (!isDate(date) || date > today() || !bodyWeight(weight)) throw new Error('測定日と体重を確認してください。')
  return db.transaction('rw', db.weights, async () => {
    const previous = await db.weights.get({ date })
    await db.weights.put({
      id: previous?.id ?? crypto.randomUUID(), date, weight,
      createdAt: previous?.createdAt ?? stamp().createdAt, updatedAt: stamp().updatedAt,
    })
  })
}

export const deleteWeight = (id: string) => db.weights.delete(id)
export const readSettings = () => db.settings.get(settingsKey)
export async function updateSettings(change: Partial<Pick<AppSettings, 'goalWeight' | 'theme' | 'weightChartPeriod' | 'showGoalLine'>>) {
  if (change.goalWeight != null && !bodyWeight(change.goalWeight)) throw new Error('目標体重を確認してください。')
  await db.settings.update(settingsKey, change)
}

export function chartData(records: BodyWeight[], period: ChartPeriod, end: string, goal: number | null) {
  const day = 86_400_000
  const start = {
    week: () => timeToDate(dateToTime(end) - 6 * day),
    month: () => shiftMonths(end, -1),
    quarter: () => shiftMonths(end, -3),
    all: () => undefined,
  }[period]()
  const points = records.filter(record => (!start || record.date >= start) && record.date <= end)
    .map(record => ({ time: dateToTime(record.date), weight: record.weight }))
    .sort((a, b) => a.time - b.time)
  const values = points.map(point => point.weight)
  if (goal !== null) values.push(goal)
  let min = values[0] ?? 0
  let max = values[0] ?? 1
  for (const value of values) {
    min = Math.min(min, value)
    max = Math.max(max, value)
  }
  const padding = Math.max((max - min) * 0.15, 0.5)
  const right = dateToTime(end)
  const left = start ? dateToTime(start) : points[0]?.time ?? right - 6 * day
  const timeDomain: [number, number] = left === right ? [left - day, right + day] : [left, right]
  const weightDomain: [number, number] = [Math.max(0, min - padding), max + padding]
  return { points, timeDomain, weightDomain }
}
