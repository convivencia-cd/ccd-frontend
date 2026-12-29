import { Calendar } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { UserContext } from '@/lib/auth/context'
import { cargarMisRetiros } from '@/lib/eventos/mis-retiros'
import { MisRetirosLista } from './mis-retiros-lista'

function Encabezado() {
  return (
    <CardHeader>
      <CardTitle className="flex items-center gap-2 text-foreground">
        <Calendar className="h-5 w-5 text-primary" />
        Mis retiros
      </CardTitle>
      <CardDescription>Retiros en los que estás inscripto, ordenados por estado.</CardDescription>
    </CardHeader>
  )
}

// Lo ven todos los usuarios, internos y Participantes, sin permiso asociado:
// solo muestra las inscripciones propias.
export async function MisRetiros({
  ctx,
  incluirInteresados,
}: {
  ctx: UserContext
  incluirInteresados?: boolean
}) {
  const retiros = await cargarMisRetiros(ctx, { incluirInteresados })

  return (
    <Card className="border-border bg-card">
      <Encabezado />
      <CardContent>
        {retiros === null || retiros.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {retiros === null
              ? 'No pudimos cargar tus retiros. Probá de nuevo en unos minutos.'
              : 'Todavía no estás inscripto en ningún retiro.'}
          </p>
        ) : (
          <MisRetirosLista retiros={retiros} />
        )}
      </CardContent>
    </Card>
  )
}

export function MisRetirosSkeleton() {
  return (
    <Card className="border-border bg-card" aria-busy="true">
      <Encabezado />
      <CardContent className="space-y-3">
        <Skeleton className="h-8 w-56 motion-reduce:animate-none" />
        <Skeleton className="h-24 w-full motion-reduce:animate-none" />
      </CardContent>
    </Card>
  )
}
