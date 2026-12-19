import { useMemo, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Edit3,
  KeyRound,
  Leaf,
  Lightbulb,
  Plus,
  Sparkles,
  Trash2,
  WalletCards,
  WandSparkles
} from 'lucide-react'
import {
  getDeclutterCandidates,
  getWardrobeStats
} from '@shared/domain'
import type { AiDeclutterResult, Clothes } from '@shared/types'
import { useApp } from '@/context/AppContext'
import { formatCurrency, getErrorMessage } from '@/lib/format'
import { ConfirmDialog, EmptyState, InlineNotice } from '@/components/Feedback'
import { GarmentVisual } from '@/components/GarmentVisual'
import { PageHeader } from '@/components/Layout'

interface DeclutterPageProps {
  onEdit: (cloth: Clothes) => void
  onOpenSettings: () => void
  onAdd: () => void
}

export function DeclutterPage({
  onEdit,
  onOpenSettings,
  onAdd
}: DeclutterPageProps): JSX.Element {
  const { clothes, settings, refresh, notify } = useApp()
  const [deleteTarget, setDeleteTarget] = useState<Clothes | null>(null)
  const [busy, setBusy] = useState(false)
  const [advice, setAdvice] = useState<AiDeclutterResult | null>(null)
  const [adviceLoading, setAdviceLoading] = useState(false)
  const [adviceError, setAdviceError] = useState('')
  const stats = useMemo(() => getWardrobeStats(clothes), [clothes])
  const candidates = useMemo(() => getDeclutterCandidates(clothes), [clothes])
  const clothMap = useMemo(() => new Map(clothes.map((cloth) => [cloth.id, cloth])), [clothes])

  const getAdvice = async (): Promise<void> => {
    setAdviceError('')
    if (!settings?.ai.hasApiKey) {
      setAdviceError('还没有配置 AI API Key。配置后可以让 AI 根据闲置时间、价格与穿着记录给出整理建议。')
      return
    }
    setAdviceLoading(true)
    try {
      const result = await window.wardrobe.ai.getDeclutterAdvice()
      setAdvice(result)
      notify('AI 整理建议已生成')
    } catch (error) {
      const message = getErrorMessage(error)
      setAdviceError(message)
      notify('AI 整理建议生成失败', 'error')
    } finally {
      setAdviceLoading(false)
    }
  }

  const confirmDelete = async (): Promise<void> => {
    if (!deleteTarget) return
    setBusy(true)
    try {
      await window.wardrobe.clothes.remove(deleteTarget.id)
      await refresh(true)
      notify(`已清理「${deleteTarget.name}」，它已从衣橱和关联搭配中移除`)
      setDeleteTarget(null)
      if (advice) setAdvice(null)
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page page-declutter">
      <PageHeader
        eyebrow="04 · CLOSET REVIEW"
        title="断舍离"
        description="用真实穿着数据回看衣橱：哪些衣服一直在陪伴你，哪些已经沉睡超过一年。"
        actions={
          <button
            className="button button-ai button-primary"
            onClick={() => void getAdvice()}
            disabled={adviceLoading || clothes.length === 0}
          >
            {adviceLoading ? <Clock3 size={18} className="spin" /> : <WandSparkles size={18} />}
            {adviceLoading ? 'AI 正在分析…' : 'AI 整理建议'}
          </button>
        }
      />

      <section className="declutter-stat-grid" aria-label="衣橱复盘统计">
        <div className="declutter-stat stat-main">
          <span className="stat-kicker">衣物总数</span>
          <strong>{stats.totalCount}</strong>
          <p>件衣物共同组成了现在的衣橱</p>
          <div className="stat-decoration">
            <Leaf size={42} />
          </div>
        </div>
        <div className="declutter-stat">
          <div className="stat-icon">
            <WalletCards size={20} />
          </div>
          <span className="stat-kicker">总花费</span>
          <strong>{formatCurrency(stats.totalSpend)}</strong>
          <p>按每件衣物的购入价格累计</p>
        </div>
        <div className="declutter-stat">
          <div className="stat-icon">
            <CheckCircle2 size={20} />
          </div>
          <span className="stat-kicker">累计穿着</span>
          <strong>{stats.totalWearCount}</strong>
          <p>次真实穿着记录构成利用率</p>
        </div>
        <div className="declutter-stat">
          <div className="stat-icon">
            <Sparkles size={20} />
          </div>
          <span className="stat-kicker">平均单次成本</span>
          <strong>
            {stats.averageCostPerWear === null
              ? '—'
              : formatCurrency(stats.averageCostPerWear, 1)}
          </strong>
          <p>总花费 ÷ 累计穿着次数</p>
        </div>
      </section>

      <section className="dormant-banner">
        <div className="dormant-number">
          <span>建议清理候选</span>
          <strong>{candidates.length}</strong>
          <small>件</small>
        </div>
        <div className="dormant-copy">
          <span className="eyebrow">OVER ONE YEAR</span>
          <h2>
            {candidates.length > 0
              ? `有 ${candidates.length} 件衣物已经沉睡超过一年`
              : '目前没有沉睡超过一年的衣物'}
          </h2>
          <p>
            筛选规则：上次穿着日期距今超过 365 天；从未穿过的衣物，则按购买日期距今超过 365 天判断。
          </p>
        </div>
        <div className="dormant-rule">
          <Lightbulb size={18} />
          <span>“超过一年没穿”只是提醒，不是强行丢弃的理由。</span>
        </div>
      </section>

      <section className="ai-advice-section">
        <div className="section-heading-row">
          <div>
            <span className="eyebrow">AI CLOSET REVIEW</span>
            <h2>把数据变成可执行的整理建议</h2>
            <p>AI 会结合闲置天数、穿着次数、价格和备注，给出温和而具体的处理顺序。</p>
          </div>
          {!settings?.ai.hasApiKey && (
            <button
              className="button button-secondary button-small"
              onClick={onOpenSettings}
            >
              <KeyRound size={16} />
              配置 AI
            </button>
          )}
        </div>

        {adviceError && (
          <InlineNotice tone="error">
            <span>{adviceError}</span>
            {!settings?.ai.hasApiKey && (
              <button className="inline-link-button" onClick={onOpenSettings}>
                去设置
              </button>
            )}
          </InlineNotice>
        )}

        {!advice && !adviceLoading && !adviceError && (
          <div className="ai-advice-placeholder">
            <div className="advice-placeholder-icon">
              <Sparkles size={27} />
            </div>
            <div>
              <h3>需要一点整理灵感？</h3>
              <p>
                {candidates.length > 0
                  ? '让 AI 阅读当前闲置清单，按“优先处理、改造观察、明确保留”给出建议。'
                  : '当衣柜出现超过一年未穿的衣物后，这里会生成整理建议。'}
              </p>
            </div>
            <button
              className="button button-secondary"
              disabled={adviceLoading || candidates.length === 0 || !settings?.ai.hasApiKey}
              onClick={() => void getAdvice()}
            >
              <WandSparkles size={17} />
              生成整理建议
            </button>
          </div>
        )}

        {advice && (
          <div className="ai-advice-result">
            <div className="advice-headline">
              <div className="advice-mark">
                <Sparkles size={22} />
              </div>
              <div>
                <span className="eyebrow">AI REVIEW · {advice.model}</span>
                <h3>{advice.headline}</h3>
                <p>{advice.summary}</p>
              </div>
              <button
                className="button button-ghost button-small"
                onClick={() => void getAdvice()}
                disabled={adviceLoading}
              >
                <Sparkles size={15} />
                重新生成
              </button>
            </div>
            <div className="advice-action-grid">
              {advice.actions.map((action, index) => (
                <article className="advice-action-card" key={`${action.title}-${index}`}>
                  <span className="advice-index">0{index + 1}</span>
                  <h4>{action.title}</h4>
                  <p>{action.detail}</p>
                  {action.clothingIds.length > 0 && (
                    <div className="advice-cloth-chips">
                      {action.clothingIds
                        .map((id) => clothMap.get(id))
                        .filter((cloth): cloth is Clothes => Boolean(cloth))
                        .map((cloth) => (
                          <span key={cloth.id}>{cloth.name}</span>
                        ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="dormant-section">
        <div className="section-heading-row">
          <div>
            <span className="eyebrow">DORMANT WARDROBE</span>
            <h2>超过一年未穿清单</h2>
            <p>按未穿时间从长到短排序，方便你逐件判断。</p>
          </div>
        </div>

        {clothes.length === 0 ? (
          <EmptyState
            compact
            icon={<Leaf size={30} />}
            title="衣柜还没有数据"
            description="添加衣物并记录穿着后，这里会自动识别沉睡超过一年的单品。"
            action={
              <button className="button button-primary" onClick={onAdd}>
                <Plus size={17} />
                添加衣物
              </button>
            }
          />
        ) : candidates.length === 0 ? (
          <EmptyState
            compact
            icon={<CheckCircle2 size={30} />}
            title="衣橱保持得很有活力"
            description="目前没有超过一年未穿的衣物。持续记录每次穿着，分析会一直保持准确。"
          />
        ) : (
          <div className="dormant-list">
            <div className="dormant-list-header">
              <span>衣物</span>
              <span>闲置情况</span>
              <span>成本记录</span>
              <span>操作</span>
            </div>
            {candidates.map((cloth) => (
              <article className="dormant-row" key={cloth.id}>
                <div className="dormant-cloth">
                  <GarmentVisual cloth={cloth} variant="thumb" />
                  <div>
                    <span className="mini-category">{cloth.category}</span>
                    <h3>{cloth.name}</h3>
                    <p>
                      {cloth.color} · 购入 {formatCurrency(cloth.price)}
                    </p>
                  </div>
                </div>
                <div className="dormant-age">
                  <strong>
                    {cloth.neverWorn ? '从未穿过' : `${cloth.daysUnused} 天未穿`}
                  </strong>
                  <span>
                    {cloth.neverWorn
                      ? `已购入 ${cloth.daysUnused} 天`
                      : `上次穿着：${cloth.lastWornAt}`}
                  </span>
                </div>
                <div className="dormant-cost">
                  <strong>{cloth.wearCount} 次穿着</strong>
                  <span>
                    单次成本{' '}
                    {cloth.costPerWear === null ? '暂无' : formatCurrency(cloth.costPerWear, 1)}
                  </span>
                </div>
                <div className="dormant-actions">
                  <button className="button button-secondary button-small" onClick={() => onEdit(cloth)}>
                    <Edit3 size={15} />
                    查看 / 编辑
                  </button>
                  <button
                    className="button button-danger-soft button-small"
                    onClick={() => setDeleteTarget(cloth)}
                  >
                    <Trash2 size={15} />
                    清理
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="declutter-footnote">
        <ArrowRight size={16} />
        <span>断舍离的目标不是“扔掉更多”，而是让留下的衣服更常被穿上。</span>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="确认清理这件衣物？"
        description={
          <>
            <p>
              将永久删除「<strong>{deleteTarget?.name}</strong>」，并从关联搭配中移除。
            </p>
            <p className="confirm-warning">如果只是想暂时退出统计，也可以先编辑备注，不必立即删除。</p>
          </>
        }
        confirmText="确认清理"
        tone="danger"
        loading={busy}
        onClose={() => !busy && setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

