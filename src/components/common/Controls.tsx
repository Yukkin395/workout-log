import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { isDate } from '../../utils/dates'
import { parseNumber } from '../../utils/validation'
import ui from './ui.module.css'

export function Button({ variant = 'default', icon = false, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'outline' | 'plain' | 'danger'
  icon?: boolean
}) {
  return <button type="button" {...props} className={[ui.button, ui[variant], icon && ui.icon, className].filter(Boolean).join(' ')} />
}

export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return <dialog ref={ref} className={ui.dialog} aria-labelledby={id} onCancel={event => { event.preventDefault(); close() }}>
    <div className={ui.dialogHead}><h2 id={id}>{title}</h2><Button icon variant="plain" aria-label="閉じる" onClick={close}><X size={20} /></Button></div>
    <div className={ui.dialogBody}>{children}</div>
  </dialog>
}

export function DateField({ value, onChange, max, label = '日付' }: {
  value: string; onChange: (date: string) => void; max?: string; label?: string
}) {
  const [invalid, setInvalid] = useState(false)
  const id = useId()
  useEffect(() => setInvalid(false), [value])
  return <label className={ui.field}>{label}
    <input className={ui.input} type="date" min="0001-01-01" max={max ?? '9999-12-31'} value={value}
      aria-invalid={invalid} aria-describedby={invalid ? id : undefined} onChange={event => {
        const next = event.target.value
        const valid = isDate(next) && (!max || next <= max)
        setInvalid(!valid)
        if (valid) onChange(next)
      }} />
    {invalid && <span id={id} className={ui.error}>日付を確認してください</span>}
  </label>
}

export function NumberField({ label, value, places, validate, message, onSave, fixed, onValidity }: {
  label: string; value: number; places: number; validate: (value: number) => boolean;
  message: string; onSave: (value: number) => Promise<boolean | undefined>; fixed?: boolean; onValidity?: (valid: boolean) => void
}) {
  const format = (number: number) => fixed ? number.toFixed(places) : String(number)
  const [draft, setDraft] = useState<string | null>(null)
  const lastSaved = useRef<number | undefined>(value)
  const ref = useRef<HTMLInputElement>(null)
  const id = useId()
  const parsed = draft === null ? value : parseNumber(draft, places)
  const invalid = !validate(parsed)
  useEffect(() => {
    if (document.activeElement !== ref.current && parsed === value) {
      lastSaved.current = value
      if (draft !== null) setDraft(null)
    }
  }, [value, draft, parsed])

  function save(raw: string) {
    const next = parseNumber(raw, places)
    const valid = validate(next)
    onValidity?.(valid)
    if (valid && next !== lastSaved.current) {
      lastSaved.current = next
      void onSave(next).then(saved => {
        if (!saved && lastSaved.current === next) lastSaved.current = undefined
      })
    }
  }
  return <label className={ui.field}><span id={id + '-label'}>{label}</span>
    <input ref={ref} type="text" inputMode={places ? 'decimal' : 'numeric'} autoComplete="off"
      className={ui.input} value={draft ?? format(value)} aria-invalid={invalid}
      aria-labelledby={id + '-label'} aria-describedby={invalid ? id : undefined}
      onFocus={() => { if (draft === null) lastSaved.current = value }}
      onChange={event => { setDraft(event.target.value); save(event.target.value) }}
      onBlur={() => {
        if (draft === null) return
        save(draft)
        if (!invalid) setDraft(parsed === value ? null : format(parsed))
      }} />
    {invalid && <span id={id} className={ui.error}>{message}</span>}
  </label>
}
