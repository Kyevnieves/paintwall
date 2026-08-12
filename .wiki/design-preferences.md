# Preferencias de Diseño — PaintWall

## Tema
- **Tema claro como predeterminado** (regla del usuario — no seguir preferencia del sistema).
- Modo oscuro solo si el usuario lo activa explícitamente (toggle manual). Si se implementa, `@custom-variant dark` en CSS.

## Estilo
- Limpio, moderno, responsive (mobile-first; el usuario fotografiará habitaciones con el celular).
- Componentes shadcn/ui + Tailwind v4, base color **zinc**, estilo default.
- Tipografía: Inter (o sistema) con `@import` antes de `tailwindcss`.
- **Prohibido degradar visualmente:** iconos Lucide (nunca emojis), toasts de sonner visibles y contrastados.

## UX del flujo principal
1. Zona de drop/upload (drag & drop + click) — feedback visual claro.
2. Clic en la pared → segmentación IA (si está disponible) o varita mágica.
3. Selección de color: swatches + `<input type="color">` + input HEX manual.
4. Resultado en canvas con sliders (opacidad, tolerancia) y botón descargar PNG.
5. Estados de carga/descarga del modelo con progreso visible — nunca UI congelada.

## Paleta de producto (provisional, base zinc/neutral)
- Fondo: blanco/neutral-50 · Superficies: white · Borde: neutral-200
- Primario: un tono pintura (p. ej. `oklch(0.6 0.12 70)` ambar/terracota) · Acento: neutral-900
