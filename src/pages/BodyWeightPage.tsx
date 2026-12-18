import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Scale, Settings2, Trash2 } from 'lucide-react'
import { DateField, Button } from '../components/common/Controls'
import { WeightChart } from '../components/bodyWeight/WeightChart'
import { deleteWeight, listWeights, saveWeight, updateSettings } from '../services/bodyWeightService'
import { useActions } from '../hooks/useActions'
import type { AppSettings } from '../types'
import { formatDate, today } from '../utils/dates'
import { bodyWeight, parseNumber } from '../utils/validation'
import ui from '../components/common/ui.module.css'
import styles from '../components/bodyWeight/weight.module.css'

function BodyInput({ date, value, save }: { date: string; value?: number; save: (value: number) => Promise<boolean | undefined> }) {
  const [draft, setDraft] = useState<string | null>(null)
  const lastSubmitted = useRef<number | undefined>(undefined)
  const parsed = draft === null ? value : parseNumber(draft, 1)
  const invalid = draft !== null && (parsed === undefined || !bodyWeight(parsed))
  function commit() {
    if (!invalid && draft !== null && parsed !== undefined && parsed !== value && parsed !== lastSubmitted.current) {
      lastSubmitted.current = parsed
      void save(parsed).then(saved => {
        if (!saved && lastSubmitted.current === parsed) lastSubmitted.current = undefined
      })
    }
  }
  return <form noValidate onSubmit={event => { event.preventDefault(); commit() }}>
    <label className={ui.field}>体重（kg）
      <input className={ui.input} inputMode="decimal" type="text" autoComplete="off" enterKeyHint="done"
        aria-invalid={invalid} placeholder="0.0" value={draft ?? value?.toFixed(1) ?? ''}
        onChange={event => { lastSubmitted.current = undefined; setDraft(event.target.value) }}
        onBlur={commit} aria-description={formatDate(date) + 'の体重'} />
      {invalid && <span className={ui.error}>正の数・小数1桁まで</span>}
    </label>
  </form>
}

const signed = (value: number) => {
  const rounded = Number(value.toFixed(1))
  return (rounded > 0 ? '+' : '') + rounded.toFixed(1)
}

export function BodyWeightPage({ settings, openSettings }: { settings: AppSettings; openSettings: () => void }) {
  const [date, setDate] = useState(today)
  const [editorKey, setEditorKey] = useState(0)
  const editor = useRef<HTMLElement>(null)
  const records = useLiveQuery(listWeights, [], [])
  const active = records.find(record => record.date === date)
  const [latest, previous] = records
  const { run, error } = useActions()
  const now = today()

  return <div className={ui.page}>
    <header className={ui.spread}><h1>体重</h1><Button variant="outline" onClick={openSettings}><Settings2 size={16} />目標設定</Button></header>
    <div className={ui.panel + ' ' + styles.metrics}>
      <div className={styles.metric}><p>最新体重</p><strong>{latest ? latest.weight.toFixed(1) : '—'}<small>kg</small></strong></div>
      {latest && previous && <div className={styles.metric}><p>前回との差</p><strong>{signed(latest.weight - previous.weight)}<small>kg</small></strong></div>}
      {latest && settings.goalWeight !== null && <div className={styles.metric}><p>目標との差</p><strong>{signed(latest.weight - settings.goalWeight)}<small>kg</small></strong></div>}
    </div>

    <section ref={editor} className={ui.panel + ' ' + styles.form}>
      <div className={ui.spread}><h2>体重を記録</h2><Button variant="plain" onClick={() => setDate(now)}>今日</Button></div>
      <div className={styles.fields}>
        <DateField value={date} onChange={setDate} max={now} label="測定日" />
        <BodyInput key={date + ':' + editorKey} date={date} value={active?.weight} save={weight => run(async () => {
          await saveWeight(date, weight)
          return true
        })} />
      </div>
      <p className={ui.muted}>入力欄を離れると保存します。</p>
      {error && <p className={ui.alert} role="alert">{error}</p>}
    </section>

    <WeightChart records={records} settings={settings} now={now} update={change => void run(() => updateSettings(change))} />

    <section className={ui.stack}>
      <h2>測定履歴</h2>
      {records.length === 0 ? <div className={ui.panel + ' ' + ui.empty}>
        <span className={ui.emptyIcon}><Scale size={22} /></span><p className={ui.muted}>測定記録はまだありません。</p>
      </div> : <ul className={ui.panel + ' ' + ui.list}>
        {records.map(record => <li className={styles.observe} key={record.id}>
          <div><strong>{record.weight.toFixed(1)} kg</strong><small>{formatDate(record.date)}</small></div>
          <div className={ui.row}>
            <Button variant="plain" icon aria-label={formatDate(record.date) + 'の体重を編集'}
              onClick={() => {
                setDate(record.date)
                setEditorKey(key => key + 1)
                editor.current?.scrollIntoView({ block: 'nearest' })
              }}><Pencil size={17} /></Button>
            <Button variant="plain" icon aria-label={formatDate(record.date) + 'の体重を削除'} onClick={() => {
              if (confirm(formatDate(record.date) + 'の体重を削除しますか？')) {
                void run(async () => {
                  await deleteWeight(record.id)
                  if (date === record.date) setEditorKey(key => key + 1)
                })
              }
            }}><Trash2 size={17} /></Button>
          </div>
        </li>)}
      </ul>}
    </section>
  </div>
}
