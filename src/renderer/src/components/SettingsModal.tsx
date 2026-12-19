import { useEffect, useMemo, useState } from 'react'
import { createClient, type Session } from '@supabase/supabase-js'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Cloud,
  CloudDownload,
  CloudUpload,
  Database,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  Info,
  KeyRound,
  LoaderCircle,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus
} from 'lucide-react'
import { DEFAULT_AI_BASE_URL, DEFAULT_AI_MODEL } from '@shared/domain'
import type { BackupPreview } from '@shared/types'
import { useApp } from '@/context/AppContext'
import { cx, getErrorMessage } from '@/lib/format'
import { InlineNotice } from './Feedback'
import { Modal } from './Modal'

type SettingsTab = 'ai' | 'cloud' | 'about'

interface SettingsModalProps {
  open: boolean
  onClose: () => void
  onOpenPreview: (preview: BackupPreview) => void
}

export function SettingsModal({
  open,
  onClose,
  onOpenPreview
}: SettingsModalProps): JSX.Element {
  const { clothes, settings, meta, refresh, notify } = useApp()
  const [tab, setTab] = useState<SettingsTab>('ai')
  const [aiBaseUrl, setAiBaseUrl] = useState(DEFAULT_AI_BASE_URL)
  const [aiModel, setAiModel] = useState(DEFAULT_AI_MODEL)
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [savingAi, setSavingAi] = useState(false)
  const [testingAi, setTestingAi] = useState(false)
  const [aiMessage, setAiMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null
  )

  const [supaUrl, setSupaUrl] = useState('')
  const [supaAnonKey, setSupaAnonKey] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState<'login' | 'signup' | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [cloudBusy, setCloudBusy] = useState<'upload' | 'download' | null>(null)
  const [cloudMessage, setCloudMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null
  )
  const [dataBusy, setDataBusy] = useState<string | null>(null)

  useEffect(() => {
    if (!open || !settings) return
    setAiBaseUrl(settings.ai.baseUrl || DEFAULT_AI_BASE_URL)
    setAiModel(settings.ai.model || DEFAULT_AI_MODEL)
    setApiKey('')
    setShowKey(false)
    setAiMessage(null)
    setSupaUrl(settings.supabase.url)
    setSupaAnonKey(settings.supabase.anonKey)
    setCloudMessage(null)
    setPassword('')

    let active = true
    if (settings.supabase.url && settings.supabase.anonKey) {
      try {
        const client = createClient(settings.supabase.url, settings.supabase.anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false
          }
        })
        void client.auth.getSession().then(({ data }) => {
          if (active) setSession(data.session ?? null)
        })
      } catch {
        if (active) setSession(null)
      }
    } else {
      setSession(null)
    }
    return () => {
      active = false
    }
    // Only hydrate the form when the modal opens; saving settings during the
    // same session should not wipe fields or success/error messages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const makeSupabaseClient = (urlValue: string, keyValue: string) =>
    createClient(urlValue.trim().replace(/\/+$/, ''), keyValue.trim(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false
      }
    })

  const saveAi = async (options?: { clearKey?: boolean }): Promise<boolean> => {
    setSavingAi(true)
    setAiMessage(null)
    try {
      const update = {
        baseUrl: aiBaseUrl.trim(),
        model: aiModel.trim(),
        ...(options?.clearKey ? { apiKey: null } : apiKey.trim() ? { apiKey: apiKey.trim() } : {})
      }
      await window.wardrobe.settings.update({ ai: update })
      setApiKey('')
      await refresh(true)
      setAiMessage({
        tone: 'success',
        text: options?.clearKey ? '已清除本机保存的 API Key' : 'AI 配置已安全保存到本机'
      })
      notify(options?.clearKey ? 'API Key 已清除' : 'AI 配置已保存')
      return true
    } catch (error) {
      const message = getErrorMessage(error)
      setAiMessage({ tone: 'error', text: message })
      notify('保存 AI 配置失败', 'error')
      return false
    } finally {
      setSavingAi(false)
    }
  }

  const testAi = async (): Promise<void> => {
    setTestingAi(true)
    setAiMessage(null)
    try {
      if (apiKey.trim()) {
        const saved = await saveAi()
        if (!saved) return
      }
      const result = await window.wardrobe.ai.testConnection()
      setAiMessage({ tone: 'success', text: `${result.message}（${result.model}）` })
      notify('DeepSeek 连接测试成功')
    } catch (error) {
      const message = getErrorMessage(error)
      setAiMessage({ tone: 'error', text: message })
      notify('AI 连接测试失败', 'error')
    } finally {
      setTestingAi(false)
    }
  }

  const saveSupabaseConfig = async (): Promise<{ url: string; anonKey: string } | null> => {
    try {
      const next = await window.wardrobe.settings.update({
        supabase: { url: supaUrl.trim(), anonKey: supaAnonKey.trim() }
      })
      await refresh(true)
      return next.supabase
    } catch (error) {
      setCloudMessage({ tone: 'error', text: getErrorMessage(error) })
      return null
    }
  }

  const handleAuth = async (mode: 'login' | 'signup'): Promise<void> => {
    setCloudMessage(null)
    if (!supaUrl.trim() || !supaAnonKey.trim()) {
      setCloudMessage({ tone: 'error', text: '请先填写 Supabase 项目地址和 anon key' })
      return
    }
    if (!email.trim() || password.length < 6) {
      setCloudMessage({ tone: 'error', text: '请输入有效邮箱，密码至少 6 位' })
      return
    }
    setAuthBusy(mode)
    try {
      const config = await saveSupabaseConfig()
      if (!config) return
      const client = makeSupabaseClient(config.url, config.anonKey)
      const response =
        mode === 'login'
          ? await client.auth.signInWithPassword({ email: email.trim(), password })
          : await client.auth.signUp({ email: email.trim(), password })
      if (response.error) throw response.error
      if (response.data.session) {
        setSession(response.data.session)
        setPassword('')
        setCloudMessage({
          tone: 'success',
          text: mode === 'login' ? '登录成功，可以上传或恢复云备份' : '注册并登录成功'
        })
        notify(mode === 'login' ? 'Supabase 登录成功' : 'Supabase 账户创建成功')
      } else {
        setCloudMessage({
          tone: 'success',
          text: '注册成功。请先到邮箱完成验证，再回到这里登录。'
        })
      }
    } catch (error) {
      setCloudMessage({ tone: 'error', text: getErrorMessage(error) })
      notify('Supabase 登录或注册失败', 'error')
    } finally {
      setAuthBusy(null)
    }
  }

  const signOut = async (): Promise<void> => {
    try {
      if (supaUrl.trim() && supaAnonKey.trim()) {
        const client = makeSupabaseClient(supaUrl, supaAnonKey)
        await client.auth.signOut()
      }
    } finally {
      setSession(null)
      setCloudMessage({ tone: 'success', text: '已退出 Supabase 账户' })
    }
  }

  const activeCloudAuth = () => ({
    url: supaUrl.trim(),
    anonKey: supaAnonKey.trim(),
    accessToken: session?.access_token ?? ''
  })

  const uploadCloud = async (): Promise<void> => {
    if (!session) return
    setCloudBusy('upload')
    setCloudMessage(null)
    try {
      const config = await saveSupabaseConfig()
      if (!config) return
      const result = await window.wardrobe.cloud.upload(activeCloudAuth())
      const text = `已上传 ${result.counts.clothes} 件衣物、${result.counts.outfits} 套搭配到 Supabase`
      setCloudMessage({ tone: 'success', text })
      notify('云备份上传成功')
    } catch (error) {
      const message = getErrorMessage(error)
      setCloudMessage({ tone: 'error', text: message })
      notify('云备份上传失败', 'error')
    } finally {
      setCloudBusy(null)
    }
  }

  const downloadCloud = async (): Promise<void> => {
    if (!session) return
    setCloudBusy('download')
    setCloudMessage(null)
    try {
      const config = await saveSupabaseConfig()
      if (!config) return
      const preview = await window.wardrobe.cloud.download(activeCloudAuth())
      onClose()
      onOpenPreview(preview)
    } catch (error) {
      const message = getErrorMessage(error)
      setCloudMessage({ tone: 'error', text: message })
      notify('读取云备份失败', 'error')
    } finally {
      setCloudBusy(null)
    }
  }

  const exportBackup = async (): Promise<void> => {
    setDataBusy('export')
    try {
      const result = await window.wardrobe.backup.exportJson()
      if (!result.canceled) {
        notify(`备份已导出：${result.counts?.clothes ?? 0} 件衣物，${result.counts?.outfits ?? 0} 套搭配`)
      }
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setDataBusy(null)
    }
  }

  const previewImport = async (): Promise<void> => {
    setDataBusy('import')
    try {
      const preview = await window.wardrobe.backup.previewImport()
      if (preview) {
        onClose()
        onOpenPreview(preview)
      }
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setDataBusy(null)
    }
  }

  const loadDemo = async (): Promise<void> => {
    setDataBusy('demo')
    try {
      await window.wardrobe.backup.loadDemoData()
      await refresh(true)
      notify('示例衣橱已载入')
      onClose()
    } catch (error) {
      notify(getErrorMessage(error), 'error')
    } finally {
      setDataBusy(null)
    }
  }

  const tabs = useMemo(
    () => [
      { id: 'ai' as const, label: 'AI 顾问', hint: 'DeepSeek API', icon: Bot },
      { id: 'cloud' as const, label: '云备份', hint: 'Supabase（可选）', icon: Cloud },
      { id: 'about' as const, label: '数据与关于', hint: '本地数据库', icon: Database }
    ],
    []
  )

  return (
    <Modal
      open={open}
      title="设置与云备份"
      eyebrow="PREFERENCES"
      description="AI 密钥只保存在本机；Supabase 仅作为可选的加密权限云备份，不影响离线使用。"
      size="xl"
      onClose={onClose}
      className="settings-modal"
    >
      <div className="settings-layout">
        <nav className="settings-tabs" aria-label="设置分类">
          {tabs.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                className={cx('settings-tab', tab === item.id && 'is-active')}
                onClick={() => setTab(item.id)}
              >
                <span className="settings-tab-icon">
                  <Icon size={19} />
                </span>
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.hint}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            )
          })}
          <div className="settings-security-note">
            <ShieldCheck size={19} />
            <p>不要把 DeepSeek Key、Supabase service_role key 写进前端源码或 GitHub 仓库。</p>
          </div>
        </nav>

        <div className="settings-panel">
          {tab === 'ai' && (
            <div className="settings-section">
              <div className="settings-heading">
                <span className="settings-heading-icon">
                  <Sparkles size={22} />
                </span>
                <div>
                  <span className="eyebrow">AI STYLING</span>
                  <h3>DeepSeek 穿搭顾问</h3>
                  <p>兼容 OpenAI Chat Completions 接口，默认使用 DeepSeek 官方地址与模型。</p>
                </div>
              </div>

              {aiMessage && (
                <InlineNotice tone={aiMessage.tone}>{aiMessage.text}</InlineNotice>
              )}

              <div className="form-grid two-columns">
                <label className="field field-span-2">
                  <span>接口地址</span>
                  <input
                    value={aiBaseUrl}
                    onChange={(event) => setAiBaseUrl(event.target.value)}
                    placeholder={DEFAULT_AI_BASE_URL}
                  />
                  <small>DeepSeek 使用 https://api.deepseek.com；OpenAI 兼容服务请填写到 /v1 层级。</small>
                </label>
                <label className="field">
                  <span>模型名称</span>
                  <input
                    value={aiModel}
                    onChange={(event) => setAiModel(event.target.value)}
                    placeholder={DEFAULT_AI_MODEL}
                  />
                </label>
                <label className="field">
                  <span>API Key</span>
                  <div className="secret-input">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={apiKey}
                      onChange={(event) => setApiKey(event.target.value)}
                      placeholder={
                        settings?.ai.hasApiKey ? '已保存，留空表示不修改' : '粘贴新的 API Key'
                      }
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => setShowKey((current) => !current)}
                      aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
                    >
                      {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                </label>
              </div>

              <div className="settings-key-status">
                <span className={cx('status-light', settings?.ai.hasApiKey && 'is-on')} />
                {settings?.ai.hasApiKey
                  ? '本机已保存 API Key（使用系统安全存储加密）'
                  : '尚未保存 API Key，AI 智搭暂不可用'}
              </div>

              <div className="settings-actions-row">
                <button
                  className="button button-primary"
                  onClick={() => void saveAi()}
                  disabled={savingAi}
                >
                  {savingAi ? <LoaderCircle size={17} className="spin" /> : <KeyRound size={17} />}
                  保存配置
                </button>
                <button
                  className="button button-secondary"
                  onClick={() => void testAi()}
                  disabled={testingAi || savingAi || (!settings?.ai.hasApiKey && !apiKey.trim())}
                >
                  {testingAi ? <LoaderCircle size={17} className="spin" /> : <RefreshCw size={17} />}
                  测试连接
                </button>
                {settings?.ai.hasApiKey && (
                  <button
                    className="button button-danger-soft"
                    onClick={() => void saveAi({ clearKey: true })}
                    disabled={savingAi}
                  >
                    清除密钥
                  </button>
                )}
              </div>

              <div className="settings-info-card">
                <Info size={18} />
                <div>
                  <strong>为什么需要 API Key？</strong>
                  <p>
                    AI 智搭是核心流程：发送场景、天气与干净衣物清单给模型，并只接收 JSON 格式建议。密钥只在桌面主进程读取；渲染页面无法直接取得已保存的明文。
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'cloud' && (
            <div className="settings-section">
              <div className="settings-heading">
                <span className="settings-heading-icon cloud-icon">
                  <Cloud size={22} />
                </span>
                <div>
                  <span className="eyebrow">OPTIONAL CLOUD BACKUP</span>
                  <h3>Supabase 云备份</h3>
                  <p>仅用于手动上传与恢复快照，不参与本地日常读写，断网时核心功能仍可运行。</p>
                </div>
              </div>

              {cloudMessage && (
                <InlineNotice tone={cloudMessage.tone}>{cloudMessage.text}</InlineNotice>
              )}

              <div className="cloud-setup-steps">
                <div>
                  <span>1</span>
                  <p>在 Supabase SQL Editor 执行项目中的 <code>supabase/schema.sql</code></p>
                </div>
                <div>
                  <span>2</span>
                  <p>在 Authentication 中启用 Email 登录</p>
                </div>
                <div>
                  <span>3</span>
                  <p>填写项目 URL 与 anon key，然后登录或注册</p>
                </div>
              </div>

              <div className="form-grid two-columns">
                <label className="field field-span-2">
                  <span>Supabase Project URL</span>
                  <input
                    value={supaUrl}
                    onChange={(event) => setSupaUrl(event.target.value)}
                    placeholder="https://your-project.supabase.co"
                  />
                </label>
                <label className="field field-span-2">
                  <span>anon public key</span>
                  <input
                    value={supaAnonKey}
                    onChange={(event) => setSupaAnonKey(event.target.value)}
                    placeholder="eyJhbGciOi…（只使用 anon key，不要使用 service_role）"
                  />
                </label>
              </div>

              {session ? (
                <div className="cloud-session-card">
                  <div className="cloud-account-icon">
                    <CheckCircle2 size={21} />
                  </div>
                  <div>
                    <span>已登录</span>
                    <strong>{session.user.email ?? 'Supabase 用户'}</strong>
                    <small>当前备份受行级权限（RLS）保护，只能访问自己的数据</small>
                  </div>
                  <button className="button button-ghost button-small" onClick={() => void signOut()}>
                    <LogOut size={15} />
                    退出
                  </button>
                </div>
              ) : (
                <>
                  <div className="form-grid two-columns">
                    <label className="field">
                      <span>邮箱</span>
                      <input
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="name@example.com"
                      />
                    </label>
                    <label className="field">
                      <span>密码</span>
                      <input
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="至少 6 位"
                        autoComplete="off"
                      />
                    </label>
                  </div>
                  <div className="settings-actions-row">
                    <button
                      className="button button-primary"
                      onClick={() => void handleAuth('login')}
                      disabled={Boolean(authBusy)}
                    >
                      {authBusy === 'login' ? (
                        <LoaderCircle size={17} className="spin" />
                      ) : (
                        <LogIn size={17} />
                      )}
                      登录
                    </button>
                    <button
                      className="button button-secondary"
                      onClick={() => void handleAuth('signup')}
                      disabled={Boolean(authBusy)}
                    >
                      {authBusy === 'signup' ? (
                        <LoaderCircle size={17} className="spin" />
                      ) : (
                        <UserPlus size={17} />
                      )}
                      创建账户
                    </button>
                  </div>
                </>
              )}

              {session && (
                <div className="cloud-backup-actions">
                  <button
                    className="cloud-action-card"
                    onClick={() => void uploadCloud()}
                    disabled={Boolean(cloudBusy)}
                  >
                    <span className="cloud-action-icon">
                      {cloudBusy === 'upload' ? (
                        <LoaderCircle size={23} className="spin" />
                      ) : (
                        <CloudUpload size={23} />
                      )}
                    </span>
                    <span>
                      <strong>上传当前衣橱</strong>
                      <small>用本机数据替换你在 Supabase 中的云备份</small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                  <button
                    className="cloud-action-card"
                    onClick={() => void downloadCloud()}
                    disabled={Boolean(cloudBusy)}
                  >
                    <span className="cloud-action-icon download-icon">
                      {cloudBusy === 'download' ? (
                        <LoaderCircle size={23} className="spin" />
                      ) : (
                        <CloudDownload size={23} />
                      )}
                    </span>
                    <span>
                      <strong>从云端恢复</strong>
                      <small>先预览数量，确认后才覆盖本地数据库</small>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                </div>
              )}

              <div className="settings-info-card">
                <ShieldCheck size={18} />
                <div>
                  <strong>权限与失败处理</strong>
                  <p>
                    云备份表启用了 RLS，每次操作只允许当前登录用户读写自己的数据。登录过期、网络中断或 SQL 未安装时会明确提示，不影响本地数据。
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'about' && (
            <div className="settings-section">
              <div className="settings-heading">
                <span className="settings-heading-icon about-icon">
                  <HardDrive size={22} />
                </span>
                <div>
                  <span className="eyebrow">LOCAL FIRST</span>
                  <h3>数据与关于</h3>
                  <p>所有核心操作都直接读写字机本地 SQLite 数据库，关闭应用后数据仍然保留。</p>
                </div>
              </div>

              <div className="about-grid">
                <div className="about-card">
                  <span>应用版本</span>
                  <strong>衣间 v{meta?.version ?? '1.0.0'}</strong>
                  <small>我的衣柜 · 课程标志性成果</small>
                </div>
                <div className="about-card">
                  <span>运行环境</span>
                  <strong>Electron 桌面端</strong>
                  <small>{meta?.platform ?? 'desktop'} · 本地优先</small>
                </div>
              </div>

              <div className="storage-path-card">
                <Database size={20} />
                <div>
                  <span>本地数据库位置</span>
                  <code>{meta?.storagePath ?? '加载中…'}</code>
                </div>
              </div>

              <div className="schema-card">
                <div className="schema-card-title">
                  <strong>数据库结构</strong>
                  <span>SQLite · 3 张核心业务表 + AI 日志</span>
                </div>
                <div className="schema-table-list">
                  <div>
                    <code>clothes</code>
                    <span>{clothes.length} 条 · 衣物档案与穿着/洗护状态</span>
                  </div>
                  <div>
                    <code>outfits</code>
                    <span>搭配名称、场景、天气与 AI 说明</span>
                  </div>
                  <div>
                    <code>outfit_clothes</code>
                    <span>搭配与衣物的多对多关联</span>
                  </div>
                  <div>
                    <code>ai_recommendations</code>
                    <span>记录 AI 输入、结果、错误与采纳结果</span>
                  </div>
                </div>
              </div>

              <div className="data-action-grid">
                <button className="data-action-card" onClick={() => void exportBackup()} disabled={Boolean(dataBusy)}>
                  <Download size={21} />
                  <span>
                    <strong>导出 JSON 备份</strong>
                    <small>包含衣物、搭配、关联与 AI 日志</small>
                  </span>
                </button>
                <button className="data-action-card" onClick={() => void previewImport()} disabled={Boolean(dataBusy)}>
                  <Upload size={21} />
                  <span>
                    <strong>导入并恢复备份</strong>
                    <small>先校验预览，再确认覆盖本地数据</small>
                  </span>
                </button>
                <button
                  className="data-action-card"
                  onClick={() => void loadDemo()}
                  disabled={Boolean(dataBusy) || clothes.length > 0}
                >
                  <Sparkles size={21} />
                  <span>
                    <strong>载入示例衣橱</strong>
                    <small>{clothes.length > 0 ? '仅空衣柜可用' : '12 件衣物 + 2 套搭配'}</small>
                  </span>
                </button>
              </div>

              {dataBusy && (
                <div className="data-busy-line">
                  <LoaderCircle size={16} className="spin" />
                  正在处理，请稍候…
                </div>
              )}

              <div className="settings-info-card">
                <AlertTriangle size={18} />
                <div>
                  <strong>已知边界</strong>
                  <p>
                    当前版本面向个人单机使用；Supabase 是手动云备份，不是实时多端同步。AI 建议依赖网络与第三方模型，离线时会保留输入并给出明确失败提示。
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

