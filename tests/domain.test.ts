import { describe, expect, it } from 'vitest'
import {
  buildRandomOutfit,
  filterOutfits,
  getDeclutterCandidates,
  getLaundryStatus,
  getWardrobeStats,
  validateAiOutfitResult,
  validateBackupPayload
} from '../src/shared/domain'
import type { BackupPayload, Clothes, Outfit } from '../src/shared/types'

const NOW = new Date(2026, 11, 19, 12, 0, 0)

function makeCloth(overrides: Partial<Clothes> = {}): Clothes {
  return {
    id: overrides.id ?? 'cloth-1',
    name: '燕麦色针织开衫',
    category: '上装',
    color: '米色',
    price: 199,
    purchaseDate: '2026-01-01',
    wearCount: 10,
    lastWornAt: '2026-12-01',
    isDirty: false,
    laundryStartedAt: null,
    imageData: null,
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides
  }
}

function makeOutfit(overrides: Partial<Outfit> = {}): Outfit {
  return {
    id: 'outfit-1',
    name: '图书馆通勤',
    occasion: '上课',
    weather: '多云',
    aiGenerated: false,
    aiNote: '',
    clothesIds: ['cloth-1'],
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides
  }
}

describe('衣橱领域规则', () => {
  it('区分干净、待洗与清洗中三种状态', () => {
    expect(getLaundryStatus(makeCloth())).toBe('clean')
    expect(getLaundryStatus(makeCloth({ isDirty: true }))).toBe('to_wash')
    expect(
      getLaundryStatus(makeCloth({ isDirty: true, laundryStartedAt: '2026-12-19T08:00:00.000Z' }))
    ).toBe('washing')
  })

  it('只把超过 365 天未穿或购入超过 365 天且从未穿过的衣物列为候选', () => {
    const clothes = [
      makeCloth({ id: 'recent', name: '最近穿过', lastWornAt: '2026-11-01' }),
      makeCloth({ id: 'old', name: '沉睡外套', lastWornAt: '2025-10-01', category: '外套' }),
      makeCloth({
        id: 'never',
        name: '未穿新衣',
        wearCount: 0,
        lastWornAt: null,
        purchaseDate: '2025-01-01'
      }),
      makeCloth({
        id: 'new-never',
        name: '刚买未穿',
        wearCount: 0,
        lastWornAt: null,
        purchaseDate: '2026-11-01'
      })
    ]
    const candidates = getDeclutterCandidates(clothes, NOW)
    expect(candidates.map((item) => item.id)).toEqual(['never', 'old'])
    expect(candidates.find((item) => item.id === 'never')?.neverWorn).toBe(true)
  })

  it('准确统计总数、花费、穿着次数与洗护数量', () => {
    const clothes = [
      makeCloth({ id: 'a', price: 100, wearCount: 4 }),
      makeCloth({ id: 'b', price: 300, wearCount: 2, isDirty: true }),
      makeCloth({
        id: 'c',
        price: 200,
        wearCount: 0,
        isDirty: true,
        laundryStartedAt: '2026-12-19T10:00:00.000Z'
      })
    ]
    const stats = getWardrobeStats(clothes, NOW)
    expect(stats.totalCount).toBe(3)
    expect(stats.totalSpend).toBe(600)
    expect(stats.totalWearCount).toBe(6)
    expect(stats.averageCostPerWear).toBe(100)
    expect(stats.cleanCount).toBe(1)
    expect(stats.toWashCount).toBe(1)
    expect(stats.washingCount).toBe(1)
  })
})

describe('随机搭配与 AI 结果校验', () => {
  it('随机搭配不会选择待洗或清洗中的衣物', () => {
    const clothes = [
      makeCloth({ id: 'top', category: '上装' }),
      makeCloth({ id: 'bottom', category: '下装' }),
      makeCloth({ id: 'shoe', category: '鞋履' }),
      makeCloth({ id: 'dirty-top', category: '上装', isDirty: true })
    ]
    const combos = Array.from({ length: 30 }, () => buildRandomOutfit(clothes, () => 0.1))
    for (const combo of combos) {
      expect(combo.itemIds).not.toContain('dirty-top')
      expect(combo.itemIds).toEqual(expect.arrayContaining(['top', 'bottom', 'shoe']))
    }
  })

  it('AI 结果会剔除不存在或已不可穿的 ID，禁止幻觉单品', () => {
    const clean = [
      makeCloth({ id: 'clean-1', category: '上装' }),
      makeCloth({ id: 'clean-2', category: '下装' })
    ]
    const result = validateAiOutfitResult(
      {
        summary: '清爽组合',
        recommendations: [
          {
            name: '清爽上课',
            occasion: '上课',
            weather: '多云',
            itemIds: ['clean-1', 'clean-2', 'hallucinated-id'],
            whyItWorks: '色彩干净',
            stylingNote: '塞一角衣摆'
          },
          {
            name: '无效组合',
            itemIds: ['hallucinated-id']
          }
        ],
        missingItems: ['外套']
      },
      clean,
      'rec-1',
      'deepseek-chat'
    )
    expect(result.recommendations).toHaveLength(1)
    expect(result.recommendations[0]?.itemIds).toEqual(['clean-1', 'clean-2'])
    expect(result.missingItems).toEqual(['外套'])
  })

  it('AI 没有返回真实可用组合时抛出清晰错误', () => {
    expect(() =>
      validateAiOutfitResult(
        { recommendations: [{ name: '虚构造型', itemIds: ['missing'] }] },
        [makeCloth({ id: 'clean-1' })],
        'rec-2',
        'deepseek-chat'
      )
    ).toThrow('没有返回衣柜中真实存在且可穿的衣物组合')
  })
})

describe('搭配筛选与备份校验', () => {
  it('按场景与天气筛选已保存搭配', () => {
    const outfits = [
      makeOutfit({ id: 'class', occasion: '上课', weather: '多云' }),
      makeOutfit({ id: 'date', occasion: '约会', weather: '晴天' })
    ]
    expect(filterOutfits(outfits, { occasion: '上课' }).map((item) => item.id)).toEqual(['class'])
    expect(filterOutfits(outfits, { weather: '晴天' }).map((item) => item.id)).toEqual(['date'])
  })

  it('接受完整备份并拒绝失效的关联关系', () => {
    const cloth = makeCloth({ id: 'c1' })
    const outfit = makeOutfit({ id: 'o1', clothesIds: ['c1'] })
    const valid: BackupPayload = {
      app: 'my-wardrobe',
      schemaVersion: 1,
      exportedAt: '2026-12-19T00:00:00.000Z',
      data: {
        clothes: [cloth],
        outfits: [outfit],
        outfitClothes: [{ outfitId: 'o1', clothesId: 'c1', sortOrder: 0 }],
        aiRecommendations: []
      }
    }
    expect(validateBackupPayload(valid)).toBe(valid)

    const invalid = {
      ...valid,
      data: {
        ...valid.data,
        outfitClothes: [{ outfitId: 'o1', clothesId: 'not-found', sortOrder: 0 }]
      }
    }
    expect(() => validateBackupPayload(invalid)).toThrow('搭配关联记录无效')
  })
})

