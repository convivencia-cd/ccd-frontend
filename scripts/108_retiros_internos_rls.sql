-- ============================================================
-- Migración 108: retiros cortos internos fuera de la web pública (card #118,
-- etapa 2).
--
-- Un retiro corto interno (tipo = 'retiro' y audiencia = 'cerrado') solo lo
-- ven los cecistas. Las políticas de lectura pública de 032/040 (que 083
-- extendió a `authenticated` para las cuentas de Participante) lo dejan
-- afuera. Los usuarios internos lo siguen viendo por su propia política
-- (es_usuario_interno), que no se toca.
--
-- Cubre la home, /eventos/publicados, el panel y el calendario del
-- Participante. Las rutas con service role (/e/[id], /api/public/*) lo
-- controlan en el código (lib/eventos/retiro-corto.ts, esSoloCecistas).
--
-- Se puede correr antes o después del deploy. Idempotente.
--
-- Para revisar antes cómo están las políticas en prod:
--   SELECT policyname, roles, qual FROM pg_policies
--    WHERE schemaname = 'public' AND tablename = 'eventos'
--      AND policyname IN ('public_read_publicados', 'public_read_suspendidos');
-- ============================================================

BEGIN;

ALTER POLICY "public_read_publicados" ON public.eventos
  USING (
    estado = 'publicado'
    AND (tipo IS DISTINCT FROM 'retiro' OR audiencia IS DISTINCT FROM 'cerrado')
  );

ALTER POLICY "public_read_suspendidos" ON public.eventos
  USING (
    estado = 'suspendido'
    AND (tipo IS DISTINCT FROM 'retiro' OR audiencia IS DISTINCT FROM 'cerrado')
  );

COMMIT;

-- Verificación (después del COMMIT): debe mostrar la condición nueva y los
-- roles {anon,authenticated}.
--   SELECT policyname, roles, qual FROM pg_policies
--    WHERE schemaname = 'public' AND tablename = 'eventos'
--      AND policyname LIKE 'public_read_%';
