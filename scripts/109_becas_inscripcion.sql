-- ============================================================
-- Migración 109: becas de inscripción y becas del retiro (card #118, etapa 3).
--
-- CORRER ANTES DE DESPLEGAR: la pantalla de pago, el panel de becas, el
-- informe económico y la ficha leen estas columnas.
--
-- Beca del retiro (la decide el Equipo Timón al aprobar):
--   eventos.beca_inscripcion_total — nadie paga inscripción
--   eventos.beca_pension_total     — nadie paga pensión
--   eventos.becado_por             — quién la paga (texto libre)
--
-- Beca de la persona (se suma a la de pensión de la migración 066):
--   evento_participantes.beca_inscripcion — importe en pesos que no paga
--   evento_participantes.becado_por       — quién la paga (texto libre)
--
-- Solo agrega columnas con valor por defecto: no cambia nada existente.
-- Idempotente.
-- ============================================================

BEGIN;

ALTER TABLE public.eventos
  ADD COLUMN IF NOT EXISTS beca_inscripcion_total BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS beca_pension_total BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS becado_por TEXT;

ALTER TABLE public.evento_participantes
  ADD COLUMN IF NOT EXISTS beca_inscripcion DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS becado_por TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'evento_participantes_beca_inscripcion_check'
  ) THEN
    ALTER TABLE public.evento_participantes
      ADD CONSTRAINT evento_participantes_beca_inscripcion_check CHECK (beca_inscripcion >= 0);
  END IF;
END $$;

COMMENT ON COLUMN public.eventos.beca_inscripcion_total IS 'Beca del retiro: nadie paga inscripción (card #118).';
COMMENT ON COLUMN public.eventos.beca_pension_total IS 'Beca del retiro: nadie paga pensión (card #118).';
COMMENT ON COLUMN public.eventos.becado_por IS 'Quién paga la beca del retiro (card #118).';
COMMENT ON COLUMN public.evento_participantes.beca_inscripcion IS 'Beca de inscripción de la persona, en pesos (card #118).';
COMMENT ON COLUMN public.evento_participantes.becado_por IS 'Quién paga la beca de la persona (card #118).';

COMMIT;

NOTIFY pgrst, 'reload schema';
