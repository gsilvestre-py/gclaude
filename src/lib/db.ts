// Row types for the tables in supabase/migrations. Keep in sync with the schema.

export type Role = 'admin' | 'member'
export type Foot = 'right' | 'left' | 'both'
export type MatchStatus = 'draft' | 'in_progress' | 'paused' | 'finished' | 'cancelled'
export type Team = 'A' | 'B'
export type EventType = 'goal' | 'own_goal' | 'yellow_card' | 'red_card' | 'substitution' | 'removed'
export type LineupStatus = 'playing' | 'subbed_out' | 'sent_off' | 'removed'

export interface Group {
  id: string
  name: string
  description: string | null
  created_by: string
  players_per_team: number
  number_of_periods: number
  period_minutes: number
  goal_limit: number | null
  count_own_goals: boolean
  keep_screen_on: boolean
  created_at: string
}

export interface GroupMember {
  group_id: string
  user_id: string
  role: Role
}

export interface Player {
  id: string
  group_id: string
  name: string
  positions: string[]
  shirt_number: number | null
  preferred_foot: Foot
  is_active: boolean
  photo_path: string | null
  pace: number
  shooting: number
  passing: number
  dribbling: number
  defending: number
  physical: number
  reach: number
  distribution: number
  positioning: number
  reflexes: number
  elasticity: number
  rating: number
  created_at: string
}

export type PlayerInput = Omit<Player, 'id' | 'group_id' | 'rating' | 'created_at'>

export interface MatchDay {
  id: string
  group_id: string
  played_on: string
  status: 'open' | 'closed'
}

export interface QueueEntry {
  id: string
  match_day_id: string
  player_id: string
  position: number
  arrived_at: string
}

export interface Match {
  id: string
  group_id: string
  match_day_id: string | null
  status: MatchStatus
  draw_mode: string | null
  team_a_color: string
  team_b_color: string
  players_per_team: number
  number_of_periods: number
  period_minutes: number
  goal_limit: number | null
  current_period: number
  period_elapsed_seconds: number
  running_since: string | null
  team_a_score: number
  team_b_score: number
  started_at: string | null
  finished_at: string | null
  created_at: string
}

export interface MatchPlayer {
  id: string
  match_id: string
  player_id: string
  team: Team
  status: LineupStatus
  joined_as_sub: boolean
  result: 'win' | 'draw' | 'loss' | null
}

export interface MatchEvent {
  id: string
  match_id: string
  type: EventType
  team: Team
  player_id: string
  assist_player_id: string | null
  in_player_id: string | null
  period: number
  match_second: number
  created_at: string
}
