import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Group, Role } from '@/lib/db'
import { keys } from './keys'
import { useUserId } from './auth'

export interface GroupWithRole extends Group {
  role: Role
}

export function useMyGroups() {
  const userId = useUserId()
  return useQuery({
    queryKey: keys.groups,
    enabled: !!userId,
    queryFn: async (): Promise<GroupWithRole[]> => {
      const { data, error } = await supabase
        .from('group_members')
        .select('role, groups(*)')
        .eq('user_id', userId)
      if (error) throw error
      return (data as unknown as { role: Role; groups: Group }[])
        .filter((row) => row.groups)
        .map((row) => ({ ...row.groups, role: row.role }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
  })
}

export function useGroup(groupId: string) {
  const userId = useUserId()
  return useQuery({
    queryKey: keys.group(groupId),
    enabled: !!groupId && !!userId,
    queryFn: async (): Promise<GroupWithRole | null> => {
      const [{ data: group, error }, { data: member, error: memberError }] = await Promise.all([
        supabase.from('groups').select('*').eq('id', groupId).maybeSingle(),
        supabase.from('group_members').select('role').eq('group_id', groupId).eq('user_id', userId).maybeSingle(),
      ])
      if (error) throw error
      if (memberError) throw memberError
      if (!group || !member) return null
      return { ...(group as Group), role: member.role as Role }
    },
  })
}

export async function createGroup(name: string, description: string): Promise<Group> {
  const { data, error } = await supabase
    .from('groups')
    .insert({ name: name.trim(), description: description.trim() || null })
    .select()
    .single()
  if (error) throw error
  return data as Group
}

export async function updateGroup(groupId: string, patch: Partial<Group>) {
  const { error } = await supabase.from('groups').update(patch).eq('id', groupId)
  if (error) throw error
}
