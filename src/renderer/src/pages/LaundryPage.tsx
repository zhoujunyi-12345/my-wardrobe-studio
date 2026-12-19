import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Droplets,
  Play,
  Sparkles,
  WashingMachine
} from 'lucide-react'
import { getLaundryStatus, getWardrobeStats } from '@shared/domain'
import type { Clothes, LaundryStatus } from '@shared/types'
import { useApp } from '@/context/AppContext'
import { getErrorMessage } from '@/lib/format'
import { EmptyState, InlineNotice } from '@/components/Feedback'
import { GarmentVisual } from '@/components/GarmentVisual'
import { PageHeader } from '@/components/Layout'

export function LaundryPage({ onGoWardrobe }: { onGoWardrobe: () => void }): JSX.Element {
  const { clothes, refresh, notify } = useApp()
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const stats = useMemo(() => getWardrobeStats(clothes), [clothes])
  const toWash = clothes.filter((cloth) => getLaundryStatus(cloth) === 'to_wash')
  const washing = clothes.filter((cloth) => getLaundryStatus(cloth) === 'washing')

  const updateStatus = async (cloth: Clothes, status: LaundryStatus): Promise<void> => {
    setUpdatingId(cloth.id)
    setError('')
    try {
      await window.wardrobe.clothes.setLaundryStatus(cloth.id, status)
      await refresh(true)
      if (status === 'washing') notify(`「${cloth.name}」已开始清洗`)
      else if (status === 'clean') notify(`「${cloth.name}」洗完了，已恢复可穿`)
    } catch (err) {
      const message = getErrorMessage(err)
      setError(message)
      notify(message, 'error')
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="page page-laundry">
      <PageHeader
        eyebrow="02 · LAUNDRY FLOW"
        title="洗衣待办"
        description="在衣柜里标记为待洗的衣物会自动来到这里，洗完点击一次即可回到干净衣橱。"
      />

      <section className="laundry-summary-grid" aria-label="洗衣统计">
        <div className="laundry-stat stat-coral">
          <div className="laundry-stat-icon">
            <Droplets size={23} />
          </div>
          <div>
            <span>待洗</span>
            <strong>{stats.toWashCount}</strong>
            <small>件等着你处理</small>
          </div>
        </div>
        <div className="laundry-stat stat-water">
          <div className="laundry-stat-icon">
            <WashingMachine size={23} />
          </div>
          <div>
            <span>清洗中</span>
            <strong>{stats.washingCount}</strong>
            <small>件正在洗护流程中</small>
          </div>
        </div>
        <div className="laundry-stat stat-sage">
          <div className="laundry-stat-icon">
            <CheckCircle2 size={23} />
          </div>
          <div>
            <span>干净可穿</span>
            <strong>{stats.cleanCount}</strong>
            <small>件随时可进入搭配</small>
          </div>
        </div>
      </section>

      {error && (
        <InlineNotice tone="error">
          {error}
        </InlineNotice>
      )}

      {toWash.length === 0 && washing.length === 0 ? (
        <EmptyState
          icon={<Sparkles size={34} />}
          title="今天的洗衣待办清空了"
          description="目前没有待洗或清洗中的衣物。去衣柜记录下一次穿着时，可以顺手把衣服放进这里。"
          action={
            <button className="button button-primary" onClick={onGoWardrobe}>
              去我的衣柜
              <ArrowRight size={17} />
            </button>
          }
        />
      ) : (
        <div className="laundry-board">
          <section className="laundry-lane">
            <div className="lane-header">
              <div>
                <span className="lane-index">A</span>
                <div>
                  <h2>待洗</h2>
                  <p>需要清洗后再进入搭配候选</p>
                </div>
              </div>
              <span className="lane-count">{toWash.length}</span>
            </div>
            <div className="lane-content">
              {toWash.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Droplets size={24} />}
                  title="没有待洗衣物"
                  description="新的待洗衣物会自动出现在这里。"
                />
              ) : (
                toWash.map((cloth) => {
                  const busy = updatingId === cloth.id
                  return (
                    <article className="laundry-card" key={cloth.id}>
                      <GarmentVisual cloth={cloth} variant="thumb" />
                      <div className="laundry-card-copy">
                        <div>
                          <span className="mini-category">{cloth.category}</span>
                          <h3>{cloth.name}</h3>
                          <p>
                            {cloth.color} · 已穿 {cloth.wearCount} 次
                          </p>
                        </div>
                        <div className="laundry-card-actions">
                          <button
                            className="button button-secondary button-small"
                            disabled={busy}
                            onClick={() => void updateStatus(cloth, 'washing')}
                          >
                            {busy ? <Clock3 size={15} className="spin" /> : <Play size={15} />}
                            开始清洗
                          </button>
                          <button
                            className="button button-success button-small"
                            disabled={busy}
                            onClick={() => void updateStatus(cloth, 'clean')}
                          >
                            <Check size={15} />
                            洗完了
                          </button>
                        </div>
                      </div>
                    </article>
                  )
                })
              )}
            </div>
          </section>

          <section className="laundry-lane lane-washing">
            <div className="lane-header">
              <div>
                <span className="lane-index">B</span>
                <div>
                  <h2>清洗中</h2>
                  <p>完成后点击“洗完了”恢复可穿状态</p>
                </div>
              </div>
              <span className="lane-count">{washing.length}</span>
            </div>
            <div className="lane-content">
              {washing.length === 0 ? (
                <EmptyState
                  compact
                  icon={<WashingMachine size={24} />}
                  title="暂时没有清洗中的衣物"
                  description="点击待洗卡片的“开始清洗”后会移到这里。"
                />
              ) : (
                washing.map((cloth) => {
                  const busy = updatingId === cloth.id
                  return (
                    <article className="laundry-card" key={cloth.id}>
                      <GarmentVisual cloth={cloth} variant="thumb" />
                      <div className="laundry-card-copy">
                        <div>
                          <span className="mini-category">清洗中</span>
                          <h3>{cloth.name}</h3>
                          <p>
                            {cloth.color} · 清洗期间不会被 AI 选中
                          </p>
                        </div>
                        <div className="laundry-card-actions">
                          <button
                            className="button button-success button-small"
                            disabled={busy}
                            onClick={() => void updateStatus(cloth, 'clean')}
                          >
                            {busy ? <Clock3 size={15} className="spin" /> : <Check size={15} />}
                            洗完了
                          </button>
                        </div>
                      </div>
                    </article>
                  )
                })
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

