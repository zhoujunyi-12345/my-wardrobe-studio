import type { CSSProperties } from 'react'
import { Shirt } from 'lucide-react'
import type { Clothes } from '@shared/types'
import { cx } from '@/lib/format'
import { GarmentVisual } from './GarmentVisual'

export function OutfitVisual({
  clothes,
  compact = false
}: {
  clothes: Clothes[]
  compact?: boolean
}): JSX.Element {
  const visible = clothes.slice(0, 4)
  if (visible.length === 0) {
    return (
      <div className={cx('outfit-collage', 'collage-empty', compact && 'is-compact')}>
        <Shirt size={32} strokeWidth={1.2} />
        <span>暂无单品</span>
      </div>
    )
  }
  return (
    <div
      className={cx(
        'outfit-collage',
        `collage-${Math.min(visible.length, 4)}`,
        compact && 'is-compact'
      )}
    >
      {visible.map((cloth, index) => (
        <div
          className="collage-cell"
          key={cloth.id}
          style={{ '--cell-index': index } as CSSProperties}
        >
          <GarmentVisual cloth={cloth} variant="mini" />
          <span>{cloth.name}</span>
        </div>
      ))}
      {clothes.length > 4 && <span className="collage-more">+{clothes.length - 4}</span>}
    </div>
  )
}

