import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import type { AppMeta, AppSettings, Clothes, Outfit } from '@shared/types'
import { getErrorMessage } from '@/lib/format'

export type ToastTone = 'success' | 'error' | 'info'

export interface ToastItem {
  id: string
  message: string
  tone: ToastTone
}

interface AppContextValue {
  clothes: Clothes[]
  outfits: Outfit[]
  settings: AppSettings | null
  meta: AppMeta | null
  loading: boolean
  refreshing: boolean
  loadError: string | null
  refresh: (quiet?: boolean) => Promise<void>
  toasts: ToastItem[]
  notify: (message: string, tone?: ToastTone) => void
  dismissToast: (id: string) => void
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }): JSX.Element {
  const [clothes, setClothes] = useState<Clothes[]>([])
  const [outfits, setOutfits] = useState<Outfit[]>([])
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [meta, setMeta] = useState<AppMeta | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const toastTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
    const timer = toastTimers.current.get(id)
    if (timer) clearTimeout(timer)
    toastTimers.current.delete(id)
  }, [])

  const notify = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`
      setToasts((current) => [...current.slice(-3), { id, message, tone }])
      const timer = setTimeout(() => dismissToast(id), tone === 'error' ? 6000 : 4200)
      toastTimers.current.set(id, timer)
    },
    [dismissToast]
  )

  const refresh = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true)
    else setLoading(true)
    try {
      const [nextClothes, nextOutfits, nextSettings, nextMeta] = await Promise.all([
        window.wardrobe.clothes.list(),
        window.wardrobe.outfits.list(),
        window.wardrobe.settings.get(),
        window.wardrobe.app.getMeta()
      ])
      setClothes(nextClothes)
      setOutfits(nextOutfits)
      setSettings(nextSettings)
      setMeta(nextMeta)
      setLoadError(null)
    } catch (error) {
      const message = getErrorMessage(error)
      setLoadError(message)
      if (quiet) notify(message, 'error')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [notify])

  useEffect(() => {
    void refresh()
    const timers = toastTimers.current
    return () => {
      timers.forEach((timer) => clearTimeout(timer))
      timers.clear()
    }
  }, [refresh])

  const value = useMemo(
    () => ({
      clothes,
      outfits,
      settings,
      meta,
      loading,
      refreshing,
      loadError,
      refresh,
      toasts,
      notify,
      dismissToast
    }),
    [
      clothes,
      outfits,
      settings,
      meta,
      loading,
      refreshing,
      loadError,
      refresh,
      toasts,
      notify,
      dismissToast
    ]
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp 必须在 AppProvider 内使用')
  return context
}

