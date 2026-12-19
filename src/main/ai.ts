import { randomUUID } from 'node:crypto'
import {
  getDeclutterCandidates,
  getLaundryStatus,
  getWardrobeStats,
  validateAiOutfitResult
} from '@shared/domain'
import type {
  AiDeclutterResult,
  AiOutfitRequest,
  AiOutfitResult,
  Clothes,
  DeclutterCandidate
} from '@shared/types'
import type { WardrobeDatabase } from './database'

export interface AiConfig {
  baseUrl: string
  model: string
  apiKey: string
}

export class AiRequestError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AiRequestError'
  }
}

function normalizeEndpoint(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, '')
  if (!cleaned) throw new AiRequestError('请先在设置中填写 AI 接口地址')
  let parsed: URL
  try {
    parsed = new URL(cleaned)
  } catch {
    throw new AiRequestError('AI 接口地址格式不正确，请填写完整的 http 或 https 地址')
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    throw new AiRequestError('AI 接口地址只支持 http 或 https 协议')
  }
  if (cleaned.endsWith('/chat/completions')) return cleaned
  return `${cleaned}/chat/completions`
}

function readableHttpError(status: number, detail: string): string {
  if (status === 401 || status === 403) return 'AI 密钥无效或没有访问权限，请到设置中检查密钥'
  if (status === 402) return 'AI 账户余额不足，请充值或更换可用的 API Key'
  if (status === 404) return 'AI 接口地址或模型名称不正确，请检查设置'
  if (status === 429) return 'AI 请求过于频繁或额度已用完，请稍后再试'
  if (status >= 500) return 'AI 服务暂时不可用，请稍后重试'
  return `AI 请求失败（${status}）${detail ? `：${detail.slice(0, 160)}` : ''}`
}

async function callChatCompletion(
  config: AiConfig,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  options: { temperature?: number; maxTokens?: number; timeoutMs?: number } = {}
): Promise<string> {
  if (!config.apiKey.trim()) throw new AiRequestError('还没有配置 AI API Key，请先到设置中填写')
  const endpoint = normalizeEndpoint(config.baseUrl)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 35_000)

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`
      },
      body: JSON.stringify({
        model: config.model.trim() || 'deepseek-chat',
        messages,
        temperature: options.temperature ?? 0.65,
        max_tokens: options.maxTokens ?? 1800,
        response_format: { type: 'json_object' },
        stream: false
      }),
      signal: controller.signal
    })

    const responseText = await response.text()
    let parsed: unknown = null
    try {
      parsed = responseText ? JSON.parse(responseText) : null
    } catch {
      parsed = null
    }

    if (!response.ok) {
      const errorRecord =
        parsed && typeof parsed === 'object'
          ? (parsed as { error?: { message?: string }; message?: string })
          : null
      const detail = errorRecord?.error?.message ?? errorRecord?.message ?? ''
      throw new AiRequestError(readableHttpError(response.status, detail))
    }

    const content = (
      parsed as { choices?: Array<{ message?: { content?: string } }> } | null
    )?.choices?.[0]?.message?.content
    if (typeof content !== 'string' || !content.trim()) {
      throw new AiRequestError('AI 返回了空内容，请重新生成')
    }
    return content
  } catch (error) {
    if (error instanceof AiRequestError) throw error
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AiRequestError('AI 响应超时，请检查网络后重试；你的输入内容已保留')
    }
    throw new AiRequestError('无法连接 AI 服务，请检查网络、接口地址后重试')
  } finally {
    clearTimeout(timeout)
  }
}

function parseJsonContent(content: string): unknown {
  const withoutFence = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
  try {
    return JSON.parse(withoutFence)
  } catch {
    const start = withoutFence.indexOf('{')
    const end = withoutFence.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(withoutFence.slice(start, end + 1))
      } catch {
        // Fall through to the user-facing error.
      }
    }
    throw new AiRequestError('AI 返回的内容不是有效 JSON，请重新生成')
  }
}

function compactClothes(clothes: Clothes[]): Array<Record<string, unknown>> {
  return clothes
    .filter((cloth) => getLaundryStatus(cloth) === 'clean')
    .map((cloth) => ({
      id: cloth.id,
      name: cloth.name,
      category: cloth.category,
      color: cloth.color,
      wearCount: cloth.wearCount,
      lastWornAt: cloth.lastWornAt,
      notes: cloth.notes.slice(0, 120)
    }))
}

function recordAiFailure(
  db: WardrobeDatabase,
  id: string,
  kind: 'outfit' | 'declutter',
  requestSummary: string,
  request: unknown,
  error: unknown
): void {
  try {
    db.saveAiRecommendation({
      id,
      kind,
      requestSummary,
      requestJson: JSON.stringify(request),
      responseJson: null,
      status: 'error',
      errorMessage: error instanceof Error ? error.message.slice(0, 500) : '未知错误',
      acceptedOutfitId: null,
      createdAt: new Date().toISOString()
    })
  } catch {
    // Logging must never hide the original error from the user.
  }
}

export async function recommendOutfits(
  db: WardrobeDatabase,
  config: AiConfig,
  request: AiOutfitRequest
): Promise<AiOutfitResult> {
  const cleanClothes = db.listClothes().filter((cloth) => getLaundryStatus(cloth) === 'clean')
  const recommendationId = randomUUID()
  const temperatureText =
    request.temperature === null ? '未指定' : `${request.temperature}°C`
  const requestSummary = `${request.occasion} · ${request.weather} · ${temperatureText} · ${
    request.stylePreference || '自然风格'
  }`
  const requestContext = {
    occasion: request.occasion,
    weather: request.weather,
    temperature: request.temperature,
    stylePreference: request.stylePreference,
    additionalNotes: request.additionalNotes,
    inventory: compactClothes(cleanClothes)
  }

  try {
    if (request.occasion.trim().length < 1) throw new AiRequestError('请选择穿搭场景')
    if (request.weather.trim().length < 1) throw new AiRequestError('请选择天气')
    if (cleanClothes.length === 0) {
      throw new AiRequestError('衣柜里暂时没有可穿的干净衣物，请先完成洗衣或添加衣物')
    }

    const systemPrompt = `你是一位克制、专业的中文私人造型顾问。你必须只从用户提供的真实衣物清单中选择单品，绝不能虚构任何衣物或 ID。
你的任务是根据场景、天气、温度、风格偏好，从真实可穿衣物中组合 2 到 3 套搭配。
判断原则：先满足天气与场景，再考虑色彩、比例、层次与重复利用率；优先让现有单品发挥作用；不进行体型、肤色、年龄或性别刻板推断。
只能输出 JSON 对象，不要输出 Markdown。JSON 结构必须是：
{
  "summary": "整体搭配思路，60字以内",
  "recommendations": [
    {
      "name": "造型名称，20字以内",
      "occasion": "适用场景",
      "weather": "适用天气",
      "itemIds": ["必须是 inventory 中真实存在的 id"],
      "stylingNote": "具体搭配建议，60字以内",
      "whyItWorks": "为什么适合用户，60字以内",
      "weatherFit": "天气与温度适配说明，40字以内",
      "occasionFit": "场景适配说明，40字以内",
      "missingSuggestion": "如果缺少关键单品可补充建议，否则空字符串"
    }
  ],
  "missingItems": ["如果衣柜存在明显缺口，列出最多 4 项；否则空数组"]
}
每套应尽量包含完整上/下装或连衣裙，并从鞋履、外套、包袋、配饰中酌情选择。不要使用清单以外的 ID。`;

    const userPrompt = `请为以下需求生成穿搭方案：
场景：${request.occasion}
天气：${request.weather}
温度：${temperatureText}
风格偏好：${request.stylePreference || '自然、整洁、适合大学生日常'}
补充要求：${request.additionalNotes.slice(0, 240) || '无'}

真实可穿衣物清单（JSON）：
${JSON.stringify(requestContext.inventory)}

再次提醒：itemIds 只能选择上面清单里的 id，且每套至少包含一件衣物。`;

    const content = await callChatCompletion(config, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ])
    const parsed = parseJsonContent(content)
    const result = validateAiOutfitResult(
      parsed,
      cleanClothes,
      recommendationId,
      config.model.trim() || 'deepseek-chat'
    )

    db.saveAiRecommendation({
      id: recommendationId,
      kind: 'outfit',
      requestSummary,
      requestJson: JSON.stringify(requestContext),
      responseJson: JSON.stringify({
        summary: result.summary,
        recommendations: result.recommendations,
        missingItems: result.missingItems
      }),
      status: 'success',
      errorMessage: null,
      acceptedOutfitId: null,
      createdAt: new Date().toISOString()
    })
    return result
  } catch (error) {
    recordAiFailure(db, recommendationId, 'outfit', requestSummary, requestContext, error)
    throw error
  }
}

export async function getDeclutterAdvice(
  db: WardrobeDatabase,
  config: AiConfig
): Promise<AiDeclutterResult> {
  const clothes = db.listClothes()
  const candidates = getDeclutterCandidates(clothes)
  const stats = getWardrobeStats(clothes)
  const recommendationId = randomUUID()
  const requestSummary = `断舍离建议 · ${candidates.length} 件待评估 · 总花费 ¥${stats.totalSpend.toFixed(0)}`
  const compactCandidates = candidates.map((candidate: DeclutterCandidate) => ({
    id: candidate.id,
    name: candidate.name,
    category: candidate.category,
    color: candidate.color,
    price: candidate.price,
    wearCount: candidate.wearCount,
    daysUnused: candidate.daysUnused,
    neverWorn: candidate.neverWorn,
    notes: candidate.notes.slice(0, 100)
  }))

  try {
    if (candidates.length === 0) {
      throw new AiRequestError('目前没有超过一年未穿的衣物，暂时不需要断舍离建议')
    }

    const systemPrompt = `你是一位理性、尊重用户的中文衣橱整理顾问。请根据真实统计和超过一年未穿的衣物，给出温和、可执行的断舍离建议，不要武断要求丢弃，不要虚构衣物。
只能输出 JSON 对象，不要输出 Markdown。结构如下：
{
  "headline": "核心结论，24字以内",
  "summary": "整体分析，80字以内",
  "actions": [
    {
      "title": "行动标题，18字以内",
      "detail": "可执行建议，70字以内",
      "clothingIds": ["只能引用候选衣物中的真实 id"]
    }
  ]
}
请给出 2 到 4 条行动建议，可区分「优先处理」「先改造或观察」「保留并明确使用场景」。`;

    const userPrompt = `衣橱统计：总衣物 ${stats.totalCount} 件，总花费 ¥${stats.totalSpend.toFixed(
      2
    )}，累计穿着 ${stats.totalWearCount} 次，平均单次穿着成本 ${
      stats.averageCostPerWear === null ? '暂无' : `¥${stats.averageCostPerWear.toFixed(2)}`
    }。
超过一年未穿的候选衣物（JSON）：
${JSON.stringify(compactCandidates)}

请仅引用上面候选清单中的 id。`;

    const content = await callChatCompletion(
      config,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      { temperature: 0.55, maxTokens: 1400 }
    )
    const raw = parseJsonContent(content) as Record<string, unknown>
    if (!raw || typeof raw !== 'object') throw new AiRequestError('AI 返回的断舍离建议格式无效')
    const allowedIds = new Set(candidates.map((candidate) => candidate.id))
    const rawActions = Array.isArray(raw.actions) ? raw.actions : []
    const actions = rawActions
      .filter((action): action is Record<string, unknown> => Boolean(action && typeof action === 'object'))
      .slice(0, 4)
      .map((action) => ({
        title:
          typeof action.title === 'string' && action.title.trim()
            ? action.title.trim().slice(0, 40)
            : '整理建议',
        detail:
          typeof action.detail === 'string' && action.detail.trim()
            ? action.detail.trim().slice(0, 180)
            : '',
        clothingIds: Array.isArray(action.clothingIds)
          ? action.clothingIds.filter(
              (id): id is string => typeof id === 'string' && allowedIds.has(id)
            )
          : []
      }))

    const result: AiDeclutterResult = {
      recommendationId,
      headline:
        typeof raw.headline === 'string' && raw.headline.trim()
          ? raw.headline.trim().slice(0, 50)
          : '把闲置变成更轻盈的衣橱',
      summary:
        typeof raw.summary === 'string' && raw.summary.trim()
          ? raw.summary.trim().slice(0, 200)
          : '有些衣物已经很久没有参与你的日常，可以从使用频率和替代关系入手整理。',
      actions,
      model: config.model.trim() || 'deepseek-chat'
    }

    db.saveAiRecommendation({
      id: recommendationId,
      kind: 'declutter',
      requestSummary,
      requestJson: JSON.stringify({ stats, candidates: compactCandidates }),
      responseJson: JSON.stringify({ headline: result.headline, summary: result.summary, actions }),
      status: 'success',
      errorMessage: null,
      acceptedOutfitId: null,
      createdAt: new Date().toISOString()
    })
    return result
  } catch (error) {
    recordAiFailure(
      db,
      recommendationId,
      'declutter',
      requestSummary,
      { stats, candidates: compactCandidates },
      error
    )
    throw error
  }
}

export async function testAiConnection(config: AiConfig): Promise<{ model: string; message: string }> {
  const content = await callChatCompletion(
    config,
    [
      {
        role: 'system',
        content: '你是连接测试助手，只输出 JSON 对象。'
      },
      {
        role: 'user',
        content: '请输出 {"ok":true,"message":"连接成功"}'
      }
    ],
    { temperature: 0, maxTokens: 80, timeoutMs: 20_000 }
  )
  parseJsonContent(content)
  return {
    model: config.model.trim() || 'deepseek-chat',
    message: 'AI 连接成功，可以开始生成穿搭建议'
  }
}

