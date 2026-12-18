import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, ChevronLeft, ChevronRight, List, Pencil, Plus, Trash2 } from 'lucide-react'
import { useActions } from '../hooks/useActions'
import { deleteWorkout, getExerciseHistory, getWorkout, getWorkoutMonth, listRecordedExercises, workoutTotals } from '../services/workoutService'
import { formatDate, monthDays, shiftMonths, today } from '../utils/dates'
import type { ExerciseWithSets } from '../types'
import { Button, Dialog } from '../components/common/Controls'
import { formatRow } from '../components/workout/WorkoutExerciseEditor'
import ui from '../components/common/ui.module.css'
import styles from '../components/history/history.module.css'

function Record({ exercise }: { exercise: ExerciseWithSets }) {
  return <div className={styles.record}>
    <h3>{exercise.exerciseName}</h3>
    <ul>{exercise.rows.map(row => <li key={row.id}>{formatRow(row)}</li>)}</ul>
  </div>
}

function ExerciseHistory({ id, open }: { id: string; open: (date: string) => void }) {
  const history = useLiveQuery(() => getExerciseHistory(id), [id], [])
  return <ul className={ui.list}>{history.map(({ date, exercise }) => <li key={exercise.id}>
    <button className={ui.listButton} onClick={() => open(date)}><span>{formatDate(date)}</span><ChevronRight size={18} /></button>
    <Record exercise={exercise} />
  </li>)}</ul>
}

export function HistoryPage({ date, onDate, edit }: {
  date: string; onDate: (date: string) => void; edit: (date: string) => void
}) {
  const [month, setMonth] = useState(date.slice(0, 7))
  const [open, setOpen] = useState(false)
  const [exerciseId, setExerciseId] = useState('')
  const { run, error } = useActions()
  const marked = useLiveQuery<string[], string[]>(() => getWorkoutMonth(month), [month], [])
  const workout = useLiveQuery(() => getWorkout(date), [date])
  const recorded = useLiveQuery(listRecordedExercises, [], [])
  const exercises = workout?.date === date ? workout.exercises.filter(exercise => exercise.isCompleted) : []
  const totals = workoutTotals(exercises)
  const { offset, count } = monthDays(month)
  const now = today()

  return <div className={ui.page}>
    <header className={ui.spread}><h1>履歴</h1><Button variant="outline" onClick={() => setOpen(true)}><List size={17} />種目別履歴</Button></header>
    <section className={ui.panel + ' ' + styles.calendar} aria-label="月間カレンダー">
      <div className={styles.calendarHeader}>
        <Button icon variant="plain" aria-label="前の月" disabled={month === '0001-01'}
          onClick={() => setMonth(shiftMonths(month + '-01', -1).slice(0, 7))}><ChevronLeft size={21} /></Button>
        <h2>{Number(month.slice(0, 4))}年{Number(month.slice(5))}月</h2>
        <Button icon variant="plain" aria-label="次の月" disabled={month === '9999-12'}
          onClick={() => setMonth(shiftMonths(month + '-01', 1).slice(0, 7))}><ChevronRight size={21} /></Button>
      </div>
      <div className={styles.grid}>
        {['日', '月', '火', '水', '木', '金', '土'].map(day => <span key={day} className={styles.weekday}>{day}</span>)}
        {Array.from({ length: offset }, (_, i) => <span key={'blank' + i} />)}
        {Array.from({ length: count }, (_, i) => {
          const day = month + '-' + String(i + 1).padStart(2, '0')
          const done = marked.includes(day)
          return <button type="button" key={day} className={styles.day} aria-pressed={date === day}
            aria-current={day === now ? 'date' : undefined} aria-label={formatDate(day) + (done ? '、実施記録あり' : '')}
            onClick={() => onDate(day)}>{i + 1}{done && <span className={styles.dot} />}</button>
        })}
      </div>
    </section>
    <section className={styles.details}>
      <div className={ui.spread}>
        <h2>{formatDate(date)}</h2>
        {date <= now && <Button variant="outline" onClick={() => edit(date)}>
          {exercises.length ? <Pencil size={16} /> : <Plus size={17} />}{exercises.length ? '編集' : '記録を追加'}
        </Button>}
      </div>
      {exercises.length ? <>
        <p className={ui.muted}>{totals.exercises}種目・{totals.sets}セット</p>
        <div className={ui.panel + ' ' + ui.list}>{exercises.map(exercise => <Record key={exercise.id} exercise={exercise} />)}</div>
        <div><Button variant="danger" onClick={() => {
          if (workout && confirm('この日の筋トレ記録をすべて削除しますか？')) void run(() => deleteWorkout(workout.id))
        }}><Trash2 size={17} />この日の記録を削除</Button></div>
      </> : <div className={ui.panel + ' ' + ui.empty}>
        <span className={ui.emptyIcon}><CalendarDays size={22} /></span><p className={ui.muted}>この日の実施記録はありません。</p>
      </div>}
      {error && <p className={ui.alert} role="alert">{error}</p>}
    </section>
    {open && <Dialog title="種目別履歴" close={() => setOpen(false)}>
      {recorded.length === 0 ? <p className={ui.muted}>実施済みの種目がありません。</p> : <>
        <label className={ui.field}>種目<select className={ui.input} value={exerciseId || recorded[0][0]}
          onChange={event => setExerciseId(event.target.value)}>
          {recorded.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
        </select></label>
        <ExerciseHistory id={exerciseId || recorded[0][0]} open={day => { setMonth(day.slice(0, 7)); onDate(day); setOpen(false) }} />
      </>}
    </Dialog>}
  </div>
}
