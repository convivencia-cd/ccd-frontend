'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ESTADO_BADGE, ESTADO_BADGE_TRAMITE } from '@/components/calendario/estilos'
import { TIPO_LABEL } from '@/lib/eventos/calendario-shared'
import { labelEstadoRetiro, type MiRetiro } from '@/lib/eventos/mis-retiros-shared'
import { cn, formatDateAR } from '@/lib/utils'

// Con "Todos" cada estado muestra hasta esta cantidad; al filtrar, se ven todos.
const MAX_POR_ESTADO = 5

function badgeEstado(estado: string) {
  if (estado === 'cancelado') return 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'
  return ESTADO_BADGE[estado] ?? ESTADO_BADGE_TRAMITE
}

function Fila({ retiro }: { retiro: MiRetiro }) {
  const fechas = retiro.fechaInicio
    ? retiro.fechaFin && retiro.fechaFin !== retiro.fechaInicio
      ? `${formatDateAR(retiro.fechaInicio)} — ${formatDateAR(retiro.fechaFin)}`
      : formatDateAR(retiro.fechaInicio)
    : null
  const clases = 'flex items-center justify-between gap-3 rounded-lg border border-border p-3'
  const contenido = (
    <>
      <div className="min-w-0">
        <p className="font-medium text-foreground">{retiro.nombre}</p>
        <p className="text-xs text-muted-foreground">
          {[TIPO_LABEL[retiro.tipo] ?? retiro.tipo, fechas, retiro.lugar].filter(Boolean).join(' · ')}
        </p>
      </div>
      <Badge variant="outline" className="shrink-0">
        {retiro.participacion}
      </Badge>
    </>
  )
  return retiro.href ? (
    <Link href={retiro.href} className={cn(clases, 'transition-colors hover:border-primary/50')}>
      {contenido}
    </Link>
  ) : (
    <div className={clases}>{contenido}</div>
  )
}

/** `retiros` ya viene ordenado por estado desde el servidor. */
export function MisRetirosLista({ retiros }: { retiros: MiRetiro[] }) {
  const [filtro, setFiltro] = useState<string | null>(null)

  const grupos = new Map<string, MiRetiro[]>()
  for (const r of retiros) grupos.set(r.estado, [...(grupos.get(r.estado) ?? []), r])

  // Si el estado filtrado ya no existe tras refrescar los datos, se vuelve a "Todos".
  const activo = filtro && grupos.has(filtro) ? filtro : null
  const visibles = [...grupos].filter(([estado]) => !activo || estado === activo)

  return (
    <div className="space-y-5">
      {grupos.size > 1 && (
        <div role="group" aria-label="Filtrar mis retiros por estado" className="flex flex-wrap gap-2">
          {[null, ...grupos.keys()].map(estado => (
            <Button
              key={estado ?? 'todos'}
              type="button"
              size="sm"
              variant={activo === estado ? 'default' : 'outline'}
              aria-pressed={activo === estado}
              onClick={() => setFiltro(estado)}
            >
              {estado ? labelEstadoRetiro(estado) : 'Todos'} ({estado ? grupos.get(estado)!.length : retiros.length})
            </Button>
          ))}
        </div>
      )}

      {visibles.map(([estado, lista]) => (
        <section key={estado} aria-label={labelEstadoRetiro(estado)} className="space-y-2">
          <h3 className={cn('inline-block rounded px-2 py-1 text-xs font-medium', badgeEstado(estado))}>
            {labelEstadoRetiro(estado)}
          </h3>
          <ul className="space-y-2">
            {(activo || grupos.size === 1 ? lista : lista.slice(0, MAX_POR_ESTADO)).map(r => (
              <li key={r.id}>
                <Fila retiro={r} />
              </li>
            ))}
          </ul>
          {!activo && grupos.size > 1 && lista.length > MAX_POR_ESTADO && (
            <Button type="button" variant="link" size="sm" className="px-0" onClick={() => setFiltro(estado)}>
              Ver los {lista.length}
            </Button>
          )}
        </section>
      ))}
    </div>
  )
}
