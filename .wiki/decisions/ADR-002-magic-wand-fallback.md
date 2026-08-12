# ADR-002: Fallback Magic Wand (flood fill con tolerancia)

**Status:** Proposed · **Fecha:** 2026-08-10

## Contexto
La inferencia IA local puede ser lenta o estar indisponible (primera visita, red lenta, dispositivo viejo). El MVP debe funcionar siempre, incluso sin el modelo cargado.

## Decisión
Implementar una herramienta **Magic Wand** como fallback: flood fill 4-conectado sobre ImageData con tolerancia euclidiana RGB (slider 0–100), muestra de color promedio en radio 3 px, suma de regiones con clics adicionales, y pincel añadir/quitar como apoyo.

## Consecuencias
**Más fácil:** garantiza UX en cualquier dispositivo; sirve de rescate si la descarga del modelo falla; también útil como herramienta de corrección fina de la máscara IA.
**Más difícil:** requiere calibración de tolerancia por el usuario en fotos con gradientes; puede sangrar en paredes con sombras muy contiguas a otras superficies de color similar. Se mitiga con el slider de tolerancia y el control manual.