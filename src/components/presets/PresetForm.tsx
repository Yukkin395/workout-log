import { useState } from 'react'
import type { PresetInput } from '../../types'
import { count, parseNumber, workoutWeight } from '../../utils/validation'
import { Button } from '../common/Controls'
import ui from '../common/ui.module.css'

export function PresetForm({ initial, name = '', save, action = '保存' }: {
  initial?: PresetInput; name?: string; save: (input: PresetInput) => void; action?: string
}) {
  const [values, setValues] = useState({
    name: initial?.name ?? name,
    defaultWeight: String(initial?.defaultWeight ?? 0),
    defaultReps: String(initial?.defaultReps ?? 10),
    defaultSets: String(initial?.defaultSets ?? 1),
  })
  const [isBilateral, setBilateral] = useState(initial?.isBilateral ?? false)
  const [submitted, setSubmitted] = useState(false)
  const defaultWeight = parseNumber(values.defaultWeight, 2)
  const defaultReps = parseNumber(values.defaultReps, 0)
  const defaultSets = parseNumber(values.defaultSets, 0)
  const fields = [
    { key: 'name', label: '種目名', error: values.name.trim() ? '' : '種目名を入力してください' },
    { key: 'defaultWeight', label: '初期重量（kg）', mode: 'decimal', error: workoutWeight(defaultWeight) ? '' : '0以上・小数2桁まで' },
    { key: 'defaultReps', label: '初期回数', mode: 'numeric', error: count(defaultReps) ? '' : '1以上の整数' },
    { key: 'defaultSets', label: isBilateral ? '初期セット数（片側）' : '初期セット数', mode: 'numeric', error: count(defaultSets) ? '' : '1以上の整数' },
  ] as const

  return <form className={ui.stack} noValidate onSubmit={event => {
    event.preventDefault()
    setSubmitted(true)
    if (fields.every(field => !field.error)) save({ name: values.name, defaultWeight, defaultReps, defaultSets, isBilateral })
  }}>
    {fields.map(field => {
      const error = submitted && field.error
      return <label className={ui.field} key={field.key}>{field.label}
        <input className={ui.input} value={values[field.key]} aria-invalid={Boolean(error)}
          inputMode={'mode' in field ? field.mode : 'text'}
          onChange={event => setValues(current => ({ ...current, [field.key]: event.target.value }))} />
        {error && <span className={ui.error}>{error}</span>}
      </label>
    })}
    <label className={ui.toggle}><input type="checkbox" checked={isBilateral} onChange={event => setBilateral(event.target.checked)} />左右別に記録</label>
    <Button type="submit" variant="primary">{action}</Button>
  </form>
}
