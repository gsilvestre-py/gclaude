import { teamColor } from '@/domain/colors'
import { cn } from '@/lib/utils'

export function ColorDot({ color, className }: { color: string; className?: string }) {
  const c = teamColor(color)
  return <span className={cn('inline-block size-3.5 shrink-0 rounded-full border', className)} style={{ background: c.bg, borderColor: c.border }} />
}

export function TeamName({ color, className }: { color: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <ColorDot color={color} />
      {teamColor(color).label}
    </span>
  )
}
