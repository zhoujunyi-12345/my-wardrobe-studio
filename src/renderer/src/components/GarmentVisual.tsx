import type { CSSProperties } from 'react'
import { Shirt } from 'lucide-react'
import { colorToHex, getLaundryStatus } from '@shared/domain'
import type { Clothes } from '@shared/types'
import { cx } from '@/lib/format'

export function GarmentVisual({
  cloth,
  variant = 'card',
  className
}: {
  cloth: Clothes
  variant?: 'card' | 'mini' | 'thumb'
  className?: string
}): JSX.Element {
  const status = getLaundryStatus(cloth)
  const swatch = colorToHex(cloth.color)
  return (
    <div
      className={cx('garment-visual', `garment-${variant}`, className)}
      style={{ '--swatch': swatch } as CSSProperties}
    >
      {cloth.imageData ? (
        <img src={cloth.imageData} alt={`${cloth.name} 的衣物图片`} />
      ) : (
        <div className="garment-placeholder" aria-label={`${cloth.color}色块`}>
          <span className="swatch-orbit orbit-one" />
          <span className="swatch-orbit orbit-two" />
          <Shirt size={variant === 'card' ? 42 : variant === 'mini' ? 22 : 18} strokeWidth={1.25} />
          {variant === 'card' && <span className="swatch-color-name">{cloth.color}</span>}
        </div>
      )}
      {variant === 'card' && status !== 'clean' && (
        <span className={cx('visual-status', `status-${status}`)}>
          {status === 'washing' ? '清洗中' : '待洗'}
        </span>
      )}
    </div>
  )
}

