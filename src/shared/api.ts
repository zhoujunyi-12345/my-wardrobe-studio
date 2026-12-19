import type {
  AiDeclutterResult,
  AiOutfitRequest,
  AiOutfitResult,
  AppMeta,
  AppSettings,
  BackupPreview,
  Clothes,
  ClothInput,
  CloudAuthInput,
  LaundryStatus,
  Outfit,
  OutfitInput
} from './types'

export interface SettingsUpdate {
  ai?: {
    baseUrl?: string
    model?: string
    apiKey?: string | null
  }
  supabase?: {
    url?: string
    anonKey?: string
  }
}

export interface ExportBackupResult {
  canceled: boolean
  filePath?: string
  counts?: {
    clothes: number
    outfits: number
  }
}

export interface ImportCommitResult {
  counts: {
    clothes: number
    outfits: number
  }
}

export interface WardrobeApi {
  app: {
    getMeta: () => Promise<AppMeta>
  }
  clothes: {
    list: () => Promise<Clothes[]>
    create: (input: ClothInput) => Promise<Clothes>
    update: (id: string, input: ClothInput) => Promise<Clothes>
    remove: (id: string) => Promise<void>
    setLaundryStatus: (id: string, status: LaundryStatus) => Promise<Clothes>
    recordWear: (id: string, markDirty: boolean) => Promise<Clothes>
  }
  outfits: {
    list: () => Promise<Outfit[]>
    create: (input: OutfitInput) => Promise<Outfit>
    update: (id: string, input: OutfitInput) => Promise<Outfit>
    remove: (id: string) => Promise<void>
    recordWear: (id: string, markDirty: boolean) => Promise<void>
  }
  ai: {
    recommendOutfits: (request: AiOutfitRequest) => Promise<AiOutfitResult>
    getDeclutterAdvice: () => Promise<AiDeclutterResult>
    testConnection: () => Promise<{ model: string; message: string }>
  }
  settings: {
    get: () => Promise<AppSettings>
    update: (update: SettingsUpdate) => Promise<AppSettings>
  }
  backup: {
    exportJson: () => Promise<ExportBackupResult>
    previewImport: () => Promise<BackupPreview | null>
    commitImport: (token: string) => Promise<ImportCommitResult>
    loadDemoData: () => Promise<void>
  }
  cloud: {
    upload: (auth: CloudAuthInput) => Promise<ImportCommitResult>
    download: (auth: CloudAuthInput) => Promise<BackupPreview>
  }
}

