import { useMemo, useState } from 'react'
import {
  Check,
  Clock3,
  Droplets,
  Edit3,
  Plus,
  Search,
  Shirt,
  Sparkles,
  Trash2,
  WalletCards,
  WashingMachine
} from 'lucide-react'
import {
  CLOTHES_CATEGORIES,
  colorToHex,
  getLaundryStatus,
  getWardrobeStats
} from '@shared/domain'
import type { Clothes } from '@shared/types'
import { useApp } from '@/context/AppContext'
import { cx, formatCurrency, formatDate, getErrorMessage } from '@/lib/format'
import { ConfirmDialog, EmptyState } from '@/components/Feedback'
import { GarmentVisual } from '@/components/GarmentVisual'
import { PageHeader } from '@/components/Layout'
import { Modal } from '@/components/Modal'

interface WardrobePageProps {
  onAdd: () => void
  onEdit: (cloth: Clothes) => void
}

export function WardrobePage({ onAdd, onEdit }: WardrobePageProps): JSX.Element {
  const { clothes, outfits, refresh, notify } = useApp()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('全部')
  const [statusFilter, setStatusFilter] = useState<'all' | 'clean' | 'to_wash' | 'washing'>('all')
  const [deleteTarget, setDeleteTarget] = useState<Clothes | null>(null)
  const [wearTarget, setWearTarget] = useState<Clothes | null>(null)
  const [wearMarkDirty, setWearMarkDirty] = useState(false)
  const [busy, setBusy] = useState(false)

  const stats = useMemo(() => getWardrobeStats(clothes), [clothes])
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return clothes.filter((cloth) => {
      if (category !== '全部' && cloth.category !== category) return false
      if (statusFilter !== 'all' && getLaundryStatus(cloth) !== statusFilter) return false
      if (!keyword) return true
      return [cloth.name, cloth.category, cloth.color, cloth.notes]
        .join(' ')
        .toLowerCase()
        .includes(keyword)
    })
  }, [clothes, search, category, statusFilter])

  const loadDemo = async (): Promise<void> => {
    setBusy(true)
    try {
      await window.wardrobe.backup.loadDemoData()
      await refresh(true)
      notify('示例衣橱已载入，可以直接体验 AI 搭配与断舍离')
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  const toggleLaundry = async (cloth: Clothes): Promise<void> => {
    const current = getLaundryStatus(cloth)
    const next = current === 'clean' ? 'to_wash' : 'clean'
    try {
      await window.wardrobe.clothes.setLaundryStatus(cloth.id, next)
      await refresh(true)
      notify(next === 'to_wash' ? `「${cloth.name}」已加入洗衣待办` : `「${cloth.name}」已恢复为可穿`)
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    }
  }

  const confirmDelete = async (): Promise<void> => {
    if (!deleteTarget) return
    setBusy(true)
    try {
      await window.wardrobe.clothes.remove(deleteTarget.id)
      await refresh(true)
      notify(`已删除「${deleteTarget.name}」`)
      setDeleteTarget(null)
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  const confirmWear = async (): Promise<void> => {
    if (!wearTarget) return
    setBusy(true)
    try {
      await window.wardrobe.clothes.recordWear(wearTarget.id, wearMarkDirty)
      await refresh(true)
      notify(
        wearMarkDirty
          ? `已记录今天穿着「${wearTarget.name}」，并加入待洗`
          : `已记录今天穿着「${wearTarget.name}」`
      )
      setWearTarget(null)
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  const deleteOutfitCount = deleteTarget
    ? outfits.filter((outfit) => outfit.clothesIds.includes(deleteTarget.id)).length
    : 0

  return (
    <div className="page page-wardrobe">
      <PageHeader
        eyebrow="01 · CLOSET ARCHIVE"
        title="我的衣柜"
        description="把每一件衣服看清楚。这里不只是清单，更是每一次搭配决策的真实起点。"
        actions={
          <button className="button button-primary button-large" onClick={onAdd}>
            <Plus size={19} />
            添加衣物
          </button>
        }
      />

      <section className="metric-grid wardrobe-metrics" aria-label="衣橱概览">
        <div className="metric-card metric-feature">
          <div className="metric-icon">
            <Shirt size={20} />
          </div>
          <div>
            <span>衣物总数</span>
            <strong>{stats.totalCount}</strong>
            <small>件单品在册</small>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon metric-sage">
            <Sparkles size={20} />
          </div>
          <div>
            <span>现在可穿</span>
            <strong>{stats.cleanCount}</strong>
            <small>件已准备好</small>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon metric-water">
            <WashingMachine size={20} />
          </div>
          <div>
            <span>洗护流程中</span>
            <strong>{stats.toWashCount + stats.washingCount}</strong>
            <small>
              待洗 {stats.toWashCount} · 清洗中 {stats.washingCount}
            </small>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon metric-ink">
            <WalletCards size={20} />
          </div>
          <div>
            <span>衣橱总价值</span>
            <strong className="metric-money">{formatCurrency(stats.totalSpend)}</strong>
            <small>按购入价格统计</small>
          </div>
        </div>
      </section>

      {clothes.length > 0 && (
        <section className="toolbar-panel">
          <div className="search-box">
            <Search size={18} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="搜索名称、颜色、分类或备注…"
              aria-label="搜索衣物"
            />
            {search && (
              <button className="search-clear" onClick={() => setSearch('')} aria-label="清空搜索">
                ×
              </button>
            )}
          </div>
          <div className="filter-row">
            <div className="filter-chips" aria-label="按分类筛选">
              {['全部', ...CLOTHES_CATEGORIES].map((item) => (
                <button
                  key={item}
                  className={cx('filter-chip', category === item && 'is-active')}
                  onClick={() => setCategory(item)}
                >
                  {item}
                </button>
              ))}
            </div>
            <select
              className="compact-select"
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as 'all' | 'clean' | 'to_wash' | 'washing')
              }
              aria-label="按洗护状态筛选"
            >
              <option value="all">全部状态</option>
              <option value="clean">可穿</option>
              <option value="to_wash">待洗</option>
              <option value="washing">清洗中</option>
            </select>
          </div>
          <div className="result-summary">
            找到 <strong>{filtered.length}</strong> 件衣物
            {category !== '全部' && <span> · {category}</span>}
            {search && <span> · 关键词「{search}」</span>}
          </div>
        </section>
      )}

      {clothes.length === 0 ? (
        <EmptyState
          icon={<Shirt size={34} />}
          title="衣柜还是空的，先放入第一件衣服"
          description="添加你常穿的单品，或者载入一套示例衣橱，立刻体验 AI 造型提案、洗衣待办和断舍离分析。"
          action={
            <div className="empty-actions">
              <button className="button button-primary" onClick={onAdd}>
                <Plus size={18} />
                添加第一件衣物
              </button>
              <button className="button button-secondary" onClick={() => void loadDemo()} disabled={busy}>
                {busy ? <Clock3 size={17} className="spin" /> : <Sparkles size={17} />}
                载入示例衣橱
              </button>
            </div>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          compact
          icon={<Search size={30} />}
          title="没有找到符合条件的衣物"
          description="换一个关键词，或清除分类与状态筛选再看看。"
          action={
            <button
              className="button button-secondary"
              onClick={() => {
                setSearch('')
                setCategory('全部')
                setStatusFilter('all')
              }}
            >
              清除全部筛选
            </button>
          }
        />
      ) : (
        <div className="clothes-grid">
          {filtered.map((cloth) => {
            const laundryStatus = getLaundryStatus(cloth)
            const costPerWear = cloth.wearCount > 0 ? cloth.price / cloth.wearCount : null
            return (
              <article className="cloth-card" key={cloth.id}>
                <div className="cloth-visual-wrap">
                  <GarmentVisual cloth={cloth} />
                  <span className="category-tag">{cloth.category}</span>
                  <div className="cloth-top-actions">
                    <button
                      className="floating-icon-button"
                      onClick={() => onEdit(cloth)}
                      aria-label={`编辑 ${cloth.name}`}
                      title="编辑"
                    >
                      <Edit3 size={16} />
                    </button>
                    <button
                      className="floating-icon-button is-danger"
                      onClick={() => setDeleteTarget(cloth)}
                      aria-label={`删除 ${cloth.name}`}
                      title="删除"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <div className="cloth-card-body">
                  <div className="cloth-heading">
                    <div>
                      <h3>{cloth.name}</h3>
                      <p>
                        <span
                          className="color-dot"
                          style={{ background: colorToHex(cloth.color) }}
                        />
                        {cloth.color}
                        <span className="dot-separator">·</span>
                        购于 {formatDate(cloth.purchaseDate)}
                      </p>
                    </div>
                    <strong className="cloth-price">{formatCurrency(cloth.price)}</strong>
                  </div>
                  <div className="cloth-meta-row">
                    <span>
                      穿过 <b>{cloth.wearCount}</b> 次
                    </span>
                    <span>
                      单次{' '}
                      <b>{costPerWear === null ? '—' : formatCurrency(costPerWear, 1)}</b>
                    </span>
                  </div>
                  {cloth.notes && <p className="cloth-note">{cloth.notes}</p>}
                  <div className="cloth-card-actions">
                    <button
                      className="card-action card-action-wear"
                      onClick={() => {
                        setWearMarkDirty(false)
                        setWearTarget(cloth)
                      }}
                    >
                      <Check size={16} />
                      今天穿了
                    </button>
                    <button
                      className={cx(
                        'card-action',
                        laundryStatus === 'to_wash' && 'is-warn',
                        laundryStatus === 'washing' && 'is-water'
                      )}
                      onClick={() => void toggleLaundry(cloth)}
                      disabled={laundryStatus === 'washing'}
                      title={
                        laundryStatus === 'washing'
                          ? '请到洗衣待办完成清洗'
                          : laundryStatus === 'to_wash'
                            ? '撤回待洗状态'
                            : '标记为待洗'
                      }
                    >
                      {laundryStatus === 'clean' ? (
                        <Droplets size={16} />
                      ) : laundryStatus === 'to_wash' ? (
                        <Check size={16} />
                      ) : (
                        <Clock3 size={16} />
                      )}
                      {laundryStatus === 'clean'
                        ? '标记待洗'
                        : laundryStatus === 'to_wash'
                          ? '撤回待洗'
                          : '清洗中'}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="删除这件衣物？"
        description={
          <>
            <p>
              确定要删除「<strong>{deleteTarget?.name}</strong>」吗？这项操作无法撤销。
            </p>
            {deleteOutfitCount > 0 && (
              <p className="confirm-warning">
                它同时出现在 {deleteOutfitCount} 套搭配中，删除后也会从这些搭配里移除。
              </p>
            )}
          </>
        }
        confirmText="确认删除"
        tone="danger"
        loading={busy}
        onClose={() => !busy && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <Modal
        open={Boolean(wearTarget)}
        title="记录今天的穿着"
        eyebrow="WEAR LOG"
        size="sm"
        onClose={() => !busy && setWearTarget(null)}
      >
        <div className="wear-dialog">
          <div className="wear-garment">
            {wearTarget && <GarmentVisual cloth={wearTarget} variant="thumb" />}
            <div>
              <strong>{wearTarget?.name}</strong>
              <span>穿着次数会 +1，上次穿着日期更新为今天。</span>
            </div>
          </div>
          <label className="check-row">
            <input
              type="checkbox"
              checked={wearMarkDirty}
              onChange={(event) => setWearMarkDirty(event.target.checked)}
            />
            <span>
              <strong>穿过后顺便标记为待洗</strong>
              <small>衣物会立即出现在洗衣待办中，并暂时退出 AI 搭配候选。</small>
            </span>
          </label>
        </div>
        <div className="modal-actions">
          <button className="button button-ghost" onClick={() => setWearTarget(null)} disabled={busy}>
            取消
          </button>
          <button className="button button-primary" onClick={() => void confirmWear()} disabled={busy}>
            {busy && <Clock3 size={17} className="spin" />}
            确认记录
          </button>
        </div>
      </Modal>
    </div>
  )
}
