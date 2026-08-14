# PaintWall — Repintá tu pared 🎨

MVP de pintura virtual de paredes en fotos. **100 % cliente**: sin backend, sin
registro, sin subir imágenes a ningún servidor. Costo $0 de hosting (GitHub
Pages). Privacidad total: la foto nunca sale del dispositivo.

**En vivo:** https://kyevnieves.github.io/paintwall/

---

## Funcionalidades

| Función | Detalle |
|---|---|
| **Varita mágica** | Selecciona una región por color (flood fill 8-conectado, tolerancia 0–100, muestra promedio 3×3). |
| **Pincel / Borrador** | Trazos en vivo sobre la máscara, con **estela azul** que muestra la zona pintada/borrada y **grosor ajustable** (4–80 px). El anillo del cursor muestra el tamaño real. |
| **IA (SAM)** | Segmentación de un punto → pared completa con un clic. El modelo corre **en tu dispositivo** (Transformers.js + WebAssembly, ~100 MB, una sola descarga). Si la descarga falla o la inferencia excede el tiempo límite (3 s escritorio / 10 s móvil), degrada automáticamente a varita mágica con aviso. |
| **Modos de mezcla** | hue, color, multiply, soft-light, screen, overlay — nativos del navegador (los mismos de Photoshop). |
| **Color por HEX** | Color libre por código hexadecimal (#RRGGBB) con botón **Pintar** que aplica a la selección. Blanco/negro/grises se pintan de forma directa (los modos hue/color no transfieren tono). |
| **Antes / Después** | Mantené pulsado el ojo para ver la foto original. |
| **Undo** | Máscara hasta 10 pasos + commits de pintura hasta 3 (botón o Ctrl/Cmd+Z). |
| **Exportar** | PNG a la resolución original de la foto (máx. 4096 px por lado), incluye todo lo pintado. |

## Stack

React 19 · Vite 8 · TypeScript 6 · Tailwind CSS v4 · shadcn/ui (radix-nova) ·
zustand · Transformers.js (SAM ViT-Base q8) · vitest + Playwright.

## Ejecución local (pipeline ordenado)

Requisitos: **Node.js ≥ 20** y npm.

```bash
# 1. Clonar
git clone https://github.com/Kyevnieves/paintwall.git
cd paintwall

# 2. Instalar dependencias
npm ci

# 3. Desarrollo (http://localhost:5173)
npm run dev

# 4. Tests unitarios
npm test

# 5. Build de producción
npm run build          # genera dist/

# 6. Servir el build localmente
npm run preview
```

> **¿Algo falla en el entorno?** Ejecutá el arreglador automático:
> `bash scripts/fix-env.sh` (diagnostica Node, instala deps, verifica build y tests).

**Nota:** no hace falta ninguna clave ni `.env` — la app es 100 % cliente.
La segmentación IA descarga el modelo desde Hugging Face la primera vez que se
usa (solo lectura, se cachea en el navegador).

## Checklist rápido de entrega (DoD)

- [ ] `npm test` → todos los tests en verde
- [ ] `npm run build` → bundle JS **< 350 KB gzip** (actual ~149 KB)
- [ ] Varita: clic en una pared la selecciona sin tocar cielo/piso (tolerancia baja)
- [ ] Pincel/borrador pintan/restauran sobre la máscara, con estela azul en vivo y anillo de grosor
- [ ] Grosor del pincel: slider 4–80 px cambia el trazo y el anillo
- [ ] IA: un clic segmenta la pared (o degrada a varita con aviso si no hay red)
- [ ] HEX + Pintar: el color se hornea en la selección y el botón se deshabilita sin selección
- [ ] Blanco/negro/gris pintan visible (modos hue/color no transfieren tono)
- [ ] Undo restaura máscara (10 pasos) y commits de pintura (3 pasos), incluida la primera pintada
- [ ] Exportar PNG = resolución original, con todo lo pintado acumulado
- [ ] Antes/después: mantener pulsado muestra el original
- [ ] Móvil (390 px): sin overflow horizontal, todo operativo
- [ ] Sin errores en consola JS durante el flujo completo

## Deploy a GitHub Pages

El repo ya trae el workflow (`.github/workflows/deploy.yml`). Cada push a
`main` compila y publica automáticamente:

1. En GitHub → repo → **Settings → Pages**: Source = **GitHub Actions**.
2. Push a `main` → el workflow `Deploy GitHub Pages` corre solo.
3. La app queda en `https://<usuario>.github.io/paintwall/`.

## Arquitectura (resumen)

```
DropZone ──► imagen (≤25 MB, JPG/PNG, EXIF respetado)
   │
   ▼
CanvasStage (zoom/pan/pinch, clic = segmentar)
   ├─ IA: worker + SAM ViT-Base q8 (ImageBitmap transferible, progreso, timeout)
   └─ Varita: floodFill(data, w, h, point, tolerance)
   │
   ▼
máscara Uint8Array → featherMask (blur box separable, ~0.8 % del lado)
   │
   ▼
applyPaint: capa de color + globalCompositeOperation (hue/color/multiply/…)
   │        neutros (blanco/negro/gris) → source-over
   ▼
botón Pintar → hornea en workCanvas + paintedNative (nativo, para export)
   │
   ▼
Export PNG resolución original (≤4096 px)
```

Decisiones de diseño, ADRs y bitácora: `.wiki/`. Plan de implementación
detallado: `.hermes/plans/`.
