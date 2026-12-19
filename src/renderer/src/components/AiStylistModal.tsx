import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  Clock3,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  WandSparkles
} from 'lucide-react'
import { OCCASIONS, WEATHERS } from '@shared/domain'
import type { AiOutfitResult, AiOutfitSuggestion } from '@shared/types'
import { useApp } from '@/context/AppContext'
import { cx, getErrorMessage } from '@/lib/format'
import { InlineNotice } from './Feedback'
import { GarmentVisual } from './GarmentVisual'
import { Modal } from './Modal'

const STYLE_PRESETS = [
  '简约干净',
  '温柔通勤',
  '运动休闲',
  '复古文艺',
  '法式松弛',
  '清爽学院'
]

interface AiStylistModalProps {
  open: boolean
  onClose: () => void
  onOpenSettings: () => void
  initial?: {
    occasion?: string
    weather?: string
  }
}

export function AiStylistModal({
  open,
  onClose,
  onOpenSettings,
  initial
}: AiStylistModalProps): JSX.Element {
  const { clothes, settings, refresh, notify } = useApp()
  const [step, setStep] = useState<'form' | 'loading' | 'results'>('form')
  const [occasion, setOccasion] = useState('上课')
  const [weather, setWeather] = useState('多云')
  const [temperature, setTemperature] = useState('18')
  const [stylePreference, setStylePreference] = useState('简约干净')
  const [additionalNotes, setAdditionalNotes] = useState('')
  const [result, setResult] = useState<AiOutfitResult | null>(null)
  const [error, setError] = useState('')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [savedNames, setSavedNames] = useState<string[]>([])

  useEffect(() => {
    if (!open) return
    setStep('form')
    setOccasion(initial?.occasion ?? '上课')
    setWeather(initial?.weather ?? '多云')
    setTemperature('18')
    setStylePreference('简约干净')
    setAdditionalNotes('')
    setResult(null)
    setError('')
    setSavingId(null)
    setSavedNames([])
  }, [open, initial?.occasion, initial?.weather])

  const clothMap = useMemo(() => new Map(clothes.map((cloth) => [cloth.id, cloth])), [clothes])

  const generate = async (event?: FormEvent): Promise<void> => {
    event?.preventDefault()
    setError('')
    if (!settings?.ai.hasApiKey) {
      setError('还没有配置 AI API Key。请先到“设置与云备份”中填写 DeepSeek 密钥。')
      return
    }
    const tempNumber = temperature.trim() === '' ? null : Number(temperature)
    if (tempNumber !== null && (!Number.isFinite(tempNumber) || tempNumber < -40 || tempNumber > 55)) {
      setError('温度请输入 -40°C 到 55°C 之间的数字，或留空表示不确定')
      return
    }
    if (!occasion.trim() || !weather.trim()) {
      setError('请选择场景与天气')
      return
    }

    setStep('loading')
    try {
      const nextResult = await window.wardrobe.ai.recommendOutfits({
        occasion,
        weather,
        temperature: tempNumber,
        stylePreference: stylePreference.trim(),
        additionalNotes: additionalNotes.trim()
      })
      setResult(nextResult)
      setStep('results')
    } catch (err) {
      setStep('form')
      setError(getErrorMessage(err))
      notify('AI 生成失败，已保留你的输入内容', 'error')
    }
  }

  const saveSuggestion = async (suggestion: AiOutfitSuggestion): Promise<void> => {
    if (!result) return
    setSavingId(suggestion.name)
    try {
      await window.wardrobe.outfits.create({
        name: suggestion.name,
        occasion: suggestion.occasion || occasion,
        weather: suggestion.weather || weather,
        clothesIds: suggestion.itemIds,
        aiGenerated: true,
        aiNote: [suggestion.whyItWorks, suggestion.stylingNote].filter(Boolean).join(' '),
        sourceRecommendationId: result.recommendationId
      })
      await refresh(true)
      setSavedNames((current) =>
        current.includes(suggestion.name) ? current : [...current, suggestion.name]
      )
      notify(`AI 提案「${suggestion.name}」已保存到穿搭搭配`)
    } catch (err) {
      notify(getErrorMessage(err), 'error')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <Modal
      open={open}
      title={step === 'results' ? 'AI 造型提案' : 'AI 私人造型顾问'}
      eyebrow="DEEPSEEK · STYLE ADVISOR"
      description={
        step === 'results'
          ? '每套提案都经过本地校验：只使用真实存在且当前可穿的衣物。'
          : '描述你的场景与体感，AI 会先阅读干净衣物库存，再给出有理由、可执行的搭配方案。'
      }
      size="xl"
      onClose={() => step !== 'loading' && onClose()}
      className="ai-modal"
    >
      {!settings?.ai.hasApiKey && step !== 'results' && (
        <div className="api-key-banner">
          <div className="api-key-banner-icon">
            <KeyRound size={21} />
          </div>
          <div>
            <strong>先连接 DeepSeek</strong>
            <p>密钥只会加密保存在本机，不会写进源码或上传到仓库。</p>
          </div>
          <button
            className="button button-secondary button-small"
            onClick={() => {
              onClose()
              onOpenSettings()
            }}
          >
            去配置
          </button>
        </div>
      )}

      {step === 'loading' && (
        <div className="ai-loading-state">
          <div className="ai-orbit">
            <span />
            <span />
            <WandSparkles size={34} />
          </div>
          <div className="eyebrow">CURATING YOUR LOOK</div>
          <h3>正在阅读你的衣橱…</h3>
          <p>先过滤不可穿衣物，再把真实库存交给 AI 做场景、天气与色彩判断。</p>
          <div className="ai-loading-steps">
            <span className="is-done">
              <Check size={15} /> 已筛选干净衣物
            </span>
            <span className="is-current">
              <LoaderCircle size={15} className="spin" /> AI 正在组合造型
            </span>
            <span>
              <ShieldCheck size={15} /> 等待本地结果校验
            </span>
          </div>
        </div>
      )}

      {step === 'form' && (
        <form className="ai-form" onSubmit={(event) => void generate(event)}>
          {error && <InlineNotice tone="error">{error}</InlineNotice>}

          <div className="ai-form-intro">
            <div>
              <span className="eyebrow">STEP 01 · 场景上下文</span>
              <h3>你今天要去哪里？</h3>
              <p>真实的信息越完整，建议越可靠。温度可以留空，但填写后会纳入冷暖判断。</p>
            </div>
            <div className="ai-inventory-pill">
              <ShirtMiniIcon />
              <span>
                当前可用
                <strong>{clothes.filter((cloth) => !cloth.isDirty).length} 件</strong>
              </span>
            </div>
          </div>

          <div className="form-grid three-columns">
            <label className="field">
              <span>穿搭场景</span>
              <select value={occasion} onChange={(event) => setOccasion(event.target.value)}>
                {OCCASIONS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>天气</span>
              <select value={weather} onChange={(event) => setWeather(event.target.value)}>
                {WEATHERS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>体感温度（°C）</span>
              <input
                type="number"
                min="-40"
                max="55"
                step="1"
                value={temperature}
                onChange={(event) => setTemperature(event.target.value)}
                placeholder="可选，例如 18"
              />
            </label>
          </div>

          <div className="field">
            <span>希望呈现的风格</span>
            <div className="preset-chips">
              {STYLE_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset}
                  className={cx('preset-chip', stylePreference === preset && 'is-active')}
                  onClick={() => setStylePreference(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              value={stylePreference}
              onChange={(event) => setStylePreference(event.target.value)}
              placeholder="也可以输入自己的风格关键词"
              maxLength={80}
            />
          </div>

          <label className="field">
            <span>补充要求</span>
            <textarea
              rows={3}
              value={additionalNotes}
              onChange={(event) => setAdditionalNotes(event.target.value)}
              placeholder="例如：今天要走很多路、希望耐脏一点、不想穿高跟鞋、必须能搭帆布包……"
              maxLength={240}
            />
            <small className="field-count">{additionalNotes.length}/240</small>
          </label>

          <div className="ai-boundary-note">
            <ShieldCheck size={18} />
            <p>
              <strong>可解释的边界：</strong>
              程序负责筛选库存和校验结果；AI 负责组合与解释；只有你点击保存，提案才会写入数据库。
            </p>
          </div>

          <div className="modal-actions">
            <button type="button" className="button button-ghost" onClick={onClose}>
              稍后再说
            </button>
            <button
              type="submit"
              className="button button-primary button-large"
              disabled={!settings?.ai.hasApiKey}
            >
              <WandSparkles size={19} />
              生成 AI 造型提案
            </button>
          </div>
        </form>
      )}

      {step === 'results' && result && (
        <div className="ai-results">
          <div className="ai-result-summary">
            <div className="summary-mark">
              <Sparkles size={22} />
            </div>
            <div>
              <span className="eyebrow">
                {occasion} · {weather}
                {temperature ? ` · ${temperature}°C` : ''}
              </span>
              <h3>{result.summary}</h3>
              <p>
                模型：{result.model} · 所有单品已在本地通过真实库存与洗护状态校验
              </p>
            </div>
          </div>

          {result.missingItems.length > 0 && (
            <InlineNotice tone="warning">
              衣橱可补充：{result.missingItems.join('、')}。缺少这些单品不会影响保存现有组合。
            </InlineNotice>
          )}

          <div className="ai-suggestion-list">
            {result.recommendations.map((suggestion, index) => {
              const items = suggestion.itemIds
                .map((id) => clothMap.get(id))
                .filter((cloth): cloth is NonNullable<typeof cloth> => Boolean(cloth))
              const isSaved = savedNames.includes(suggestion.name)
              const isSaving = savingId === suggestion.name
              return (
                <article className="ai-suggestion-card" key={`${suggestion.name}-${index}`}>
                  <div className="suggestion-index">0{index + 1}</div>
                  <div className="suggestion-main">
                    <div className="suggestion-title-row">
                      <div>
                        <span className="eyebrow">LOOK {index + 1}</span>
                        <h3>{suggestion.name}</h3>
                      </div>
                      <button
                        className={cx(
                          'button button-small',
                          isSaved ? 'button-success' : 'button-primary'
                        )}
                        disabled={isSaved || isSaving}
                        onClick={() => void saveSuggestion(suggestion)}
                      >
                        {isSaving ? (
                          <Clock3 size={16} className="spin" />
                        ) : isSaved ? (
                          <Check size={16} />
                        ) : (
                          <Save size={16} />
                        )}
                        {isSaved ? '已保存' : '保存这套'}
                      </button>
                    </div>
                    <div className="suggestion-items">
                      {items.map((cloth) => (
                        <div className="suggestion-item" key={cloth.id}>
                          <GarmentVisual cloth={cloth} variant="thumb" />
                          <div>
                            <strong>{cloth.name}</strong>
                            <span>
                              {cloth.category} · {cloth.color}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="suggestion-reasons">
                      <div>
                        <span>为什么适合你</span>
                        <p>{suggestion.whyItWorks}</p>
                      </div>
                      <div>
                        <span>搭配方法</span>
                        <p>{suggestion.stylingNote}</p>
                      </div>
                    </div>
                    <div className="suggestion-fit-row">
                      <span>
                        <b>天气</b> {suggestion.weatherFit}
                      </span>
                      <span>
                        <b>场景</b> {suggestion.occasionFit}
                      </span>
                    </div>
                    {suggestion.missingSuggestion && (
                      <div className="suggestion-missing">
                        可补充：{suggestion.missingSuggestion}
                      </div>
                    )}
                  </div>
                </article>
              )
            })}
          </div>

          <div className="ai-result-footer">
            <button
              className="button button-secondary"
              onClick={() => void generate()}
            >
              <RefreshCw size={17} />
              重新生成
            </button>
            <button
              className="button button-ghost"
              onClick={() => {
                setStep('form')
                setError('')
              }}
            >
              <ChevronLeft size={17} />
              修改条件
            </button>
            <button className="button button-ink" onClick={onClose}>
              完成
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

function ShirtMiniIcon(): JSX.Element {
  return (
    <span className="ai-inventory-icon">
      <Sparkles size={18} />
    </span>
  )
}

