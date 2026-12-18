import { z } from 'zod'
import { db, settingsKey } from '../db/database'
import { schemaVersion } from '../db/migrations'
import { defaultSettings } from '../db/seed'
import { isDate, today } from '../utils/dates'
import { bodyWeight, count, workoutWeight } from '../utils/validation'

const id = z.uuid()
const name = z.string().refine(value => value.trim().length > 0)
const date = z.string().refine(isDate)
const timestamp = z.iso.datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)))
const order = z.number().int().nonnegative()
const stamp = { createdAt: timestamp, updatedAt: timestamp }
const maxToday = (value: string) => value <= today()

const backupSchema = z.strictObject({
  formatVersion: z.literal(1),
  exportedAt: timestamp,
  presets: z.array(z.strictObject({
    id, name, defaultWeight: z.number().refine(workoutWeight), defaultReps: z.number().refine(count),
    defaultSets: z.number().refine(count), isBilateral: z.boolean(), sortOrder: order, isArchived: z.boolean(), ...stamp,
  })),
  workouts: z.array(z.strictObject({ id, date, ...stamp })),
  exercises: z.array(z.strictObject({
    id, workoutId: id, exercisePresetId: id, exerciseName: name, isCompleted: z.boolean(),
    isBilateral: z.boolean(), sortOrder: order, ...stamp,
  })),
  sets: z.array(z.strictObject({
    id, workoutExerciseId: id, weight: z.number().refine(workoutWeight), reps: z.number().refine(count),
    sets: z.number().refine(count), side: z.enum(['none', 'left', 'right']), sortOrder: order,
  })),
  menus: z.array(z.strictObject({ id, name, exercisePresetIds: z.array(id), ...stamp })),
  weights: z.array(z.strictObject({ id, date: date.refine(maxToday), weight: z.number().refine(bodyWeight), ...stamp })),
  settings: z.strictObject({
    goalWeight: z.number().refine(bodyWeight).nullable(), theme: z.enum(['system', 'light', 'dark']),
    weightChartPeriod: z.enum(['week', 'month', 'quarter', 'all']), showGoalLine: z.boolean(),
    schemaVersion: z.literal(schemaVersion), seedVersion: order,
  }),
})

export type Backup = z.infer<typeof backupSchema>
const distinct = (values: string[]) => new Set(values).size === values.length

export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('JSONファイルを読み込めません。')
  }
  const parsed = backupSchema.safeParse(raw)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join('.')
    throw new Error(field ? 'バックアップの項目が不正です（' + field + '）。' : 'バックアップの形式を確認してください。')
  }
  const data = parsed.data
  const tables = [data.presets, data.workouts, data.exercises, data.sets, data.menus, data.weights]
  if (!distinct(tables.flatMap(table => table.map(item => item.id))) ||
    !distinct(data.workouts.map(item => item.date)) ||
    !distinct(data.weights.map(item => item.date)) ||
    !distinct(data.exercises.map(item => item.workoutId + '/' + item.exercisePresetId))) {
    throw new Error('ID、日付、または種目が重複しています。')
  }
  const workouts = new Map(data.workouts.map(item => [item.id, item]))
  const presets = new Set(data.presets.map(item => item.id))
  const exercises = new Map(data.exercises.map(item => [item.id, item]))
  const hasRows = new Set(data.sets.map(row => row.workoutExerciseId))
  if (data.exercises.some(exercise => {
    const workout = workouts.get(exercise.workoutId)
    return !workout || !presets.has(exercise.exercisePresetId) || !hasRows.has(exercise.id) ||
      (exercise.isCompleted && !maxToday(workout.date))
  }) || data.sets.some(row => {
    const exercise = exercises.get(row.workoutExerciseId)
    return !exercise || exercise.isBilateral === (row.side === 'none')
  }) || data.menus.some(menu => !distinct(menu.exercisePresetIds) || menu.exercisePresetIds.some(key => !presets.has(key)))) {
    throw new Error('バックアップ内の記録の関連、左右区分、または実施日を確認してください。')
  }
  return data
}

export function exportBackup(): Promise<Backup> {
  return db.transaction('r', db.tables, async () => {
    const [presets, workouts, exercises, sets, menus, weights, settings] = await Promise.all([
      db.presets.toArray(), db.workouts.toArray(), db.exercises.toArray(), db.sets.toArray(),
      db.menus.toArray(), db.weights.toArray(), db.settings.get(settingsKey),
    ])
    return {
      formatVersion: 1, exportedAt: new Date().toISOString(),
      presets, workouts, exercises, sets, menus, weights, settings: { ...(settings ?? defaultSettings), schemaVersion },
    }
  })
}

export function restoreBackup(text: string) {
  const data = parseBackup(text)
  return db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map(table => table.clear()))
    await db.presets.bulkAdd(data.presets)
    await db.menus.bulkAdd(data.menus)
    await db.workouts.bulkAdd(data.workouts)
    await db.exercises.bulkAdd(data.exercises)
    await db.sets.bulkAdd(data.sets)
    await db.weights.bulkAdd(data.weights)
    await db.settings.add(data.settings, settingsKey)
  })
}

export function downloadBackup(backup: Backup) {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'workout-backup-' + today() + '.json'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
