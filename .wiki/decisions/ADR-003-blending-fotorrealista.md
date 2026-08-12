# ADR-003: Blending fotorrealista con modos de mezcla + feathering

**Status:** Proposed · **Fecha:** 2026-08-10

## Contexto
Rellenar la máscara con un color plano destruye sombras, brillos y textura → resultado artificial. Se necesita repintar manteniendo la iluminación original de la foto.

## Decisión
Composición en dos capas:
1. **Capas nativas de Canvas** (`globalCompositeOperation`) para los modos `multiply`, `screen`, `soft-light`, `overlay`, `color-burn` — rápidos, sin bucle JS.
2. **Modo `hue` (y `color`)** nativo de Canvas como presets por defecto: conservan la luminosidad del píxel base y solo sustituyen tono/saturación → máximo fotorrealismo.
3. **Feathering obligatorio**: máscara binaria difuminada con 2–3 pasadas de box blur usada como alpha (bordes suaves).
4. Slider de opacidad (0–100 %) para ajustar intensidad.

## Consecuencias
**Más fácil:** API nativa de Canvas (sin shaders ni WebGL), resultados fotorrealistas, tiempo real al cambiar color/opacidad/modo.
**Más difícil:** requiere render de 2 capas en el canvas visible + recomposición a resolución original en la exportación (canvas offscreen); `hue`/`color` se comportan distinto en algunos navegadores → pruebas de regresión visual al lanzar.