import type { AppSettings } from '../types'
import { db, settingsKey } from './database'
import { schemaVersion } from './migrations'

export const defaultSettings: AppSettings = {
  goalWeight: 55,
  theme: 'system',
  weightChartPeriod: 'month',
  showGoalLine: true,
  schemaVersion,
  seedVersion: 0,
}

export function initializeDatabase() {
  return db.transaction('rw', db.settings, async () => {
    if (!(await db.settings.get(settingsKey))) await db.settings.add(defaultSettings, settingsKey)
  })
}

export async function requestPersistence() {
  try {
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
