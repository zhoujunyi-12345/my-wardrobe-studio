import { contextBridge, ipcRenderer } from 'electron'
import type { WardrobeApi } from '@shared/api'
import type {
  AiOutfitRequest,
  ClothInput,
  CloudAuthInput,
  LaundryStatus,
  OutfitInput
} from '@shared/types'
import type { SettingsUpdate } from '@shared/api'

const api: WardrobeApi = {
  app: {
    getMeta: () => ipcRenderer.invoke('app:get-meta')
  },
  clothes: {
    list: () => ipcRenderer.invoke('clothes:list'),
    create: (input: ClothInput) => ipcRenderer.invoke('clothes:create', input),
    update: (id: string, input: ClothInput) => ipcRenderer.invoke('clothes:update', id, input),
    remove: (id: string) => ipcRenderer.invoke('clothes:remove', id),
    setLaundryStatus: (id: string, status: LaundryStatus) =>
      ipcRenderer.invoke('clothes:set-laundry-status', id, status),
    recordWear: (id: string, markDirty: boolean) =>
      ipcRenderer.invoke('clothes:record-wear', id, markDirty)
  },
  outfits: {
    list: () => ipcRenderer.invoke('outfits:list'),
    create: (input: OutfitInput) => ipcRenderer.invoke('outfits:create', input),
    update: (id: string, input: OutfitInput) => ipcRenderer.invoke('outfits:update', id, input),
    remove: (id: string) => ipcRenderer.invoke('outfits:remove', id),
    recordWear: (id: string, markDirty: boolean) =>
      ipcRenderer.invoke('outfits:record-wear', id, markDirty)
  },
  ai: {
    recommendOutfits: (request: AiOutfitRequest) =>
      ipcRenderer.invoke('ai:recommend-outfits', request),
    getDeclutterAdvice: () => ipcRenderer.invoke('ai:declutter-advice'),
    testConnection: () => ipcRenderer.invoke('ai:test-connection')
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (update: SettingsUpdate) => ipcRenderer.invoke('settings:update', update)
  },
  backup: {
    exportJson: () => ipcRenderer.invoke('backup:export'),
    previewImport: () => ipcRenderer.invoke('backup:preview-import'),
    commitImport: (token: string) => ipcRenderer.invoke('backup:commit-import', token),
    loadDemoData: () => ipcRenderer.invoke('backup:load-demo')
  },
  cloud: {
    upload: (auth: CloudAuthInput) => ipcRenderer.invoke('cloud:upload', auth),
    download: (auth: CloudAuthInput) => ipcRenderer.invoke('cloud:download', auth)
  }
}

contextBridge.exposeInMainWorld('wardrobe', api)

