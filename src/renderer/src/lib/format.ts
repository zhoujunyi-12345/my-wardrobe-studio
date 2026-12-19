import { parseDateOnly, toDateOnly } from '@shared/domain'

export function formatCurrency(value: number, digits = 0): string {
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(Number.isFinite(value) ? value : 0)
}

export function formatDate(value: string | null, fallback = '尚未记录'): string {
  if (!value) return fallback
  const date = parseDateOnly(value.slice(0, 10))
  if (!date) return fallback
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  }).format(date)
}

export function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}

export function formatTodayLong(date = new Date()): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long'
  }).format(date)
}

export function todayInputValue(): string {
  return toDateOnly()
}

export function getErrorMessage(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '操作失败，请稍后重试'
  return raw
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim()
}

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('请选择 JPG、PNG 或 WebP 图片'))
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('原始图片不能超过 10MB'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取图片失败，请重新选择'))
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => reject(new Error('图片无法解析，请换一张图片'))
      image.onload = () => {
        const maxSide = 960
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
        const width = Math.max(1, Math.round(image.width * scale))
        const height = Math.max(1, Math.round(image.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        if (!context) {
          reject(new Error('当前设备无法处理图片'))
          return
        }
        context.fillStyle = '#f4efe5'
        context.fillRect(0, 0, width, height)
        context.drawImage(image, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.8))
      }
      image.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

