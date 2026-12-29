import { createClient as createAdminClient } from '@supabase/supabase-js'
import type { UserContext } from '@/lib/auth/context'
import { ESTADOS_PARTICIPACION_OPCIONES, ROLES_EVENTO_LABEL } from './equipo'
import { hrefDesdeCalendario } from './pagina-publica'
import { ESTADOS_TERMINADOS, ORDEN_ESTADOS, type MiRetiro } from './mis-retiros-shared'

type Fila = {
  rol_en_evento: string
  estado_participacion: string
  evento: {
    id: string
    nombre: string
    tipo: string
    estado: string
    audiencia: string | null
    fecha_inicio: string | null
    fecha_fin: string | null
    ciudad: string | null
    provincia_evento: string | null
  } | null
}

/**
 * Retiros en los que el usuario está inscripto, ordenados por estado del retiro.
 *
 * Usa service role porque las cuentas de Participante no leen
 * `evento_participantes` por RLS: SIEMPRE se filtra por el persona_id de la
 * sesión. Solo importar desde Server Components. Devuelve null si falla la consulta.
 */
export async function cargarMisRetiros(
  ctx: UserContext,
  { incluirInteresados = false }: { incluirInteresados?: boolean } = {},
): Promise<MiRetiro[] | null> {
  if (!ctx.persona_id) return []

  const supabase = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
  const { data, error } = await supabase
    .from('evento_participantes')
    .select(
      'rol_en_evento, estado_participacion, evento:eventos!evento_id(id, nombre, tipo, estado, audiencia, fecha_inicio, fecha_fin, ciudad, provincia_evento)',
    )
    .eq('persona_id', ctx.persona_id)
    .not('estado_participacion', 'in', incluirInteresados ? '(cancelado)' : '(cancelado,interesado)')
  if (error) {
    console.error('[mis-retiros]', error)
    return null
  }

  const porId = new Map<string, MiRetiro>()
  for (const { evento, rol_en_evento: rol, estado_participacion } of (data ?? []) as unknown as Fila[]) {
    // Borradores y rechazados no se muestran.
    if (!evento || !ORDEN_ESTADOS.includes(evento.estado)) continue
    const participacion =
      rol === 'convivente'
        ? ESTADOS_PARTICIPACION_OPCIONES.find(o => o.value === estado_participacion)?.label ?? estado_participacion
        : ROLES_EVENTO_LABEL[rol] ?? rol

    // Una persona puede tener más de un rol en el mismo retiro.
    const previo = porId.get(evento.id)
    if (previo) {
      previo.participacion += ` · ${participacion}`
      continue
    }
    porId.set(evento.id, {
      id: evento.id,
      nombre: evento.nombre,
      tipo: evento.tipo,
      estado: evento.estado,
      fechaInicio: evento.fecha_inicio,
      fechaFin: evento.fecha_fin,
      lugar: [evento.ciudad, evento.provincia_evento].filter(Boolean).join(', ') || null,
      participacion,
      href: hrefDesdeCalendario(evento, ctx.es_interno),
    })
  }

  // Por estado; dentro de cada uno, el más próximo primero (o el más reciente, si ya terminó).
  return [...porId.values()].sort((a, b) => {
    const porEstado = ORDEN_ESTADOS.indexOf(a.estado) - ORDEN_ESTADOS.indexOf(b.estado)
    if (porEstado !== 0) return porEstado
    const porFecha = (a.fechaInicio ?? '').localeCompare(b.fechaInicio ?? '')
    return ESTADOS_TERMINADOS.includes(a.estado) ? -porFecha : porFecha
  })
}
