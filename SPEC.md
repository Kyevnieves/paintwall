# SPEC — PaintWall: Pintura Virtual de Paredes (MVP)

- **Fecha:** 2026-08-10 · **Estado:** Borrador para revisión · **Autor:** Hermes (rol: Arquitecto de Software)
- **Fuente del requerimiento:** prompt del usuario (cliente MVP)
- **Documentos asociados:** `.wiki/` (log, tech-stack, ADRs)

---

## 1. Resumen ejecutivo

Aplicación web **100% client-side** que permite a un usuario subir una foto de una habitación, seleccionar un color de pintura (paleta o HEX) y ver cómo queda su pared repintada **en tiempo real**, preservando sombras, iluminación y textura de la foto original.

**Restricción de oro:** costo de infraestructura e IA = **$0**. No hay backend, no hay APIs pagadas, no hay procesamiento en servidor. Toda la visión por computadora y manipulación de imagen ocurre en el navegador del usuario.

**Pila:** React 19 + Vite + TypeScript + Tailwind CSS v4 + Canvas HTML5 + Transformers.js (SAM ViT-Base q8) con fallback Magic Wand.

## 2. Objetivos

| # | Objetivo |
|---|---|
| O1 | Subir/drag&drop de imagen JPG/PNG sin salir del navegador |
| O2 | Seleccionar color por paleta, color-picker nativo o input HEX |
| O3 | Segmentar la pared con IA local (SAM) al hacer clic sobre ella |
| O4 | Fallback sin IA: herramienta varita (flood fill con tolerancia) |
| O5 | Aplicar el color sobre la máscara conservando fotorrealismo (sombras/textura) |
| O6 | Descargar el resultado en PNG a resolución de la imagen original |
| O7 | Desplegable gratis (GitHub Pages / Vercel / Netlify) |

## 3. No-objetivos (YAGNI — fuera de alcance del MVP)

- Cuentas de usuario, persistencia en backend, galerías en la nube.
- Procesamiento en servidor o GPU remota.
- Multi-pared automática completa sin interacción (el MVP es clic-sobre-pared).
- Historial/undo persistente entre sesiones (solo undo en sesión).
- PWA instalable, internacionalización, SEO (nice-to-have post-MVP).

## 4. Requisitos funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| RF-01 | Zona de subida con drag & drop y selector de archivo (JPG/PNG) | MUST |
| RF-02 | Validación: tipo MIME, tamaño máx 25 MB, orientación EXIF corregida | MUST |
| RF-03 | Paleta de colores predefinida (8-12 tonos pintura) + `<input type="color">` + input HEX con validación | MUST |
| RF-04 | Todo el procesamiento de imagen ocurre en el cliente (nunca se sube la foto) | MUST |
| RF-05 | Modo IA: clic sobre la pared → SAM genera máscara (Web Worker) | MUST |
| RF-06 | Fallback varita: clic → flood fill con slider de tolerancia (0-100) | MUST |
| RF-07 | Edición de máscara: pincel añadir/quitar + deshacer (historial en sesión, máximo 10 pasos; cubre segmentación y pincel) | SHOULD |
| RF-08 | Aplicación del color con modos de mezcla (multiply, hue, soft-light, color) + opacidad | MUST |
| RF-09 | Desvanecido de bordes (feathering) de la máscara para evitar cortes duros | MUST |
| RF-10 | Descargar PNG a resolución original (vía canvas offscreen + toBlob) | MUST |
| RF-11 | Feedback de progreso al descargar el modelo IA + runtime WASM (primera vez, ~105–120 MB en total, cacheables) | MUST |
| RF-12 | UI responsive: mobile-first, canvas adaptativo, touch-friendly | MUST |
| RF-13 | Detección de disponibilidad de WebGPU/WASM para decidir ruta IA vs varita | SHOULD |
| RF-14 | Toggle "antes/después" (mantener pulsado o checkbox): muestra la foto original sin el repintado | SHOULD |

## 5. Requisitos no funcionales

| ID | Requisito | Métrica/objetivo |
|---|---|---|
| RNF-01 | Costo de operación | $0/mes (estático, sin servidor) |
| RNF-02 | Privacidad | Fotos nunca abandonan el dispositivo |
| RNF-03 | Rendimiento UI | Sin bloqueos de hilo (inferencia en Worker) |
| RNF-04 | Tiempo de segmentación IA | < 3 s en desktop WASM; < 10 s en móvil medio |
| RNF-05 | Tamaño de bundle inicial | < 350 KB gzip (sin modelo; el modelo es lazy-load) |
| RNF-06 | Compatibilidad | Chrome/Edge/Firefox/Safari recientes + iOS Safari |
| RNF-07 | Accesibilidad | Contraste AA, foco visible, labels en inputs |
| RNF-08 | Tema visual | Claro por defecto (regla del usuario); dark solo si él lo activa |

---
## 6. Arquitectura

### 6.1 Principio rector: cero backend

```
┌─────────────────────────── Navegador (cliente) ───────────────────────────┐
│                                                                           │
│  UI (React) ──▶ ImagePipeline ──▶ Segmenter (Worker)                      │
│      ▲                │                    ├─ SAM (Transformers.js) │
│      │                ▼                    └─ MagicWand (flood fill)      │
│  CanvasStage ◀── Blender (ImageData)                                      │
│  (render + zoom/pan)         │                                            │
│      ▲                       ▼                                            │
│  ColorPicker ◀── Palette / HEX / native color                            │
│      │                                                                     │
│      └── Exporter (toBlob → PNG original-res)                             │
└───────────────────────────────────────────────────────────────────────────┘
        Sin servidor · Sin API keys · Sin subida de imágenes
```

Flujo de datos (pipeline):
1. `loadImage(file)` → `createImageBitmap` (corrige EXIF) → imagen base
2. `segment(imagen, punto)` → máscara binaria (IA o varita)
3. `feather(máscara)` → máscara suavizada (alpha)
4. `blend(base, máscara, color, modo, opacidad)` → resultado
5. `render()` en canvas visible · `export()` en canvas offscreen a resolución original

### 6.2 Componentes del sistema

| Módulo | Responsabilidad | Archivos propuestos |
|---|---|---|
| `App` | Orquestación de estado (useReducer o Zustand) | `src/App.tsx`, `src/stores/` |
| `DropZone` | Upload + drag & drop + validación | `src/components/DropZone.tsx` |
| `ColorPanel` | Paleta, color-picker, HEX, modos de mezcla, opacidad | `src/components/ColorPanel.tsx` |
| `CanvasStage` | Canvas visible, zoom/pan, clic → segmentar, pincel | `src/components/CanvasStage.tsx` |
| `Toolbar` | Herramientas (IA/varita/pincel/borrador), tolerancia, undo | `src/components/Toolbar.tsx` |
| `Segmenter` | Interfaz única segmentación (IA + fallback) | `src/lib/segmentation/` |
| `segmentWorker` | Web Worker: SAM (evita bloquear UI) | `src/lib/segmentation/worker.ts` |
| `MagicWand` | Flood fill tolerante en ImageData | `src/lib/segmentation/magicWand.ts` |
| `Blender` | Blend modes + feathering + composición | `src/lib/blending/` |
| `Exporter` | toBlob/PNG a resolución original | `src/lib/export.ts` |
| `types` | Modelos de dominio (Mask, PaintJob, etc.) | `src/types/` |

### 6.3 Decisiones de stack (resumen)

- **React+Vite+TS+Tailwind v4** (elegido por el usuario): escalable, tipado, DX moderna.
- **Canvas 2D + ImageData** en vez de WebGL: suficiente para el MVP, máximo soporte.
- **Transformers.js + SAM ViT-Base q8**: segmentador de un punto que corre en WASM/WebGPU, sin servidor.
- **Fallback flood fill**: garantiza funcionamiento en cualquier dispositivo, incluso sin IA.

## 7. Segmentación (visión por computadora, costo $0)

### 7.1 Ruta A — SAM (primaria)

- **Modelo:** `Xenova/sam-vit-base` (ONNX q8, `revision` `e9ff25bcbb`) desde Hugging Face Hub, cacheado con Cache API tras la primera descarga. **Pin obligatorio:** `dtype: 'q8'` en la pipeline (sin él Transformers.js baja el ONNX fp32 de ~375 MB) y un `revision` concreto del repo HF para reproducibilidad. ⚠️ El modelo original del SPEC, `Xenova/mobile-sam`, está **gated en HF (HTTP 401)** desde 2026-08; `sam-vit-base` público es el reemplazo funcional (misma API de pipeline).
- **Runtime:** Transformers.js (`@huggingface/transformers`) → WASM por defecto; WebGPU si está disponible (más rápido).
- **Inferencia:** se ejecuta en un **Web Worker**; entrada = imagen downscaled (máx 1024 px) + punto de clic (foreground); salida = máscara + score.
- **Multimask:** pedir las 3 máscaras candidatas y mostrar la de mayor score; si el usuario reclica, refinar (segundo punto foreground/background).
- **Carga:** lazy — solo cuando el usuario elige modo IA o hace su primer clic; UI muestra progreso de descarga (RF-11). ⚠️ **Primera carga total = modelo q8 (~101 MB: encoder 96.4 + decoder 4.7) + runtime WASM de onnxruntime (~10–30 MB) ≈ 105–120 MB**; ambos quedan cacheados por el navegador. El copy del toast comunica el total, no solo el peso del modelo.
- **Soporte:** si WASM falla o es muy lento en el dispositivo → degradar automáticamente a varita (RF-13).

### 7.2 Ruta B — Magic Wand / Flood Fill (fallback, sin IA)

- **Algoritmo:** flood fill **8-conectado** (BFS con stack iterativo) sobre `ImageData` (evita "fugas" diagonales en bordes de pared; conectividad como constante configurable 4/8), comparando cada píxel contra el color de muestra con **tolerancia euclidiana en RGB** (slider 0–100).
- **Muestra:** promedio de color en un radio de 3 px alrededor del clic (reduce ruido).
- **Refinamiento:** clic adicional suma regiones contiguas; modo "quitar" con Alt/clic derecho; pincel manual añadir/quitar (RF-07).
- **Optimización:** visitar solo píxeles dentro del bounding box de la imagen; Uint8Array de visitados; máscara guardada como `Uint8Array` (1 byte/píxel).

### 7.3 Detalles técnicos compartidos

- **Resolución de trabajo:** la imagen se procesa a máx 2048 px de lado; la máscara se escala de vuelta a la resolución original para exportar.
- **Formato de máscara:** `Uint8Array (0|1)` del tamaño de la imagen de trabajo + `{width, height}`.
- **Zoom/pan:** el canvas visible usa transform CSS/context para mostrar la imagen de trabajo; las coordenadas de clic se mapean a la imagen base.
- **Memoria (móvil):** durante la edición solo se mantiene en RAM la imagen de trabajo (≤ 2048 px) + máscara; el `ImageBitmap` del archivo nativo se retiene únicamente para la exportación final y se descarta después de exportar (al exportar una foto 12 MP ya hay ~150 MB en 3 buffers RGBA).
- **Worker:** `new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })` — mensajes postMessage con `ImageBitmap` transferible.

---
## 8. Aplicación del color y blending (fotorrealismo)

### 8.1 Idea central

No queremos "rellenar" la pared con un color plano: eso aplana la foto. Queremos **repintar** la pared: el color nuevo debe heredar la luminosidad, sombras, brillos y textura que ya estaban en la foto. Para eso combinamos dos técnicas de Canvas:

1. **Capa de color sobre máscara** con `globalCompositeOperation` y alpha.
2. **Mezcla píxel a píxel** con modos de fusión (multiply, hue, soft-light, color).

### 8.2 Matemática de los modos de mezcla

Canvas expone `globalCompositeOperation` con operadores de mezcla de capas (los mismos de Photoshop). Para cada píxel: `C = f(B, S)` donde `B` = píxel base (foto original) y `S` = píxel de la capa superior (color nuevo). Valores 0–255 normalizados a [0,1].

| Modo | Fórmula | Efecto para pintura |
|---|---|---|
| **multiply** | `C = B × S` | Oscurece. Conserva sombras: un color multiplicado por un píxel oscuro queda oscuro, por uno iluminado queda claro. Ideal para tonos profundos. |
| **screen** | `C = 1 − (1−B)(1−S)` | Aclara (inverso de multiply). Útil para colores pastel/claros. |
| **overlay / soft-light** | combinación de multiply y screen según luminosidad de B | Aumenta contraste y saturación manteniendo la textura. Buen "look" general. |
| **color-burn** | `C = 1 − (1−B)/S` | Oscurece intensamente, quema sombras. Útil para dar profundidad, riesgo de saturar. |
| **hue / color** | toma el tono/saturación de S y la **luminosidad de B** | **El más fotorrealista para repintar**: la sombra y el brillo de la foto original se conservan intactos; solo cambia el matiz. |

**Recomendación MVP:** ofrecer al usuario un selector de modo de mezcla con presets:
- `hue` (por defecto) → repintado realista: el color se "casa" con la iluminación existente.
- `multiply` → tonos oscuros saturados.
- `soft-light` → lavado sutil de color.
- `color` → recoloreado completo manteniendo luminosidad.
- Slider de **opacidad** (0–100 %) para ajustar intensidad (tipo "2 manos de pintura").

### 8.3 Algoritmo de composición (píxel a píxel)

```
Para cada píxel (x,y) dentro de la máscara con alpha a (0..1):
  1. B = píxel de la foto original
  2. S = color seleccionado
  3. C = mezclar(B, S, modo)          // una de las fórmulas de la tabla
  4. resultado = C·a + B·(1 − a)      // mezcla con alpha de la máscara
```

- La **máscara featherizada** (paso 3 del pipeline) provee `a`: bordes difuminados → transición suave entre pared pintada y entorno.
- Se implementa con **capas nativas + `globalCompositeOperation` para todos los modos**: Canvas expone `hue` y `color` como operadores nativos (la misma lista de Photoshop/CSS), así que no hay bucle JS por píxel. Secuencia: (1) canvas capa con el color relleno → (2) `destination-in` con la máscara featherizada como alpha → (3) `gCO = <modo>` y dibujar esa capa sobre la base. El bucle `getImageData/putImageData` queda solo como fallback de emergencia (navegadores actuales no lo necesitan).
- **Feathering:** la máscara binaria se suaviza con un blur (gaussiano aproximado con 2–3 pasadas de box blur) antes de usarla como alpha. El **radio es proporcional a la resolución** (~0.5–1 % del lado mayor de la imagen de trabajo, mínimo 3 px): el desvanecido se ve igual en fotos pequeñas y grandes.

### 8.4 Por qué esto conserva las sombras (resumen para el cliente)

> Multiplicar un color por la foto conserva las sombras porque la multiplicación escala el brillo existente: donde la pared tenía sombra (píxel oscuro), el resultado sigue siendo oscuro, solo que teñido del color nuevo. El modo `hue` va más lejos: de cada píxel conserva exactamente su nivel de luz (luminosidad) y solo sustituye el tono, como si la pared hubiese sido pintada de ese color bajo la misma luz.

## 9. Interfaz de usuario

### 9.1 Layout (responsive)

- **Estado 1 — Sin imagen:** hero con DropZone grande (icono + "Arrastra tu foto o haz clic"), nota de privacidad ("Tu foto no sale de tu dispositivo").
- **Estado 2 — Con imagen:** grid desktop `[CanvasStage | Panel lateral]`; en móvil, panel debajo del canvas.
- **Panel lateral:** ColorPanel (paleta de 12 tonos, color-picker nativo, input HEX validado) → Toolbar (herramientas con **iconos Lucide** — `Crosshair` IA / `Wand2` varita / `Brush` pincel / `Eraser` borrador —, tolerancia, modo de mezcla, opacidad, undo) → botón **Descargar PNG**.
- **Toasts (sonner):** errores de imagen inválida, modelo descargando/falló, exportación lista.

### 9.2 Interacciones clave

| Acción | Comportamiento |
|---|---|
| Clic en canvas (modo IA) | Segmenta con SAM; muestra máscara con overlay de color |
| Clic en canvas (modo varita) | Flood fill con tolerancia actual |
| Clic + arrastrar (modo pincel) | Añade/quita máscara manualmente |
| Rueda/pinch | Zoom (máx 400 %), pan con arrastre con espacio o dos dedos |
| Cambiar color | Re-blend inmediato (tiempo real, RF-08) |
| Mantener pulsado (toggle antes/después, RF-14) | Muestra la foto original sin repintado; al soltar vuelve el resultado |
| Descargar | Exporta a resolución original en PNG |

### 9.3 Estados de carga

- Skeleton en canvas mientras se decodifica la imagen.
- Barra de progreso al descargar el modelo (~40 MB, primera vez), con fallback automático a varita si falla.
- `aria-live` para anunciar resultados a lectores de pantalla.

---
## 10. Exportación y descarga

- **Pipeline:** canvas offscreen a resolución original → composición completa (base + máscara + color) → `canvas.toBlob('image/png')` → `URL.createObjectURL` → `<a download="paintwall-<timestamp>.png">`.
- **Resolución:** la imagen se procesa a máx 2048 px para UX, pero la exportación recompone a la resolución nativa del archivo subido (la máscara se upscales con `drawImage` del canvas de máscara).
- **Límite de seguridad (móvil):** si el lado mayor del archivo original supera **4096 px** — o el export lanza error de memoria — se exporta a 4096 px y se avisa con toast ("se exportó a menor resolución"). Evita OOM en iOS/Android.
- **Opcional post-MVP:** botón copiar al portapapeles (`navigator.clipboard.write`) y exportar JPG de menor peso.

## 11. Despliegue ($0)

Tres opciones, todas gratis y estáticas (`npm run build` → carpeta `dist/`):

| Plataforma | Pasos |
|---|---|
| **GitHub Pages** (recomendado) | Repo público + workflow Actions: `npm ci`, `npm run build`, `actions/deploy-pages`. ⚠️ `base: '/<repo>/'` en `vite.config.ts` (rutas del bundle) — las URLs del modelo HF son absolutas, no se ven afectadas. |
| **Vercel** | Importar repo → framework "Vite" → build `npm run build`, output `dist`. |
| **Netlify** | Importar repo → build `npm run build`, publish dir `dist`. |

**Ejecución local:**
```bash
npm install
npm run dev      # → http://localhost:5173
```

## 12. Estructura del proyecto

```
paintwall/
├── index.html
├── vite.config.ts            # react + tailwindcss + alias @ + base para Pages
├── tsconfig*.json
├── package.json
├── public/                   # favicon, og-image
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── index.css             # @import tailwindcss (v4) + tokens tema claro
│   ├── types/
│   │   └── index.ts          # Mask, PaintJob, BlendMode, Tool, etc.
│   ├── stores/
│   │   └── usePaintStore.ts  # Zustand: imagen, máscara, color, modo, opacidad
│   ├── lib/
│   │   ├── image.ts          # loadImage, EXIF, downscale, createImageBitmap
│   │   ├── export.ts         # composición + toBlob + descarga
│   │   ├── blending/
│   │   │   ├── blendModes.ts # fórmulas multiply/screen/soft-light/color-burn/hue
│   │   │   └── feather.ts    # box blur × N sobre máscara
│   │   └── segmentation/
│   │       ├── segmenter.ts  # fachada: decide IA vs varita
│   │       ├── worker.ts     # Web Worker SAM (Transformers.js)
│   │       └── magicWand.ts  # flood fill tolerante
│   └── components/
│       ├── DropZone.tsx
│       ├── ColorPanel.tsx    # paleta + picker + HEX + mezcla + opacidad
│       ├── CanvasStage.tsx   # canvas, zoom/pan, overlay de máscara
│       ├── Toolbar.tsx
│       └── ui/               # shadcn (button, slider, select, tooltip...)
```

## 13. ADRs (resumen — detalle en `.wiki/decisions/`)

| ADR | Decisión | Por qué |
|---|---|---|
| ADR-001 | Segmentación con **SAM ViT-Base q8 local** (Transformers.js) | ~100 MB, cero servidor, cero costo por foto, privacidad total |
| ADR-002 | **Magic Wand (flood fill)** como fallback | Garantiza UX en cualquier dispositivo sin depender de la descarga IA |
| ADR-003 | Blending con **modos de mezcla + feathering** (hue/multiply/soft-light) | Preserva sombras/luminosidad → resultado fotorrealista |

## 14. Criterios de aceptación (Definición de Done del MVP)

- [ ] Subir JPG/PNG por drag&drop y por selector funciona; imágenes giradas por EXIF se muestran rectas.
- [ ] Paleta, color-picker y HEX producen el mismo resultado en el canvas.
- [ ] Clic en una pared con modo IA genera máscara útil en < 3 s (desktop) y muestra overlay.
- [ ] Si el modelo no carga (sin red/slow), la varita funciona y la app avisa.
- [ ] La varita respeta la tolerancia del slider y permite añadir/quitar regiones y deshacer.
- [ ] Cambiar color/opacidad/modo de mezcla se refleja en tiempo real.
- [ ] Los bordes de la zona pintada se ven suaves (feathering), sin "corte de tijera".
- [ ] La descarga produce un PNG a la resolución de la imagen original con la pared repintada (o a 4096 px con aviso si el archivo supera ese límite).
- [ ] `npm run build` pasa sin errores; la app corre desde `dist/` en cualquier hosting estático.
- [ ] Tema claro por defecto; la app es usable en móvil (viewport ≤ 390 px).
- [ ] El toggle antes/después (RF-14) muestra la foto original mientras está pulsado.

## 15. Fases de implementación (plan de trabajo)

| Fase | Entregable | Depende de |
|---|---|---|
| F0 | Scaffold Vite+React+TS+Tailwind v4, alias @, build verde | — |
| F1 | DropZone + carga + canvas de visualización (zoom/pan) | F0 |
| F2 | Varita mágica + slider tolerancia + máscara + overlay | F1 |
| F3 | Blending (modos + opacidad + feather) + paleta/HEX + export PNG + toggle antes/después (RF-14) | F1–F2 |
| F4 | SAM en Worker + progreso descarga + fallback automático | F2–F3 |
| F5 | Pincel añadir/quitar, undo, pulido responsive/UX | F3–F4 |
| F6 | Deploy GitHub Pages + verificación | F5 |

## 16. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigación |
|---|---|---|
| Modelo ~40 MB en móvil (descarga lenta) | UX degradada | Lazy-load + progreso + fallback varita + cache |
| WASM lento en dispositivos viejos | Segmentación tardada | Downscale a 1024 px, Worker, degradación a varita |
| Límites de canvas iOS (máx ~4096 px, memoria) | Export fallido | Reencuadre/downscale de export si excede; try/catch + aviso |
| Bordes duros de máscara SAM | Look artificial | Feathering obligatorio (3 pasadas) |
| Safari sin `OffscreenCanvas` | Worker sin canvas | Fallback: enviar ImageData clonado al worker; o usar `createImageBitmap` en main thread |
| `base` de Vite incorrecta en Pages | Assets 404 | Verificar con `vite preview` y URLs absolutas del modelo |
| Safari < 16.4 ignora `imageOrientation` en `createImageBitmap` | Fotos giradas quedan torcidas (RF-02 falla silenciosa) | Feature-detect + fallback: leer EXIF del archivo (`exifr`, ~5 KB) y rotar manualmente por canvas |
| Memoria al exportar a resolución nativa en móvil (3 buffers RGBA) | Crash/OOM del navegador | Límite 4096 px con aviso (§10); no retener duplicados de la imagen base (§7.3) |
| Modelo fp32 descargado por error (sin `dtype: 'q8'`) | ~150 MB en vez de ~40 MB | Pin `dtype: 'q8'` + `revision` en la pipeline (§7.1) |

---
*Fin del SPEC (revisado 2026-08-11; correcciones: hue/color nativos, dtype q8 + pin, RFC 55–70 MB, límite export 4096 px, EXIF Safari, 8-conectado, feather proporcional, undo 10 pasos, RF-14 antes/después, iconos Lucide, **modelo SAM ViT-Base q8** por repo mobile-sam gated en HF). Plan de implementación: `.hermes/plans/2026-08-11_201705-paintwall-f0-f6.md`.*
