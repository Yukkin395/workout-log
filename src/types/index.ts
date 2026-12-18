export interface Stamped {
  createdAt: string
  updatedAt: string
}
export interface ExercisePreset extends Stamped {
  id: string
  name: string
  defaultWeight: number
  defaultReps: number
  defaultSets: number
  isBilateral: boolean
  sortOrder: number
  isArchived: boolean
}
export interface Workout extends Stamped {
  id: string
  date: string
}
export interface WorkoutExercise extends Stamped {
  id: string
  workoutId: string
  exercisePresetId: string
  exerciseName: string
  isBilateral: boolean
  isCompleted: boolean
  sortOrder: number
}
export type Side = 'none' | 'left' | 'right'
export interface WorkoutSet {
  id: string
  workoutExerciseId: string
  weight: number
  reps: number
  sets: number
  side: Side
  sortOrder: number
}
export interface MenuPreset extends Stamped {
  id: string
  name: string
  exercisePresetIds: string[]
}
export interface BodyWeight extends Stamped {
  id: string
  date: string
  weight: number
}
export type Theme = 'system' | 'light' | 'dark'
export type ChartPeriod = 'week' | 'month' | 'quarter' | 'all'
export interface AppSettings {
  goalWeight: number | null
  theme: Theme
  weightChartPeriod: ChartPeriod
  showGoalLine: boolean
  schemaVersion: number
  seedVersion: number
}
export type ExerciseWithSets = WorkoutExercise & {
  rows: WorkoutSet[]
  previous?: { date: string; rows: WorkoutSet[] }
}
export type WorkoutDetail = Workout & { exercises: ExerciseWithSets[] }
export type PresetInput = Pick<ExercisePreset, 'name' | 'defaultWeight' | 'defaultReps' | 'defaultSets' | 'isBilateral'>
