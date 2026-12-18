import { lazy, Suspense, useEffect, useState, type CSSProperties } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, ChevronLeft, Dumbbell, Scale, Settings } from 'lucide-react'
import { registerSW } from 'virtual:pwa-register'
import { initializeDatabase, requestPersistence } from './db/seed'
import { readSettings } from './services/bodyWeightService'
import { useKeyboard } from './hooks/useKeyboard'
import { flushActions } from './hooks/useActions'
import { today } from './utils/dates'
import { Button } from './components/common/Controls'
import { WorkoutPage } from './pages/WorkoutPage'
import { HistoryPage } from './pages/HistoryPage'
import { PresetPage } from './pages/PresetPage'
import ui from './components/common/ui.module.css'
import styles from './styles/app.module.css'

const BodyWeightPage = lazy(() => import('./pages/BodyWeightPage').then(module => ({ default: module.BodyWeightPage })))
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(module => ({ default: module.SettingsPage })))

const tabs = [
  { id: 'workout', label: '筋トレ', icon: Dumbbell },
  { id: 'history', label: '履歴', icon: CalendarDays },
  { id: 'weight', label: '体重', icon: Scale },
] as const
type Tab = typeof tabs[number]['id']
type Overlay = 'settings' | 'presets' | 'edit'

export function App() {
  const [tab, setTab] = useState<Tab>('workout')
  const [overlays, setOverlays] = useState<Overlay[]>([])
  const [workoutDate, setWorkoutDate] = useState(today)
  const [historyDate, setHistoryDate] = useState(today)
  const [editDate, setEditDate] = useState(today)
  const [goalEditor, setGoalEditor] = useState(false)
  const [ready, setReady] = useState(false)
  const [startError, setStartError] = useState(false)
  const [update, setUpdate] = useState<(() => Promise<void>) | null>(null)
  const [updating, setUpdating] = useState(false)
  const [updateError, setUpdateError] = useState(false)
  const settings = useLiveQuery(async () => ready ? readSettings() : undefined, [ready])
  const theme = settings?.theme ?? 'system'
  const keyboard = useKeyboard()
  const screen = overlays.at(-1)

  useEffect(() => {
    void initializeDatabase().then(() => {
      setReady(true)
      void requestPersistence()
    }, () => setStartError(true))
    let registration: ServiceWorkerRegistration | undefined
    let reloadRequested = false
    const applyUpdate = registerSW({
      onRegisteredSW: (_url, worker) => { registration = worker },
      onNeedRefresh: () => setUpdate(() => async () => {
        if (registration && !registration.waiting) {
          window.location.reload()
          return
        }
        reloadRequested = true
        await applyUpdate(true)
      }),
      onNeedReload: () => { if (reloadRequested) window.location.reload() },
    })
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    const query = matchMedia('(prefers-color-scheme: dark)')
    const sync = () => document.querySelector('meta[name="theme-color"]')?.setAttribute(
      'content', theme === 'dark' || (theme === 'system' && query.matches) ? '#191d25' : '#ffffff',
    )
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [theme])

  useEffect(() => { window.scrollTo(0, 0) }, [tab, screen])

  function open(overlay: Overlay) {
    setOverlays(current => [...current, overlay])
  }

  return <div className={[styles.shell, keyboard > 0 && styles.keyboard].filter(Boolean).join(' ')}
    style={{ '--keyboard-inset': keyboard + 'px' } as CSSProperties}>
    <header className={styles.top}>
      <div className={styles.topInner}>
        {screen ? <Button variant="plain" onClick={() => setOverlays(current => current.slice(0, -1))}><ChevronLeft size={18} />戻る</Button>
          : <div className={styles.brand}><span className={styles.brandIcon}><Dumbbell size={18} /></span>筋トレ記録</div>}
        {screen !== 'settings' && <Button icon variant="plain" aria-label="設定" onClick={() => { setGoalEditor(false); open('settings') }}><Settings size={21} /></Button>}
      </div>
    </header>

    <main className={styles.content}>
      {startError && <p className={ui.alert} role="alert">端末のデータベースを開けませんでした。</p>}
      {update && <div className={ui.panel + ' ' + ui.spread + ' ' + styles.update}>
        <p className={ui.muted}>{updateError ? '更新に失敗しました。' : 'アプリの更新があります。'}</p>
        <Button disabled={updating || keyboard > 0} onClick={async () => {
          if (document.activeElement?.matches('input, select')) return
          setUpdating(true)
          setUpdateError(false)
          try {
            await flushActions()
            await update()
          } catch {
            setUpdateError(true)
          } finally {
            setUpdating(false)
          }
        }}>更新する</Button>
      </div>}
      {!settings && !startError && <p className={ui.muted} role="status">読み込み中…</p>}
      <Suspense fallback={<p className={ui.muted} role="status">読み込み中…</p>}>
        {settings && (screen === 'settings' ? <SettingsPage settings={settings} manage={() => open('presets')} openGoal={goalEditor} />
        : screen === 'presets' ? <PresetPage />
        : screen === 'edit' ? <WorkoutPage key="edit" date={editDate} onDate={setEditDate} fromHistory manage={() => open('presets')} />
        : tab === 'workout' ? <WorkoutPage key="workout" date={workoutDate} onDate={setWorkoutDate} fromHistory={false} manage={() => open('presets')} />
        : tab === 'history' ? <HistoryPage date={historyDate} onDate={setHistoryDate}
          edit={date => { setEditDate(date); open('edit') }} />
        : <BodyWeightPage settings={settings} openSettings={() => { setGoalEditor(true); open('settings') }} />)}
      </Suspense>
    </main>

    <nav className={styles.tabs} aria-label="メインメニュー">
      <div className={styles.tabsInner}>{tabs.map(({ id, label, icon: Icon }) =>
        <button type="button" className={styles.tab} key={id} aria-current={tab === id && !screen ? 'page' : undefined}
          onClick={() => { setTab(id); setOverlays([]) }}>
          <span className={styles.tabIcon}><Icon size={20} /></span>{label}
        </button>,
      )}</div>
    </nav>
  </div>
}
