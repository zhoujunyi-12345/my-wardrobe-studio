import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent
} from 'react'
import { Camera, ImagePlus, LoaderCircle, Trash2, Upload } from 'lucide-react'
import {
  CLOTHES_CATEGORIES,
  colorToHex,
  validateClothFields
} from '@shared/domain'
import type { Clothes, ClothInput } from '@shared/types'
import { useApp } from '@/context/AppContext'
import {
  getErrorMessage,
  readImageAsDataUrl,
  todayInputValue
} from '@/lib/format'
import { InlineNotice } from './Feedback'
import { Modal } from './Modal'

const COLOR_SUGGESTIONS = [
  '黑色',
  '白色',
  '米色',
  '灰色',
  '藏蓝',
  '蓝色',
  '红色',
  '酒红',
  '粉色',
  '绿色',
  '卡其',
  '棕色',
  '驼色',
  '黄色',
  '紫色'
]

interface ClothFormModalProps {
  open: boolean
  cloth: Clothes | null
  onClose: () => void
  onSaved?: () => void
}

export function ClothFormModal({
  open,
  cloth,
  onClose,
  onSaved
}: ClothFormModalProps): JSX.Element {
  const { refresh, notify } = useApp()
  const fileInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('上装')
  const [color, setColor] = useState('米色')
  const [price, setPrice] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(todayInputValue())
  const [wearCount, setWearCount] = useState('0')
  const [lastWornAt, setLastWornAt] = useState('')
  const [notes, setNotes] = useState('')
  const [imageData, setImageData] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [processingImage, setProcessingImage] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(cloth?.name ?? '')
    setCategory(cloth?.category ?? '上装')
    setColor(cloth?.color ?? '米色')
    setPrice(cloth ? String(cloth.price) : '')
    setPurchaseDate(cloth?.purchaseDate ?? todayInputValue())
    setWearCount(cloth ? String(cloth.wearCount) : '0')
    setLastWornAt(cloth?.lastWornAt ?? '')
    setNotes(cloth?.notes ?? '')
    setImageData(cloth?.imageData ?? null)
    setError('')
    setSaving(false)
    setProcessingImage(false)
  }, [open, cloth])

  const swatch = useMemo(() => colorToHex(color || '米色'), [color])

  const handleFile = async (file: File | undefined): Promise<void> => {
    if (!file) return
    setProcessingImage(true)
    setError('')
    try {
      setImageData(await readImageAsDataUrl(file))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setProcessingImage(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setError('')
    if (!price.trim()) {
      setError('请填写购入价格；如果无需记录金额，可以填写 0')
      return
    }
    if (!wearCount.trim()) {
      setError('请填写累计穿着次数；尚未穿过可以填写 0')
      return
    }
    const parsedPrice = Number(price)
    const parsedWearCount = Number(wearCount)
    const input: ClothInput = {
      name: name.trim(),
      category,
      color: color.trim(),
      price: parsedPrice,
      purchaseDate,
      wearCount: parsedWearCount,
      lastWornAt: lastWornAt || null,
      imageData,
      notes: notes.trim()
    }
    const errors = validateClothFields(input)
    if (errors.length) {
      setError(errors[0] ?? '请检查表单内容')
      return
    }

    setSaving(true)
    try {
      if (cloth) {
        await window.wardrobe.clothes.update(cloth.id, input)
        notify(`已更新「${input.name}」`)
      } else {
        await window.wardrobe.clothes.create(input)
        notify(`「${input.name}」已加入衣橱`)
      }
      await refresh(true)
      onSaved?.()
      onClose()
    } catch (err) {
      setError(getErrorMessage(err))
      notify('保存衣物失败，请查看表单提示', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={cloth ? '编辑衣物档案' : '添加一件衣物'}
      eyebrow={cloth ? 'CLOSET EDIT' : 'NEW GARMENT'}
      description={
        cloth
          ? '更新材质观感、价格与穿着记录，搭配建议会使用最新信息。'
          : '先建立准确档案，后续的洗衣、搭配与断舍离统计都会自动更新。'
      }
      size="lg"
      onClose={() => !saving && onClose()}
    >
      <form onSubmit={(event) => void handleSubmit(event)} className="form-stack">
        {error && <InlineNotice tone="error">{error}</InlineNotice>}

        <div className="form-section">
          <div className="section-caption">
            <span>01</span>
            <div>
              <h3>衣物档案</h3>
              <p>名称、分类与颜色会直接用于搜索和 AI 造型判断。</p>
            </div>
          </div>
          <div className="form-grid two-columns">
            <label className="field field-span-2">
              <span>
                衣物名称 <em>*</em>
              </span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="例如：燕麦色针织开衫"
                maxLength={60}
                autoFocus
              />
            </label>
            <label className="field">
              <span>
                分类 <em>*</em>
              </span>
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                {CLOTHES_CATEGORIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>
                主色 <em>*</em>
              </span>
              <div className="color-input-row">
                <input
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  list="cloth-color-options"
                  placeholder="例如：米色"
                  maxLength={20}
                />
                <span className="color-preview" style={{ background: swatch }} title="颜色预览" />
              </div>
              <datalist id="cloth-color-options">
                {COLOR_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </label>
            <label className="field">
              <span>
                购入价格（元） <em>*</em>
              </span>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="0.00"
              />
            </label>
            <label className="field">
              <span>
                购买日期 <em>*</em>
              </span>
              <input
                type="date"
                max={todayInputValue()}
                value={purchaseDate}
                onChange={(event) => setPurchaseDate(event.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="form-section">
          <div className="section-caption">
            <span>02</span>
            <div>
              <h3>衣物照片与备注</h3>
              <p>照片会压缩后只保存在本机数据库中，备份时一并导出。</p>
            </div>
          </div>
          <div className="photo-field">
            <button
              type="button"
              className="photo-dropzone"
              style={{ '--swatch': swatch } as CSSProperties}
              onClick={() => fileInput.current?.click()}
              disabled={processingImage}
            >
              {processingImage ? (
                <LoaderCircle size={26} className="spin" />
              ) : imageData ? (
                <img src={imageData} alt="衣物照片预览" />
              ) : (
                <div className="photo-empty">
                  <span className="photo-icon">
                    <Camera size={24} />
                  </span>
                  <strong>添加衣物照片</strong>
                  <small>JPG / PNG / WebP，自动压缩保存</small>
                </div>
              )}
              {imageData && !processingImage && (
                <span className="photo-change">
                  <Upload size={15} />
                  更换照片
                </span>
              )}
            </button>
            <input
              ref={fileInput}
              className="sr-only"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => void handleFile(event.target.files?.[0])}
            />
            {imageData && (
              <button
                type="button"
                className="button button-ghost button-small"
                onClick={() => setImageData(null)}
              >
                <Trash2 size={15} />
                移除照片
              </button>
            )}
            {!imageData && (
              <div className="photo-hint">
                <ImagePlus size={18} />
                不添加照片也可以保存，系统会使用颜色色块作为封面。
              </div>
            )}
          </div>
          <label className="field">
            <span>备注</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="例如：适合叠穿、需要手洗、和米色下装很搭……"
              maxLength={300}
            />
            <small className="field-count">{notes.length}/300</small>
          </label>
        </div>

        <div className="form-section soft-section">
          <div className="section-caption">
            <span>03</span>
            <div>
              <h3>穿着记录</h3>
              <p>用于计算单次穿着成本，并识别超过一年未穿的衣物。</p>
            </div>
          </div>
          <div className="form-grid two-columns">
            <label className="field">
              <span>累计穿着次数</span>
              <input
                type="number"
                min="0"
                step="1"
                value={wearCount}
                onChange={(event) => setWearCount(event.target.value)}
              />
            </label>
            <label className="field">
              <span>上次穿着日期</span>
              <input
                type="date"
                max={todayInputValue()}
                value={lastWornAt}
                onChange={(event) => setLastWornAt(event.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="button button-ghost" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button type="submit" className="button button-primary" disabled={saving || processingImage}>
            {saving && <LoaderCircle size={17} className="spin" />}
            {cloth ? '保存修改' : '加入我的衣柜'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

