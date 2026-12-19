import { randomUUID } from 'node:crypto'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  safeStorage,
  shell
} from 'electron'
import {
  DEFAULT_AI_BASE_URL,
  DEFAULT_AI_MODEL,
  toDateOnly,
  validateBackupPayload
} from '@shared/domain'
import type {
  AiOutfitRequest,
  AppMeta,
  AppSettings,
  BackupPayload,
  BackupPreview,
  Clothes,
  ClothInput,
  CloudAuthInput,
  LaundryStatus,
  OutfitInput
} from '@shared/types'
import type { SettingsUpdate } from '@shared/api'
import {
  AiRequestError,
  getDeclutterAdvice,
  recommendOutfits,
  testAiConnection,
  type AiConfig
} from './ai'
import { downloadCloudBackup, uploadCloudBackup } from './cloud'
import { WardrobeDatabase } from './database'

let mainWindow: BrowserWindow | null = null
let database: WardrobeDatabase | null = null
let databasePath = ''
const pendingBackups = new Map<string, BackupPayload>()

function requireDatabase(): WardrobeDatabase {
  if (!database) throw new Error('本地数据库尚未准备完成，请稍后重试')
  return database
}

function encodeSecret(value: string): string {
  if (safeStorage.isEncryptionAvailable()) {
    return `safe:${safeStorage.encryptString(value).toString('base64')}`
  }
  return `plain:${Buffer.from(value, 'utf8').toString('base64')}`
}

function decodeSecret(value: string | null): string {
  if (!value) return ''
  try {
    if (value.startsWith('safe:')) {
      return safeStorage.decryptString(Buffer.from(value.slice(5), 'base64'))
    }
    if (value.startsWith('plain:')) {
      return Buffer.from(value.slice(6), 'base64').toString('utf8')
    }
    return ''
  } catch {
    return ''
  }
}

function getAiConfig(db: WardrobeDatabase): AiConfig {
  return {
    baseUrl: db.getSetting('ai_base_url') || DEFAULT_AI_BASE_URL,
    model: db.getSetting('ai_model') || DEFAULT_AI_MODEL,
    apiKey: decodeSecret(db.getSetting('ai_api_key_enc'))
  }
}

function getSettings(db: WardrobeDatabase): AppSettings {
  return {
    ai: {
      baseUrl: db.getSetting('ai_base_url') || DEFAULT_AI_BASE_URL,
      model: db.getSetting('ai_model') || DEFAULT_AI_MODEL,
      hasApiKey: Boolean(db.getSetting('ai_api_key_enc'))
    },
    supabase: {
      url: db.getSetting('supabase_url') || '',
      anonKey: db.getSetting('supabase_anon_key') || ''
    },
    storagePath: databasePath,
    version: app.getVersion()
  }
}

function validateUrlSetting(value: string, label: string, allowEmpty = false): string {
  const trimmed = value.trim().replace(/\/+$/, '')
  if (!trimmed && allowEmpty) return ''
  try {
    const url = new URL(trimmed)
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('protocol')
    return trimmed
  } catch {
    throw new Error(`${label}格式不正确，请填写完整的 http 或 https 地址`)
  }
}

function makeBackupPreview(payload: BackupPayload, fileName: string): BackupPreview {
  const token = randomUUID()
  pendingBackups.set(token, payload)
  if (pendingBackups.size > 8) {
    const oldestKey = pendingBackups.keys().next().value
    if (oldestKey) pendingBackups.delete(oldestKey)
  }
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

function registerIpcHandlers(): void {
  ipcMain.handle('app:get-meta', (): AppMeta => {
    return {
      version: app.getVersion(),
      storagePath: databasePath,
      platform: process.platform
    }
  })

  ipcMain.handle('clothes:list', (): Clothes[] => requireDatabase().listClothes())
  ipcMain.handle('clothes:create', (_event, input: ClothInput) =>
    requireDatabase().createClothes(input)
  )
  ipcMain.handle('clothes:update', (_event, id: string, input: ClothInput) =>
    requireDatabase().updateClothes(id, input)
  )
  ipcMain.handle('clothes:remove', (_event, id: string) => {
    requireDatabase().deleteClothes(id)
  })
  ipcMain.handle(
    'clothes:set-laundry-status',
    (_event, id: string, status: LaundryStatus) => {
      if (!['clean', 'to_wash', 'washing'].includes(status)) throw new Error('洗衣状态无效')
      return requireDatabase().setLaundryStatus(id, status)
    }
  )
  ipcMain.handle('clothes:record-wear', (_event, id: string, markDirty: boolean) =>
    requireDatabase().recordClothWear(id, Boolean(markDirty))
  )

  ipcMain.handle('outfits:list', () => requireDatabase().listOutfits())
  ipcMain.handle('outfits:create', (_event, input: OutfitInput) =>
    requireDatabase().createOutfit(input)
  )
  ipcMain.handle('outfits:update', (_event, id: string, input: OutfitInput) =>
    requireDatabase().updateOutfit(id, input)
  )
  ipcMain.handle('outfits:remove', (_event, id: string) => {
    requireDatabase().deleteOutfit(id)
  })
  ipcMain.handle('outfits:record-wear', (_event, id: string, markDirty: boolean) => {
    requireDatabase().recordOutfitWear(id, Boolean(markDirty))
  })

  ipcMain.handle('settings:get', () => getSettings(requireDatabase()))
  ipcMain.handle('settings:update', (_event, update: SettingsUpdate) => {
    const db = requireDatabase()
    if (update.ai) {
      if (update.ai.baseUrl !== undefined) {
        db.setSetting('ai_base_url', validateUrlSetting(update.ai.baseUrl, 'AI 接口地址'))
      }
      if (update.ai.model !== undefined) {
        const model = update.ai.model.trim()
        if (!model) throw new Error('模型名称不能为空')
        db.setSetting('ai_model', model)
      }
      if (update.ai.apiKey === null || update.ai.apiKey === '') {
        db.deleteSetting('ai_api_key_enc')
      } else if (typeof update.ai.apiKey === 'string') {
        const key = update.ai.apiKey.trim()
        if (key.length < 8) throw new Error('API Key 长度过短，请检查是否复制完整')
        db.setSetting('ai_api_key_enc', encodeSecret(key))
      }
    }
    if (update.supabase) {
      if (update.supabase.url !== undefined) {
        db.setSetting(
          'supabase_url',
          validateUrlSetting(update.supabase.url, 'Supabase 项目地址', true)
        )
      }
      if (update.supabase.anonKey !== undefined) {
        db.setSetting('supabase_anon_key', update.supabase.anonKey.trim())
      }
    }
    return getSettings(db)
  })

  ipcMain.handle('ai:test-connection', async () => {
    return testAiConnection(getAiConfig(requireDatabase()))
  })
  ipcMain.handle('ai:recommend-outfits', async (_event, request: AiOutfitRequest) => {
    return recommendOutfits(requireDatabase(), getAiConfig(requireDatabase()), request)
  })
  ipcMain.handle('ai:declutter-advice', async () => {
    return getDeclutterAdvice(requireDatabase(), getAiConfig(requireDatabase()))
  })

  ipcMain.handle('backup:export', async () => {
    const db = requireDatabase()
    const options = {
      title: '导出我的衣柜备份',
      defaultPath: join(app.getPath('documents'), `我的衣柜备份-${toDateOnly()}.json`),
      filters: [{ name: 'JSON 备份文件', extensions: ['json'] }]
    }
    const result = mainWindow
      ? await dialog.showSaveDialog(mainWindow, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return { canceled: true }
    const payload = db.exportBackup()
    await writeFile(result.filePath, JSON.stringify(payload, null, 2), 'utf8')
    return {
      canceled: false,
      filePath: result.filePath,
      counts: {
        clothes: payload.data.clothes.length,
        outfits: payload.data.outfits.length
      }
    }
  })

  ipcMain.handle('backup:preview-import', async () => {
    const options = {
      title: '选择我的衣柜备份文件',
      properties: ['openFile' as const],
      filters: [{ name: 'JSON 备份文件', extensions: ['json'] }]
    }
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options)
    const filePath = result.filePaths[0]
    if (result.canceled || !filePath) return null
    const info = await stat(filePath)
    if (info.size > 50 * 1024 * 1024) {
      throw new Error('备份文件超过 50MB，当前版本无法安全导入')
    }
    const text = await readFile(filePath, 'utf8')
    let raw: unknown
    try {
      raw = JSON.parse(text)
    } catch {
      throw new Error('文件不是有效的 JSON，可能已损坏或内容不完整')
    }
    const payload = validateBackupPayload(raw)
    return makeBackupPreview(payload, filePath.split(/[\\/]/).pop() ?? '备份文件.json')
  })

  ipcMain.handle('backup:commit-import', (_event, token: string) => {
    const payload = pendingBackups.get(token)
    if (!payload) throw new Error('导入预览已失效，请重新选择备份文件')
    requireDatabase().replaceAllData(payload)
    pendingBackups.delete(token)
    return {
      counts: {
        clothes: payload.data.clothes.length,
        outfits: payload.data.outfits.length
      }
    }
  })

  ipcMain.handle('backup:load-demo', () => {
    requireDatabase().loadDemoData()
  })

  ipcMain.handle('cloud:upload', async (_event, auth: CloudAuthInput) => {
    const db = requireDatabase()
    const payload = db.exportBackup()
    await uploadCloudBackup(auth, payload)
    return {
      counts: {
        clothes: payload.data.clothes.length,
        outfits: payload.data.outfits.length
      }
    }
  })

  ipcMain.handle('cloud:download', async (_event, auth: CloudAuthInput) => {
    const payload = await downloadCloudBackup(auth)
    return makeBackupPreview(payload, 'Supabase 云端备份')
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 940,
    minWidth: 1060,
    minHeight: 720,
    show: false,
    title: '我的衣柜 · 衣间',
    backgroundColor: '#F3EDE3',
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    app.setAppUserModelId('com.mywardrobe.studio')
    databasePath = join(app.getPath('userData'), 'wardrobe.sqlite')
    database = new WardrobeDatabase(databasePath)
    registerIpcHandlers()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', () => {
    database?.close()
    database = null
  })
}
