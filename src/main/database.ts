import { randomUUID } from 'node:crypto'
import BetterSqlite3 from 'better-sqlite3'
import { isDeclutterCandidate, parseDateOnly, toDateOnly, validateClothFields } from '@shared/domain'
import type {
  AiRecommendationRecord,
  BackupPayload,
  ClothInput,
  Clothes,
  LaundryStatus,
  Outfit,
  OutfitClothesRow,
  OutfitInput
} from '@shared/types'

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

interface AiRecommendationRow {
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
    lastWornAt: row.last_worn_at,
    isDirty: Boolean(row.is_dirty),
    laundryStartedAt: row.laundry_started_at,
    imageData: row.image_data,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapAiRecord(row: AiRecommendationRow): AiRecommendationRecord {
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

export class WardrobeDatabase {
  private readonly db: BetterSqlite3.Database

  constructor(dbPath: string) {
    this.db = new BetterSqlite3(dbPath)
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('foreign_keys = ON')
    this.db.pragma('busy_timeout = 5000')
    this.migrate()
  }

  close(): void {
    this.db.close()
  }

  private migrate(): void {
    this.db.exec(`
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

      CREATE INDEX IF NOT EXISTS idx_clothes_category ON clothes(category);
      CREATE INDEX IF NOT EXISTS idx_clothes_dirty ON clothes(is_dirty);
      CREATE INDEX IF NOT EXISTS idx_outfits_occasion_weather ON outfits(occasion, weather);
      CREATE INDEX IF NOT EXISTS idx_outfit_clothes_clothes ON outfit_clothes(clothes_id);
      CREATE INDEX IF NOT EXISTS idx_ai_created_at ON ai_recommendations(created_at);
    `)

    const version = this.db.pragma('user_version', { simple: true }) as number
    if (version < 1) {
      this.db.pragma('user_version = 1')
    }
  }

  listClothes(): Clothes[] {
    const rows = this.db
      .prepare('SELECT * FROM clothes ORDER BY updated_at DESC, created_at DESC')
      .all() as ClothesRow[]
    return rows.map(mapClothes)
  }

  getClothes(id: string): Clothes | null {
    const row = this.db.prepare('SELECT * FROM clothes WHERE id = ?').get(id) as
      | ClothesRow
      | undefined
    return row ? mapClothes(row) : null
  }

  createClothes(input: ClothInput): Clothes {
    const errors = validateClothFields(input)
    if (errors.length) throw new Error(errors[0])
    const id = randomUUID()
    const now = new Date().toISOString()
    this.db
      .prepare(
        `INSERT INTO clothes (
          id, name, category, color, price, purchase_date, wear_count, last_worn_at,
          is_dirty, laundry_started_at, image_data, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?, ?)`
      )
      .run(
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
      )
    return this.getClothes(id) as Clothes
  }

  updateClothes(id: string, input: ClothInput): Clothes {
    const existing = this.getClothes(id)
    if (!existing) throw new Error('未找到要编辑的衣物，它可能已被删除')
    const errors = validateClothFields(input)
    if (errors.length) throw new Error(errors[0])
    const now = new Date().toISOString()
    this.db
      .prepare(
        `UPDATE clothes SET
          name = ?, category = ?, color = ?, price = ?, purchase_date = ?,
          wear_count = ?, last_worn_at = ?, image_data = ?, notes = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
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
        id
      )
    return this.getClothes(id) as Clothes
  }

  deleteClothes(id: string): void {
    const result = this.db.prepare('DELETE FROM clothes WHERE id = ?').run(id)
    if (result.changes === 0) throw new Error('未找到要删除的衣物')
  }

  setLaundryStatus(id: string, status: LaundryStatus): Clothes {
    const existing = this.getClothes(id)
    if (!existing) throw new Error('未找到对应衣物')
    const now = new Date().toISOString()

    if (status === 'clean') {
      this.db
        .prepare(
          'UPDATE clothes SET is_dirty = 0, laundry_started_at = NULL, updated_at = ? WHERE id = ?'
        )
        .run(now, id)
    } else if (status === 'to_wash') {
      this.db
        .prepare(
          'UPDATE clothes SET is_dirty = 1, laundry_started_at = NULL, updated_at = ? WHERE id = ?'
        )
        .run(now, id)
    } else {
      this.db
        .prepare(
          `UPDATE clothes
           SET is_dirty = 1, laundry_started_at = COALESCE(laundry_started_at, ?), updated_at = ?
           WHERE id = ?`
        )
        .run(now, now, id)
    }
    return this.getClothes(id) as Clothes
  }

  recordClothWear(id: string, markDirty: boolean): Clothes {
    const existing = this.getClothes(id)
    if (!existing) throw new Error('未找到对应衣物')
    const now = new Date().toISOString()
    const today = toDateOnly()
    this.db
      .prepare(
        `UPDATE clothes SET
          wear_count = wear_count + 1,
          last_worn_at = ?,
          is_dirty = CASE WHEN ? = 1 THEN 1 ELSE is_dirty END,
          laundry_started_at = CASE WHEN ? = 1 THEN NULL ELSE laundry_started_at END,
          updated_at = ?
        WHERE id = ?`
      )
      .run(today, markDirty ? 1 : 0, markDirty ? 1 : 0, now, id)
    return this.getClothes(id) as Clothes
  }

  recordOutfitWear(id: string, markDirty: boolean): Clothes[] {
    const outfit = this.getOutfit(id)
    if (!outfit) throw new Error('未找到对应搭配')
    const transaction = this.db.transaction(() => {
      for (const clothId of outfit.clothesIds) {
        this.recordClothWear(clothId, markDirty)
      }
    })
    transaction()
    return outfit.clothesIds
      .map((clothId) => this.getClothes(clothId))
      .filter((cloth): cloth is Clothes => Boolean(cloth))
  }

  listOutfits(): Outfit[] {
    const rows = this.db
      .prepare('SELECT * FROM outfits ORDER BY updated_at DESC, created_at DESC')
      .all() as OutfitRow[]
    const relations = this.db
      .prepare(
        'SELECT outfit_id, clothes_id, sort_order FROM outfit_clothes ORDER BY outfit_id, sort_order'
      )
      .all() as Array<{ outfit_id: string; clothes_id: string; sort_order: number }>
    const relationMap = new Map<string, string[]>()
    for (const relation of relations) {
      const list = relationMap.get(relation.outfit_id) ?? []
      list.push(relation.clothes_id)
      relationMap.set(relation.outfit_id, list)
    }

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      occasion: row.occasion,
      weather: row.weather,
      aiGenerated: Boolean(row.ai_generated),
      aiNote: row.ai_note,
      clothesIds: relationMap.get(row.id) ?? [],
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }))
  }

  getOutfit(id: string): Outfit | null {
    const row = this.db.prepare('SELECT * FROM outfits WHERE id = ?').get(id) as
      | OutfitRow
      | undefined
    if (!row) return null
    const relations = this.db
      .prepare('SELECT clothes_id FROM outfit_clothes WHERE outfit_id = ? ORDER BY sort_order')
      .all(id) as Array<{ clothes_id: string }>
    return {
      id: row.id,
      name: row.name,
      occasion: row.occasion,
      weather: row.weather,
      aiGenerated: Boolean(row.ai_generated),
      aiNote: row.ai_note,
      clothesIds: relations.map((relation) => relation.clothes_id),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }
  }

  private validateOutfitInput(input: OutfitInput): void {
    if (!input.name.trim()) throw new Error('请填写搭配名称')
    if (input.name.trim().length > 60) throw new Error('搭配名称不能超过 60 个字')
    if (!input.occasion.trim()) throw new Error('请选择适用场景')
    if (!input.weather.trim()) throw new Error('请选择适用天气')
    const uniqueIds = [...new Set(input.clothesIds)]
    if (uniqueIds.length === 0) throw new Error('请至少选择一件衣物')
    const found = uniqueIds
      .map((id) => this.getClothes(id))
      .filter((cloth): cloth is Clothes => Boolean(cloth))
    if (found.length !== uniqueIds.length) throw new Error('所选衣物中有条目已不存在，请重新选择')
  }

  createOutfit(input: OutfitInput): Outfit {
    this.validateOutfitInput(input)
    const id = randomUUID()
    const now = new Date().toISOString()
    const transaction = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO outfits (
            id, name, occasion, weather, ai_generated, ai_note, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          input.name.trim(),
          input.occasion.trim(),
          input.weather.trim(),
          input.aiGenerated ? 1 : 0,
          (input.aiNote ?? '').trim(),
          now,
          now
        )
      const insertRelation = this.db.prepare(
        'INSERT INTO outfit_clothes (outfit_id, clothes_id, sort_order) VALUES (?, ?, ?)'
      )
      ;[...new Set(input.clothesIds)].forEach((clothId, index) => {
        insertRelation.run(id, clothId, index)
      })
      if (input.sourceRecommendationId) {
        this.db
          .prepare('UPDATE ai_recommendations SET accepted_outfit_id = ? WHERE id = ?')
          .run(id, input.sourceRecommendationId)
      }
    })
    transaction()
    return this.getOutfit(id) as Outfit
  }

  updateOutfit(id: string, input: OutfitInput): Outfit {
    const existing = this.getOutfit(id)
    if (!existing) throw new Error('未找到要编辑的搭配')
    this.validateOutfitInput(input)
    const now = new Date().toISOString()
    const transaction = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE outfits SET
            name = ?, occasion = ?, weather = ?, ai_generated = ?, ai_note = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          input.name.trim(),
          input.occasion.trim(),
          input.weather.trim(),
          input.aiGenerated === undefined ? (existing.aiGenerated ? 1 : 0) : input.aiGenerated ? 1 : 0,
          input.aiNote === undefined ? existing.aiNote : input.aiNote.trim(),
          now,
          id
        )
      this.db.prepare('DELETE FROM outfit_clothes WHERE outfit_id = ?').run(id)
      const insertRelation = this.db.prepare(
        'INSERT INTO outfit_clothes (outfit_id, clothes_id, sort_order) VALUES (?, ?, ?)'
      )
      ;[...new Set(input.clothesIds)].forEach((clothId, index) => {
        insertRelation.run(id, clothId, index)
      })
    })
    transaction()
    return this.getOutfit(id) as Outfit
  }

  deleteOutfit(id: string): void {
    const result = this.db.prepare('DELETE FROM outfits WHERE id = ?').run(id)
    if (result.changes === 0) throw new Error('未找到要删除的搭配')
  }

  saveAiRecommendation(record: AiRecommendationRecord): void {
    this.db
      .prepare(
        `INSERT INTO ai_recommendations (
          id, kind, request_summary, request_json, response_json, status, error_message,
          accepted_outfit_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        record.id,
        record.kind,
        record.requestSummary,
        record.requestJson,
        record.responseJson,
        record.status,
        record.errorMessage,
        record.acceptedOutfitId,
        record.createdAt
      )
  }

  listAiRecommendations(): AiRecommendationRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM ai_recommendations ORDER BY created_at DESC')
      .all() as AiRecommendationRow[]
    return rows.map(mapAiRecord)
  }

  getSetting(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    return row?.value ?? null
  }

  setSetting(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, value, new Date().toISOString())
  }

  deleteSetting(key: string): void {
    this.db.prepare('DELETE FROM settings WHERE key = ?').run(key)
  }

  exportBackup(): BackupPayload {
    const clothes = this.listClothes()
    const outfits = this.listOutfits()
    const outfitClothes: OutfitClothesRow[] = []
    outfits.forEach((outfit) => {
      outfit.clothesIds.forEach((clothesId, sortOrder) => {
        outfitClothes.push({ outfitId: outfit.id, clothesId, sortOrder })
      })
    })
    return {
      app: 'my-wardrobe',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      data: {
        clothes,
        outfits,
        outfitClothes,
        aiRecommendations: this.listAiRecommendations()
      }
    }
  }

  replaceAllData(payload: BackupPayload): void {
    const transaction = this.db.transaction(() => {
      this.db.exec(`
        DELETE FROM ai_recommendations;
        DELETE FROM outfit_clothes;
        DELETE FROM outfits;
        DELETE FROM clothes;
      `)

      const insertClothes = this.db.prepare(
        `INSERT INTO clothes (
          id, name, category, color, price, purchase_date, wear_count, last_worn_at,
          is_dirty, laundry_started_at, image_data, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      for (const cloth of payload.data.clothes) {
        insertClothes.run(
          cloth.id,
          cloth.name.trim(),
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
          cloth.createdAt || new Date().toISOString(),
          cloth.updatedAt || new Date().toISOString()
        )
      }

      const insertOutfit = this.db.prepare(
        `INSERT INTO outfits (
          id, name, occasion, weather, ai_generated, ai_note, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      for (const outfit of payload.data.outfits) {
        insertOutfit.run(
          outfit.id,
          outfit.name.trim(),
          outfit.occasion,
          outfit.weather,
          outfit.aiGenerated ? 1 : 0,
          outfit.aiNote ?? '',
          outfit.createdAt || new Date().toISOString(),
          outfit.updatedAt || new Date().toISOString()
        )
      }

      const insertRelation = this.db.prepare(
        'INSERT INTO outfit_clothes (outfit_id, clothes_id, sort_order) VALUES (?, ?, ?)'
      )
      const relationList =
        payload.data.outfitClothes.length > 0
          ? payload.data.outfitClothes
          : payload.data.outfits.flatMap((outfit) =>
              outfit.clothesIds.map((clothesId, sortOrder) => ({
                outfitId: outfit.id,
                clothesId,
                sortOrder
              }))
            )
      for (const relation of relationList) {
        insertRelation.run(relation.outfitId, relation.clothesId, relation.sortOrder)
      }

      const insertAi = this.db.prepare(
        `INSERT INTO ai_recommendations (
          id, kind, request_summary, request_json, response_json, status, error_message,
          accepted_outfit_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      for (const record of payload.data.aiRecommendations) {
        insertAi.run(
          record.id,
          record.kind,
          record.requestSummary,
          record.requestJson,
          record.responseJson,
          record.status,
          record.errorMessage,
          record.acceptedOutfitId,
          record.createdAt
        )
      }
    })
    transaction()
  }

  loadDemoData(): void {
    const count = this.db.prepare('SELECT COUNT(*) AS count FROM clothes').get() as {
      count: number
    }
    if (count.count > 0) throw new Error('当前衣柜已有数据，示例衣橱只会载入到空衣柜中')

    const dateBefore = (days: number): string => {
      const date = new Date()
      date.setDate(date.getDate() - days)
      return toDateOnly(date)
    }
    const createdAt = new Date().toISOString()
    const demo: Array<
      ClothInput & {
        isDirty?: boolean
        laundryStartedAt?: string | null
      }
    > = [
      {
        name: '燕麦色针织开衫',
        category: '上装',
        color: '米色',
        price: 189,
        purchaseDate: dateBefore(120),
        wearCount: 14,
        lastWornAt: dateBefore(4),
        imageData: null,
        notes: '柔软、适合叠穿，降温时很实用。'
      },
      {
        name: '白色棉质衬衫',
        category: '上装',
        color: '白色',
        price: 129,
        purchaseDate: dateBefore(270),
        wearCount: 19,
        lastWornAt: dateBefore(8),
        imageData: null,
        notes: '面试和汇报都可以穿。'
      },
      {
        name: '藏蓝直筒牛仔裤',
        category: '下装',
        color: '藏蓝',
        price: 229,
        purchaseDate: dateBefore(310),
        wearCount: 28,
        lastWornAt: dateBefore(2),
        imageData: null,
        notes: '版型利落，和浅色上装很搭。'
      },
      {
        name: '黑色百褶半裙',
        category: '下装',
        color: '黑色',
        price: 169,
        purchaseDate: dateBefore(200),
        wearCount: 9,
        lastWornAt: dateBefore(40),
        imageData: null,
        notes: ''
      },
      {
        name: '焦糖色风衣',
        category: '外套',
        color: '驼色',
        price: 499,
        purchaseDate: dateBefore(390),
        wearCount: 17,
        lastWornAt: dateBefore(11),
        imageData: null,
        notes: '春秋通勤主力外套。'
      },
      {
        name: '酒红色连衣裙',
        category: '连衣裙',
        color: '酒红',
        price: 329,
        purchaseDate: dateBefore(150),
        wearCount: 6,
        lastWornAt: dateBefore(28),
        imageData: null,
        notes: '适合聚餐、看展和半正式场合。'
      },
      {
        name: '白色低帮板鞋',
        category: '鞋履',
        color: '白色',
        price: 359,
        purchaseDate: dateBefore(180),
        wearCount: 36,
        lastWornAt: dateBefore(1),
        imageData: null,
        notes: '日常高频，注意清洁鞋边。'
      },
      {
        name: '棕色乐福鞋',
        category: '鞋履',
        color: '棕色',
        price: 399,
        purchaseDate: dateBefore(430),
        wearCount: 11,
        lastWornAt: dateBefore(18),
        imageData: null,
        notes: ''
      },
      {
        name: '奶油色托特包',
        category: '包袋',
        color: '奶油',
        price: 259,
        purchaseDate: dateBefore(90),
        wearCount: 21,
        lastWornAt: dateBefore(3),
        imageData: null,
        notes: '能装下平板和课本。',
        isDirty: true,
        laundryStartedAt: null
      },
      {
        name: '灰色旧卫衣',
        category: '上装',
        color: '灰色',
        price: 149,
        purchaseDate: dateBefore(650),
        wearCount: 5,
        lastWornAt: dateBefore(445),
        imageData: null,
        notes: '已经很久没有穿过了。'
      },
      {
        name: '印花短袖',
        category: '上装',
        color: '绿色',
        price: 99,
        purchaseDate: dateBefore(720),
        wearCount: 0,
        lastWornAt: null,
        imageData: null,
        notes: '买来一直没有穿，保留作断舍离示例。'
      },
      {
        name: '黑色通勤西装',
        category: '外套',
        color: '黑色',
        price: 459,
        purchaseDate: dateBefore(240),
        wearCount: 4,
        lastWornAt: dateBefore(15),
        imageData: null,
        notes: '正式场合穿着，送洗中。',
        isDirty: true,
        laundryStartedAt: new Date(Date.now() - 8 * 3600 * 1000).toISOString()
      }
    ]

    const insert = this.db.prepare(
      `INSERT INTO clothes (
        id, name, category, color, price, purchase_date, wear_count, last_worn_at,
        is_dirty, laundry_started_at, image_data, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    const insertOutfit = this.db.prepare(
      `INSERT INTO outfits (
        id, name, occasion, weather, ai_generated, ai_note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    const insertRelation = this.db.prepare(
      'INSERT INTO outfit_clothes (outfit_id, clothes_id, sort_order) VALUES (?, ?, ?)'
    )

    const transaction = this.db.transaction(() => {
      const ids: string[] = []
      for (const cloth of demo) {
        const id = randomUUID()
        ids.push(id)
        insert.run(
          id,
          cloth.name,
          cloth.category,
          cloth.color,
          cloth.price,
          cloth.purchaseDate,
          cloth.wearCount,
          cloth.lastWornAt,
          cloth.isDirty ? 1 : 0,
          cloth.laundryStartedAt ?? null,
          cloth.imageData,
          cloth.notes,
          createdAt,
          createdAt
        )
      }

      const outfits = [
        {
          name: '图书馆清爽通勤',
          occasion: '上课',
          weather: '多云',
          ids: [ids[1], ids[2], ids[6], ids[8]].filter((id): id is string => Boolean(id)),
          note: '白衬衫与藏蓝牛仔裤是安静、清爽的经典组合。'
        },
        {
          name: '秋日看展约会',
          occasion: '约会',
          weather: '晴天',
          ids: [ids[5], ids[4], ids[7], ids[8]].filter((id): id is string => Boolean(id)),
          note: '酒红连衣裙与驼色风衣形成温暖层次，适合看展和半正式约会。'
        }
      ]
      for (const outfit of outfits) {
        const outfitId = randomUUID()
        insertOutfit.run(
          outfitId,
          outfit.name,
          outfit.occasion,
          outfit.weather,
          0,
          outfit.note,
          createdAt,
          createdAt
        )
        ;[...new Set(outfit.ids)].forEach((clothId, index) => {
          insertRelation.run(outfitId, clothId, index)
        })
      }
    })
    transaction()
  }

  getDormantClothes(): Clothes[] {
    return this.listClothes().filter((cloth) => isDeclutterCandidate(cloth))
  }

  isValidDate(value: unknown): boolean {
    return typeof value === 'string' && Boolean(parseDateOnly(value))
  }
}
