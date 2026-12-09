import { createContext, useContext } from 'react'
import type { GroupWithRole } from './groups'

export const GroupContext = createContext<GroupWithRole | null>(null)

/**
 * The group of the current screen: /g/:groupId (GroupLayout) or the link da mesa
 * (/mesa/:token). `canRun`: may run the day's matches (admins, and guests who came
 * through the link). `isAdmin`: may also change players, settings and history.
 */
export function useCurrentGroup() {
  const group = useContext(GroupContext)
  if (!group) throw new Error('useCurrentGroup must be used inside GroupLayout')
  const isAdmin = group.role === 'admin'
  return { group, isAdmin, canRun: isAdmin || group.role === 'guest' }
}
