import { validateBackupPayload } from '@shared/domain'
import type { BackupPayload, CloudAuthInput } from '@shared/types'
import { AiRequestError } from './ai'

function normalizeHttpUrl(value: string, label: string): string {
  const trimmed = value.trim().replace(/\/+$/, '')
  try {
    const url = new URL(trimmed)
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('protocol')
    return trimmed
  } catch {
    throw new AiRequestError(`${label}格式不正确，请填写完整的 http 或 https 地址`)
  }
}

async function callRpc<T>(auth: CloudAuthInput, fn: string, body: Record<string, unknown>): Promise<T> {
  const baseUrl = normalizeHttpUrl(auth.url, 'Supabase 项目地址')
  if (!auth.anonKey.trim()) throw new AiRequestError('请填写 Supabase anon key')
  if (!auth.accessToken.trim()) throw new AiRequestError('请先登录 Supabase 账户')

  let response: Response
  try {
    response = await fetch(`${baseUrl}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: auth.anonKey.trim(),
        Authorization: `Bearer ${auth.accessToken.trim()}`
      },
      body: JSON.stringify(body)
    })
  } catch {
    throw new AiRequestError('无法连接 Supabase，请检查网络与项目地址')
  }

  const text = await response.text()
  let parsed: unknown = null
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = null
  }

  if (!response.ok) {
    const record =
      parsed && typeof parsed === 'object'
        ? (parsed as { message?: string; error_description?: string; hint?: string })
        : null
    const detail = record?.message ?? record?.error_description ?? ''
    if (response.status === 401 || response.status === 403) {
      throw new AiRequestError('Supabase 登录已失效或没有权限，请重新登录')
    }
    if (response.status === 404) {
      throw new AiRequestError('Supabase 中尚未安装云备份 SQL，请先执行 supabase/schema.sql')
    }
    throw new AiRequestError(
      `云备份请求失败（${response.status}）${detail ? `：${detail.slice(0, 160)}` : ''}`
    )
  }
  return parsed as T
}

export async function uploadCloudBackup(
  auth: CloudAuthInput,
  payload: BackupPayload
): Promise<void> {
  await callRpc(auth, 'replace_cloud_backup', { p_payload: payload })
}

export async function downloadCloudBackup(auth: CloudAuthInput): Promise<BackupPayload> {
  const raw = await callRpc<unknown>(auth, 'get_cloud_backup', {})
  if (!raw) throw new AiRequestError('云端还没有备份，请先上传一次本地衣橱')
  return validateBackupPayload(raw)
}

