import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Dumbbell, Layers, Plus } from 'lucide-react'
import { listMenus, listPresets } from '../services/presetService'
import { addMenuToWorkout, addWorkoutExercises, getWorkout, registerWorkoutExercise, workoutTotals } from '../services/workoutService'
import { formatDate, today } from '../utils/dates'
import { searchKey } from '../utils/validation'
import { useActions } from '../hooks/useActions'
import { Button, DateField, Dialog } from '../components/common/Controls'
import { PresetForm } from '../components/presets/PresetForm'
import { WorkoutExerciseEditor } from '../components/workout/WorkoutExerciseEditor'
import ui from '../components/common/ui.module.css'
import styles from '../components/workout/workout.module.css'

export function WorkoutPage({ date, onDate, fromHistory, manage }: {
  date: string; onDate: (value: string) => void; fromHistory: boolean; manage: () => void
}) {
  const [picker, setPicker] = useState<'exercise' | 'menu' | 'new' | null>(null)
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const { run, error } = useActions()
  const workout = useLiveQuery(() => getWorkout(date, true), [date])
  const presets = useLiveQuery(listPresets, [], [])
  const menus = useLiveQuery(listMenus, [], [])
  const exercises = workout?.date === date ? workout.exercises : []
  const totals = workoutTotals(exercises)
  const existing = new Set(exercises.map(exercise => exercise.exercisePresetId))
  const matching = presets.filter(preset => searchKey(preset.name).includes(searchKey(query)))
  const exact = presets.some(preset => searchKey(preset.name) === searchKey(query))

  async function add(action: () => Promise<void>) {
    setAdding(true)
    await run(async () => { await action(); setPicker(null) })
    setAdding(false)
  }

  return <div className={ui.page}>
    <header>
      <div className={styles.heading}><h1>{fromHistory ? '筋トレを編集' : '筋トレ'}</h1></div>
      <p className={ui.muted}>{formatDate(date)}</p>
    </header>

    <div className={ui.panel + ' ' + styles.datePanel}>
      <DateField value={date} onChange={onDate} label="トレーニング日" />
      <Button variant="plain" onClick={() => onDate(today())}>今日</Button>
    </div>

    <div className={ui.panel + ' ' + styles.stats} aria-label="実施済みの集計">
      <div className={styles.stat}><span>実施済み種目</span><strong>{totals.exercises}<small>種目</small></strong></div>
      <div className={styles.stat}><span>合計セット</span><strong>{totals.sets}<small>セット</small></strong></div>
    </div>

    <section className={styles.section}>
      <h2>トレーニング種目</h2>
      <div className={styles.actions}>
        <Button variant="primary" onClick={() => { setQuery(''); setPicker('exercise') }}><Plus size={19} />種目を追加</Button>
        <Button variant="outline" onClick={() => setPicker('menu')}><Layers size={17} />メニューを選ぶ</Button>
      </div>
      {exercises.length === 0 && <div className={ui.panel + ' ' + ui.empty}>
        <span className={ui.emptyIcon}><Dumbbell size={23} /></span>
        <p className={ui.muted}>この日の種目はまだありません。</p>
      </div>}
      <div className={ui.stack}>{exercises.map(exercise =>
        <WorkoutExerciseEditor key={exercise.id} exercise={exercise} future={date > today()} />,
      )}</div>
    </section>

    {error && !picker && <p className={ui.alert} role="alert">{error}</p>}
    {picker && <Dialog title={{ exercise: '種目を追加', menu: 'メニューを選ぶ', new: '新しい種目' }[picker]} close={() => setPicker(null)}>
      {picker === 'exercise' && <>
        <input className={ui.input} type="search" aria-label="種目を検索" placeholder="種目名で検索" value={query}
          onChange={event => setQuery(event.target.value)} />
        {matching.length > 0 && <ul className={ui.list}>{matching.map(preset => <li key={preset.id}>
          <button className={ui.listButton} disabled={adding || existing.has(preset.id)}
            onClick={() => void add(() => addWorkoutExercises(date, [preset.id]))}>
            <span>{preset.name}{existing.has(preset.id) && <small className={ui.muted}>　追加済み</small>}</span><Plus size={18} />
          </button>
        </li>)}</ul>}
        {matching.length === 0 && <p className={ui.muted}>該当する種目がありません。</p>}
        {!exact && <Button onClick={() => setPicker('new')}><Plus size={18} />新しい種目を登録</Button>}
      </>}
      {picker === 'new' && <PresetForm name={query.trim()} action="登録して追加" save={input => {
        if (!adding) void add(() => registerWorkoutExercise(date, input))
      }} />}
      {picker === 'menu' && <>
        {menus.length === 0 && <p className={ui.muted}>登録済みのメニューがありません。</p>}
        <ul className={ui.list}>{menus.map(menu => <li key={menu.id}>
          <button className={ui.listButton} disabled={adding || !menu.exercisePresetIds.length}
            onClick={() => void add(() => addMenuToWorkout(date, menu.id))}>
            <span>{menu.name}<br /><small className={ui.muted}>{menu.exercisePresetIds.length}種目</small></span><Plus size={18} />
          </button>
        </li>)}</ul>
        <Button variant="plain" onClick={manage}>プリセット管理</Button>
      </>}
      {error && <p className={ui.alert} role="alert">{error}</p>}
    </Dialog>}
  </div>
}
