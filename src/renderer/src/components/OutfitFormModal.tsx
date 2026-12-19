import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Check, Clock3, Search, Shirt } from 'lucide-react'
import {
  CLOTHES_CATEGORIES,
  OCCASIONS,
  WEATHERS,
  getLaundryStatus
} from '@shared/domain'
import type { Outfit } from '@shared/types'
import { useApp } from '@/context/AppContext'
import { cx, getErrorMessage } from '@/lib/format'
import { InlineNotice } from './Feedback'
import { GarmentVisual } from './GarmentVisual'
import { Modal } from './Modal'

interface OutfitFormModalProps {
  open: boolean
  outfit: Outfit | null
  defaults?: {
    occasion?: string
    weather?: string
  }
  onClose: () => void
  onSaved?: () => void
}

export function OutfitFormModal({
  open,
  outfit,
  defaults,
  onClose,
  onSaved
}: OutfitFormModalProps): JSX.Element {
  const { clothes, refresh, notify } = useApp()
  const [name, setName] = useState('')
  const [occasion, setOccasion] = useState('上课')
  const [weather, setWeather] = useState('多云')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('全部')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(outfit?.name ?? '')
    setOccasion(outfit?.occasion ?? defaults?.occasion ?? '上课')
    setWeather(outfit?.weather ?? defaults?.weather ?? '多云')
    setSelectedIds(outfit?.clothesIds ?? [])
    setSearch('')
    setCategory('全部')
    setError('')
    setSaving(false)
  }, [open, outfit, defaults?.occasion, defaults?.weather])

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return clothes.filter((cloth) => {
      if (category !== '全部' && cloth.category !== category) return false
      if (!keyword) return true
      return `${cloth.name} ${cloth.color} ${cloth.category}`.toLowerCase().includes(keyword)
    })
  }, [clothes, category, search])

  const toggleCloth = (id: string): void => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    )
  }

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setError('')
    if (!name.trim()) return setError('请给这套搭配起一个名字')
    if (selectedIds.length === 0) return setError('请至少选择一件衣物')
    setSaving(true)
    try {
      const input = {
        name: name.trim(),
        occasion,
        weather,
        clothesIds: selectedIds,
        aiGenerated: outfit?.aiGenerated ?? false,
        aiNote: outfit?.aiNote ?? ''
      }
      if (outfit) {
        await window.wardrobe.outfits.update(outfit.id, input)
        notify(`已更新搭配「${name.trim()}」`)
      } else {
        await window.wardrobe.outfits.create(input)
        notify(`已保存搭配「${name.trim()}」`)
      }
      await refresh(true)
      onSaved?.()
      onClose()
    } catch (err) {
      const message = getErrorMessage(err)
      setError(message)
      notify('保存搭配失败', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={outfit ? '编辑穿搭方案' : '新建穿搭方案'}
      eyebrow={outfit ? 'EDIT LOOK' : 'BUILD A LOOK'}
      description="从衣柜中亲手选择单品，组成一套可随时调用的完整造型。"
      size="xl"
      onClose={() => !saving && onClose()}
    >
      <form onSubmit={(event) => void handleSubmit(event)} className="form-stack">
        {error && <InlineNotice tone="error">{error}</InlineNotice>}

        <div className="form-grid three-columns">
          <label className="field field-span-3">
            <span>
              搭配名称 <em>*</em>
            </span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="例如：图书馆清爽通勤"
              maxLength={60}
              autoFocus
            />
          </label>
          <label className="field">
            <span>适用场景</span>
            <select value={occasion} onChange={(event) => setOccasion(event.target.value)}>
              {OCCASIONS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>适用天气</span>
            <select value={weather} onChange={(event) => setWeather(event.target.value)}>
              {WEATHERS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <div className="field">
            <span>已选择</span>
            <div className="selected-counter">
              <strong>{selectedIds.length}</strong>
              <span>件衣物</span>
              {selectedIds.length > 0 && (
                <button type="button" onClick={() => setSelectedIds([])}>
                  清空
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="form-section">
          <div className="section-caption">
            <span>02</span>
            <div>
              <h3>选择衣物</h3>
              <p>待洗或清洗中的衣物可以保存进搭配，但 AI 推荐时会自动避开它们。</p>
            </div>
          </div>
          {clothes.length === 0 ? (
            <InlineNotice tone="warning">衣柜还是空的，请先到“我的衣柜”添加衣物。</InlineNotice>
          ) : (
            <>
              <div className="picker-toolbar">
                <div className="search-box search-box-compact">
                  <Search size={17} />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="搜索衣物…"
                  />
                </div>
                <select
                  className="compact-select"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option>全部</option>
                  {CLOTHES_CATEGORIES.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </div>
              {filtered.length === 0 ? (
                <div className="inline-empty">
                  <Shirt size={24} />
                  <span>没有找到符合条件的衣物</span>
                </div>
              ) : (
                <div className="cloth-picker-grid">
                  {filtered.map((cloth) => {
                    const selected = selectedIds.includes(cloth.id)
                    const status = getLaundryStatus(cloth)
                    return (
                      <button
                        type="button"
                        key={cloth.id}
                        className={cx('picker-card', selected && 'is-selected')}
                        onClick={() => toggleCloth(cloth.id)}
                        aria-pressed={selected}
                      >
                        <GarmentVisual cloth={cloth} variant="thumb" />
                        <span className="picker-copy">
                          <strong>{cloth.name}</strong>
                          <small>
                            {cloth.category} · {cloth.color}
                          </small>
                          {status !== 'clean' && (
                            <em>{status === 'washing' ? '清洗中' : '待洗'}</em>
                          )}
                        </span>
                        <span className="picker-check">{selected && <Check size={15} />}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="button button-ghost" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button
            type="submit"
            className="button button-primary"
            disabled={saving || clothes.length === 0}
          >
            {saving && <Clock3 size={17} className="spin" />}
            {outfit ? '保存修改' : '保存这套搭配'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

