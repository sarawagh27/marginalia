import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  open: boolean
  onClose: () => void
  labelledBy?: string
  ariaLabel?: string
  className?: string
  lightDismiss?: boolean
  children: ReactNode
}

/**
 * Native <dialog> wrapper following Modern Web Guidance:
 * - Uses showModal() for top-layer rendering, inert background, Esc dismissal, and focus return.
 * - Supports closedby="any" plus pointer fallback for Safari/older engines.
 */
export default function ModalDialog({
  open,
  onClose,
  labelledBy,
  ariaLabel,
  className = '',
  lightDismiss = true,
  children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) {
      el.showModal()
    } else if (!open && el.open) {
      el.close()
    }
  }, [open])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const handleClose = () => onClose()
    el.addEventListener('close', handleClose)

    // Light-dismiss fallback when closedby="any" isn't supported (e.g. Safari)
    let pressedOutside = false
    const outside = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e)
    }
    const onUp = (e: PointerEvent) => {
      if (lightDismiss && pressedOutside && outside(e)) {
        el.close()
      }
      pressedOutside = false
    }

    if (lightDismiss) {
      el.addEventListener('pointerdown', onDown)
      el.addEventListener('pointerup', onUp)
    }

    return () => {
      el.removeEventListener('close', handleClose)
      if (lightDismiss) {
        el.removeEventListener('pointerdown', onDown)
        el.removeEventListener('pointerup', onUp)
      }
    }
  }, [onClose, lightDismiss])

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      aria-label={!labelledBy ? ariaLabel : undefined}
      {...({ closedby: lightDismiss ? 'any' : 'closerequest' } as Record<string, string>)}
      className={`cr-dialog ${className}`}
    >
      {open ? children : null}
    </dialog>
  )
}
