import { useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import type { ExerciseWithSets, Side, WorkoutSet } from '../../types'
import { appendRow, changeRow, deleteExercise, deleteRow, setCompleted } from '../../services/workoutService'
import { count, workoutWeight } from '../../utils/validation'
import { formatShortDate } from '../../utils/dates'
import { useActions } from '../../hooks/useActions'
import { Button, NumberField } from '../common/Controls'
import ui from '../common/ui.module.css'
import styles from './workout.module.css'

export const sideLabel = { none: '', left: '左 ', right: '右 ' }
export const formatRow = (row: WorkoutSet) => sideLabel[row.side] + row.weight + ' kg × ' + row.reps + '回 × ' + row.sets + 'セット'

export function WorkoutExerciseEditor({ exercise, future }: { exercise: ExerciseWithSets; future: boolean }) {
  const { run, error } = useActions()
  const [invalid, setInvalid] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  function validity(key: string, valid: boolean) {
    setInvalid(current => valid ? current.filter(item => item !== key) : current.includes(key) ? current : [...current, key])
  }
  return <article className={ui.panel + ' ' + styles.exercise}>
    <div className={styles.exerciseHeader}>
      <h3>{exercise.exerciseName}</h3>
      <Button icon variant="plain" aria-label={exercise.exerciseName + 'を削除'} onClick={() => {
        if (confirm('「' + exercise.exerciseName + '」をこの日の記録から削除しますか？')) void run(() => deleteExercise(exercise.id))
      }}><Trash2 size={17} /></Button>
    </div>
    <p className={styles.previous}>
      {exercise.previous
        ? <>前回（{formatShortDate(exercise.previous.date)}） {exercise.previous.rows.map(formatRow).join(' ／ ')}</>
        : '前回の記録なし'}
    </p>
    <div className={styles.rows}>{exercise.rows.map((row, index) =>
      <div className={[styles.setRow, exercise.isBilateral && styles.withSide, exercise.rows.length === 1 && styles.single].filter(Boolean).join(' ')}
        key={row.id} role="group" aria-label={exercise.exerciseName + ' ' + (index + 1) + '行目'}>
        {exercise.isBilateral && <label className={ui.field}>左右
          <select className={ui.input} value={row.side} onChange={event => {
            const side = event.target.value as Side
            void run(() => changeRow(row.id, { side }))
          }}><option value="left">左</option><option value="right">右</option></select>
        </label>}
        {([
          { label: '重量 kg', key: 'weight', places: 2, validate: workoutWeight, message: '0以上・小数2桁まで' },
          { label: '回数', key: 'reps', places: 0, validate: count, message: '1以上の整数' },
          { label: 'セット', key: 'sets', places: 0, validate: count, message: '1以上の整数' },
        ] as const).map(({ key, ...field }) => <NumberField key={key} {...field} value={row[key]}
          onValidity={valid => validity(row.id + key, valid)}
          onSave={value => run(async () => {
            await changeRow(row.id, { [key]: value })
            return true
          })} />)}
        {exercise.rows.length > 1 && <Button icon variant="plain" aria-label={(index + 1) + '行目を削除'}
          onClick={() => {
            if (confirm((index + 1) + '行目を削除しますか？')) {
              void run(async () => {
                await deleteRow(row.id)
                setInvalid(current => current.filter(key => !key.startsWith(row.id)))
              })
            }
          }}><X size={16} /></Button>}
      </div>,
    )}</div>
    <div className={styles.footer}>
      <Button variant="plain" onClick={() => void run(() => appendRow(exercise.id))}><Plus size={16} />行を追加</Button>
      <label className={ui.toggle}><input type="checkbox" checked={exercise.isCompleted}
        disabled={busy || (!exercise.isCompleted && (future || invalid.length > 0))}
        onChange={async event => {
          const checked = event.target.checked
          setBusy(true)
          await run(() => setCompleted(exercise.id, checked))
          setBusy(false)
        }} />実施済み</label>
    </div>
    {future && <p className={ui.muted}>未来の日付は実施済みにできません。</p>}
    {error && <p role="alert" className={ui.alert}>{error}</p>}
  </article>
}
