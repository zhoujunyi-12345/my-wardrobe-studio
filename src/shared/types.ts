export type LaundryStatus = 'clean' | 'to_wash' | 'washing'
export type AiTaskKind = 'outfit' | 'declutter'
export type AiTaskStatus = 'success' | 'error'
export type PageId = 'wardrobe' | 'laundry' | 'outfits' | 'declutter'

export interface Clothes {
  id: string
  name: string
  category: string
  color: string
  price: number
  purchaseDate: string
  wearCount: number
  lastWornAt: string | null
  isDirty: boolean
  laundryStartedAt: string | null
  imageData: string | null
  notes: string
  createdAt: string
  updatedAt: string
}

export interface ClothInput {
  name: string
  category: string
  color: string
  price: number
  purchaseDate: string
  wearCount: number
  lastWornAt: string | null
  imageData: string | null
  notes: string
}

export interface Outfit {
  id: string
  name: string
  occasion: string
  weather: string
  aiGenerated: boolean
  aiNote: string
  clothesIds: string[]
  createdAt: string
  updatedAt: string
}

export interface OutfitInput {
  name: string
  occasion: string
  weather: string
  aiGenerated?: boolean
  aiNote?: string
  clothesIds: string[]
  sourceRecommendationId?: string | null
}

export interface OutfitClothesRow {
  outfitId: string
  clothesId: string
  sortOrder: number
}

export interface AiRecommendationRecord {
  id: string
  kind: AiTaskKind
  requestSummary: string
  requestJson: string
  responseJson: string | null
  status: AiTaskStatus
  errorMessage: string | null
  acceptedOutfitId: string | null
  createdAt: string
}

export interface BackupPayload {
  app: 'my-wardrobe'
  schemaVersion: 1
  exportedAt: string
  data: {
    clothes: Clothes[]
    outfits: Outfit[]
    outfitClothes: OutfitClothesRow[]
    aiRecommendations: AiRecommendationRecord[]
  }
}

export interface BackupPreview {
  token: string
  fileName: string
  exportedAt: string
  counts: {
    clothes: number
    outfits: number
    aiRecommendations: number
  }
}

export interface DeclutterCandidate extends Clothes {
  daysUnused: number
  neverWorn: boolean
  costPerWear: number | null
}

export interface WardrobeStats {
  totalCount: number
  totalSpend: number
  totalWearCount: number
  averageCostPerWear: number | null
  cleanCount: number
  toWashCount: number
  washingCount: number
  dormantCount: number
}

export interface AppSettings {
  ai: {
    baseUrl: string
    model: string
    hasApiKey: boolean
  }
  supabase: {
    url: string
    anonKey: string
  }
  storagePath: string
  version: string
}

export interface AppMeta {
  version: string
  storagePath: string
  platform: string
}

export interface AiOutfitRequest {
  occasion: string
  weather: string
  temperature: number | null
  stylePreference: string
  additionalNotes: string
}

export interface AiOutfitSuggestion {
  name: string
  occasion: string
  weather: string
  itemIds: string[]
  stylingNote: string
  whyItWorks: string
  weatherFit: string
  occasionFit: string
  missingSuggestion: string
}

export interface AiOutfitResult {
  recommendationId: string
  summary: string
  recommendations: AiOutfitSuggestion[]
  missingItems: string[]
  model: string
}

export interface AiDeclutterAction {
  title: string
  detail: string
  clothingIds: string[]
}

export interface AiDeclutterResult {
  recommendationId: string
  headline: string
  summary: string
  actions: AiDeclutterAction[]
  model: string
}

export interface CloudAuthInput {
  url: string
  anonKey: string
  accessToken: string
}

