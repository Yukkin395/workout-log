import { db, stamp } from '../db/database'
import type { MenuPreset, PresetInput } from '../types'
import { count, normalizeName, workoutWeight } from '../utils/validation'

export const listPresets = async () => (await db.presets.orderBy('sortOrder').toArray()).filter(preset => !preset.isArchived)
export const listMenus = async () => (await db.menus.toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))

export async function savePreset(input: PresetInput, id?: string) {
  const name = normalizeName(input.name)
  if (!name || !workoutWeight(input.defaultWeight) || !count(input.defaultReps) || !count(input.defaultSets)) {
    throw new Error('種目名と初期値を確認してください。')
  }
  return db.transaction('rw', db.presets, async () => {
    if (id) {
      if (!await db.presets.update(id, { ...input, name, updatedAt: stamp().updatedAt })) {
        throw new Error('種目が見つかりません。')
      }
      return id
    }
    const last = await db.presets.orderBy('sortOrder').last()
    const key = crypto.randomUUID()
    await db.presets.add({ ...input, name, id: key, isArchived: false, sortOrder: (last?.sortOrder ?? -1) + 1, ...stamp() })
    return key
  })
}

export function archivePreset(id: string) {
  return db.transaction('rw', db.presets, db.menus, async () => {
    const updatedAt = stamp().updatedAt
    await db.presets.update(id, { isArchived: true, updatedAt })
    await db.menus.toCollection().modify(menu => {
      if (!menu.exercisePresetIds.includes(id)) return
      menu.exercisePresetIds = menu.exercisePresetIds.filter(key => key !== id)
      menu.updatedAt = updatedAt
    })
  })
}

export function movePreset(id: string, direction: -1 | 1) {
  return db.transaction('rw', db.presets, async () => {
    const presets = await listPresets()
    const index = presets.findIndex(preset => preset.id === id)
    const other = presets[index + direction]
    if (index === -1 || !other) return
    const [preset] = presets.splice(index, 1)
    presets.splice(index + direction, 0, preset)
    const updatedAt = stamp().updatedAt
    await db.presets.bulkPut(presets.map((item, sortOrder) => ({ ...item, sortOrder, updatedAt })))
  })
}

export function saveMenu(name: string, exercisePresetIds: string[], id?: string) {
  return db.transaction('rw', db.menus, db.presets, async () => {
    if (!normalizeName(name) || exercisePresetIds.length === 0) throw new Error('メニュー名と種目を入力してください。')
    const presetIds = [...new Set(exercisePresetIds)]
    const presets = await db.presets.bulkGet(presetIds)
    if (presets.some(preset => !preset || preset.isArchived)) throw new Error('登録済みの種目を選択してください。')
    const existing = id ? await db.menus.get(id) : undefined
    if (id && !existing) throw new Error('メニューが見つかりません。')
    const menu: MenuPreset = {
      ...stamp(), ...existing, id: id ?? crypto.randomUUID(), name: normalizeName(name),
      exercisePresetIds: presetIds, updatedAt: stamp().updatedAt,
    }
    await db.menus.put(menu)
  })
}

export const deleteMenu = (id: string) => db.menus.delete(id)
