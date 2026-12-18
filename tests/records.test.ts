import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { db, WorkoutDatabase } from '../src/db/database'
import { initializeDatabase } from '../src/db/seed'
import { exportBackup, parseBackup, restoreBackup } from '../src/services/backupService'
import { chartData, listWeights, saveWeight, updateSettings } from '../src/services/bodyWeightService'
import { archivePreset, deleteMenu, listMenus, listPresets, movePreset, saveMenu, savePreset } from '../src/services/presetService'
import {
  addMenuToWorkout, addWorkoutExercises, appendRow, changeRow, deleteExercise, deleteRow, deleteWorkout,
  getExerciseHistory, getWorkout, getWorkoutMonth, registerWorkoutExercise, setCompleted, workoutTotals,
} from '../src/services/workoutService'
import { dateToTime, isDate, shiftMonths, today } from '../src/utils/dates'
import { parseNumber, workoutWeight } from '../src/utils/validation'

const firstDay = '2024-02-28'
const secondDay = '2024-02-29'
const defaults = { name: '種目A', defaultWeight: 0, defaultReps: 10, defaultSets: 2, isBilateral: false }
const onlyExercise = async (date = firstDay) => (await getWorkout(date, true))!.exercises[0]

beforeEach(async () => {
  await db.delete()
  await db.open()
  await initializeDatabase()
})

describe('筋トレ', () => {
  it('種目の初回登録と記録への追加を一緒に保存する', async () => {
    await expect(registerWorkoutExercise('2024-02-30', defaults)).rejects.toThrow()
    expect(await db.presets.count()).toBe(0)
    await registerWorkoutExercise(firstDay, defaults)
    expect(await db.presets.count()).toBe(1)
    expect((await onlyExercise()).exerciseName).toBe(defaults.name)
  })

  it('数値と実施状態を保存し、行ごとの重量と左右を集計する', async () => {
    const id = await savePreset({ ...defaults, isBilateral: true, defaultSets: 1 })
    await addWorkoutExercises(firstDay, [id])
    const exercise = await onlyExercise()
    expect(exercise.rows.map(row => row.side)).toEqual(['left', 'right'])
    expect(await getWorkoutMonth('2024-02')).toEqual([])
    expect(workoutTotals([exercise])).toEqual({ exercises: 0, sets: 0 })
    await Promise.all([
      changeRow(exercise.rows[0].id, { weight: 19.25 }),
      changeRow(exercise.rows[0].id, { reps: 8 }),
      changeRow(exercise.rows[1].id, { sets: 2 }),
    ])
    await appendRow(exercise.id)
    await setCompleted(exercise.id, true)
    const updated = await onlyExercise()
    expect(workoutTotals([updated])).toEqual({ exercises: 1, sets: 4 })
    expect(updated.rows[0]).toMatchObject({ weight: 19.25, reps: 8, side: 'left', sets: 1 })
    await expect(changeRow(updated.rows[0].id, { weight: NaN })).rejects.toThrow()
    await expect(changeRow(updated.rows[1].id, { side: 'none' })).rejects.toThrow()
    expect(await getWorkoutMonth('2024-02')).toEqual([firstDay])
    db.close()
    const reopened = new WorkoutDatabase()
    expect((await reopened.sets.get(updated.rows[0].id))?.weight).toBe(19.25)
    reopened.close()
    await db.open()
    await deleteRow(updated.rows[2].id)
    expect(workoutTotals([await onlyExercise()]).sets).toBe(3)
    await deleteExercise(exercise.id)
    expect(await db.sets.count()).toBe(0)
    expect(await getWorkout(firstDay)).toBeUndefined()
  })

  it('直近の実施済み複数行を使い、未来日は実施済みにできない', async () => {
    const id = await savePreset(defaults)
    await addWorkoutExercises(firstDay, [id])
    const past = await onlyExercise()
    await changeRow(past.rows[0].id, { weight: 13.5, reps: 3, sets: 2 })
    await appendRow(past.id)
    const extra = (await onlyExercise()).rows[1]
    await changeRow(extra.id, { weight: 18, reps: 5, sets: 1 })
    await setCompleted(past.id, true)
    await addWorkoutExercises(secondDay, [id])
    const draft = await onlyExercise(secondDay)
    expect(draft.previous?.date).toBe(firstDay)
    expect(draft.rows.map(({ weight, reps, sets }) => [weight, reps, sets])).toEqual([[13.5, 3, 2], [18, 5, 1]])
    expect(draft.isCompleted).toBe(false)
    await changeRow(draft.rows[0].id, { weight: 99 })
    const future = '2999-01-01'
    await addWorkoutExercises(future, [id])
    const futureExercise = await onlyExercise(future)
    expect(futureExercise.rows[0].weight).toBe(13.5)
    await expect(setCompleted(futureExercise.id, true)).rejects.toThrow('未来')
    expect((await getExerciseHistory(id)).map(record => record.date)).toEqual([firstDay])
    await deleteWorkout((await getWorkout(firstDay))!.id)
    expect(await getExerciseHistory(id)).toEqual([])
    expect(await db.sets.count()).toBe(4)
  })
})

describe('プリセット', () => {
  it('並べ替えとメニューのCRUDを行い、同日追加の重複・上書きを防ぐ', async () => {
    const a = await savePreset(defaults)
    const b = await savePreset({ ...defaults, name: '種目B' })
    await movePreset(b, -1)
    expect((await listPresets()).map(preset => preset.id)).toEqual([b, a])
    await saveMenu('全体', [a, b, a])
    const [menu] = await listMenus()
    expect(menu.exercisePresetIds).toEqual([a, b])
    await saveMenu('新しい名前', [b, a], menu.id)
    await addWorkoutExercises(firstDay, [a])
    const exercise = await onlyExercise()
    await changeRow(exercise.rows[0].id, { weight: 2.25 })
    await Promise.all([addMenuToWorkout(firstDay, menu.id), addMenuToWorkout(firstDay, menu.id)])
    const workout = await getWorkout(firstDay)
    expect(workout?.exercises.map(item => item.exercisePresetId)).toEqual([a, b])
    expect(workout?.exercises[0].rows[0].weight).toBe(2.25)
    await savePreset({ ...defaults, name: '変更後', isBilateral: true }, a)
    await archivePreset(a)
    expect((await listMenus())[0].exercisePresetIds).toEqual([b])
    expect((await onlyExercise()).exerciseName).toBe(defaults.name)
    expect((await onlyExercise()).isBilateral).toBe(false)
    expect((await listPresets()).map(preset => preset.id)).toEqual([b])
    await deleteMenu(menu.id)
    expect(await listMenus()).toEqual([])
  })
})

describe('体重と日付', () => {
  it('日付ごとに更新し、空欄・不正な小数・未来日を拒否する', async () => {
    await saveWeight(firstDay, 50.2)
    const [original] = await listWeights()
    await Promise.all([saveWeight(firstDay, 50.3), saveWeight(firstDay, 50.4)])
    await expect(saveWeight(firstDay, 50.42)).rejects.toThrow()
    await expect(saveWeight(firstDay, 0)).rejects.toThrow()
    await expect(saveWeight('2999-01-01', 52)).rejects.toThrow()
    expect(await listWeights()).toMatchObject([{ id: original.id, weight: 50.4, date: firstDay }])
    for (const raw of ['', ' ', 'Infinity', '12.', '1.234', '-1']) {
      expect(workoutWeight(parseNumber(raw, 2))).toBe(false)
    }
    expect(parseNumber('１９．25', 2)).toBe(19.25)
    expect(today(new Date('2024-02-28T14:59:59Z'))).toBe(firstDay)
    expect(today(new Date('2024-02-28T15:00:00Z'))).toBe(secondDay)
    expect(isDate('2023-02-29')).toBe(false)
    expect(isDate(secondDay)).toBe(true)
    expect(shiftMonths('2024-03-31', -1)).toBe(secondDay)
  })

  it('実測点の間隔を保持し、期間と目標線に合わせて軸を計算する', async () => {
    const end = '2024-02-29'
    expect(chartData([], 'month', end, 55).points).toEqual([])
    await saveWeight('2024-02-28', 51.2)
    const single = chartData(await listWeights(), 'week', end, null)
    expect(single.points).toEqual([{ time: dateToTime(firstDay), weight: 51.2 }])
    await saveWeight('2024-01-30', 50)
    await saveWeight('2023-12-01', 49)
    await saveWeight('2023-07-01', 48)
    const records = await listWeights()
    expect(chartData(records, 'week', end, null).points).toHaveLength(1)
    expect(chartData(records, 'month', end, 55).points).toHaveLength(2)
    expect(chartData(records, 'quarter', end, 55).points).toHaveLength(3)
    expect(chartData(records, 'all', end, 55).points).toHaveLength(4)
    expect(chartData(records, 'month', end, 55).weightDomain[1]).toBeGreaterThan(55)
    expect(chartData(records, 'month', end, null).weightDomain[1]).toBeLessThan(55)
  })
})

describe('バックアップ', () => {
  it('全件を往復し、JSON・型・ID重複・参照違反があっても置き換えない', async () => {
    const id = await savePreset(defaults)
    await addWorkoutExercises(firstDay, [id])
    await saveMenu('メニュー', [id])
    await saveWeight(secondDay, 52.3)
    await updateSettings({ theme: 'dark', goalWeight: null })
    const backup = await exportBackup()
    expect(() => parseBackup(JSON.stringify(backup))).not.toThrow()
    expect(() => restoreBackup('{')).toThrow()
    for (const bad of [
      { ...backup, presets: [...backup.presets, ...backup.presets] },
      { ...backup, presets: [] },
      { ...backup, sets: [] },
      { ...backup, weights: [{ ...backup.weights[0], weight: '52.3' }] },
      { ...backup, settings: { ...backup.settings, schemaVersion: 9 } },
    ]) expect(() => restoreBackup(JSON.stringify(bad))).toThrow()
    expect(await listWeights()).toEqual(backup.weights)
    expect(await db.exercises.toArray()).toEqual(backup.exercises)
    await saveWeight(firstDay, 54)
    await restoreBackup(JSON.stringify(backup))
    await initializeDatabase()
    await restoreBackup(JSON.stringify(backup))
    expect({ ...await exportBackup(), exportedAt: backup.exportedAt }).toEqual(backup)
  })

  it('復元中に書き込みが失敗した場合も元のデータを保持する', async () => {
    await saveWeight(firstDay, 52.5)
    const backup = await exportBackup()
    await saveWeight(secondDay, 53.0)
    const before = await listWeights()
    const reject = () => { throw new Error('write failed') }
    db.weights.hook('creating', reject)
    try {
      await expect(restoreBackup(JSON.stringify(backup))).rejects.toThrow()
    } finally {
      db.weights.hook('creating').unsubscribe(reject)
    }
    expect(await listWeights()).toEqual(before)
  })

  const localFixture = new URL('../initial-data.local.json', import.meta.url)
  it.skipIf(!existsSync(localFixture))('ローカル初期データは11種目・24セットで、復元を繰り返しても増えない', async () => {
    const text = readFileSync(localFixture, 'utf-8')
    const backup = parseBackup(text)
    await restoreBackup(text)
    await initializeDatabase()
    await restoreBackup(text)
    const workout = await getWorkout(backup.workouts[0].date)
    expect(workoutTotals(workout!.exercises)).toEqual({ exercises: 11, sets: 24 })
    expect(await db.presets.count()).toBe(11)
    expect(await db.weights.count()).toBe(2)
  })
})
