import { useState } from 'react'
import { ChevronRight, Download, Layers, Upload } from 'lucide-react'
import { Button, Dialog } from '../components/common/Controls'
import { requestPersistence } from '../db/seed'
import { useActions } from '../hooks/useActions'
import { downloadBackup, exportBackup, parseBackup, restoreBackup } from '../services/backupService'
import { updateSettings } from '../services/bodyWeightService'
import type { AppSettings, Theme } from '../types'
import { bodyWeight, parseNumber } from '../utils/validation'
import ui from '../components/common/ui.module.css'

function GoalForm({ initial, error, save }: {
  initial: number | null; error: string; save: (goal: number | null) => void
}) {
  const [draft, setDraft] = useState(initial?.toFixed(1) ?? '')
  const [submitted, setSubmitted] = useState(false)
  const value = parseNumber(draft, 1)
  const invalid = submitted && !bodyWeight(value)

  return <form className={ui.stack} noValidate onSubmit={event => {
    event.preventDefault()
    setSubmitted(true)
    if (bodyWeight(value)) save(value)
  }}>
    <label className={ui.field}>目標体重（kg）
      <input className={ui.input} value={draft} inputMode="decimal" type="text" aria-invalid={invalid} placeholder="未設定"
        onChange={event => setDraft(event.target.value)} />
      {invalid && <span className={ui.error}>正の数・小数1桁まで</span>}
    </label>
    <div className={ui.row}>
      <Button type="submit" variant="primary">保存</Button>
      {initial !== null && <Button onClick={() => save(null)}>目標を解除</Button>}
    </div>
    {error && <p className={ui.alert} role="alert">{error}</p>}
  </form>
}

export function SettingsPage({ settings, manage, openGoal }: { settings: AppSettings; manage: () => void; openGoal: boolean }) {
  const { run, error } = useActions()
  const [goalError, setGoalError] = useState('')
  const [pending, setPending] = useState<{ name: string; text: string }>()
  const [busy, setBusy] = useState(false)
  const [restored, setRestored] = useState(false)
  const [goalEditor, setGoalEditor] = useState(openGoal)
  const download = () => run(async () => downloadBackup(await exportBackup()))

  return <div className={ui.page}>
    <h1>設定</h1>
    <section className={ui.stack}>
      <h2>アプリ設定</h2>
      <div className={ui.panel + ' ' + ui.list}>
        <div style={{ padding: 12 }}><label className={ui.field}>外観
          <select className={ui.input} value={settings.theme} onChange={event => {
            const theme = event.target.value as Theme
            void run(() => updateSettings({ theme }))
          }}><option value="system">システム設定に従う</option><option value="light">ライト</option><option value="dark">ダーク</option></select>
        </label></div>
        <button type="button" className={ui.listButton} onClick={() => { setGoalError(''); setGoalEditor(true) }}>
          <span>目標体重<br /><small className={ui.muted}>{settings.goalWeight !== null ? settings.goalWeight.toFixed(1) + ' kg' : '未設定'}</small></span><ChevronRight size={18} />
        </button>
        <button type="button" className={ui.listButton} onClick={manage}><span><Layers size={17} style={{ verticalAlign: 'middle', marginRight: 8 }} />プリセット管理</span><ChevronRight size={18} /></button>
      </div>
    </section>

    <section className={ui.stack}>
      <h2>バックアップ・復元</h2>
      <p className={ui.muted}>端末のストレージに記録を保存します。定期的にJSONを書き出し、ファイルアプリなどに保管してください。</p>
      <div className={ui.row}>
        <Button variant="outline" onClick={() => void download()}><Download size={17} />書き出す</Button>
        <Button variant="outline" disabled={busy} onClick={() => document.getElementById('backup-input')?.click()}><Upload size={17} />JSONから復元</Button>
        <input id="backup-input" type="file" accept=".json,application/json" hidden onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          setRestored(false)
          setBusy(true)
          void run(async () => {
            const text = await file.text()
            parseBackup(text)
            setPending({ name: file.name, text })
          }).finally(() => setBusy(false))
        }} />
      </div>
      {restored && <p className={ui.muted} role="status">バックアップを復元しました。</p>}
      {error && !pending && <p className={ui.alert} role="alert">{error}</p>}
    </section>

    {goalEditor && <Dialog title="目標体重" close={() => setGoalEditor(false)}>
      <GoalForm initial={settings.goalWeight} error={goalError} save={goal => {
        setGoalError('')
        void updateSettings({ goalWeight: goal }).then(() => setGoalEditor(false), () => setGoalError('目標体重を保存できませんでした。'))
      }} />
    </Dialog>}
    {pending && <Dialog title="バックアップを復元" close={() => { if (!busy) setPending(undefined) }}>
      <p className={ui.muted} style={{ overflowWrap: 'anywhere' }}>{pending.name}</p>
      <p>現在の記録、プリセット、設定をすべて置き換えます。復元前に現在のデータをバックアップできます。</p>
      <div className={ui.row}>
        <Button variant="outline" disabled={busy} onClick={() => void download()}><Download size={17} />現在のデータを書き出す</Button>
        <Button variant="danger" disabled={busy} onClick={() => {
          setBusy(true)
          void run(async () => {
            await restoreBackup(pending.text)
            setPending(undefined)
            setRestored(true)
            void requestPersistence()
          }).finally(() => setBusy(false))
        }}>置き換えて復元</Button>
      </div>
      {error && <p className={ui.alert} role="alert">{error}</p>}
    </Dialog>}
  </div>
}
