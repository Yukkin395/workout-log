import type Dexie from 'dexie'

export const schemaVersion = 1

export function registerMigrations(db: Dexie) {
  db.version(1).stores({
    presets: 'id, sortOrder',
    menus: 'id',
    workouts: 'id, &date',
    exercises: 'id, workoutId, exercisePresetId, &[workoutId+exercisePresetId]',
    sets: 'id, workoutExerciseId',
    weights: 'id, &date',
    settings: '',
  })
}
