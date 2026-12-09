import { createContext, useContext } from 'react'
import type { GroupWithRole } from './groups'

export const GroupContext = createContext<GroupWithRole | null>(null)

/** The group of the current /g/:groupId route. Only valid inside GroupLayout. */
export function useCurrentGroup() {
  const group = useContext(GroupContext)
  if (!group) throw new Error('useCurrentGroup must be used inside GroupLayout')
  return { group, isAdmin: group.role === 'admin' }
}
