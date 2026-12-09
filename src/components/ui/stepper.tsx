import { Minus, Plus } from 'lucide-react'

/** Round − / + button, sized for thumbs. */
export function StepButton({ direction, label, disabled, onClick }: { direction: -1 | 1; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-tinta bg-card text-tinta transition hover:bg-muted disabled:opacity-35"
    >
      {direction < 0 ? <Minus className="size-5" /> : <Plus className="size-5" />}
    </button>
  )
}

/** A small whole number changed only with − and + (no typing). */
export function CountStepper({
  value,
  onChange,
  min,
  max,
  label,
  decreaseLabel,
  increaseLabel,
  disabled,
}: {
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  /** Accessible name of the value, e.g. "Jogadores por time". */
  label: string
  decreaseLabel: string
  increaseLabel: string
  disabled?: boolean
}) {
  return (
    <div className="flex items-center gap-2">
      <StepButton direction={-1} label={decreaseLabel} disabled={disabled || value <= min} onClick={() => onChange(value - 1)} />
      <output aria-label={label} className="flex h-11 w-16 items-center justify-center rounded-lg border-2 border-tinta bg-white font-display text-2xl tabular">
        {value}
      </output>
      <StepButton direction={1} label={increaseLabel} disabled={disabled || value >= max} onClick={() => onChange(value + 1)} />
    </div>
  )
}
