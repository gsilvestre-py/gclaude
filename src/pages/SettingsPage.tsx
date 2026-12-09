import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Save, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useConfirm } from '@/components/ui/confirm'
import { Field, Input, Switch, Textarea } from '@/components/ui/form'
import { PageHeader } from '@/components/ui/misc'
import { useCurrentGroup } from '@/data/group-context'
import { updateGroup } from '@/data/groups'
import { keys } from '@/data/keys'
import { LAST_GROUP_KEY } from '@/lib/constants'
import { supabase } from '@/lib/supabase'
import { errorMessage } from '@/lib/utils'

export function SettingsPage() {
  const { group, isAdmin } = useCurrentGroup()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const [form, setForm] = useState({
    name: group.name,
    description: group.description ?? '',
    players_per_team: group.players_per_team,
    number_of_periods: group.number_of_periods,
    period_minutes: group.period_minutes,
    goal_limit: group.goal_limit,
    count_own_goals: group.count_own_goals,
    keep_screen_on: group.keep_screen_on,
  })
  const [busy, setBusy] = useState(false)
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm({ ...form, [key]: value })
  const num = (value: string, min: number, max: number) => Math.min(max, Math.max(min, Number(value) || min))

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await updateGroup(group.id, { ...form, name: form.name.trim(), description: form.description.trim() || null })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: keys.group(group.id) }),
        queryClient.invalidateQueries({ queryKey: keys.groups }),
      ])
      toast.success('Configurações salvas! Valem a partir da próxima partida montada.')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const deleteGroup = async () => {
    const ok = await confirm({
      title: `Excluir o grupo "${group.name}"?`,
      description: 'Todos os peladeiros, partidas e estatísticas do grupo serão apagados para sempre.',
      confirmLabel: 'Excluir grupo',
      destructive: true,
    })
    if (!ok) return
    const { error } = await supabase.from('groups').delete().eq('id', group.id)
    if (error) return toast.error(errorMessage(error))
    localStorage.removeItem(LAST_GROUP_KEY)
    await queryClient.invalidateQueries({ queryKey: keys.groups })
    toast.success('Grupo excluído.')
    navigate('/grupos')
  }

  return (
    <>
      <PageHeader title="Configurações" description={isAdmin ? 'Regras e dados do grupo' : 'Somente administradores podem alterar as configurações.'} />
      <form onSubmit={save} className="flex flex-col gap-4">
        <fieldset disabled={!isAdmin || busy} className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Informações básicas</CardTitle>
              <CardDescription>Nome e descrição do grupo</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Field label="Nome do grupo" htmlFor="s-name">
                <Input id="s-name" required maxLength={80} value={form.name} onChange={(e) => set('name', e.target.value)} />
              </Field>
              <Field label="Descrição" htmlFor="s-description">
                <Textarea id="s-description" maxLength={500} rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Regras das partidas</CardTitle>
              <CardDescription>Valem para as próximas partidas montadas</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Jogadores por time" htmlFor="s-ppt" hint="Contando o goleiro, de 1 a 11">
                <Input id="s-ppt" type="number" inputMode="numeric" min={1} max={11} value={form.players_per_team} onChange={(e) => set('players_per_team', num(e.target.value, 1, 11))} />
              </Field>
              <Field label="Número de tempos" htmlFor="s-periods" hint="1 para jogo corrido, 2 para dois tempos com intervalo">
                <Input id="s-periods" type="number" inputMode="numeric" min={1} max={4} value={form.number_of_periods} onChange={(e) => set('number_of_periods', num(e.target.value, 1, 4))} />
              </Field>
              <Field label="Duração de cada tempo (min)" htmlFor="s-minutes">
                <Input id="s-minutes" type="number" inputMode="numeric" min={1} max={90} value={form.period_minutes} onChange={(e) => set('period_minutes', num(e.target.value, 1, 90))} />
              </Field>
              <Field label="Limite de gols (opcional)" htmlFor="s-goals" hint="Ao chegar nesse número, o app sugere encerrar">
                <Input
                  id="s-goals"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={50}
                  placeholder="Sem limite"
                  value={form.goal_limit ?? ''}
                  onChange={(e) => set('goal_limit', e.target.value ? num(e.target.value, 1, 50) : null)}
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col divide-y divide-border pt-2 sm:pt-2">
              <label className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block font-semibold">Contar gols contra nas estatísticas</span>
                  <span className="text-sm text-muted-foreground">Soma no total de gols e mostra a coluna GC. No placar o gol contra sempre conta.</span>
                </span>
                <Switch checked={form.count_own_goals} onCheckedChange={(v) => set('count_own_goals', v)} disabled={!isAdmin} />
              </label>
              <label className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block font-semibold">Manter a tela ligada</span>
                  <span className="text-sm text-muted-foreground">Durante a partida a tela do celular não apaga.</span>
                </span>
                <Switch checked={form.keep_screen_on} onCheckedChange={(v) => set('keep_screen_on', v)} disabled={!isAdmin} />
              </label>
            </CardContent>
          </Card>
        </fieldset>

        {isAdmin && (
          <Button type="submit" size="lg" disabled={busy || !form.name.trim()} className="sm:self-end">
            <Save /> {busy ? 'Salvando...' : 'Salvar configurações'}
          </Button>
        )}
      </form>

      {isAdmin && (
        <Card className="mt-8 border-destructive/30">
          <CardHeader>
            <CardTitle className="text-destructive [&_svg]:text-destructive">
              <Trash2 /> Zona de perigo
            </CardTitle>
            <CardDescription>Excluir o grupo apaga tudo: peladeiros, partidas e estatísticas.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="destructive-outline" onClick={deleteGroup}>
              Excluir grupo
            </Button>
          </CardContent>
        </Card>
      )}
    </>
  )
}
