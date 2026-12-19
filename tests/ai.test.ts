import { afterEach, describe, expect, it, vi } from 'vitest'
import { getDeclutterAdvice, recommendOutfits, type AiConfig } from '../src/main/ai'
import { WardrobeDatabase } from '../src/main/database'

const databases: WardrobeDatabase[] = []

function createDb(): WardrobeDatabase {
  const db = new WardrobeDatabase(':memory:')
  databases.push(db)
  return db
}

function mockModelResponse(payload: unknown, status = 200): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => {
    const body =
      status >= 200 && status < 300
        ? { choices: [{ message: { content: JSON.stringify(payload) } }] }
        : payload
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' }
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
  while (databases.length) databases.pop()?.close()
})

describe('AI 穿搭核心流程（模拟模型接口）', () => {
  it('只发送干净衣物，校验模型返回并把采纳结果关联到已保存搭配', async () => {
    const db = createDb()
    const top = db.createClothes({
      name: '白色衬衫',
      category: '上装',
      color: '白色',
      price: 129,
      purchaseDate: '2026-01-01',
      wearCount: 4,
      lastWornAt: '2026-11-01',
      imageData: null,
      notes: ''
    })
    const bottom = db.createClothes({
      name: '藏蓝牛仔裤',
      category: '下装',
      color: '藏蓝',
      price: 229,
      purchaseDate: '2026-01-01',
      wearCount: 8,
      lastWornAt: '2026-11-02',
      imageData: null,
      notes: ''
    })
    const dirty = db.createClothes({
      name: '正在洗的外套',
      category: '外套',
      color: '黑色',
      price: 399,
      purchaseDate: '2026-01-01',
      wearCount: 3,
      lastWornAt: '2026-11-03',
      imageData: null,
      notes: ''
    })
    db.setLaundryStatus(dirty.id, 'to_wash')

    const fetchMock = mockModelResponse({
      summary: '用白衬衫和牛仔裤保持清爽比例',
      recommendations: [
        {
          name: '清爽图书馆',
          occasion: '上课',
          weather: '多云',
          itemIds: [top.id, bottom.id, dirty.id, '虚构单品'],
          stylingNote: '把衬衫前摆塞进裤腰',
          whyItWorks: '白与藏蓝干净利落',
          weatherFit: '18°C 叠穿舒适',
          occasionFit: '适合长时间上课',
          missingSuggestion: '可加一件浅色针织开衫'
        }
      ],
      missingItems: ['针织开衫']
    })
    const config: AiConfig = {
      baseUrl: 'https://mock.deepseek.local',
      apiKey: 'test-key-12345678',
      model: 'mock-model'
    }
    const result = await recommendOutfits(db, config, {
      occasion: '上课',
      weather: '多云',
      temperature: 18,
      stylePreference: '简约干净',
      additionalNotes: '要走路'
    })

    expect(fetchMock).toHaveBeenCalledOnce()
    const requestInit = fetchMock.mock.calls[0]?.[1] as RequestInit
    const requestBody = JSON.parse(String(requestInit.body)) as {
      messages: Array<{ role: string; content: string }>
    }
    const userPrompt = requestBody.messages.find((message) => message.role === 'user')?.content ?? ''
    expect(userPrompt).toContain('白色衬衫')
    expect(userPrompt).toContain('藏蓝牛仔裤')
    expect(userPrompt).not.toContain('正在洗的外套')
    expect(result.recommendations[0]?.itemIds).toEqual([top.id, bottom.id])
    expect(result.recommendations[0]?.itemIds).not.toContain(dirty.id)

    const saved = db.createOutfit({
      name: result.recommendations[0]!.name,
      occasion: '上课',
      weather: '多云',
      clothesIds: result.recommendations[0]!.itemIds,
      aiGenerated: true,
      aiNote: result.recommendations[0]!.whyItWorks,
      sourceRecommendationId: result.recommendationId
    })
    const log = db.listAiRecommendations()[0]
    expect(log?.status).toBe('success')
    expect(log?.acceptedOutfitId).toBe(saved.id)
  })

  it('把 API 错误转换为中文提示并保留失败日志', async () => {
    const db = createDb()
    db.createClothes({
      name: '白色衬衫',
      category: '上装',
      color: '白色',
      price: 129,
      purchaseDate: '2026-01-01',
      wearCount: 4,
      lastWornAt: '2026-11-01',
      imageData: null,
      notes: ''
    })
    mockModelResponse({ error: { message: 'invalid api key' } }, 401)

    await expect(
      recommendOutfits(
        db,
        { baseUrl: 'https://mock.deepseek.local', apiKey: 'wrong-key-123456', model: 'mock-model' },
        {
          occasion: '上课',
          weather: '多云',
          temperature: null,
          stylePreference: '',
          additionalNotes: ''
        }
      )
    ).rejects.toThrow('AI 密钥无效或没有访问权限')
    const log = db.listAiRecommendations()[0]
    expect(log?.status).toBe('error')
    expect(log?.acceptedOutfitId).toBeNull()
    expect(log?.errorMessage).toContain('AI 密钥无效')
  })

  it('网络中断时给出明确提示且不崩溃', async () => {
    const db = createDb()
    db.createClothes({
      name: '白色衬衫',
      category: '上装',
      color: '白色',
      price: 129,
      purchaseDate: '2026-01-01',
      wearCount: 4,
      lastWornAt: '2026-11-01',
      imageData: null,
      notes: ''
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed')
      })
    )

    await expect(
      recommendOutfits(
        db,
        { baseUrl: 'https://mock.deepseek.local', apiKey: 'test-key-12345678', model: 'mock-model' },
        {
          occasion: '上课',
          weather: '阴天',
          temperature: 12,
          stylePreference: '简约',
          additionalNotes: ''
        }
      )
    ).rejects.toThrow('无法连接 AI 服务')
    expect(db.listAiRecommendations()[0]).toMatchObject({
      status: 'error',
      acceptedOutfitId: null
    })
  })

  it('断舍离建议只保留真实候选衣物 ID', async () => {
    const db = createDb()
    const old = db.createClothes({
      name: '尘封的旧卫衣',
      category: '上装',
      color: '灰色',
      price: 149,
      purchaseDate: '2025-01-01',
      wearCount: 1,
      lastWornAt: '2025-02-01',
      imageData: null,
      notes: ''
    })
    mockModelResponse({
      headline: '先处理长期闲置',
      summary: '旧卫衣可以重新评估使用场景',
      actions: [
        {
          title: '先试穿一次',
          detail: '本周安排一次试穿，确认舒适度和搭配空间。',
          clothingIds: [old.id, 'not-real']
        }
      ]
    })

    const result = await getDeclutterAdvice(db, {
      baseUrl: 'https://mock.deepseek.local',
      apiKey: 'test-key-12345678',
      model: 'mock-model'
    })
    expect(result.actions[0]?.clothingIds).toEqual([old.id])
  })
})
