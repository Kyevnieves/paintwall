# Bitácora — PaintWall

## 2026-08-10 — Inicio del proyecto (spec)
- Usuario presenta el prompt del MVP: pintar paredes en fotos, 100% cliente, costo $0.
- Decisiones tomadas con el usuario:
  - **Stack:** React + Vite + TypeScript + Tailwind v4 (elegido por el usuario).
  - **Segmentación:** MobileSAM vía Transformers.js (primaria) + Magic Wand flood-fill (fallback).
  - **Deploy objetivo:** GitHub Pages / Vercel / Netlify (estático, gratis).
- Entregado: `SPEC.md` completo + estructura `.wiki/` + 3 ADRs.

## 2026-08-11 — Revisión del SPEC + plan F0–F6
- Auditoría del SPEC (10 hallazgos):
  1. `hue`/`color` son `globalCompositeOperation` nativos → sin bucle ImageData (capas nativas para todos los modos).
  2. Pin `dtype: 'q8'` + `revision` del modelo (sin q8 baja el ONNX fp32 ~150 MB).
  3. Primera carga real ≈ 55–70 MB (modelo ~38–40 MB + runtime WASM onnxruntime ~10–30 MB) → RF-11 actualizado.
  4. Límite de export 4096 px con aviso (OOM móvil con 3 buffers RGBA en 12 MP).
  5. EXIF: Safari < 16.4 ignora `imageOrientation` → fila de riesgo + fallback exifr.
  6. Flood fill 8-conectado (evita fugas diagonales), constante configurable.
  7. Radio de feathering proporcional a la resolución (~0.5–1 % del lado, mín 3 px).
  8. Undo máximo 10 pasos cubriendo segmentación + pincel (RF-07).
  9. Nuevo RF-14: toggle antes/después (mantener pulsado) — barato y vendedor.
  10. §9.1: emojis → iconos Lucide (regla UX del proyecto ya existente en .wiki).
- Aplicados al `SPEC.md` y `tech-stack.md`.
- Entregado: plan de implementación detallado F0→F6 en `.hermes/plans/2026-08-11_201705-paintwall-f0-f6.md`.
- Pendiente: ejecutar F0 (scaffold Vite + deps + build verde) → F6.