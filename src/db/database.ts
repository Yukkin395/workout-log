import Dexie, { type Table } from 'dexie'
import type { AppSettings, BodyWeight, ExercisePreset, MenuPreset, Workout, WorkoutExercise, WorkoutSet } from '../types'
import { registerMigrations } from './migrations'

export class WorkoutDatabase extends Dexie {
  declare presets: Table<ExercisePreset, string>
  declare menus: Table<MenuPreset, string>
  declare workouts: Table<Workout, string>
  declare exercises: Table<WorkoutExercise, string>
  declare sets: Table<WorkoutSet, string>
  declare weights: Table<BodyWeight, string>
  declare settings: Table<AppSettings, string>

  constructor(name = 'workout-log') {
    super(name)
    registerMigrations(this)
  }
}
export const db = new WorkoutDatabase()
export const settingsKey = 'app'
export const stamp = () => {
  const now = new Date().toISOString()
  return { createdAt: now, updatedAt: now }
}
