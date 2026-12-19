import type { ReactNode } from 'react'
import {
  Download,
  Droplets,
  Leaf,
  LoaderCircle,
  Settings2,
  Shirt,
  Sparkles,
  Upload
} from 'lucide-react'
import { getWardrobeStats } from '@shared/domain'
import type { PageId } from '@shared/types'
import { useApp } from '@/context/AppContext'
import { cx, formatTodayLong } from '@/lib/format'

const NAV_ITEMS: Array<{
  id: PageId
  label: string
  hint: string
  icon: typeof Shirt
}> = [
  { id: 'wardrobe', label: '我的衣柜', hint: '整理与记录', icon: Shirt },
  { id: 'outfits', label: '穿搭搭配', hint: 'AI 造型提案', icon: Sparkles },
  { id: 'laundry', label: '洗衣待办', hint: '洗护流转', icon: Droplets },
  { id: 'declutter', label: '断舍离', hint: '衣橱复盘', icon: Leaf }
]

interface SidebarProps {
  activePage: PageId
  onNavigate: (page: PageId) => void
  onExport: () => void
  onImport: () => void
  onSettings: () => void
  exporting?: boolean
  importing?: boolean
}

export function Sidebar({
  activePage,
  onNavigate,
  onExport,
  onImport,
  onSettings,
  exporting,
  importing
}: SidebarProps): JSX.Element {
  const { clothes, settings } = useApp()
  const stats = getWardrobeStats(clothes)
  const laundryCount = stats.toWashCount + stats.washingCount
  const cleanPercent =
    stats.totalCount > 0 ? Math.round((stats.cleanCount / stats.totalCount) * 100) : 0

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-seal" aria-hidden="true">
          衣
        </div>
        <div>
          <strong>衣间</strong>
          <span>AI WARDROBE</span>
        </div>
      </div>

      <div className="sidebar-date">{formatTodayLong()}</div>

      <nav className="side-nav" aria-label="主导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activePage === item.id
          return (
            <button
              key={item.id}
              className={cx('nav-item', active && 'is-active')}
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
            >
              <span className="nav-icon">
                <Icon size={20} strokeWidth={active ? 2.1 : 1.7} />
              </span>
              <span className="nav-copy">
                <strong>{item.label}</strong>
                <small>{item.hint}</small>
              </span>
              {item.id === 'laundry' && laundryCount > 0 && (
                <span className="nav-badge">{laundryCount}</span>
              )}
            </button>
          )
        })}
      </nav>

      <div className="sidebar-spacer" />

      <section className="closet-pulse" aria-label="衣橱状态">
        <div className="pulse-top">
          <span>衣橱可穿率</span>
          <strong>{cleanPercent}%</strong>
        </div>
        <div className="pulse-track">
          <span style={{ width: `${cleanPercent}%` }} />
        </div>
        <p>
          {stats.totalCount === 0
            ? '添加第一件衣物，开始建立你的数字衣橱'
            : `${stats.cleanCount} 件已就绪，${laundryCount} 件在洗护流程中`}
        </p>
      </section>

      <div className="sidebar-tools">
        <button className="tool-link" onClick={onExport} disabled={exporting}>
          {exporting ? <LoaderCircle size={16} className="spin" /> : <Download size={16} />}
          导出备份
        </button>
        <button className="tool-link" onClick={onImport} disabled={importing}>
          {importing ? <LoaderCircle size={16} className="spin" /> : <Upload size={16} />}
          导入备份
        </button>
        <button className="tool-link tool-settings" onClick={onSettings}>
          <Settings2 size={16} />
          设置与云备份
          <span className={cx('ai-dot', settings?.ai.hasApiKey && 'is-online')} />
        </button>
      </div>
    </aside>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions
}: {
  eyebrow: string
  title: string
  description: string
  actions?: ReactNode
}): JSX.Element {
  return (
    <header className="page-header">
      <div className="page-title">
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  )
}

