import { esSoloCecistas } from './retiro-corto'

/**
 * Estados en los que el retiro ya tuvo existencia pública (se publicó en algún
 * momento) y por lo tanto su link /e/[id] debe seguir resolviendo — con las
 * inscripciones cerradas — en vez de devolver 404.
 */
export const ESTADOS_VISIBLES_PUBLICO = ['publicado', 'en_curso', 'finalizado', 'cerrado', 'suspendido']

/**
 * Card #135: desde el calendario todos los usuarios, tengan o no un rol en el
 * retiro, van a la página pública (/e/[id]), donde está "Quiero participar".
 * Antes de publicarse esa página no existe: los usuarios internos van a la
 * ficha y las cuentas de Participante no tienen adónde ir.
 */
export function hrefDesdeCalendario(
  ev: { id: string; estado: string; tipo?: string | null; audiencia?: string | null },
  esInterno: boolean,
): string | null {
  if (ESTADOS_VISIBLES_PUBLICO.includes(ev.estado) && (esInterno || !esSoloCecistas(ev))) return `/e/${ev.id}`
  return esInterno ? `/eventos/${ev.id}` : null
}
