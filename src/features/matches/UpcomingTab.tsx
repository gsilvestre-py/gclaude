import { useState } from 'react'
import { AlertTriangle, Users } from 'lucide-react'
import { Badge, EmptyState } from '@/components/ui/misc'
import { averageRating } from '@/domain/math'
import { upcomingTeams } from '@/domain/teams'
import { StarValue } from '@/components/ui/stars'
import { missingText } from '@/lib/utils'
import { PickPlayerDialog } from './dialogs'
import type { useMatchActions } from './useMatchActions'
import type { LinePlayer, MatchState } from './useMatchState'

const teamLabel = (index: number) => (index === 0 ? 'Próximo time' : `${index + 1}º time da fila`)

export function UpcomingTab({ state, actions, isAdmin }: { state: MatchState; actions: ReturnType<typeof useMatchActions>; isAdmin: boolean }) {
  const n = state.group.players_per_team
  const blocks = upcomingTeams(state.line, n)
  const [moving, setMoving] = useState<LinePlayer | null>(null)

  if (state.line.length === 0) {
    return <EmptyState icon={<Users />} title="Ninguém na fila" description="Quem chegar depois aparece aqui, já dividido nos próximos times." />
  }

  const blockOf = (id: string) => blocks.findIndex((b) => b.some((p) => p.id === id))

  return (
    <div className="flex flex-col gap-4">
      {isAdmin && <p className="text-sm text-muted-foreground">Toque em um jogador para trocá-lo de lugar com alguém de outro time da fila.</p>}
      {blocks.map((block, index) => {
        const incomplete = block.length < n
        return (
          <div key={index} className="rounded-card border border-border bg-card p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-bold">
                {teamLabel(index)}
                {incomplete && <span className="text-muted-foreground"> (incompleto)</span>}
              </h3>
              <Badge variant="primary">Média <StarValue value={averageRating(block)} /></Badge>
            </div>
            {incomplete && index === 0 && (
              <p className="mb-3 flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                {missingText(n - block.length)}. O time será completado com quem sair da partida e tiver jogado menos hoje.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {block.map((p) => (
                <button
                  key={p.id}
                  disabled={!isAdmin}
                  onClick={() => setMoving(p)}
                  className="flex items-center gap-2 rounded-full border border-border bg-background py-1 pl-1 pr-3 text-sm font-semibold transition enabled:hover:border-primary"
                >
                  <span className="flex size-6 items-center justify-center rounded-full bg-secondary text-[11px] text-white tabular">{p.place}</span>
                  {p.name}
                  <StarValue value={p.stars} className="text-xs font-normal text-muted-foreground" />
                </button>
              ))}
            </div>
          </div>
        )
      })}

      <PickPlayerDialog
        open={!!moving}
        onClose={() => setMoving(null)}
        title={`Trocar ${moving?.name ?? ''} de lugar`}
        description="Escolha com quem ele troca de posição na fila."
        busy={actions.busy}
        options={state.line
          .filter((p) => moving && p.id !== moving.id && blockOf(p.id) !== blockOf(moving.id))
          .map((p) => ({ player: p, hint: `${teamLabel(blockOf(p.id))} · ${p.place}º da fila` }))}
        emptyText="Não há outro time na fila para trocar."
        onPick={async (p) => {
          if (!moving) return
          await actions.swapInLine(moving.id, p.id)
          setMoving(null)
        }}
      />
    </div>
  )
}
