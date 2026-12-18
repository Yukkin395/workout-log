import { useEffect, useState } from 'react'

export function useKeyboard() {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    function resize() {
      const field = document.activeElement
      const editing = field instanceof HTMLInputElement && ['text', 'search', 'number'].includes(field.type)
      const hidden = window.innerHeight - (viewport?.height ?? window.innerHeight)
      const keyboard = editing && hidden > 120 ? hidden : 0
      setInset(keyboard)
      if (keyboard && field instanceof HTMLInputElement) requestAnimationFrame(() => {
        if (document.activeElement === field && field.getBoundingClientRect().bottom > viewport!.height + viewport!.offsetTop - 12) {
          field.scrollIntoView({ block: 'center' })
        }
      })
    }
    viewport.addEventListener('resize', resize)
    document.addEventListener('focusout', resize)
    return () => {
      viewport.removeEventListener('resize', resize)
      document.removeEventListener('focusout', resize)
    }
  }, [])
  return inset
}
