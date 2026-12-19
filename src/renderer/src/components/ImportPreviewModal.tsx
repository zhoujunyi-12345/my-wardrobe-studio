import { useState } from 'react'
import { AlertTriangle, Clock3, DatabaseBackup, RotateCcw, ShieldCheck } from 'lucide-react'
import type { BackupPreview } from '@shared/types'
import { useApp } from '@/context/AppContext'
import { formatDateTime, getErrorMessage } from '@/lib/format'
import { InlineNotice } from './Feedback'
import { Modal } from './Modal'

export function ImportPreviewModal({
  preview,
  onClose,
  onImported
}: {
  preview: BackupPreview | null
  onClose: () => void
  onImported: () => void
}): JSX.Element {
  const { refresh, notify } = useApp()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const commit = async (): Promise<void> => {
    if (!preview) return
    setLoading(true)
    setError('')
    try {
      const result = await window.wardrobe.backup.commitImport(preview.token)
      await refresh(true)
      notify(
        `恢复完成：${result.counts.clothes} 件衣物、${result.counts.outfits} 套搭配已导入`
      )
      onImported()
      onClose()
    } catch (err) {
      const message = getErrorMessage(err)
      setError(message)
      notify('恢复备份失败，现有数据没有被改动', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal
      open={Boolean(preview)}
      title="确认恢复这份备份？"
      eyebrow="RESTORE PREVIEW"
      description="文件已完成结构、字段和关联关系校验。只有点击确认后才会写入本地数据库。"
      size="md"
      onClose={() => !loading && onClose()}
    >
      {preview && (
        <div className="import-preview">
          {error && <InlineNotice tone="error">{error}</InlineNotice>}
          <div className="backup-file-card">
            <div className="backup-file-icon">
              <DatabaseBackup size={26} />
            </div>
            <div>
              <span>备份来源</span>
              <strong>{preview.fileName}</strong>
              <small>导出时间：{formatDateTime(preview.exportedAt)}</small>
            </div>
            <span className="verified-badge">
              <ShieldCheck size={15} />
              校验通过
            </span>
          </div>

          <div className="import-count-grid">
            <div>
              <span>衣物</span>
              <strong>{preview.counts.clothes}</strong>
              <small>件</small>
            </div>
            <div>
              <span>搭配</span>
              <strong>{preview.counts.outfits}</strong>
              <small>套</small>
            </div>
            <div>
              <span>AI 记录</span>
              <strong>{preview.counts.aiRecommendations}</strong>
              <small>条</small>
            </div>
          </div>

          <InlineNotice tone="warning">
            <strong>将执行覆盖恢复：</strong>
            当前衣柜中的衣物、搭配和 AI 建议记录会被替换为备份内容，本地设置与 API Key 不受影响。
          </InlineNotice>
        </div>
      )}
      <div className="modal-actions">
        <button className="button button-ghost" onClick={onClose} disabled={loading}>
          取消
        </button>
        <button className="button button-primary" onClick={() => void commit()} disabled={loading}>
          {loading ? <Clock3 size={17} className="spin" /> : <RotateCcw size={17} />}
          确认覆盖恢复
        </button>
      </div>
    </Modal>
  )
}

