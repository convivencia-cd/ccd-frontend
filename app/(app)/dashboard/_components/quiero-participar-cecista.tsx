'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'

// Alta propia del cecista con su sesión. Hasta la etapa 4 de la card #118
// (inscripción directa) sigue el circuito de convivencia: queda como
// interesado y el centralizador le manda el link de inscripción.
export function QuieroParticiparCecista({ eventoId }: { eventoId: string }) {
  const router = useRouter()
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const anotarme = async () => {
    setEnviando(true)
    setError(null)
    try {
      const res = await fetch(`/api/eventos/${eventoId}/interes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const body = await res.json().catch(() => ({}))
      // 409 = ya estaba registrado: se refresca y muestra su estado.
      if (!res.ok && res.status !== 409) throw new Error(body.error ?? 'No se pudo registrar.')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar.')
      setEnviando(false)
    }
  }

  return (
    <div className="space-y-1.5">
      <Button className="w-full" onClick={anotarme} disabled={enviando}>
        {enviando ? 'Registrando…' : 'Quiero participar'}
      </Button>
      {error ? (
        <p className="text-xs text-destructive" role="alert">{error}</p>
      ) : (
        <p className="text-xs text-muted-foreground">Un centralizador te va a contactar para completar la inscripción.</p>
      )}
    </div>
  )
}
