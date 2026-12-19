import { useEffect, useState } from 'react'
import { AlertTriangle, RefreshCw, Settings2 } from 'lucide-react'
import type { BackupPreview, Clothes, Outfit, PageId } from '@shared/types'
import { AiStylistModal } from '@/components/AiStylistModal'
import { ClothFormModal } from '@/components/ClothFormModal'
import { ToastViewport } from '@/components/Feedback'
import { ImportPreviewModal } from '@/components/ImportPreviewModal'
import { Sidebar } from '@/components/Layout'
import { OutfitFormModal } from '@/components/OutfitFormModal'
import { SettingsModal } from '@/components/SettingsModal'
import { AppProvider, useApp } from '@/context/AppContext'
import { getErrorMessage } from '@/lib/format'
import { DeclutterPage } from '@/pages/DeclutterPage'
import { LaundryPage } from '@/pages/LaundryPage'
import { OutfitsPage } from '@/pages/OutfitsPage'
import { WardrobePage } from '@/pages/WardrobePage'

const VALID_PAGES: PageId[] = ['wardrobe', 'outfits', 'laundry', 'declutter']

function getInitialPage(): PageId {
  const stored = window.localStorage.getItem('wardrobe:active-page')
  return VALID_PAGES.includes(stored as PageId) ? (stored as PageId) : 'wardrobe'
}

function Workspace(): JSX.Element {
  const { loading, refreshing, loadError, refresh, settings, meta, notify, clothes } = useApp()
  const [activePage, setActivePage] = useState<PageId>(getInitialPage)
  const [clothModal, setClothModal] = useState<{ open: boolean; cloth: Clothes | null }>({
    open: false,
    cloth: null
  })
  const [outfitModal, setOutfitModal] = useState<{
    open: boolean
    outfit: Outfit | null
    defaults?: { occasion?: string; weather?: string }
  }>({ open: false, outfit: null })
  const [aiOpen, setAiOpen] = useState(false)
  const [aiInitial, setAiInitial] = useState<{ occasion?: string; weather?: string }>()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [preview, setPreview] = useState<BackupPreview | null>(null)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    window.localStorage.setItem('wardrobe:active-page', activePage)
  }, [activePage])

  const handleExport = async (): Promise<void> => {
    setExporting(true)
    try {
      const result = await window.wardrobe.backup.exportJson()
      if (!result.canceled) {
        notify(
          `备份已导出：${result.counts?.clothes ?? 0} 件衣物，${result.counts?.outfits ?? 0} 套搭配`
        )
      }
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setExporting(false)
    }
  }

  const handleImport = async (): Promise<void> => {
    setImporting(true)
    try {
      const nextPreview = await window.wardrobe.backup.previewImport()
      if (nextPreview) setPreview(nextPreview)
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setImporting(false)
    }
  }

  if (loading) {
    return (
      <div className="launch-screen">
        <div className="launch-seal">衣</div>
        <span>正在打开你的私人衣橱…</span>
        <div className="launch-line">
          <span />
        </div>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="fatal-screen">
        <div className="fatal-icon">
          <AlertTriangle size={30} />
        </div>
        <span className="eyebrow">LOCAL DATABASE ERROR</span>
        <h1>本地衣橱暂时无法打开</h1>
        <p>{loadError}</p>
        <button className="button button-primary" onClick={() => void refresh()}>
          <RefreshCw size={18} />
          重新加载
        </button>
      </div>
    )
  }

  return (
    <div className="app-shell">
      {refreshing && (
        <div className="refresh-progress" aria-hidden="true">
          <span />
        </div>
      )}
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        onExport={() => void handleExport()}
        onImport={() => void handleImport()}
        onSettings={() => setSettingsOpen(true)}
        exporting={exporting}
        importing={importing}
      />
      <main className="main-scroll">
        {activePage === 'wardrobe' && (
          <WardrobePage
            onAdd={() => setClothModal({ open: true, cloth: null })}
            onEdit={(cloth) => setClothModal({ open: true, cloth })}
          />
        )}
        {activePage === 'outfits' && (
          <OutfitsPage
            onNewOutfit={(defaults) =>
              setOutfitModal({ open: true, outfit: null, defaults })
            }
            onEditOutfit={(outfit) =>
              setOutfitModal({ open: true, outfit, defaults: undefined })
            }
            onOpenAi={(defaults) => {
              setAiInitial(defaults)
              setAiOpen(true)
            }}
          />
        )}
        {activePage === 'laundry' && (
          <LaundryPage onGoWardrobe={() => setActivePage('wardrobe')} />
        )}
        {activePage === 'declutter' && (
          <DeclutterPage
            onEdit={(cloth) => setClothModal({ open: true, cloth })}
            onOpenSettings={() => setSettingsOpen(true)}
            onAdd={() => {
              setActivePage('wardrobe')
              setClothModal({ open: true, cloth: null })
            }}
          />
        )}
      </main>
      <button
        className="mobile-settings-fab"
        onClick={() => setSettingsOpen(true)}
        aria-label="打开设置与云备份"
      >
        <Settings2 size={19} />
      </button>

      <ClothFormModal
        open={clothModal.open}
        cloth={clothModal.cloth}
        onClose={() => setClothModal({ open: false, cloth: null })}
      />
      <OutfitFormModal
        open={outfitModal.open}
        outfit={outfitModal.outfit}
        defaults={outfitModal.defaults}
        onClose={() => setOutfitModal({ open: false, outfit: null })}
      />
      <AiStylistModal
        open={aiOpen}
        initial={aiInitial}
        onClose={() => setAiOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenPreview={(nextPreview) => setPreview(nextPreview)}
      />
      <ImportPreviewModal
        preview={preview}
        onClose={() => setPreview(null)}
        onImported={() => setActivePage('wardrobe')}
      />
      <ToastViewport />
      {settings?.ai.hasApiKey && meta && clothes.length === 0 && (
        <span className="sr-only">AI 已就绪</span>
      )}
    </div>
  )
}

export default function App(): JSX.Element {
  return (
    <AppProvider>
      <Workspace />
    </AppProvider>
  )
}

