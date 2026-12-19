import { getLaundryStatus } from './domain'
import type {
  AiOutfitRequest,
  Clothes,
  DeclutterCandidate,
  WardrobeStats
} from './types'

export interface AiConfig {
  baseUrl: string
  model: string
  apiKey: string
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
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

export async function callChatCompletion(
  config: AiConfig,
  messages: ChatMessage[],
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

export function parseJsonContent(content: string): unknown {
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

export function compactCleanClothes(clothes: Clothes[]): Array<Record<string, unknown>> {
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

export function buildOutfitMessages(
  request: AiOutfitRequest,
  inventory: Array<Record<string, unknown>>
): ChatMessage[] {
  const temperatureText = request.temperature === null ? '未指定' : `${request.temperature}°C`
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
每套应尽量包含完整上/下装或连衣裙，并从鞋履、外套、包袋、配饰中酌情选择。不要使用清单以外的 ID。`

  const userPrompt = `请为以下需求生成穿搭方案：
场景：${request.occasion}
天气：${request.weather}
温度：${temperatureText}
风格偏好：${request.stylePreference || '自然、整洁、适合大学生日常'}
补充要求：${request.additionalNotes.slice(0, 240) || '无'}

真实可穿衣物清单（JSON）：
${JSON.stringify(inventory)}

再次提醒：itemIds 只能选择上面清单里的 id，且每套至少包含一件衣物。`

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt }
  ]
}

export function buildDeclutterMessages(
  stats: WardrobeStats,
  candidates: Array<Record<string, unknown>>
): ChatMessage[] {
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
请给出 2 到 4 条行动建议，可区分「优先处理」「先改造或观察」「保留并明确使用场景」。`

  const userPrompt = `衣橱统计：总衣物 ${stats.totalCount} 件，总花费 ¥${stats.totalSpend.toFixed(
    2
  )}，累计穿着 ${stats.totalWearCount} 次，平均单次穿着成本 ${
    stats.averageCostPerWear === null ? '暂无' : `¥${stats.averageCostPerWear.toFixed(2)}`
  }。
超过一年未穿的候选衣物（JSON）：
${JSON.stringify(candidates)}

请仅引用上面候选清单中的 id。`

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt }
  ]
}

export function compactDeclutterCandidates(
  candidates: DeclutterCandidate[]
): Array<Record<string, unknown>> {
  return candidates.map((candidate) => ({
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
}
