import { useMemo, useState } from 'react'
import {
  Check,
  Clock3,
  Dices,
  Edit3,
  Plus,
  Shirt,
  Sparkles,
  Trash2,
  WandSparkles
} from 'lucide-react'
import {
  OCCASIONS,
  WEATHERS,
  buildRandomOutfit,
  filterOutfits,
  getLaundryStatus
} from '@shared/domain'
import type { Outfit } from '@shared/types'
import { useApp } from '@/context/AppContext'
import { cx, getErrorMessage } from '@/lib/format'
import { ConfirmDialog, EmptyState, InlineNotice } from '@/components/Feedback'
import { PageHeader } from '@/components/Layout'
import { Modal } from '@/components/Modal'
import { OutfitVisual } from '@/components/OutfitVisual'

type RandomPreview =
  | { mode: 'saved'; outfit: Outfit }
  | {
      mode: 'generated'
      itemIds: string[]
      missing: string[]
      note: string
      occasion: string
      weather: string
    }

interface OutfitsPageProps {
  onNewOutfit: (defaults?: { occasion?: string; weather?: string }) => void
  onEditOutfit: (outfit: Outfit) => void
  onOpenAi: (defaults?: { occasion?: string; weather?: string }) => void
}

export function OutfitsPage({
  onNewOutfit,
  onEditOutfit,
  onOpenAi
}: OutfitsPageProps): JSX.Element {
  const { clothes, outfits, settings, refresh, notify } = useApp()
  const [occasionFilter, setOccasionFilter] = useState('全部场景')
  const [weatherFilter, setWeatherFilter] = useState('全部天气')
  const [deleteTarget, setDeleteTarget] = useState<Outfit | null>(null)
  const [wearTarget, setWearTarget] = useState<Outfit | null>(null)
  const [wearMarkDirty, setWearMarkDirty] = useState(false)
  const [randomPreview, setRandomPreview] = useState<RandomPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [inlineError, setInlineError] = useState('')

  const clothMap = useMemo(() => new Map(clothes.map((cloth) => [cloth.id, cloth])), [clothes])
  const filteredOutfits = useMemo(
    () =>
      filterOutfits(outfits, {
        occasion: occasionFilter,
        weather: weatherFilter
      }),
    [outfits, occasionFilter, weatherFilter]
  )

  const resetFilters = (): void => {
    setOccasionFilter('全部场景')
    setWeatherFilter('全部天气')
  }

  const openAiWithFilters = (): void => {
    onOpenAi({
      occasion: occasionFilter === '全部场景' ? undefined : occasionFilter,
      weather: weatherFilter === '全部天气' ? undefined : weatherFilter
    })
  }

  const makeRandomPreview = (): RandomPreview | null => {
    const matched = filterOutfits(outfits, {
      occasion: occasionFilter,
      weather: weatherFilter
    })
    if (matched.length > 0) {
      const picked = matched[Math.floor(Math.random() * matched.length)]
      return picked ? { mode: 'saved', outfit: picked } : null
    }
    const generated = buildRandomOutfit(clothes)
    return {
      mode: 'generated',
      itemIds: generated.itemIds,
      missing: generated.missing,
      note: generated.note,
      occasion: occasionFilter === '全部场景' ? '休闲' : occasionFilter,
      weather: weatherFilter === '全部天气' ? '多云' : weatherFilter
    }
  }

  const openRandom = (): void => {
    setInlineError('')
    try {
      setRandomPreview(makeRandomPreview())
    } catch (error) {
      const message = getErrorMessage(error)
      setInlineError(message)
      notify(message, 'error')
    }
  }

  const saveGeneratedRandom = async (): Promise<void> => {
    if (!randomPreview || randomPreview.mode !== 'generated') return
    setBusy(true)
    try {
      const input = {
        name: `${randomPreview.occasion} · ${randomPreview.weather}灵感`,
        occasion: randomPreview.occasion,
        weather: randomPreview.weather,
        clothesIds: randomPreview.itemIds,
        aiGenerated: false,
        aiNote: randomPreview.note
      }
      await window.wardrobe.outfits.create(input)
      await refresh(true)
      notify('随机构造已保存为穿搭方案')
      setRandomPreview(null)
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  const confirmDelete = async (): Promise<void> => {
    if (!deleteTarget) return
    setBusy(true)
    try {
      await window.wardrobe.outfits.remove(deleteTarget.id)
      await refresh(true)
      notify(`已删除搭配「${deleteTarget.name}」`)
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
      await window.wardrobe.outfits.recordWear(wearTarget.id, wearMarkDirty)
      await refresh(true)
      notify(
        wearMarkDirty
          ? `已记录「${wearTarget.name}」，整套衣物已加入待洗`
          : `已记录今天穿着「${wearTarget.name}」`
      )
      setWearTarget(null)
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page page-outfits">
      <PageHeader
        eyebrow="03 · STYLE ATELIER"
        title="穿搭搭配"
        description="让 AI 阅读你的真实衣橱，在天气与场景之间找到今天最合适的组合。"
        actions={
          <>
            <button className="button button-secondary" onClick={openRandom}>
              <Dices size={18} />
              随机一套
            </button>
            <button
              className="button button-primary button-ai"
              onClick={openAiWithFilters}
            >
              <WandSparkles size={18} />
              AI 智搭
            </button>
            <button
              className="button button-ink"
              onClick={() =>
                onNewOutfit({
                  occasion: occasionFilter === '全部场景' ? undefined : occasionFilter,
                  weather: weatherFilter === '全部天气' ? undefined : weatherFilter
                })
              }
            >
              <Plus size={18} />
              新建搭配
            </button>
          </>
        }
      />

      <section className="ai-feature-ribbon">
        <div className="ribbon-mark">
          <Sparkles size={24} />
        </div>
        <div className="ribbon-copy">
          <span>AI STYLING ENGINE</span>
          <h2>不只告诉你“穿什么”，还解释“为什么适合你”。</h2>
          <p>
            输入场景、天气与偏好，AI 只从干净的真实衣物中挑选组合；不会虚构不存在的外套，也不会推荐正在待洗的衣服。
          </p>
        </div>
        <div className="ribbon-status">
          <span className={cx('status-light', settings?.ai.hasApiKey && 'is-on')} />
          {settings?.ai.hasApiKey ? 'AI 已配置' : '待配置 API Key'}
        </div>
        <button className="ribbon-button" onClick={openAiWithFilters}>
          开始生成
          <span>→</span>
        </button>
      </section>

      {outfits.length > 0 && (
        <section className="outfit-filter-bar">
          <div>
            <span className="filter-label">场景</span>
            <select
              className="compact-select"
              value={occasionFilter}
              onChange={(event) => setOccasionFilter(event.target.value)}
            >
              <option>全部场景</option>
              {OCCASIONS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
          <div>
            <span className="filter-label">天气</span>
            <select
              className="compact-select"
              value={weatherFilter}
              onChange={(event) => setWeatherFilter(event.target.value)}
            >
              <option>全部天气</option>
              {WEATHERS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
          {(occasionFilter !== '全部场景' || weatherFilter !== '全部天气') && (
            <button className="text-button" onClick={resetFilters}>
              清除筛选
            </button>
          )}
          <span className="filter-result">
            显示 {filteredOutfits.length} / {outfits.length} 套
          </span>
        </section>
      )}

      {inlineError && <InlineNotice tone="error">{inlineError}</InlineNotice>}

      {outfits.length === 0 ? (
        <EmptyState
          icon={<Shirt size={34} />}
          title="还没有保存过穿搭方案"
          description={
            clothes.length === 0
              ? '先在“我的衣柜”添加衣物，随后可以由 AI 生成提案，或亲手组合并保存。'
              : '让 AI 根据场景与天气给你造型提案，也可以手动挑选衣物建立第一套搭配。'
          }
          action={
            <div className="empty-actions">
              <button className="button button-primary" onClick={openAiWithFilters}>
                <WandSparkles size={18} />
                让 AI 推荐一套
              </button>
              <button className="button button-secondary" onClick={() => onNewOutfit()}>
                <Plus size={18} />
                手动新建搭配
              </button>
            </div>
          }
        />
      ) : filteredOutfits.length === 0 ? (
        <EmptyState
          compact
          icon={<Dices size={30} />}
          title="这个筛选条件还没有已保存搭配"
          description="可以清除筛选，或者直接用当前场景和天气让 AI 或随机推荐生成一套。"
          action={
            <div className="empty-actions">
              <button className="button button-primary" onClick={openAiWithFilters}>
                <WandSparkles size={17} />
                用此条件 AI 智搭
              </button>
              <button className="button button-secondary" onClick={openRandom}>
                <Dices size={17} />
                随机构造一套
              </button>
              <button className="button button-ghost" onClick={resetFilters}>
                清除筛选
              </button>
            </div>
          }
        />
      ) : (
        <div className="outfits-grid">
          {filteredOutfits.map((outfit) => {
            const outfitClothes = outfit.clothesIds
              .map((id) => clothMap.get(id))
              .filter((cloth): cloth is NonNullable<typeof cloth> => Boolean(cloth))
            const unavailable = outfitClothes.filter(
              (cloth) => getLaundryStatus(cloth) !== 'clean'
            )
            const missingCount = outfit.clothesIds.length - outfitClothes.length
            return (
              <article className="outfit-card" key={outfit.id}>
                <div className="outfit-visual-wrap">
                  <OutfitVisual clothes={outfitClothes} />
                  <div className="outfit-badges">
                    <span>{outfit.occasion}</span>
                    <span>{outfit.weather}</span>
                    {outfit.aiGenerated && <span className="badge-ai">AI 提案</span>}
                  </div>
                </div>
                <div className="outfit-card-body">
                  <div className="outfit-card-heading">
                    <div>
                      <h3>{outfit.name}</h3>
                      <p>
                        {outfitClothes.length} 件单品
                        {outfitClothes.length > 0 &&
                          ` · ${[...new Set(outfitClothes.map((cloth) => cloth.color))].join(' / ')}`}
                      </p>
                    </div>
                    <div className="outfit-icon-actions">
                      <button
                        className="icon-button"
                        onClick={() => onEditOutfit(outfit)}
                        aria-label={`编辑 ${outfit.name}`}
                      >
                        <Edit3 size={16} />
                      </button>
                      <button
                        className="icon-button is-danger"
                        onClick={() => setDeleteTarget(outfit)}
                        aria-label={`删除 ${outfit.name}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  {outfit.aiNote && <p className="outfit-note">{outfit.aiNote}</p>}
                  {(missingCount > 0 || unavailable.length > 0) && (
                    <div className="outfit-warning">
                      {missingCount > 0 && <span>{missingCount} 件单品已从衣柜删除</span>}
                      {unavailable.length > 0 && (
                        <span>{unavailable.length} 件当前待洗或清洗中</span>
                      )}
                    </div>
                  )}
                  <div className="outfit-item-chips">
                    {outfitClothes.slice(0, 5).map((cloth) => (
                      <span key={cloth.id}>{cloth.name}</span>
                    ))}
                  </div>
                  <button
                    className="button button-primary button-full"
                    disabled={outfit.clothesIds.length === 0}
                    onClick={() => {
                      setWearMarkDirty(false)
                      setWearTarget(outfit)
                    }}
                  >
                    <Check size={17} />
                    {outfit.clothesIds.length === 0 ? '搭配中没有衣物' : '今天穿这套'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="删除这套搭配？"
        description={
          <p>
            确定删除「<strong>{deleteTarget?.name}</strong>」吗？衣物本身不会被删除，只会移除这套搭配记录。
          </p>
        }
        confirmText="删除搭配"
        tone="danger"
        loading={busy}
        onClose={() => !busy && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <Modal
        open={Boolean(randomPreview)}
        title={randomPreview?.mode === 'saved' ? '命中一套已保存搭配' : '随机构造完成'}
        eyebrow="RANDOM LOOK"
        description={
          randomPreview?.mode === 'saved'
            ? '这套搭配符合当前场景与天气筛选，可以直接穿着或继续编辑。'
            : '系统只从当前可穿的干净衣物中随机抽取，并尽量补全上装、下装与鞋履。'
        }
        size="lg"
        onClose={() => !busy && setRandomPreview(null)}
      >
        {randomPreview?.mode === 'saved' && (
          <div className="random-preview">
            <OutfitVisual
              clothes={randomPreview.outfit.clothesIds
                .map((id) => clothMap.get(id))
                .filter((cloth): cloth is NonNullable<typeof cloth> => Boolean(cloth))}
            />
            <div className="random-preview-copy">
              <span className="eyebrow">
                {randomPreview.outfit.occasion} · {randomPreview.outfit.weather}
              </span>
              <h3>{randomPreview.outfit.name}</h3>
              {randomPreview.outfit.aiNote && <p>{randomPreview.outfit.aiNote}</p>}
            </div>
            <div className="modal-actions">
              <button className="button button-ghost" onClick={openRandom}>
                <Dices size={17} />
                换一套
              </button>
              <button
                className="button button-secondary"
                onClick={() => {
                  const outfit = randomPreview.outfit
                  setRandomPreview(null)
                  onEditOutfit(outfit)
                }}
              >
                <Edit3 size={17} />
                编辑
              </button>
              <button
                className="button button-primary"
                onClick={() => {
                  setWearMarkDirty(false)
                  setWearTarget(randomPreview.outfit)
                  setRandomPreview(null)
                }}
              >
                <Check size={17} />
                就穿这套
              </button>
            </div>
          </div>
        )}
        {randomPreview?.mode === 'generated' && (
          <div className="random-preview">
            <OutfitVisual
              clothes={randomPreview.itemIds
                .map((id) => clothMap.get(id))
                .filter((cloth): cloth is NonNullable<typeof cloth> => Boolean(cloth))}
            />
            <div className="random-preview-copy">
              <span className="eyebrow">
                {randomPreview.occasion} · {randomPreview.weather}
              </span>
              <h3>{randomPreview.occasion} · {randomPreview.weather}灵感</h3>
              <p>{randomPreview.note}</p>
              {randomPreview.missing.length > 0 && (
                <InlineNotice tone="warning">
                  衣柜缺少：{randomPreview.missing.join('、')}。仍然可以保存这套方案。
                </InlineNotice>
              )}
            </div>
            <div className="modal-actions">
              <button className="button button-ghost" onClick={openRandom} disabled={busy}>
                <Dices size={17} />
                换一组
              </button>
              <button
                className="button button-primary"
                onClick={() => void saveGeneratedRandom()}
                disabled={busy}
              >
                {busy ? <Clock3 size={17} className="spin" /> : <Plus size={17} />}
                保存为搭配
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(wearTarget)}
        title="记录整套穿搭的穿着"
        eyebrow="WEAR TODAY"
        size="sm"
        onClose={() => !busy && setWearTarget(null)}
      >
        <div className="wear-dialog">
          <div className="wear-garment">
            <div className="wear-summary-icon">
              <Shirt size={24} />
            </div>
            <div>
              <strong>{wearTarget?.name}</strong>
              <span>
                这套中的 {wearTarget?.clothesIds.length ?? 0} 件衣物会同时增加穿着次数，并更新为今天。
              </span>
            </div>
          </div>
          <label className="check-row">
            <input
              type="checkbox"
              checked={wearMarkDirty}
              onChange={(event) => setWearMarkDirty(event.target.checked)}
            />
            <span>
              <strong>整套穿过后标记为待洗</strong>
              <small>这些衣物会立即进入洗衣待办，暂时退出 AI 推荐候选。</small>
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

