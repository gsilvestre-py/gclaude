import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronRight, LogOut, Plus, Shield, Users } from 'lucide-react'
import { BrandName } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Textarea } from '@/components/ui/form'
import { Badge, EmptyState, PageLoader } from '@/components/ui/misc'
import { createGroup, useMyGroups } from '@/data/groups'
import { keys } from '@/data/keys'
import { supabase } from '@/lib/supabase'
import { errorMessage } from '@/lib/utils'
import { LAST_GROUP_KEY } from '@/lib/constants'

export function GroupsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: groups, isLoading } = useMyGroups()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  const openGroup = (id: string) => {
    localStorage.setItem(LAST_GROUP_KEY, id)
    navigate(`/g/${id}/partidas`)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const group = await createGroup(name, description)
      await queryClient.invalidateQueries({ queryKey: keys.groups })
      toast.success('Grupo criado!')
      setOpen(false)
      setName('')
      setDescription('')
      localStorage.setItem(LAST_GROUP_KEY, group.id)
      navigate(`/g/${group.id}/peladeiros`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    localStorage.removeItem(LAST_GROUP_KEY)
    await supabase.auth.signOut()
    queryClient.clear()
    navigate('/entrar')
  }

  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 py-6 sm:py-10">
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <BrandName className="mb-4" />
          <h1 className="font-display text-4xl uppercase leading-tight tracking-wide">Meus Grupos</h1>
          <p className="text-sm text-muted-foreground">Escolha um grupo ou crie um novo</p>
        </div>
        <Button variant="outline" onClick={signOut}>
          <LogOut /> Sair
        </Button>
      </div>

      {isLoading ? (
        <PageLoader />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {groups?.map((g) => (
            <button
              key={g.id}
              onClick={() => openGroup(g.id)}
              className="group flex items-center gap-3 rounded-card border-2 border-tinta bg-card p-4 text-left shadow-[2px_2px_0_var(--color-tinta)] transition active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border-2 border-tinta bg-primary-soft text-primary">
                <Users className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-bold">
                  <span className="truncate">{g.name}</span>
                  {g.role === 'admin' && (
                    <Badge variant="primary">
                      <Shield className="size-3" /> Admin
                    </Badge>
                  )}
                </span>
                {g.description && <span className="line-clamp-2 text-sm text-muted-foreground">{g.description}</span>}
              </span>
              <ChevronRight className="size-5 text-muted-foreground transition group-hover:translate-x-0.5" />
            </button>
          ))}
          <button
            onClick={() => setOpen(true)}
            className="flex min-h-20 items-center justify-center gap-2 rounded-card border-2 border-dashed border-tinta/35 p-4 font-display text-lg uppercase tracking-wide text-muted-foreground transition hover:border-tinta hover:text-primary"
          >
            <Plus className="size-5" /> Criar novo grupo
          </button>
        </div>
      )}

      {!isLoading && groups?.length === 0 && (
        <div className="mt-6">
          <EmptyState
            icon={<Users />}
            title="Você ainda não tem grupos"
            description="Crie o grupo da sua pelada para cadastrar os peladeiros e começar a organizar os jogos."
          />
        </div>
      )}

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Criar novo grupo"
        description="Crie um grupo para gerenciar suas peladas"
      >
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field label="Nome do grupo" htmlFor="group-name">
            <Input id="group-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: Pelada do Sábado" />
          </Field>
          <Field label="Descrição" htmlFor="group-description">
            <Textarea id="group-description" maxLength={500} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Local, horário, regras da casa..." />
          </Field>
          <Button type="submit" size="lg" disabled={busy || !name.trim()}>
            {busy ? 'Criando...' : 'Criar grupo'}
          </Button>
        </form>
      </Dialog>
    </div>
  )
}
