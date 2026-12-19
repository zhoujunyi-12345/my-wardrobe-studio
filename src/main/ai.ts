import { randomUUID } from 'node:crypto'
import {
  buildDeclutterMessages,
  buildOutfitMessages,
  callChatCompletion,
  compactCleanClothes,
  compactDeclutterCandidates,
  parseJsonContent
} from '@shared/aiClient'
import {
  getDeclutterCandidates,
  getLaundryStatus,
  getWardrobeStats,
  validateAiOutfitResult
} from '@shared/domain'
import type {
  AiDeclutterResult,
  AiOutfitRequest,
  AiOutfitResult
} from '@shared/types'
import type { WardrobeDatabase } from './database'

export { AiRequestError, type AiConfig } from '@shared/aiClient'
import { AiRequestError, type AiConfig } from '@shared/aiClient'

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
  const temperatureText = request.temperature === null ? '未指定' : `${request.temperature}°C`
  const requestSummary = `${request.occasion} · ${request.weather} · ${temperatureText} · ${
    request.stylePreference || '自然风格'
  }`
  const inventory = compactCleanClothes(cleanClothes)
  const requestContext = {
    occasion: request.occasion,
    weather: request.weather,
    temperature: request.temperature,
    stylePreference: request.stylePreference,
    additionalNotes: request.additionalNotes,
    inventory
  }

  try {
    if (request.occasion.trim().length < 1) throw new AiRequestError('请选择穿搭场景')
    if (request.weather.trim().length < 1) throw new AiRequestError('请选择天气')
    if (cleanClothes.length === 0) {
      throw new AiRequestError('衣柜里暂时没有可穿的干净衣物，请先完成洗衣或添加衣物')
    }

    const content = await callChatCompletion(
      config,
      buildOutfitMessages(request, inventory)
    )
    const result = validateAiOutfitResult(
      parseJsonContent(content),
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
  const compactCandidates = compactDeclutterCandidates(candidates)

  try {
    if (candidates.length === 0) {
      throw new AiRequestError('目前没有超过一年未穿的衣物，暂时不需要断舍离建议')
    }

    const content = await callChatCompletion(
      config,
      buildDeclutterMessages(stats, compactCandidates),
      { temperature: 0.55, maxTokens: 1400 }
    )
    const raw = parseJsonContent(content) as Record<string, unknown>
    if (!raw || typeof raw !== 'object') throw new AiRequestError('AI 返回的断舍离建议格式无效')
    const allowedIds = new Set(candidates.map((candidate) => candidate.id))
    const rawActions = Array.isArray(raw.actions) ? raw.actions : []
    const actions = rawActions
      .filter((action): action is Record<string, unknown> =>
        Boolean(action && typeof action === 'object')
      )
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
      responseJson: JSON.stringify({
        headline: result.headline,
        summary: result.summary,
        actions
      }),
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
