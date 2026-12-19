import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, Info, LoaderCircle, X } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { cx } from '@/lib/format'
import { Modal } from './Modal'

export function ToastViewport(): JSX.Element {
  const { toasts, dismissToast } = useApp()
  return createPortal(
    <div className="toast-viewport" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' ? AlertTriangle : Info
        return (
          <div key={toast.id} className={cx('toast', `toast-${toast.tone}`)} role="status">
            <Icon size={19} strokeWidth={2} />
            <span>{toast.message}</span>
            <button
              className="icon-button toast-close"
              onClick={() => dismissToast(toast.id)}
              aria-label="关闭提示"
            >
              <X size={16} />
            </button>
          </div>
        )
      })}
    </div>,
    document.body
  )
}

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: ReactNode
  confirmText?: string
  cancelText?: string
  tone?: 'danger' | 'primary'
  loading?: boolean
  onConfirm: () => void | Promise<void>
  onClose: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmText = '确认',
  cancelText = '取消',
  tone = 'primary',
  loading = false,
  onConfirm,
  onClose
}: ConfirmDialogProps): JSX.Element {
  return (
    <Modal open={open} title={title} size="sm" onClose={onClose}>
      <div className="confirm-body">
        <div className={cx('confirm-icon', tone === 'danger' && 'is-danger')}>
          {tone === 'danger' ? <AlertTriangle size={24} /> : <Info size={24} />}
        </div>
        <div className="confirm-copy">{description}</div>
      </div>
      <div className="modal-actions">
        <button className="button button-ghost" onClick={onClose} disabled={loading}>
          {cancelText}
        </button>
        <button
          className={cx('button', tone === 'danger' ? 'button-danger' : 'button-primary')}
          onClick={() => void onConfirm()}
          disabled={loading}
        >
          {loading && <LoaderCircle size={17} className="spin" />}
          {confirmText}
        </button>
      </div>
    </Modal>
  )
}

export function InlineNotice({
  tone = 'info',
  children
}: {
  tone?: 'info' | 'success' | 'error' | 'warning'
  children: ReactNode
}): JSX.Element {
  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'error' || tone === 'warning'
        ? AlertTriangle
        : Info
  return (
    <div className={cx('inline-notice', `notice-${tone}`)}>
      <Icon size={18} />
      <div>{children}</div>
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false
}: {
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
  compact?: boolean
}): JSX.Element {
  return (
    <div className={cx('empty-state', compact && 'is-compact')}>
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action && <div className="empty-action">{action}</div>}
    </div>
  )
}

export function useEscape(open: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!open) return
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])
}

