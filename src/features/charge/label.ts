import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

/** "Pelada de quinta-feira, 10/12", from a date or a played_on day ("2026-12-10"). */
export function peladaLabel(day: Date | string) {
  const date = typeof day === 'string' ? new Date(`${day}T12:00:00`) : day
  return `Pelada de ${format(date, "EEEE, dd/MM", { locale: ptBR })}`
}
