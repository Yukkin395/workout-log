import { db, stamp } from '../db/database'
import type { ExercisePreset, ExerciseWithSets, PresetInput, Workout, WorkoutDetail, WorkoutSet } from '../types'
import { isDate, today } from '../utils/dates'
import { count, workoutWeight } from '../utils/validation'
import { savePreset } from './presetService'

const byOrder = <T extends { sortOrder: number }>(a: T, b: T) => a.sortOrder - b.sortOrder
const tables = [db.workouts, db.exercises, db.sets]
const rowsFor = (id: string) => db.sets.where('workoutExerciseId').equals(id).toArray().then(rows => rows.sort(byOrder))

export function workoutTotals(exercises: ExerciseWithSets[]) {
  const completed = exercises.filter(exercise => exercise.isCompleted)
  return {
    exercises: completed.length,
    sets: completed.reduce((total, exercise) => total + exercise.rows.reduce((sum, row) => sum + row.sets, 0), 0),
  }
}

async function previousFor(presetId: string, date: string) {
  const records = (await db.exercises.where('exercisePresetId').equals(presetId).toArray())
    .filter(exercise => exercise.isCompleted)
  const workouts = await db.workouts.bulkGet(records.map(exercise => exercise.workoutId))
  let index = -1
  let latest = ''
  workouts.forEach((workout, i) => {
    if (workout && workout.date < date && workout.date > latest) {
      index = i
      latest = workout.date
    }
  })
  if (index >= 0) return { date: latest, id: records[index].id }
}

export function getWorkout(date: string, includePrevious = false): Promise<WorkoutDetail | undefined> {
  return db.transaction('r', tables, async () => {
    const workout = await db.workouts.get({ date })
    if (!workout) return
    const records = (await db.exercises.where('workoutId').equals(workout.id).toArray()).sort(byOrder)
    const exercises: ExerciseWithSets[] = []
    for (const exercise of records) {
      const prior = includePrevious ? await previousFor(exercise.exercisePresetId, date) : undefined
      const previous = prior ? { date: prior.date, rows: await rowsFor(prior.id) } : undefined
      const rows = await rowsFor(exercise.id)
      exercises.push({ ...exercise, rows, previous })
    }
    return { ...workout, exercises }
  })
}

export function getWorkoutMonth(month: string) {
  return db.transaction('r', db.workouts, db.exercises, async () => {
    const workouts = await db.workouts.where('date').startsWith(month + '-').toArray()
    const exercises = await db.exercises.where('workoutId').anyOf(workouts.map(workout => workout.id)).toArray()
    const completed = new Set(exercises.filter(exercise => exercise.isCompleted).map(exercise => exercise.workoutId))
    return workouts.filter(workout => completed.has(workout.id)).map(workout => workout.date)
  })
}

export function getExerciseHistory(presetId: string) {
  return db.transaction('r', tables, async () => {
    const exercises = (await db.exercises.where('exercisePresetId').equals(presetId).toArray())
      .filter(exercise => exercise.isCompleted)
    const records: { date: string; exercise: ExerciseWithSets }[] = []
    for (const exercise of exercises) {
      const workout = await db.workouts.get(exercise.workoutId)
      if (workout) records.push({ date: workout.date, exercise: { ...exercise, rows: await rowsFor(exercise.id) } })
    }
    return records.sort((a, b) => b.date.localeCompare(a.date))
  })
}

export async function listRecordedExercises() {
  const exercises = (await db.exercises.toArray()).filter(exercise => exercise.isCompleted)
  const workouts = await db.workouts.bulkGet(exercises.map(exercise => exercise.workoutId))
  const names = new Map<string, string>()
  exercises.map((exercise, i) => ({ exercise, date: workouts[i]?.date ?? '' }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach(({ exercise }) => names.set(exercise.exercisePresetId, exercise.exerciseName))
  return [...names].sort((a, b) => a[1].localeCompare(b[1], 'ja'))
}

function initialRows(preset: ExercisePreset, previous?: WorkoutSet[]): Pick<WorkoutSet, 'weight' | 'reps' | 'sets' | 'side'>[] {
  const defaults = { weight: preset.defaultWeight, reps: preset.defaultReps, sets: preset.defaultSets }
  if (previous?.length) {
    if (!preset.isBilateral) return previous.map(row => ({ ...row, side: 'none' }))
    if (previous.every(row => row.side !== 'none')) return previous
    return previous.flatMap(row => [{ ...row, side: 'left' as const }, { ...row, side: 'right' as const }])
  }
  return preset.isBilateral ? [{ ...defaults, side: 'left' }, { ...defaults, side: 'right' }] : [{ ...defaults, side: 'none' }]
}

async function addPresets(date: string, presetIds: string[]) {
  if (!isDate(date)) throw new Error('日付を確認してください。')
  let workout = await db.workouts.get({ date })
  const existing = workout ? await db.exercises.where('workoutId').equals(workout.id).toArray() : []
  const added = new Set(existing.map(exercise => exercise.exercisePresetId))
  let order = existing.reduce((max, exercise) => Math.max(max, exercise.sortOrder), -1) + 1
  const presets = await db.presets.bulkGet(presetIds)
  for (const preset of presets) {
    if (!preset || preset.isArchived || added.has(preset.id)) continue
    if (!workout) {
      workout = { id: crypto.randomUUID(), date, ...stamp() }
      await db.workouts.add(workout)
    }
    const prior = await previousFor(preset.id, date)
    const previous = prior ? await rowsFor(prior.id) : undefined
    const id = crypto.randomUUID()
    await db.exercises.add({
      id, workoutId: workout.id, exercisePresetId: preset.id, exerciseName: preset.name,
      isBilateral: preset.isBilateral, isCompleted: false, sortOrder: order++, ...stamp(),
    })
    await db.sets.bulkAdd(initialRows(preset, previous).map((row, sortOrder) => ({
      ...row, id: crypto.randomUUID(), workoutExerciseId: id, sortOrder,
    })))
    await touchWorkout(workout)
    added.add(preset.id)
  }
}

export const addWorkoutExercises = (date: string, presetIds: string[]) =>
  db.transaction('rw', [...tables, db.presets], () => addPresets(date, presetIds))

export function registerWorkoutExercise(date: string, input: PresetInput) {
  return db.transaction('rw', [...tables, db.presets], async () => {
    const id = await savePreset(input)
    await addPresets(date, [id])
  })
}

export function addMenuToWorkout(date: string, id: string) {
  return db.transaction('rw', [...tables, db.presets, db.menus], async () => {
    const menu = await db.menus.get(id)
    if (!menu) throw new Error('メニューが見つかりません。')
    await addPresets(date, menu.exercisePresetIds)
  })
}

const touchWorkout = (workout: Workout) => db.workouts.update(workout.id, { updatedAt: stamp().updatedAt })

async function exerciseAndWorkout(id: string) {
  const exercise = await db.exercises.get(id)
  if (!exercise) throw new Error('種目が見つかりません。')
  const workout = await db.workouts.get(exercise.workoutId)
  if (!workout) throw new Error('記録が見つかりません。')
  return { exercise, workout }
}

export function setCompleted(id: string, isCompleted: boolean) {
  return db.transaction('rw', tables, async () => {
    const { workout } = await exerciseAndWorkout(id)
    if (isCompleted && workout.date > today()) throw new Error('未来の日付は実施済みにできません。')
    await db.exercises.update(id, { isCompleted, updatedAt: stamp().updatedAt })
    await touchWorkout(workout)
  })
}

export function changeRow(id: string, change: Partial<Pick<WorkoutSet, 'weight' | 'reps' | 'sets' | 'side'>>) {
  return db.transaction('rw', tables, async () => {
    const row = await db.sets.get(id)
    if (!row) throw new Error('入力行が見つかりません。')
    const { exercise, workout } = await exerciseAndWorkout(row.workoutExerciseId)
    const next = { ...row, ...change }
    const validSide = exercise.isBilateral ? ['left', 'right'].includes(next.side) : next.side === 'none'
    if (!workoutWeight(next.weight) || !count(next.reps) || !count(next.sets) || !validSide) {
      throw new Error('入力値を確認してください。')
    }
    await db.sets.put(next)
    await db.exercises.update(exercise.id, { updatedAt: stamp().updatedAt })
    await touchWorkout(workout)
  })
}

export function appendRow(id: string) {
  return db.transaction('rw', tables, async () => {
    const { workout, exercise } = await exerciseAndWorkout(id)
    const last = (await rowsFor(id)).at(-1)
    if (!last) throw new Error('入力行が見つかりません。')
    await db.sets.add({ ...last, id: crypto.randomUUID(), sortOrder: last.sortOrder + 1, sets: 1 })
    await db.exercises.update(exercise.id, { updatedAt: stamp().updatedAt })
    await touchWorkout(workout)
  })
}

export function deleteRow(id: string) {
  return db.transaction('rw', tables, async () => {
    const row = await db.sets.get(id)
    if (!row) return
    if (await db.sets.where('workoutExerciseId').equals(row.workoutExerciseId).count() <= 1) {
      throw new Error('入力行は1行以上必要です。')
    }
    const { exercise, workout } = await exerciseAndWorkout(row.workoutExerciseId)
    await db.sets.delete(id)
    await db.exercises.update(exercise.id, { updatedAt: stamp().updatedAt })
    await touchWorkout(workout)
  })
}

export function deleteExercise(id: string) {
  return db.transaction('rw', tables, async () => {
    const { workout } = await exerciseAndWorkout(id)
    await db.sets.where('workoutExerciseId').equals(id).delete()
    await db.exercises.delete(id)
    if (await db.exercises.where('workoutId').equals(workout.id).count()) await touchWorkout(workout)
    else await db.workouts.delete(workout.id)
  })
}

export function deleteWorkout(id: string) {
  return db.transaction('rw', tables, async () => {
    const ids = await db.exercises.where('workoutId').equals(id).primaryKeys()
    await db.sets.where('workoutExerciseId').anyOf(ids).delete()
    await db.exercises.bulkDelete(ids)
    await db.workouts.delete(id)
  })
}
