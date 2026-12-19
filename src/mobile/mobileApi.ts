import { Capacitor } from '@capacitor/core'
import {
  CapacitorSQLite,
  SQLiteConnection,
  type SQLiteDBConnection
} from '@capacitor-community/sqlite'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Preferences } from '@capacitor/preferences'
import { Share } from '@capacitor/share'
import type { WardrobeApi, SettingsUpdate } from '@shared/api'
import {
  buildDeclutterMessages,
  buildOutfitMessages,
  callChatCompletion,
  compactCleanClothes,
  compactDeclutterCandidates,
  parseJsonContent
} from '@shared/aiClient'
import {
  DEFAULT_AI_BASE_URL,
  DEFAULT_AI_MODEL,
  getDeclutterCandidates,
  getLaundryStatus,
  getWardrobeStats,
  toDateOnly,
  validateAiOutfitResult,
  validateBackupPayload
} from '@shared/domain'
import type {
  AiDeclutterResult,
  AiOutfitRequest,
  AiOutfitResult,
  AiRecommendationRecord,
  AppSettings,
  BackupPayload,
  BackupPreview,
  Clothes,
  ClothInput,
  CloudAuthInput,
  LaundryStatus,
  Outfit,
  OutfitClothesRow,
  OutfitInput
} from '@shared/types'

const DB_NAME = 'wardrobe'
const APP_VERSION = '1.0.0-mobile'
const pendingBackups = new Map<string, BackupPayload>()

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS clothes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  category TEXT NOT NULL CHECK(length(trim(category)) > 0),
  color TEXT NOT NULL CHECK(length(trim(color)) > 0),
  price REAL NOT NULL DEFAULT 0 CHECK(price >= 0),
  purchase_date TEXT NOT NULL,
  wear_count INTEGER NOT NULL DEFAULT 0 CHECK(wear_count >= 0),
  last_worn_at TEXT,
  is_dirty INTEGER NOT NULL DEFAULT 0 CHECK(is_dirty IN (0, 1)),
  laundry_started_at TEXT,
  image_data TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS outfits (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  occasion TEXT NOT NULL,
  weather TEXT NOT NULL,
  ai_generated INTEGER NOT NULL DEFAULT 0 CHECK(ai_generated IN (0, 1)),
  ai_note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS outfit_clothes (
  outfit_id TEXT NOT NULL REFERENCES outfits(id) ON DELETE CASCADE,
  clothes_id TEXT NOT NULL REFERENCES clothes(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (outfit_id, clothes_id)
);
CREATE TABLE IF NOT EXISTS ai_recommendations (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('outfit', 'declutter')),
  request_summary TEXT NOT NULL,
  request_json TEXT NOT NULL,
  response_json TEXT,
  status TEXT NOT NULL CHECK(status IN ('success', 'error')),
  error_message TEXT,
  accepted_outfit_id TEXT REFERENCES outfits(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mobile_clothes_category ON clothes(category);
CREATE INDEX IF NOT EXISTS idx_mobile_clothes_dirty ON clothes(is_dirty);
CREATE INDEX IF NOT EXISTS idx_mobile_outfits_filters ON outfits(occasion, weather);
`

let connectionPromise: Promise<SQLiteDBConnection> | null = null

function createUuid(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16)
    const value = char === 'x' ? random : (random & 0x3) | 0x8
    return value.toString(16)
  })
}

async function database(): Promise<SQLiteDBConnection> {
  if (!connectionPromise) {
    connectionPromise = (async () => {
      const sqlite = new SQLiteConnection(CapacitorSQLite)
      const existing = await sqlite.isConnection(DB_NAME, false)
      const db = existing.result
        ? await sqlite.retrieveConnection(DB_NAME, false)
        : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false)
      const open = await db.isDBOpen()
      if (!open.result) await db.open()
      await db.execute(SCHEMA)
      return db
    })().catch((error) => {
      connectionPromise = null
      throw error
    })
  }
  return connectionPromise
}

async function rows<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  const db = await database()
  const result = await db.query(sql, values)
  return (result.values ?? []) as T[]
}

async function run(sql: string, values: unknown[] = []): Promise<void> {
  const db = await database()
  await db.run(sql, values)
}

async function transaction(action: () => Promise<void>): Promise<void> {
  const db = await database()
  await db.beginTransaction()
  try {
    await action()
    await db.commitTransaction()
  } catch (error) {
    await db.rollbackTransaction()
    throw error
  }
}

interface ClothesRow {
  id: string
  name: string
  category: string
  color: string
  price: number
  purchase_date: string
  wear_count: number
  last_worn_at: string | null
  is_dirty: number
  laundry_started_at: string | null
  image_data: string | null
  notes: string
  created_at: string
  updated_at: string
}

interface OutfitRow {
  id: string
  name: string
  occasion: string
  weather: string
  ai_generated: number
  ai_note: string
  created_at: string
  updated_at: string
}

interface AiRow {
  id: string
  kind: 'outfit' | 'declutter'
  request_summary: string
  request_json: string
  response_json: string | null
  status: 'success' | 'error'
  error_message: string | null
  accepted_outfit_id: string | null
  created_at: string
}

function mapClothes(row: ClothesRow): Clothes {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    color: row.color,
    price: Number(row.price),
    purchaseDate: row.purchase_date,
    wearCount: Number(row.wear_count),
    lastWornAt: row.last_worn_at ?? null,
    isDirty: Boolean(row.is_dirty),
    laundryStartedAt: row.laundry_started_at ?? null,
    imageData: row.image_data ?? null,
    notes: row.notes ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapAi(row: AiRow): AiRecommendationRecord {
  return {
    id: row.id,
    kind: row.kind,
    requestSummary: row.request_summary,
    requestJson: row.request_json,
    responseJson: row.response_json,
    status: row.status,
    errorMessage: row.error_message,
    acceptedOutfitId: row.accepted_outfit_id,
    createdAt: row.created_at
  }
}

async function listClothes(): Promise<Clothes[]> {
  const result = await rows<ClothesRow>(
    'SELECT * FROM clothes ORDER BY updated_at DESC, created_at DESC'
  )
  return result.map(mapClothes)
}

async function getClothes(id: string): Promise<Clothes | null> {
  const result = await rows<ClothesRow>('SELECT * FROM clothes WHERE id = ?', [id])
  return result[0] ? mapClothes(result[0]) : null
}

async function createClothes(input: ClothInput): Promise<Clothes> {
  const id = createUuid()
  const now = new Date().toISOString()
  await run(
    `INSERT INTO clothes (
      id, name, category, color, price, purchase_date, wear_count, last_worn_at,
      is_dirty, laundry_started_at, image_data, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?, ?)`,
    [
      id,
      input.name.trim(),
      input.category.trim(),
      input.color.trim(),
      input.price,
      input.purchaseDate,
      input.wearCount,
      input.lastWornAt,
      input.imageData,
      input.notes.trim(),
      now,
      now
    ]
  )
  return (await getClothes(id)) as Clothes
}

async function updateClothes(id: string, input: ClothInput): Promise<Clothes> {
  await run(
    `UPDATE clothes SET
      name = ?, category = ?, color = ?, price = ?, purchase_date = ?,
      wear_count = ?, last_worn_at = ?, image_data = ?, notes = ?, updated_at = ?
     WHERE id = ?`,
    [
      input.name.trim(),
      input.category.trim(),
      input.color.trim(),
      input.price,
      input.purchaseDate,
      input.wearCount,
      input.lastWornAt,
      input.imageData,
      input.notes.trim(),
      new Date().toISOString(),
      id
    ]
  )
  const updated = await getClothes(id)
  if (!updated) throw new Error('未找到要编辑的衣物')
  return updated
}

async function setLaundryStatus(id: string, status: LaundryStatus): Promise<Clothes> {
  const now = new Date().toISOString()
  if (status === 'clean') {
    await run(
      'UPDATE clothes SET is_dirty = 0, laundry_started_at = NULL, updated_at = ? WHERE id = ?',
      [now, id]
    )
  } else if (status === 'to_wash') {
    await run(
      'UPDATE clothes SET is_dirty = 1, laundry_started_at = NULL, updated_at = ? WHERE id = ?',
      [now, id]
    )
  } else {
    await run(
      `UPDATE clothes SET is_dirty = 1,
       laundry_started_at = COALESCE(laundry_started_at, ?), updated_at = ? WHERE id = ?`,
      [now, now, id]
    )
  }
  const updated = await getClothes(id)
  if (!updated) throw new Error('未找到对应衣物')
  return updated
}

async function recordClothWear(id: string, markDirty: boolean): Promise<Clothes> {
  const now = new Date().toISOString()
  await run(
    `UPDATE clothes SET
      wear_count = wear_count + 1,
      last_worn_at = ?,
      is_dirty = CASE WHEN ? = 1 THEN 1 ELSE is_dirty END,
      laundry_started_at = CASE WHEN ? = 1 THEN NULL ELSE laundry_started_at END,
      updated_at = ?
     WHERE id = ?`,
    [toDateOnly(), markDirty ? 1 : 0, markDirty ? 1 : 0, now, id]
  )
  const updated = await getClothes(id)
  if (!updated) throw new Error('未找到对应衣物')
  return updated
}

async function listOutfits(): Promise<Outfit[]> {
  const outfitRows = await rows<OutfitRow>(
    'SELECT * FROM outfits ORDER BY updated_at DESC, created_at DESC'
  )
  const relations = await rows<{ outfit_id: string; clothes_id: string }>(
    'SELECT outfit_id, clothes_id FROM outfit_clothes ORDER BY outfit_id, sort_order'
  )
  const relationMap = new Map<string, string[]>()
  for (const relation of relations) {
    const list = relationMap.get(relation.outfit_id) ?? []
    list.push(relation.clothes_id)
    relationMap.set(relation.outfit_id, list)
  }
  return outfitRows.map((row) => ({
    id: row.id,
    name: row.name,
    occasion: row.occasion,
    weather: row.weather,
    aiGenerated: Boolean(row.ai_generated),
    aiNote: row.ai_note ?? '',
    clothesIds: relationMap.get(row.id) ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }))
}

async function getOutfit(id: string): Promise<Outfit | null> {
  const outfit = (await listOutfits()).find((item) => item.id === id)
  return outfit ?? null
}

function validateOutfitInput(input: OutfitInput): void {
  if (!input.name.trim()) throw new Error('请填写搭配名称')
  if (!input.occasion.trim()) throw new Error('请选择适用场景')
  if (!input.weather.trim()) throw new Error('请选择适用天气')
  if (input.clothesIds.length === 0) throw new Error('请至少选择一件衣物')
}

async function insertRelations(outfitId: string, clothesIds: string[]): Promise<void> {
  const unique = [...new Set(clothesIds)]
  for (let index = 0; index < unique.length; index += 1) {
    await run(
      'INSERT INTO outfit_clothes (outfit_id, clothes_id, sort_order) VALUES (?, ?, ?)',
      [outfitId, unique[index], index]
    )
  }
}

async function createOutfit(input: OutfitInput): Promise<Outfit> {
  validateOutfitInput(input)
  const id = createUuid()
  const now = new Date().toISOString()
  await transaction(async () => {
    await run(
      `INSERT INTO outfits (
        id, name, occasion, weather, ai_generated, ai_note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name.trim(),
        input.occasion.trim(),
        input.weather.trim(),
        input.aiGenerated ? 1 : 0,
        (input.aiNote ?? '').trim(),
        now,
        now
      ]
    )
    await insertRelations(id, input.clothesIds)
    if (input.sourceRecommendationId) {
      await run('UPDATE ai_recommendations SET accepted_outfit_id = ? WHERE id = ?', [
        id,
        input.sourceRecommendationId
      ])
    }
  })
  return (await getOutfit(id)) as Outfit
}

async function updateOutfit(id: string, input: OutfitInput): Promise<Outfit> {
  validateOutfitInput(input)
  const existing = await getOutfit(id)
  if (!existing) throw new Error('未找到要编辑的搭配')
  await transaction(async () => {
    await run(
      `UPDATE outfits SET name = ?, occasion = ?, weather = ?, ai_generated = ?,
       ai_note = ?, updated_at = ? WHERE id = ?`,
      [
        input.name.trim(),
        input.occasion.trim(),
        input.weather.trim(),
        input.aiGenerated === undefined ? (existing.aiGenerated ? 1 : 0) : input.aiGenerated ? 1 : 0,
        input.aiNote === undefined ? existing.aiNote : input.aiNote.trim(),
        new Date().toISOString(),
        id
      ]
    )
    await run('DELETE FROM outfit_clothes WHERE outfit_id = ?', [id])
    await insertRelations(id, input.clothesIds)
  })
  return (await getOutfit(id)) as Outfit
}

async function listAiRecords(): Promise<AiRecommendationRecord[]> {
  const result = await rows<AiRow>('SELECT * FROM ai_recommendations ORDER BY created_at DESC')
  return result.map(mapAi)
}

async function saveAiRecord(record: AiRecommendationRecord): Promise<void> {
  await run(
    `INSERT INTO ai_recommendations (
      id, kind, request_summary, request_json, response_json, status, error_message,
      accepted_outfit_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      record.id,
      record.kind,
      record.requestSummary,
      record.requestJson,
      record.responseJson,
      record.status,
      record.errorMessage,
      record.acceptedOutfitId,
      record.createdAt
    ]
  )
}

async function getSetting(key: string): Promise<string | null> {
  const result = await rows<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key])
  return result[0]?.value ?? null
}

async function setSetting(key: string, value: string): Promise<void> {
  await run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, value, new Date().toISOString()]
  )
}

async function aiConfig() {
  const apiKey = (await Preferences.get({ key: 'ai_api_key' })).value ?? ''
  return {
    baseUrl: (await getSetting('ai_base_url')) || DEFAULT_AI_BASE_URL,
    model: (await getSetting('ai_model')) || DEFAULT_AI_MODEL,
    apiKey
  }
}

async function getSettings(): Promise<AppSettings> {
  const apiKey = (await Preferences.get({ key: 'ai_api_key' })).value ?? ''
  return {
    ai: {
      baseUrl: (await getSetting('ai_base_url')) || DEFAULT_AI_BASE_URL,
      model: (await getSetting('ai_model')) || DEFAULT_AI_MODEL,
      hasApiKey: Boolean(apiKey)
    },
    supabase: {
      url: (await getSetting('supabase_url')) || '',
      anonKey: (await getSetting('supabase_anon_key')) || ''
    },
    storagePath: 'Capacitor SQLite · wardrobeSQLite.db',
    version: APP_VERSION
  }
}

async function updateSettings(update: SettingsUpdate): Promise<AppSettings> {
  if (update.ai?.baseUrl !== undefined) {
    const url = new URL(update.ai.baseUrl.trim())
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('AI 接口地址格式不正确')
    await setSetting('ai_base_url', update.ai.baseUrl.trim().replace(/\/+$/, ''))
  }
  if (update.ai?.model !== undefined) {
    if (!update.ai.model.trim()) throw new Error('模型名称不能为空')
    await setSetting('ai_model', update.ai.model.trim())
  }
  if (update.ai?.apiKey === null || update.ai?.apiKey === '') {
    await Preferences.remove({ key: 'ai_api_key' })
  } else if (typeof update.ai?.apiKey === 'string') {
    if (update.ai.apiKey.trim().length < 8) throw new Error('API Key 长度过短')
    await Preferences.set({ key: 'ai_api_key', value: update.ai.apiKey.trim() })
  }
  if (update.supabase?.url !== undefined) {
    const value = update.supabase.url.trim().replace(/\/+$/, '')
    if (value) {
      const url = new URL(value)
      if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Supabase 地址格式不正确')
    }
    await setSetting('supabase_url', value)
  }
  if (update.supabase?.anonKey !== undefined) {
    await setSetting('supabase_anon_key', update.supabase.anonKey.trim())
  }
  return getSettings()
}

function exportBackupPayload(
  clothes: Clothes[],
  outfits: Outfit[],
  aiRecommendations: AiRecommendationRecord[]
): BackupPayload {
  const outfitClothes: OutfitClothesRow[] = outfits.flatMap((outfit) =>
    outfit.clothesIds.map((clothesId, sortOrder) => ({
      outfitId: outfit.id,
      clothesId,
      sortOrder
    }))
  )
  return {
    app: 'my-wardrobe',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data: { clothes, outfits, outfitClothes, aiRecommendations }
  }
}

async function replaceAllData(payload: BackupPayload): Promise<void> {
  await transaction(async () => {
    await run('DELETE FROM ai_recommendations')
    await run('DELETE FROM outfit_clothes')
    await run('DELETE FROM outfits')
    await run('DELETE FROM clothes')
    for (const cloth of payload.data.clothes) {
      await run(
        `INSERT INTO clothes (
          id, name, category, color, price, purchase_date, wear_count, last_worn_at,
          is_dirty, laundry_started_at, image_data, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cloth.id,
          cloth.name,
          cloth.category,
          cloth.color,
          cloth.price,
          cloth.purchaseDate,
          cloth.wearCount,
          cloth.lastWornAt,
          cloth.isDirty ? 1 : 0,
          cloth.laundryStartedAt,
          cloth.imageData,
          cloth.notes ?? '',
          cloth.createdAt,
          cloth.updatedAt
        ]
      )
    }
    for (const outfit of payload.data.outfits) {
      await run(
        `INSERT INTO outfits (
          id, name, occasion, weather, ai_generated, ai_note, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          outfit.id,
          outfit.name,
          outfit.occasion,
          outfit.weather,
          outfit.aiGenerated ? 1 : 0,
          outfit.aiNote ?? '',
          outfit.createdAt,
          outfit.updatedAt
        ]
      )
      await insertRelations(outfit.id, outfit.clothesIds)
    }
    for (const record of payload.data.aiRecommendations) {
      await saveAiRecord(record)
    }
  })
}

function previewFromPayload(payload: BackupPayload, fileName: string): BackupPreview {
  const token = createUuid()
  pendingBackups.set(token, payload)
  return {
    token,
    fileName,
    exportedAt: payload.exportedAt,
    counts: {
      clothes: payload.data.clothes.length,
      outfits: payload.data.outfits.length,
      aiRecommendations: payload.data.aiRecommendations.length
    }
  }
}

async function recordAiFailure(
  id: string,
  kind: 'outfit' | 'declutter',
  requestSummary: string,
  request: unknown,
  error: unknown
): Promise<void> {
  try {
    await saveAiRecord({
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
    // Keep the original user-facing error.
  }
}

async function recommendOutfits(request: AiOutfitRequest): Promise<AiOutfitResult> {
  const cleanClothes = (await listClothes()).filter(
    (cloth) => getLaundryStatus(cloth) === 'clean'
  )
  const recommendationId = createUuid()
  const temperatureText = request.temperature === null ? '未指定' : `${request.temperature}°C`
  const requestSummary = `${request.occasion} · ${request.weather} · ${temperatureText} · ${
    request.stylePreference || '自然风格'
  }`
  const inventory = compactCleanClothes(cleanClothes)
  const requestContext = { ...request, inventory }
  try {
    if (!cleanClothes.length) throw new Error('衣柜里暂时没有可穿的干净衣物')
    const content = await callChatCompletion(
      await aiConfig(),
      buildOutfitMessages(request, inventory)
    )
    const config = await aiConfig()
    const result = validateAiOutfitResult(
      parseJsonContent(content),
      cleanClothes,
      recommendationId,
      config.model || 'deepseek-chat'
    )
    await saveAiRecord({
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
    await recordAiFailure(recommendationId, 'outfit', requestSummary, requestContext, error)
    throw error
  }
}

async function getDeclutterAdvice(): Promise<AiDeclutterResult> {
  const clothes = await listClothes()
  const candidates = getDeclutterCandidates(clothes)
  const stats = getWardrobeStats(clothes)
  const compactCandidates = compactDeclutterCandidates(candidates)
  const recommendationId = createUuid()
  const requestSummary = `断舍离建议 · ${candidates.length} 件待评估 · 总花费 ¥${stats.totalSpend.toFixed(0)}`
  try {
    if (!candidates.length) throw new Error('目前没有超过一年未穿的衣物')
    const config = await aiConfig()
    const content = await callChatCompletion(
      config,
      buildDeclutterMessages(stats, compactCandidates),
      { temperature: 0.55, maxTokens: 1400 }
    )
    const raw = parseJsonContent(content) as Record<string, unknown>
    const allowed = new Set(candidates.map((item) => item.id))
    const actions = (Array.isArray(raw.actions) ? raw.actions : [])
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .slice(0, 4)
      .map((item) => ({
        title: typeof item.title === 'string' ? item.title.slice(0, 40) : '整理建议',
        detail: typeof item.detail === 'string' ? item.detail.slice(0, 180) : '',
        clothingIds: Array.isArray(item.clothingIds)
          ? item.clothingIds.filter((id): id is string => typeof id === 'string' && allowed.has(id))
          : []
      }))
    const result: AiDeclutterResult = {
      recommendationId,
      headline:
        typeof raw.headline === 'string' ? raw.headline.slice(0, 50) : '把闲置变成更轻盈的衣橱',
      summary:
        typeof raw.summary === 'string'
          ? raw.summary.slice(0, 200)
          : '从使用频率和替代关系入手整理。',
      actions,
      model: config.model || 'deepseek-chat'
    }
    await saveAiRecord({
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
    await recordAiFailure(
      recommendationId,
      'declutter',
      requestSummary,
      { stats, candidates: compactCandidates },
      error
    )
    throw error
  }
}

async function cloudRpc<T>(
  auth: CloudAuthInput,
  functionName: string,
  body: Record<string, unknown>
): Promise<T> {
  if (!auth.url.trim() || !auth.anonKey.trim()) throw new Error('请先配置 Supabase')
  if (!auth.accessToken.trim()) throw new Error('请先登录 Supabase 账户')
  const response = await fetch(`${auth.url.trim().replace(/\/+$/, '')}/rest/v1/rpc/${functionName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: auth.anonKey.trim(),
      Authorization: `Bearer ${auth.accessToken.trim()}`
    },
    body: JSON.stringify(body)
  })
  const text = await response.text()
  const parsed = text ? JSON.parse(text) : null
  if (!response.ok) {
    throw new Error(parsed?.message || `云备份请求失败（${response.status}）`)
  }
  return parsed as T
}

async function loadDemoData(): Promise<void> {
  if ((await listClothes()).length) throw new Error('示例衣橱只会载入到空衣柜中')
  const before = (days: number) => {
    const date = new Date()
    date.setDate(date.getDate() - days)
    return toDateOnly(date)
  }
  const samples: Array<Omit<ClothInput, 'imageData'>> = [
    { name: '燕麦色针织开衫', category: '上装', color: '米色', price: 189, purchaseDate: before(120), wearCount: 14, lastWornAt: before(4), notes: '柔软、适合叠穿。' },
    { name: '白色棉质衬衫', category: '上装', color: '白色', price: 129, purchaseDate: before(270), wearCount: 19, lastWornAt: before(8), notes: '面试和汇报都可以穿。' },
    { name: '藏蓝直筒牛仔裤', category: '下装', color: '藏蓝', price: 229, purchaseDate: before(310), wearCount: 28, lastWornAt: before(2), notes: '版型利落。' },
    { name: '黑色百褶半裙', category: '下装', color: '黑色', price: 169, purchaseDate: before(200), wearCount: 9, lastWornAt: before(40), notes: '' },
    { name: '焦糖色风衣', category: '外套', color: '驼色', price: 499, purchaseDate: before(390), wearCount: 17, lastWornAt: before(11), notes: '春秋通勤主力。' },
    { name: '酒红色连衣裙', category: '连衣裙', color: '酒红', price: 329, purchaseDate: before(150), wearCount: 6, lastWornAt: before(28), notes: '适合聚餐和看展。' },
    { name: '白色低帮板鞋', category: '鞋履', color: '白色', price: 359, purchaseDate: before(180), wearCount: 36, lastWornAt: before(1), notes: '' },
    { name: '棕色乐福鞋', category: '鞋履', color: '棕色', price: 399, purchaseDate: before(430), wearCount: 11, lastWornAt: before(18), notes: '' },
    { name: '奶油色托特包', category: '包袋', color: '奶油', price: 259, purchaseDate: before(90), wearCount: 21, lastWornAt: before(3), notes: '' },
    { name: '灰色旧卫衣', category: '上装', color: '灰色', price: 149, purchaseDate: before(650), wearCount: 5, lastWornAt: before(445), notes: '已经很久没有穿过了。' },
    { name: '印花短袖', category: '上装', color: '绿色', price: 99, purchaseDate: before(720), wearCount: 0, lastWornAt: null, notes: '买来一直没有穿。' },
    { name: '黑色通勤西装', category: '外套', color: '黑色', price: 459, purchaseDate: before(240), wearCount: 4, lastWornAt: before(15), notes: '送洗中。' }
  ]
  const ids: string[] = []
  for (const sample of samples) {
    ids.push((await createClothes({ ...sample, imageData: null })).id)
  }
  await setLaundryStatus(ids[8]!, 'to_wash')
  await setLaundryStatus(ids[11]!, 'washing')
  await createOutfit({
    name: '图书馆清爽通勤',
    occasion: '上课',
    weather: '多云',
    clothesIds: [ids[1]!, ids[2]!, ids[6]!, ids[8]!],
    aiNote: '白衬衫与藏蓝牛仔裤是安静、清爽的经典组合。'
  })
  await createOutfit({
    name: '秋日看展约会',
    occasion: '约会',
    weather: '晴天',
    clothesIds: [ids[5]!, ids[4]!, ids[7]!, ids[8]!],
    aiNote: '酒红连衣裙与驼色风衣形成温暖层次。'
  })
}

export function createMobileApi(): WardrobeApi {
  return {
    app: {
      getMeta: async () => ({
        version: APP_VERSION,
        storagePath: 'Capacitor SQLite · wardrobeSQLite.db',
        platform: Capacitor.getPlatform()
      })
    },
    clothes: {
      list: listClothes,
      create: createClothes,
      update: updateClothes,
      remove: async (id) => {
        await run('DELETE FROM clothes WHERE id = ?', [id])
      },
      setLaundryStatus,
      recordWear: recordClothWear
    },
    outfits: {
      list: listOutfits,
      create: createOutfit,
      update: updateOutfit,
      remove: async (id) => {
        await run('DELETE FROM outfits WHERE id = ?', [id])
      },
      recordWear: async (id, markDirty) => {
        const outfit = await getOutfit(id)
        if (!outfit) throw new Error('未找到对应搭配')
        for (const clothId of outfit.clothesIds) {
          await recordClothWear(clothId, markDirty)
        }
      }
    },
    ai: {
      recommendOutfits,
      getDeclutterAdvice,
      testConnection: async () => {
        const config = await aiConfig()
        const content = await callChatCompletion(
          config,
          [
            { role: 'system', content: '你是连接测试助手，只输出 JSON 对象。' },
            { role: 'user', content: '请输出 {"ok":true,"message":"连接成功"}' }
          ],
          { temperature: 0, maxTokens: 80, timeoutMs: 20_000 }
        )
        parseJsonContent(content)
        return { model: config.model, message: 'AI 连接成功，可以开始生成穿搭建议' }
      }
    },
    settings: {
      get: getSettings,
      update: updateSettings
    },
    backup: {
      exportJson: async () => {
        const payload = exportBackupPayload(
          await listClothes(),
          await listOutfits(),
          await listAiRecords()
        )
        const text = JSON.stringify(payload, null, 2)
        const fileName = `我的衣柜备份-${toDateOnly()}.json`
        const base64 = btoa(unescape(encodeURIComponent(text)))
        const written = await Filesystem.writeFile({
          path: fileName,
          data: base64,
          directory: Directory.Cache,
          recursive: true
        })
        await Share.share({
          title: '导出我的衣柜备份',
          text: '保存或分享这个 JSON 备份文件。',
          url: written.uri,
          dialogTitle: '导出备份'
        })
        return {
          canceled: false,
          filePath: written.uri,
          counts: {
            clothes: payload.data.clothes.length,
            outfits: payload.data.outfits.length
          }
        }
      },
      previewImport: async () =>
        new Promise<BackupPreview | null>((resolve, reject) => {
          const input = document.createElement('input')
          input.type = 'file'
          input.accept = '.json,application/json'
          input.style.display = 'none'
          input.onchange = async () => {
            try {
              const file = input.files?.[0]
              input.remove()
              if (!file) return resolve(null)
              if (file.size > 50 * 1024 * 1024) throw new Error('备份文件超过 50MB')
              const payload = validateBackupPayload(JSON.parse(await file.text()))
              resolve(previewFromPayload(payload, file.name))
            } catch (error) {
              reject(new Error(error instanceof Error ? error.message : '无法读取备份文件'))
            }
          }
          document.body.appendChild(input)
          input.click()
        }),
      commitImport: async (token) => {
        const payload = pendingBackups.get(token)
        if (!payload) throw new Error('导入预览已失效，请重新选择备份文件')
        await replaceAllData(payload)
        pendingBackups.delete(token)
        return {
          counts: {
            clothes: payload.data.clothes.length,
            outfits: payload.data.outfits.length
          }
        }
      },
      loadDemoData
    },
    cloud: {
      upload: async (auth) => {
        const payload = exportBackupPayload(
          await listClothes(),
          await listOutfits(),
          await listAiRecords()
        )
        await cloudRpc(auth, 'replace_cloud_backup', { p_payload: payload })
        return {
          counts: {
            clothes: payload.data.clothes.length,
            outfits: payload.data.outfits.length
          }
        }
      },
      download: async (auth) => {
        const raw = await cloudRpc<unknown>(auth, 'get_cloud_backup', {})
        if (!raw) throw new Error('云端还没有备份，请先上传一次本地衣橱')
        return previewFromPayload(validateBackupPayload(raw), 'Supabase 云端备份')
      }
    }
  }
}

export async function installMobileApi(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  await database()
  window.wardrobe = createMobileApi()
}
