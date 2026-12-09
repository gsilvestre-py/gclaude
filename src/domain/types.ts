export type TeamSide = 'A' | 'B'

/** A player as the draw and rotation logic sees them. */
export interface RatedPlayer {
  id: string
  name: string
  /** Level from 0 to 5 stars. */
  stars: number
}

export type DrawMode = 'arrival' | 'balanced' | 'technical'

export interface Lineup<P extends RatedPlayer = RatedPlayer> {
  teamA: P[]
  teamB: P[]
  /** Players waiting, in the order they will come in. */
  queue: P[]
}

/** Random number generator in [0, 1). Injected so tests are deterministic. */
export type Rng = () => number
