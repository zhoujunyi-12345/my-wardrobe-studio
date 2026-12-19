import type {
  AiOutfitResult,
  AiOutfitSuggestion,
  BackupPayload,
  Clothes,
  DeclutterCandidate,
  LaundryStatus,
  Outfit,
  WardrobeStats
} from './types'

export const CLOTHES_CATEGORIES = [
  '上装',
  '下装',
  '连衣裙',
  '外套',
  '鞋履',
  '包袋',
  '配饰',
  '其他'
] as const

export const OCCASIONS = [
  '上课',
  '通勤',
  '约会',
  '面试',
  '运动',
  '旅行',
  '聚餐',
  '休闲',
  '正式活动',
  '其他'
] as const

export const WEATHERS = ['晴天', '多云', '阴天', '雨天', '雪天', '大风'] as const

export const DEFAULT_AI_BASE_URL = 'https://api.deepseek.com'
export const DEFAULT_AI_MODEL = 'deepseek-chat'

const COLOR_HEX: Record<string, string> = {
  黑色: '#242220',
  碳黑: '#33302C',
  白色: '#F4EFE5',
  米白: '#E9DFCD',
  米色: '#D9C6A5',
  奶油: '#EFE2C4',
  灰色: '#918E88',
  浅灰: '#C8C5BE',
  深灰: '#55534F',
  藏蓝: '#28364F',
  藏青色: '#28364F',
  蓝色: '#47709A',
  浅蓝: '#9CBBD2',
  牛仔蓝: '#56728E',
  红色: '#C94232',
  酒红: '#7D2D3A',
  粉色: '#DCA6A2',
  浅粉: '#F0CBC7',
  绿色: '#637D5C',
  橄榄绿: '#70744D',
  薄荷绿: '#A9C8B5',
  卡其: '#B49D75',
  棕色: '#79583F',
  咖啡色: '#624737',
  驼色: '#B88E62',
  黄色: '#D8AE47',
  紫色: '#79638E',
  橙色: '#D87A3D',
  杏色: '#E2C6A0',
  条纹: '#B7A998',
  格纹: '#978777'
}

export function colorToHex(color: string): string {
  const normalized = color.trim()
  const direct = COLOR_HEX[normalized]
  if (direct) return direct
  const partial = Object.entries(COLOR_HEX).find(([name]) => normalized.includes(name))
  if (partial) return partial[1]

  let hash = 0
  for (const char of normalized || '自然色') {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  }
  const hue = hash % 360
  return `hsl(${hue} 28% 58%)`
}

export function getLaundryStatus(cloth: Pick<Clothes, 'isDirty' | 'laundryStartedAt'>): LaundryStatus {
  if (!cloth.isDirty) return 'clean'
  return cloth.laundryStartedAt ? 'washing' : 'to_wash'
}

export function toDateOnly(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return date
}

export function daysSince(dateValue: string, now: Date = new Date()): number {
  const date = parseDateOnly(dateValue)
  if (!date) return 0
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.max(0, Math.floor((todayUtc - date.getTime()) / 86_400_000))
}

export function isDeclutterCandidate(cloth: Clothes, now: Date = new Date()): boolean {
  const referenceDate = cloth.lastWornAt ?? cloth.purchaseDate
  return daysSince(referenceDate, now) > 365
}

export function getDeclutterCandidates(clothes: Clothes[], now: Date = new Date()): DeclutterCandidate[] {
  return clothes
    .filter((cloth) => isDeclutterCandidate(cloth, now))
    .map((cloth) => {
      const referenceDate = cloth.lastWornAt ?? cloth.purchaseDate
      const costPerWear = cloth.wearCount > 0 ? cloth.price / cloth.wearCount : null
      return {
        ...cloth,
        daysUnused: daysSince(referenceDate, now),
        neverWorn: !cloth.lastWornAt && cloth.wearCount === 0,
        costPerWear
      }
    })
    .sort((a, b) => b.daysUnused - a.daysUnused)
}

export function getWardrobeStats(clothes: Clothes[], now: Date = new Date()): WardrobeStats {
  const totalCount = clothes.length
  const totalSpend = clothes.reduce((sum, cloth) => sum + cloth.price, 0)
  const totalWearCount = clothes.reduce((sum, cloth) => sum + cloth.wearCount, 0)
  const toWashCount = clothes.filter((cloth) => getLaundryStatus(cloth) === 'to_wash').length
  const washingCount = clothes.filter((cloth) => getLaundryStatus(cloth) === 'washing').length

  return {
    totalCount,
    totalSpend,
    totalWearCount,
    averageCostPerWear: totalWearCount > 0 ? totalSpend / totalWearCount : null,
    cleanCount: totalCount - toWashCount - washingCount,
    toWashCount,
    washingCount,
    dormantCount: getDeclutterCandidates(clothes, now).length
  }
}

export function filterOutfits(
  outfits: Outfit[],
  filters: { occasion?: string; weather?: string }
): Outfit[] {
  return outfits.filter((outfit) => {
    if (filters.occasion && filters.occasion !== '全部场景' && outfit.occasion !== filters.occasion) {
      return false
    }
    if (filters.weather && filters.weather !== '全部天气' && outfit.weather !== filters.weather) {
      return false
    }
    return true
  })
}

function pickRandom<T>(items: T[], rng: () => number): T | undefined {
  if (items.length === 0) return undefined
  return items[Math.floor(rng() * items.length)]
}

export function buildRandomOutfit(clothes: Clothes[], rng: () => number = Math.random): {
  itemIds: string[]
  missing: string[]
  note: string
} {
  const available = clothes.filter((cloth) => getLaundryStatus(cloth) === 'clean')
  if (available.length === 0) {
    throw new Error('衣柜里暂时没有可穿的干净衣物，请先完成洗衣或添加衣物。')
  }

  const byCategory = (category: string): Clothes[] =>
    available.filter((cloth) => cloth.category === category)
  const tops = byCategory('上装')
  const bottoms = byCategory('下装')
  const dresses = byCategory('连衣裙')
  const shoes = byCategory('鞋履')
  const outerwear = byCategory('外套')
  const bags = byCategory('包袋')
  const accessories = byCategory('配饰')
  const other = byCategory('其他')

  const chosen: Clothes[] = []
  const missing: string[] = []

  if (dresses.length > 0 && (tops.length === 0 || bottoms.length === 0 || rng() < 0.38)) {
    const dress = pickRandom(dresses, rng)
    if (dress) chosen.push(dress)
  } else {
    const top = pickRandom(tops, rng) ?? pickRandom(other, rng)
    const bottom = pickRandom(bottoms, rng)
    if (top) chosen.push(top)
    else missing.push('上装')
    if (bottom) chosen.push(bottom)
    else missing.push('下装')
    if (!top && !bottom) {
      const dressFallback = pickRandom(dresses, rng)
      if (dressFallback) chosen.push(dressFallback)
    }
  }

  const optionalPicks = [
    { pool: shoes, label: '鞋履' },
    { pool: outerwear, label: '外套' },
    { pool: bags, label: '包袋' },
    { pool: accessories, label: '配饰' }
  ]
  for (const { pool, label } of optionalPicks) {
    const item = pickRandom(pool, rng)
    if (item) chosen.push(item)
    else if (label === '鞋履') missing.push(label)
  }

  const unique = [...new Map(chosen.map((cloth) => [cloth.id, cloth])).values()]
  if (unique.length === 0) {
    const fallback = pickRandom(available, rng)
    if (fallback) unique.push(fallback)
  }

  return {
    itemIds: unique.map((cloth) => cloth.id),
    missing: [...new Set(missing)],
    note: missing.length
      ? `这是从干净衣物中随机挑选的组合。衣柜里暂时缺少：${missing.join('、')}。`
      : '这是从干净衣物中随机挑选的完整组合，可直接保存或继续调整。'
  }
}

export function validateClothFields(input: {
  name?: unknown
  category?: unknown
  color?: unknown
  price?: unknown
  purchaseDate?: unknown
  wearCount?: unknown
  lastWornAt?: unknown
}): string[] {
  const errors: string[] = []
  if (typeof input.name !== 'string' || !input.name.trim()) errors.push('请填写衣物名称')
  else if (input.name.trim().length > 60) errors.push('衣物名称不能超过 60 个字')
  if (typeof input.category !== 'string' || !input.category.trim()) errors.push('请选择衣物分类')
  if (typeof input.color !== 'string' || !input.color.trim()) errors.push('请填写衣物颜色')
  if (typeof input.price !== 'number' || !Number.isFinite(input.price) || input.price < 0) {
    errors.push('价格必须是大于或等于 0 的数字')
  }
  if (typeof input.purchaseDate !== 'string' || !parseDateOnly(input.purchaseDate)) {
    errors.push('请选择有效的购买日期')
  }
  if (
    typeof input.wearCount !== 'number' ||
    !Number.isInteger(input.wearCount) ||
    input.wearCount < 0
  ) {
    errors.push('穿着次数必须是非负整数')
  }
  if (
    input.lastWornAt !== null &&
    input.lastWornAt !== undefined &&
    (typeof input.lastWornAt !== 'string' || !parseDateOnly(input.lastWornAt))
  ) {
    errors.push('上次穿着日期格式无效')
  }
  return errors
}

export function validateAiOutfitResult(
  raw: unknown,
  availableClothes: Clothes[],
  recommendationId: string,
  model: string
): AiOutfitResult {
  if (!raw || typeof raw !== 'object') throw new Error('AI 返回的内容不是有效对象')
  const candidate = raw as Record<string, unknown>
  const rawRecommendations = Array.isArray(candidate.recommendations)
    ? candidate.recommendations
    : []
  const allowed = new Map(
    availableClothes
      .filter((cloth) => getLaundryStatus(cloth) === 'clean')
      .map((cloth) => [cloth.id, cloth])
  )

  const recommendations: AiOutfitSuggestion[] = []
  for (const entry of rawRecommendations.slice(0, 3)) {
    if (!entry || typeof entry !== 'object') continue
    const item = entry as Record<string, unknown>
    const rawIds = Array.isArray(item.itemIds) ? item.itemIds : []
    const itemIds = [
      ...new Set(
        rawIds
          .filter((id): id is string => typeof id === 'string')
          .filter((id) => allowed.has(id))
      )
    ]
    if (itemIds.length === 0) continue

    const text = (key: string, fallback: string): string =>
      typeof item[key] === 'string' && item[key].trim() ? item[key].trim() : fallback

    recommendations.push({
      name: text('name', `造型提案 ${recommendations.length + 1}`).slice(0, 60),
      occasion: text('occasion', '日常'),
      weather: text('weather', '适宜'),
      itemIds,
      stylingNote: text('stylingNote', '用现有单品完成简洁搭配。'),
      whyItWorks: text('whyItWorks', '颜色与品类之间保持了平衡。'),
      weatherFit: text('weatherFit', '请结合实时体感增减外套。'),
      occasionFit: text('occasionFit', '适合所选使用场景。'),
      missingSuggestion: text('missingSuggestion', '')
    })
  }

  if (recommendations.length === 0) {
    throw new Error('AI 没有返回衣柜中真实存在且可穿的衣物组合，请重新生成')
  }

  return {
    recommendationId,
    summary:
      typeof candidate.summary === 'string' && candidate.summary.trim()
        ? candidate.summary.trim()
        : '已根据你的衣物、场景与天气生成造型提案。',
    recommendations,
    missingItems: Array.isArray(candidate.missingItems)
      ? candidate.missingItems.filter((item): item is string => typeof item === 'string').slice(0, 6)
      : [],
    model
  }
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== 'object') throw new Error('备份文件内容为空或格式不正确')
  const payload = raw as Partial<BackupPayload>
  if (payload.app !== 'my-wardrobe') throw new Error('这不是「我的衣柜」导出的备份文件')
  if (payload.schemaVersion !== 1) throw new Error('暂不支持该备份版本')
  if (typeof payload.exportedAt !== 'string' || !payload.exportedAt) {
    throw new Error('备份缺少导出时间')
  }
  if (!payload.data || typeof payload.data !== 'object') throw new Error('备份中缺少 data 数据')
  const data = payload.data as Partial<BackupPayload['data']>
  if (!Array.isArray(data.clothes) || !Array.isArray(data.outfits)) {
    throw new Error('备份中的衣物或搭配数据格式不正确')
  }
  if (!Array.isArray(data.outfitClothes) || !Array.isArray(data.aiRecommendations)) {
    throw new Error('备份中的关联数据格式不正确')
  }
  if (data.clothes.length > 20_000 || data.outfits.length > 20_000) {
    throw new Error('备份数据量超过当前版本支持范围')
  }

  const clothIds = new Set<string>()
  for (const cloth of data.clothes) {
    const errors = validateClothFields(cloth)
    if (typeof cloth.id !== 'string' || !cloth.id || clothIds.has(cloth.id)) {
      errors.push('衣物 ID 缺失或重复')
    }
    if (typeof cloth.isDirty !== 'boolean') errors.push('是否待洗字段无效')
    if (
      cloth.laundryStartedAt !== null &&
      typeof cloth.laundryStartedAt !== 'string'
    ) {
      errors.push('清洗开始时间字段无效')
    }
    if (cloth.imageData !== null && typeof cloth.imageData !== 'string') {
      errors.push('衣物图片字段无效')
    }
    if (typeof cloth.notes !== 'string') errors.push('衣物备注字段无效')
    if (typeof cloth.createdAt !== 'string' || typeof cloth.updatedAt !== 'string') {
      errors.push('衣物时间戳字段无效')
    }
    if (errors.length) throw new Error(`衣物数据无效：${errors[0]}`)
    clothIds.add(cloth.id)
  }

  const outfitIds = new Set<string>()
  let expectedRelations = 0
  for (const outfit of data.outfits) {
    if (
      !outfit ||
      typeof outfit.id !== 'string' ||
      !outfit.id ||
      outfitIds.has(outfit.id) ||
      typeof outfit.name !== 'string' ||
      !outfit.name.trim() ||
      typeof outfit.occasion !== 'string' ||
      !outfit.occasion.trim() ||
      typeof outfit.weather !== 'string' ||
      !outfit.weather.trim() ||
      typeof outfit.aiGenerated !== 'boolean' ||
      typeof outfit.aiNote !== 'string' ||
      typeof outfit.createdAt !== 'string' ||
      typeof outfit.updatedAt !== 'string' ||
      !Array.isArray(outfit.clothesIds) ||
      outfit.clothesIds.some((id) => typeof id !== 'string' || !clothIds.has(id)) ||
      new Set(outfit.clothesIds).size !== outfit.clothesIds.length
    ) {
      throw new Error(`搭配数据无效：${outfit?.name ?? '未命名搭配'}`)
    }
    outfitIds.add(outfit.id)
    expectedRelations += outfit.clothesIds.length
  }

  const relationKeys = new Set<string>()
  for (const relation of data.outfitClothes) {
    if (
      !relation ||
      !outfitIds.has(relation.outfitId) ||
      !clothIds.has(relation.clothesId) ||
      !Number.isInteger(relation.sortOrder) ||
      relation.sortOrder < 0
    ) {
      throw new Error('备份中的搭配关联记录无效')
    }
    const key = `${relation.outfitId}:${relation.clothesId}`
    if (relationKeys.has(key)) throw new Error('备份中的搭配关联记录重复')
    relationKeys.add(key)
  }
  if (relationKeys.size !== expectedRelations) {
    throw new Error('备份中的搭配与衣物关联关系不完整')
  }
  for (const outfit of data.outfits) {
    for (const clothesId of outfit.clothesIds) {
      if (!relationKeys.has(`${outfit.id}:${clothesId}`)) {
        throw new Error('备份中的搭配与衣物关联关系不完整')
      }
    }
  }

  const aiIds = new Set<string>()
  for (const record of data.aiRecommendations) {
    if (
      !record ||
      typeof record.id !== 'string' ||
      !record.id ||
      aiIds.has(record.id) ||
      !['outfit', 'declutter'].includes(record.kind) ||
      typeof record.requestSummary !== 'string' ||
      typeof record.requestJson !== 'string' ||
      (record.responseJson !== null && typeof record.responseJson !== 'string') ||
      !['success', 'error'].includes(record.status) ||
      (record.errorMessage !== null && typeof record.errorMessage !== 'string') ||
      (record.acceptedOutfitId !== null && !outfitIds.has(record.acceptedOutfitId)) ||
      typeof record.createdAt !== 'string'
    ) {
      throw new Error('备份中的 AI 建议记录无效')
    }
    aiIds.add(record.id)
  }

  return payload as BackupPayload
}
