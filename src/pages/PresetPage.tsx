import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from 'lucide-react'
import { archivePreset, deleteMenu, listMenus, listPresets, movePreset, saveMenu, savePreset } from '../services/presetService'
import { useActions } from '../hooks/useActions'
import type { ExercisePreset, MenuPreset } from '../types'
import { Button, Dialog } from '../components/common/Controls'
import { PresetForm } from '../components/presets/PresetForm'
import ui from '../components/common/ui.module.css'
import styles from '../components/presets/presets.module.css'

function MenuForm({ menu, presets, save }: {
  menu?: MenuPreset; presets: ExercisePreset[]; save: (name: string, keys: string[]) => void
}) {
  const [name, setName] = useState(menu?.name ?? '')
  const [keys, setKeys] = useState(menu?.exercisePresetIds ?? [])
  const [submitted, setSubmitted] = useState(false)
  const remaining = presets.filter(preset => !keys.includes(preset.id))
  const validName = name.trim().length > 0

  function reorder(index: number, direction: number) {
    setKeys(current => {
      const copy = [...current]
      const [id] = copy.splice(index, 1)
      copy.splice(index + direction, 0, id)
      return copy
    })
  }

  return <form className={ui.stack} noValidate onSubmit={event => {
    event.preventDefault()
    setSubmitted(true)
    if (validName && keys.length) save(name, keys)
  }}>
    <label className={ui.field}>メニュー名<input className={ui.input} value={name} onChange={event => setName(event.target.value)}
      aria-invalid={submitted && !validName} />
      {submitted && !validName && <span className={ui.error}>メニュー名を入力してください</span>}
    </label>

    <ul>{keys.map((id, index) => {
      const title = presets.find(preset => preset.id === id)?.name ?? 'アーカイブ済みの種目'
      return <li key={id} className={styles.item + ' ' + styles.pickerRow}>
        <span className={styles.itemText}>{title}</span>
        <div className={styles.itemActions}>
          <Button icon variant="plain" aria-label={title + 'を上へ'} disabled={index === 0} onClick={() => reorder(index, -1)}><ArrowUp size={17} /></Button>
          <Button icon variant="plain" aria-label={title + 'を下へ'} disabled={index === keys.length - 1} onClick={() => reorder(index, 1)}><ArrowDown size={17} /></Button>
          <Button icon variant="plain" aria-label={title + 'を外す'} onClick={() => setKeys(current => current.filter(key => key !== id))}><X size={17} /></Button>
        </div>
      </li>
    })}</ul>
    <label className={ui.field}>種目を追加
      <select className={ui.input} value="" aria-invalid={submitted && !keys.length}
        onChange={event => {
          if (event.target.value) setKeys(current => [...current, event.target.value])
        }}>
        <option value="">{remaining.length ? '種目を選択' : '追加できる種目なし'}</option>
        {remaining.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
      </select>
      {submitted && !keys.length && <span className={ui.error}>種目を1つ以上選択してください</span>}
    </label>
    <Button type="submit" variant="primary">保存</Button>
  </form>
}

type Editor = { type: 'exercise'; preset?: ExercisePreset } | { type: 'menu'; menu?: MenuPreset }

export function PresetPage() {
  const presets = useLiveQuery(listPresets, [], [])
  const menus = useLiveQuery(listMenus, [], [])
  const [editor, setEditor] = useState<Editor>()
  const [saving, setSaving] = useState(false)
  const { run, error } = useActions()

  async function save(action: () => Promise<unknown>) {
    if (saving) return
    setSaving(true)
    await run(async () => { await action(); setEditor(undefined) })
    setSaving(false)
  }

  return <div className={ui.page}>
    <h1>プリセット管理</h1>
    <section className={ui.stack}>
      <div className={ui.spread}><h2>種目</h2><Button onClick={() => setEditor({ type: 'exercise' })}><Plus size={17} />種目を登録</Button></div>
      <ul className={ui.panel + ' ' + ui.list}>
        {presets.length === 0 && <li className={styles.item}><p className={ui.muted}>登録済みの種目がありません。</p></li>}
        {presets.map((preset, index) => <li key={preset.id} className={styles.item}>
          <div className={styles.itemText}>
            <p className={styles.itemTitle}>{preset.name}</p>
            <p className={ui.muted}>{preset.defaultWeight} kg × {preset.defaultReps}回 × {preset.isBilateral ? '左右各' : ''}{preset.defaultSets}セット</p>
          </div>
          <div className={styles.itemActions}>
            <Button icon variant="plain" aria-label={preset.name + 'を上へ'} disabled={index === 0} onClick={() => void run(() => movePreset(preset.id, -1))}><ArrowUp size={17} /></Button>
            <Button icon variant="plain" aria-label={preset.name + 'を下へ'} disabled={index === presets.length - 1} onClick={() => void run(() => movePreset(preset.id, 1))}><ArrowDown size={17} /></Button>
            <Button icon variant="plain" aria-label={preset.name + 'を編集'} onClick={() => setEditor({ type: 'exercise', preset })}><Pencil size={17} /></Button>
            <Button icon variant="plain" aria-label={preset.name + 'を削除'} onClick={() => {
              if (confirm('種目プリセット「' + preset.name + '」を削除しますか？')) void run(() => archivePreset(preset.id))
            }}><Trash2 size={17} /></Button>
          </div>
        </li>)}
      </ul>
    </section>

    <section className={ui.stack}>
      <div className={ui.spread}><h2>メニュー</h2><Button onClick={() => setEditor({ type: 'menu' })}><Plus size={17} />メニューを作成</Button></div>
      <ul className={ui.panel + ' ' + ui.list}>
        {menus.length === 0 && <li className={styles.item}><p className={ui.muted}>登録済みのメニューがありません。</p></li>}
        {menus.map(menu => <li key={menu.id} className={styles.item}>
          <div className={styles.itemText}><p className={styles.itemTitle}>{menu.name}</p>
            <p className={ui.muted}>{menu.exercisePresetIds.map(id => presets.find(preset => preset.id === id)?.name).filter(Boolean).join('、') || '種目なし'}</p>
          </div>
          <div className={styles.itemActions}>
            <Button icon variant="plain" aria-label={menu.name + 'を編集'} onClick={() => setEditor({ type: 'menu', menu })}><Pencil size={17} /></Button>
            <Button icon variant="plain" aria-label={menu.name + 'を削除'} onClick={() => {
              if (confirm('メニュー「' + menu.name + '」を削除しますか？')) void run(() => deleteMenu(menu.id))
            }}><Trash2 size={17} /></Button>
          </div>
        </li>)}
      </ul>
    </section>

    {error && !editor && <p className={ui.alert} role="alert">{error}</p>}
    {editor && <Dialog title={editor.type === 'exercise' ? (editor.preset ? '種目を編集' : '種目を登録') : (editor.menu ? 'メニューを編集' : 'メニューを作成')}
      close={() => setEditor(undefined)}>
      {editor.type === 'exercise'
        ? <PresetForm initial={editor.preset} save={input => void save(() => savePreset(input, editor.preset?.id))} />
        : <MenuForm menu={editor.menu} presets={presets} save={(name, keys) => void save(() => saveMenu(name, keys, editor.menu?.id))} />}
      {error && <p className={ui.alert} role="alert">{error}</p>}
    </Dialog>}
  </div>
}
