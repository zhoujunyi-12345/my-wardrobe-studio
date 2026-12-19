import { afterEach, describe, expect, it } from 'vitest'
import { WardrobeDatabase } from '../src/main/database'

const databases: WardrobeDatabase[] = []

function createDb(): WardrobeDatabase {
  const db = new WardrobeDatabase(':memory:')
  databases.push(db)
  return db
}

afterEach(() => {
  while (databases.length) {
    databases.pop()?.close()
  }
})

describe('SQLite 本地数据闭环', () => {
  it('完成衣物 CRUD、搜索所需字段与洗护状态流转', () => {
    const db = createDb()
    const created = db.createClothes({
      name: '白色衬衫',
      category: '上装',
      color: '白色',
      price: 129,
      purchaseDate: '2026-01-10',
      wearCount: 2,
      lastWornAt: '2026-03-01',
      imageData: null,
      notes: '面试穿'
    })
    expect(created.id).toBeTruthy()
    expect(db.listClothes()).toHaveLength(1)

    const updated = db.updateClothes(created.id, {
      name: '白色棉质衬衫',
      category: '上装',
      color: '白色',
      price: 119,
      purchaseDate: '2026-01-10',
      wearCount: 3,
      lastWornAt: '2026-04-01',
      imageData: null,
      notes: '已熨烫'
    })
    expect(updated.name).toBe('白色棉质衬衫')
    expect(updated.price).toBe(119)

    expect(db.setLaundryStatus(created.id, 'to_wash').isDirty).toBe(true)
    const washing = db.setLaundryStatus(created.id, 'washing')
    expect(washing.laundryStartedAt).toBeTruthy()
    expect(db.setLaundryStatus(created.id, 'clean').isDirty).toBe(false)
  })

  it('保存多对多搭配并在整套穿着时同步更新衣物', () => {
    const db = createDb()
    const top = db.createClothes({
      name: '针织开衫',
      category: '上装',
      color: '米色',
      price: 189,
      purchaseDate: '2026-02-01',
      wearCount: 1,
      lastWornAt: null,
      imageData: null,
      notes: ''
    })
    const bottom = db.createClothes({
      name: '直筒牛仔裤',
      category: '下装',
      color: '藏蓝',
      price: 229,
      purchaseDate: '2026-02-01',
      wearCount: 2,
      lastWornAt: null,
      imageData: null,
      notes: ''
    })
    const outfit = db.createOutfit({
      name: '清爽上课',
      occasion: '上课',
      weather: '多云',
      clothesIds: [top.id, bottom.id]
    })
    expect(outfit.clothesIds).toEqual([top.id, bottom.id])

    db.recordOutfitWear(outfit.id, true)
    const after = db.listClothes()
    expect(after.find((item) => item.id === top.id)).toMatchObject({
      wearCount: 2,
      isDirty: true
    })
    expect(after.find((item) => item.id === bottom.id)).toMatchObject({
      wearCount: 3,
      isDirty: true
    })

    db.deleteClothes(top.id)
    expect(db.getOutfit(outfit.id)?.clothesIds).toEqual([bottom.id])
  })

  it('导出 JSON 后可在全新数据库中完整恢复', () => {
    const source = createDb()
    const cloth = source.createClothes({
      name: '焦糖风衣',
      category: '外套',
      color: '驼色',
      price: 499,
      purchaseDate: '2025-01-01',
      wearCount: 6,
      lastWornAt: '2026-11-01',
      imageData: 'data:image/jpeg;base64,abc',
      notes: '春秋穿'
    })
    source.createOutfit({
      name: '秋日通勤',
      occasion: '通勤',
      weather: '大风',
      clothesIds: [cloth.id]
    })
    source.setLaundryStatus(cloth.id, 'washing')
    const backup = source.exportBackup()

    const target = createDb()
    target.replaceAllData(backup)
    const restored = target.exportBackup()
    expect(restored.data.clothes).toHaveLength(1)
    expect(restored.data.outfits).toHaveLength(1)
    expect(restored.data.outfits[0]?.clothesIds).toEqual([cloth.id])
    expect(restored.data.clothes[0]?.laundryStartedAt).toBe(backup.data.clothes[0]?.laundryStartedAt)
  })

  it('示例数据包含待洗、清洗中、超过一年未穿与已保存搭配', () => {
    const db = createDb()
    db.loadDemoData()
    const exported = db.exportBackup()
    expect(exported.data.clothes).toHaveLength(12)
    expect(exported.data.outfits).toHaveLength(2)
    expect(db.getDormantClothes()).toHaveLength(2)
    expect(db.listClothes().filter((cloth) => cloth.isDirty)).toHaveLength(2)
    expect(() => db.loadDemoData()).toThrow('示例衣橱只会载入到空衣柜中')
  })
})
