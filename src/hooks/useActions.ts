import { useState } from 'react'

// Auto-save has no success feedback. Wait for writes before a requested app update.
const pending = new Set<Promise<unknown>>()

export async function flushActions() {
  while (pending.size) await Promise.allSettled([...pending])
}

export function useActions() {
  const [error, setError] = useState('')
  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setError('')
    try {
      const promise = action()
      pending.add(promise)
      try {
        return await promise
      } finally {
        pending.delete(promise)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存できませんでした。')
    }
  }
  return { error, run }
}
