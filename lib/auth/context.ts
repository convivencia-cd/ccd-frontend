import { createClient } from '@/lib/supabase/server'
import { cache } from 'react'

/** `ministerios.codigo_interno` del acceso mínimo de conviventes no cecistas (migración 082). */
export const CODIGO_MINISTERIO_PARTICIPANTE = 'PAR'

// Re-export from permissions so callers only need one import
export { canPerform, hasPermission, enforceEventoEstado } from './permissions'
export type { Permission, SystemRole } from './permissions'

export type RolSistema =
  | 'admin_general'
  | 'tecnico_confraternidad'
  | 'responsable_fraternidad'
  | 'usuario_carga'
  | 'solo_lectura'

export type UserRole = {
  rol: RolSistema
  nivel_acceso: number
  organizacion_id: string | null
}

export type UserMinistry = {
  id: string
  nombre: string
  nivel_acceso: number
  organizacion_id: string | null
}

export type UserContext = {
  auth_user_id: string
  persona_id: string | null
  roles: UserRole[]
  /** IDs de organizaciones donde tiene permiso explícito */
  org_ids: string[]
  /** true si tiene admin_general (acceso global) */
  is_admin: boolean
  /** Nivel máximo de acceso del usuario */
  nivel_max: number
  /** Claves de permisos cargadas desde rol_permisos en DB.
   *  Vacío si la migración 005 no ha sido ejecutada (fallback a rolePermissions). */
  db_permissions: string[]
  /** Nombre del ministerio institucional principal del usuario (si tiene asignación activa). */
  ministerio_nombre: string | null
  /** Ministerios/roles activos, disponibles para mostrar todas las asignaciones del usuario. */
  ministerios: UserMinistry[]
  /** IDs de ministerio (asignaciones_ministerio activas) — usado para permisos por categoría (ej. tipo_evento_roles_solicitantes). */
  ministerio_ids: string[]
  /** false si la cuenta es solo de Participante (convivente no cecista, ver migración 082):
   *  sin rol técnico ni otro ministerio. Misma regla que `es_usuario_interno()` en la 083. */
  es_interno: boolean
}

/**
 * Obtiene el contexto completo de permisos del usuario autenticado.
 * Usar en Server Components y Route Handlers. React.cache comparte el trabajo
 * entre layouts y páginas del mismo render; no persiste permisos entre peticiones.
 * Devuelve null si no hay sesión.
 */
export const getUserContext = cache(async (): Promise<UserContext | null> => {
  const supabase = await createClient()

  // Verificación local del JWT, sin viaje a Supabase Auth (ver lib/supabase/proxy.ts).
  const { data: claimsData } = await supabase.auth.getClaims()
  const userId = claimsData?.claims.sub

  if (!userId) return null

  // Obtener perfil del usuario (necesario para buscar roles por persona_id)
  const { data: perfil } = await supabase
    .from('perfiles_usuario')
    .select('persona_id')
    .eq('id', userId)
    .single()

  const hoy = new Date().toISOString().split('T')[0]

  // Buscar roles activos: por usuario_id (cuenta activa) O por persona_id
  // (roles pre-asignados antes de que la persona tuviera cuenta)
  let rolesQuery = supabase
    .from('usuario_roles')
    .select('rol_sistema_id, organizacion_id, rol_sistema:roles_sistema(nombre, nivel_acceso)')
    .eq('activo', true)
    .or(`fecha_fin.is.null,fecha_fin.gt.${hoy}`)

  if (perfil?.persona_id) {
    rolesQuery = rolesQuery.or(`usuario_id.eq.${userId},persona_id.eq.${perfil.persona_id}`)
  } else {
    rolesQuery = rolesQuery.eq('usuario_id', userId)
  }

  // Roles técnicos y ministerios dependen del perfil, pero no entre sí.
  const persona_id = perfil?.persona_id ?? null
  const [{ data: roles }, { data: asignaciones }] = await Promise.all([
    rolesQuery,
    persona_id
      ? supabase
          .from('asignaciones_ministerio')
          .select(`
            organizacion_id,
            ministerio_id,
            ministerio:ministerios!ministerio_id(
              nombre,
              codigo_interno,
              nivel_acceso,
              ministerio_permisos(permiso:permisos!permiso_id(clave))
            )
          `)
          .eq('persona_id', persona_id)
          .eq('estado', 'activo')
          .or(`fecha_fin.is.null,fecha_fin.gt.${hoy}`)
      : Promise.resolve({ data: [] }),
  ])

  const userRoles: UserRole[] = (roles ?? []).map((r: any) => ({
    rol: r.rol_sistema?.nombre as RolSistema,
    nivel_acceso: r.rol_sistema?.nivel_acceso ?? 0,
    organizacion_id: r.organizacion_id ?? null,
  }))

  const nivel_max = userRoles.reduce((max, r) => Math.max(max, r.nivel_acceso), 0)
  const is_admin = userRoles.some(r => r.rol === 'admin_general')
  const org_ids = userRoles
    .filter(r => r.organizacion_id !== null)
    .map(r => r.organizacion_id as string)

  // Path A: Cargar permisos desde rol_permisos (legacy, migración 005).
  const rolSistemaIds = (roles ?? [])
    .map((r: any) => r.rol_sistema_id)
    .filter(Boolean) as string[]

  // Path B: Cargar permisos desde asignaciones_ministerio → ministerio_permisos (migración 007).
  let ministerioPermissions: string[] = []
  let ministerioNivelMax = 0
  let ministerioIsAdmin = false
  let ministerioOrgIds: string[] = []
  const ministerios: UserMinistry[] = []
  let tieneMinisterioInterno = false

  for (const a of asignaciones ?? []) {
    const min = a.ministerio as any
    if (!min) continue
    if (min.codigo_interno !== CODIGO_MINISTERIO_PARTICIPANTE) tieneMinisterioInterno = true
    const nivelAcceso = min.nivel_acceso ?? 0
    if (min.nombre) {
      ministerios.push({
        id: a.ministerio_id as string,
        nombre: min.nombre,
        nivel_acceso: nivelAcceso,
        organizacion_id: a.organizacion_id ?? null,
      })
    }
    ministerioNivelMax = Math.max(ministerioNivelMax, nivelAcceso)
    if (nivelAcceso >= 100) ministerioIsAdmin = true
    if (a.organizacion_id) ministerioOrgIds.push(a.organizacion_id as string)
    for (const mp of min.ministerio_permisos ?? []) {
      const clave = (mp as any).permiso?.clave
      if (clave && !ministerioPermissions.includes(clave)) {
        ministerioPermissions.push(clave)
      }
    }
  }

  // Permisos legacy y organizaciones hijas también son independientes.
  const [{ data: permsData }, { data: childOrgs }] = await Promise.all([
    rolSistemaIds.length > 0
      ? supabase
          .from('rol_permisos')
          .select('permiso:permisos!permiso_id(clave)')
          .in('rol_sistema_id', rolSistemaIds)
          .eq('activo', true)
      : Promise.resolve({ data: [] }),
    ministerioOrgIds.length > 0
      ? supabase
          .from('organizaciones')
          .select('id')
          .in('parent_id', ministerioOrgIds)
          .is('fecha_baja', null)
      : Promise.resolve({ data: [] }),
  ])
  const legacyPermissions = (permsData ?? [])
    .map((p: any) => p.permiso?.clave)
    .filter(Boolean) as string[]

  for (const org of childOrgs ?? []) {
    if (!ministerioOrgIds.includes(org.id)) {
      ministerioOrgIds.push(org.id)
    }
  }

  // Merge ambos paths
  const merged_nivel_max = Math.max(nivel_max, ministerioNivelMax)
  const merged_is_admin = is_admin || ministerioIsAdmin
  const merged_org_ids = [...new Set([...org_ids, ...ministerioOrgIds])]
  const db_permissions = [...new Set([...legacyPermissions, ...ministerioPermissions])]
  const ministeriosOrdenados = ministerios.sort(
    (a, b) =>
      b.nivel_acceso - a.nivel_acceso ||
      Number(a.nombre === 'Cecista') - Number(b.nombre === 'Cecista') ||
      a.nombre.localeCompare(b.nombre, 'es'),
  )

  return {
    auth_user_id: userId,
    persona_id,
    roles: userRoles,
    org_ids: merged_org_ids,
    is_admin: merged_is_admin,
    nivel_max: merged_nivel_max,
    db_permissions,
    ministerio_nombre: ministeriosOrdenados[0]?.nombre ?? null,
    ministerios: ministeriosOrdenados,
    ministerio_ids: [...new Set(ministeriosOrdenados.map(m => m.id))],
    es_interno: userRoles.length > 0 || tieneMinisterioInterno,
  }
})
