import { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { DayPicker, type DateRange as DPRange } from 'react-day-picker'
import { ptBR as dayPickerPtBR } from 'react-day-picker/locale'
import 'react-day-picker/style.css'
import { endOfMonth, format, isSameDay, startOfMonth, subMonths, startOfYear } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { DateRange } from '@/data/history'
import { capitalizeFirst } from '@/lib/utils'

export function rangeLabel(range: DateRange) {
  if (isSameDay(range.from, range.to)) return capitalizeFirst(format(range.from, "EEEE, dd 'de' MMMM", { locale: ptBR }))
  return `${format(range.from, 'dd/MM/yyyy')} a ${format(range.to, 'dd/MM/yyyy')}`
}

/** Day or period picker. Days with finished matches are highlighted in the calendar. */
export function DateRangeFilter({
  value,
  onChange,
  daysWithMatches,
}: {
  value: DateRange
  onChange: (range: DateRange) => void
  daysWithMatches: Date[]
}) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'day' | 'range'>(isSameDay(value.from, value.to) ? 'day' : 'range')
  const [draft, setDraft] = useState<DPRange | undefined>({ from: value.from, to: value.to })
  const today = new Date()

  const apply = (range: DateRange) => {
    onChange(range)
    setOpen(false)
  }

  const shortcuts = [
    { label: 'Hoje', range: { from: today, to: today } },
    { label: 'Este mês', range: { from: startOfMonth(today), to: endOfMonth(today) } },
    { label: 'Mês passado', range: { from: startOfMonth(subMonths(today, 1)), to: endOfMonth(subMonths(today, 1)) } },
    { label: 'Este ano', range: { from: startOfYear(today), to: today } },
  ]

  const highlight = {
    modifiers: { hasMatch: daysWithMatches },
    modifiersClassNames: { hasMatch: 'has-match' },
  }

  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <Button variant="outline" className="min-w-0 justify-between font-sans text-sm font-semibold normal-case tracking-normal">
            <CalendarDays className="text-primary" />
            <span className="truncate">{rangeLabel(value)}</span>
            <ChevronDown className="text-muted-foreground" />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={6} className="z-50 rounded-2xl border-2 border-tinta bg-card p-3 shadow-[4px_4px_0_var(--color-tinta)]">
            <style>{`.has-match:not([data-selected]) button { background: #e2f0e1; font-weight: 700; } .rdp-root { --rdp-accent-color: #0f7a37; --rdp-accent-background-color: #e2f0e1; --rdp-day-width: 40px; --rdp-day-height: 40px; --rdp-day_button-width: 38px; --rdp-day_button-height: 38px; }`}</style>
            <Tabs value={mode} onValueChange={(v) => setMode(v as 'day' | 'range')}>
              <TabsList className="mb-2">
                <TabsTrigger value="day">Dia</TabsTrigger>
                <TabsTrigger value="range">Período</TabsTrigger>
              </TabsList>
              <TabsContent value="day">
                <DayPicker
                  mode="single"
                  locale={dayPickerPtBR}
                  selected={value.from}
                  defaultMonth={value.from}
                  onSelect={(d) => d && apply({ from: d, to: d })}
                  {...highlight}
                />
              </TabsContent>
              <TabsContent value="range">
                <DayPicker
                  mode="range"
                  locale={dayPickerPtBR}
                  selected={draft}
                  defaultMonth={value.from}
                  onSelect={(r) => {
                    setDraft(r)
                    if (r?.from && r.to && !isSameDay(r.from, r.to)) apply({ from: r.from, to: r.to })
                  }}
                  {...highlight}
                />
              </TabsContent>
            </Tabs>
            <p className="mt-1 text-xs text-muted-foreground">Dias destacados tiveram partidas.</p>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {shortcuts.map((s) => (
        <Button key={s.label} size="sm" variant="ghost" className="text-muted-foreground" onClick={() => apply(s.range)}>
          {s.label}
        </Button>
      ))}
    </div>
  )
}

/** Default range: the most recent day with matches, or today. */
export function defaultRange(daysWithMatches: Date[] | undefined): DateRange {
  const last = daysWithMatches?.at(-1)
  const day = last ?? new Date()
  return { from: day, to: day }
}
