export const keys = {
  groups: ['groups'] as const,
  group: (groupId: string) => ['group', groupId] as const,
  membership: (groupId: string) => ['membership', groupId] as const,
  players: (groupId: string) => ['players', groupId] as const,
  openDay: (groupId: string) => ['match-day', groupId] as const,
  queue: (dayId: string) => ['queue', dayId] as const,
  activeMatch: (dayId: string) => ['active-match', dayId] as const,
  lastFinished: (dayId: string) => ['last-finished', dayId] as const,
  lineup: (matchId: string) => ['lineup', matchId] as const,
  events: (matchId: string) => ['events', matchId] as const,
  dayGames: (dayId: string) => ['day-games', dayId] as const,
  matchDates: (groupId: string) => ['match-dates', groupId] as const,
  history: (groupId: string, from: string, to: string) => ['history', groupId, from, to] as const,
  matchDetail: (matchId: string) => ['match', matchId] as const,
  stats: (groupId: string, from: string, to: string) => ['stats', groupId, from, to] as const,
  matchLink: (dayId: string) => ['match-link', dayId] as const,
  dayGuests: (dayId: string) => ['day-guests', dayId] as const,
}

/** Which cached queries to refresh when a table changes (used by realtime). */
export const invalidatedBy: Record<string, string[]> = {
  players: ['players'],
  match_days: ['match-day'],
  queue_entries: ['queue'],
  matches: ['active-match', 'last-finished', 'day-games', 'match-dates', 'history', 'match', 'stats'],
  match_players: ['lineup', 'day-games', 'match', 'stats'],
  match_events: ['events', 'match', 'stats', 'active-match', 'history'],
  match_day_links: ['match-link'],
  match_day_guests: ['day-guests'],
}
