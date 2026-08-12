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

## 2026-08-11 — F0 completado (scaffold)
- **Stack instalado:** Vite 8.2 · React 19.2 · TS 6.0 · Tailwind 4.3 · shadcn v4 CLI (style `radix-nova`, preset `nova`, base `neutral`, iconos lucide) · zustand 5 · sonner 2 · vitest 4.1.
- **Config:** alias `@` en tsconfig raíz Y app; `base: './'` (Pages/Vercel/Netlify sin retoques); fuente Inter (se retiró Geist del preset); tema claro por defecto con tokens oklch de shadcn; dark solo vía `.dark`.
- **Pitfalls resueltos:**
  - CLI shadcn v4: `-b` ahora es la librería (radix|base|aria), no el color; preset se elige con `-p nova|vega|maia|…`. Sin TTY no responde prompts → usar flags.
  - Si falta `paths` en `tsconfig.json` raíz, el CLI crea un directorio literal `@/` en la raíz (bug real observado).
  - El CLI no genera `src/lib/utils.ts` → creado a mano (cn con clsx+tailwind-merge).
- **Métricas:** build 69.4 KB gzip JS (RNF-05 < 350 KB ✓); `npm test` verde (smoke cn); dev server HTTP 200 vía curl (ss -tlnp no fiable en PRoot).
- **Commit:** `bb42cbb` ("feat: scaffold vite react-ts + tailwind v4 + shadcn + vitest (F0)").
- Pendiente: F1 (DropZone + carga de imagen + CanvasStage zoom/pan).

## 2026-08-11 — F1–F5 completados (MVP funcional)
- **Pipeline completo implementado:** carga (JPG/PNG ≤25 MB, EXIF local sin exifr), varita mágica (flood fill 8-conectado, muestra 3×3, tolerancia 0–100), feathering proporcional, blend nativo `globalCompositeOperation` (hue/color/multiply/soft-light/screen/overlay), pincel/borrador, undo 10 pasos (Ctrl/Cmd+Z), antes/después (RF-14), export PNG resolución original (≤4096 px).
- **MobileSAM:** worker con Transformers.js (`Xenova/mobile-sam`, `dtype:'q8'` + revision pinneadas, ImageBitmap transferible), progreso de descarga, degradación IA→varita con timeout (RF-13). WASM onnxruntime ~23 MB lazy-load.
- **Métricas:** 20 tests unitarios verdes; build 149 KB gzip JS (RNF-05 ✓); E2E Playwright 14/14 (desktop + móvil 390×844).
- **Bugs cazados por el E2E (todos corregidos):**
  1. **Coords float en floodFill** → índices float en TypedArray son no-op silenciosos → guard de visitados muerto → re-pushes infinitos y hang total del hilo (hubiera colgado la app en producción con cualquier clic). Fix: anclar a enteros dentro de `floodFill` + test de regresión.
  2. **Undo de la primera pintada imposible**: el estado inicial `null` no se guardaba en el historial. Fix: `undoStack: (Mask | null)[]`.
  3. **Ctrl+Z global no existía** (solo botón). Fix: listener en `CanvasStage`.
  4. **a11y slider**: `aria-label` no se propagaba al thumb (role=slider) de radix. Fix en `ui/slider.tsx`.
  5. Warning `willReadFrequently` en un `getImageData` → flag añadido.
- **Commit:** `016ce1f` ("feat: MVP PaintWall completo — varita, pincel, MobileSAM worker, export (F1–F5)").

## 2026-08-11 — F6 completado (deploy)
- Repo público **Kyevnieves/paintwall** creado vía API REST (token PAT; sin gh CLI).
- Workflow `.github/workflows/deploy.yml` (build → upload-pages-artifact → deploy-pages), Pages activado con `build_type: workflow`.
- Commit `9e0c063` ("ci: workflow GitHub Pages (build dist + deploy)") + push a `main`.
- Verificación: Actions `completed/success` + `https://kyevnieves.github.io/paintwall/` HTTP 200 con título correcto.

## 2026-08-11 — Corrección post-deploy: modelo IA real
- La prueba E2E del flujo IA reveló que **`Xenova/mobile-sam` está gated en HF (HTTP 401)** → el worker no podía descargar el modelo y la degradación a varita (RF-13) actuaba siempre. La app seguía funcional, pero la IA nunca cargaba.
- Buscado en la API de HF: ningún mirror de mobile-sam con formato transformers.js (ONNX + preprocessor_config) público. El grupo oficial publica `onnx-community/sam2-hiera-tiny` (fp32 134 MB, sin config.json → descartado por peso y formato).
- **Reemplazo:** `Xenova/sam-vit-base` (público, formato completo: config + preprocessor + `vision_encoder_quantized.onnx` 96.4 MB + `prompt_encoder_mask_decoder_quantized.onnx` 4.7 MB). Pin `dtype: 'q8'` + `revision: e9ff25bcbb`.
- Actualizados: `worker.ts`, `segmenter.ts` (copy ~105–120 MB), `Toolbar.tsx`, `SPEC.md` (pila/O3/RF-05/RF-11/§7.1/ADR-001/F4 + nota gated), `.wiki/tech-stack.md`, `README.md`.
- Verificación pendiente de la descarga real (~101 MB) + segmentación.