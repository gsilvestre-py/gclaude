import { useEffect, useState } from 'react'
import { ListOrdered, Trophy, Users } from 'lucide-react'
import { PageHeader, PageLoader } from '@/components/ui/misc'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCurrentGroup } from '@/data/group-context'
import type { Match } from '@/lib/db'
import { DrawModeDialog } from './dialogs'
import { MatchTab } from './MatchTab'
import { QueueTab } from './QueueTab'
import { UpcomingTab } from './UpcomingTab'
import { useMatchActions } from './useMatchActions'
import { useMatchState } from './useMatchState'

type Tab = 'fila' | 'partida' | 'proximos'

export function MatchesPage() {
  const { group, isAdmin } = useCurrentGroup()
  const state = useMatchState()
  const actions = useMatchActions(state)
  const [tab, setTab] = useState<Tab | null>(null)
  const [drawOpen, setDrawOpen] = useState(false)
  const [drawSize, setDrawSize] = useState(group.players_per_team)
  const openDraw = () => {
    setDrawSize(group.players_per_team)
    setDrawOpen(true)
  }
  // Everyone who can be drawn: with teams already drawn, they go back to the line first.
  const drawPool = state.match?.status === 'draft' ? state.queueOrder.length : state.line.length
  const [rotationFor, setRotationFor] = useState<Match | null>(null)

  // Open on the match tab when a match is set up, otherwise on the arrival list.
  useEffect(() => {
    if (tab === null && !state.loading) setTab(state.match ? 'partida' : 'fila')
  }, [tab, state.loading, state.match])

  // Only the first load shows the loader: later refetches (e.g. a new match day
  // being opened) must not unmount the tabs and the dialogs open inside them.
  if (tab === null) return <PageLoader />

  const live = state.match && state.match.status !== 'draft'

  return (
    <>
      <PageHeader title="Partidas" description="Fila de chegada, sorteio e jogo ao vivo" />
      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="mb-4">
          <TabsTrigger value="fila">
            <ListOrdered /> Chegada
          </TabsTrigger>
          <TabsTrigger value="partida">
            <Trophy /> Partida
            {live && <span className="size-2 animate-pulse rounded-full bg-destructive" aria-label="ao vivo" />}
          </TabsTrigger>
          <TabsTrigger value="proximos">
            <Users /> Próximos
          </TabsTrigger>
        </TabsList>
        <TabsContent value="fila">
          <QueueTab state={state} actions={actions} isAdmin={isAdmin} onDraw={openDraw} />
        </TabsContent>
        <TabsContent value="partida">
          <MatchTab
            state={state}
            actions={actions}
            isAdmin={isAdmin}
            onDraw={openDraw}
            rotationFor={rotationFor}
            setRotationFor={setRotationFor}
          />
        </TabsContent>
        <TabsContent value="proximos">
          <UpcomingTab state={state} actions={actions} isAdmin={isAdmin} />
        </TabsContent>
      </Tabs>

      <DrawModeDialog
        open={drawOpen}
        onClose={() => setDrawOpen(false)}
        size={drawSize}
        onSizeChange={setDrawSize}
        pool={drawPool}
        onPick={async (mode) => {
          setDrawOpen(false)
          if (await actions.draw(mode, drawSize)) setTab('partida')
        }}
      />
    </>
  )
}
