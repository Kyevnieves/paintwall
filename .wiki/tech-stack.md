# Tech Stack — PaintWall

> ⚠️ Versiones a confirmar en el momento de `npm install` (spec 2026-08-10).

## Dependencias base
| Paquete | Rol | Notas |
|---|---|---|
| react / react-dom | UI | v19 |
| vite + @vitejs/plugin-react | bundler/dev server | — |
| typescript | tipos | TS 6.x: añadir `"ignoreDeprecations": "6.0"` si `baseUrl` |
| tailwindcss + @tailwindcss/vite | estilos | **v4**: sin `tailwind.config.js`; `@import "tailwindcss"` en CSS |
| tailwindcss-animate | animaciones shadcn | `@plugin` en CSS |
| @huggingface/transformers | **IA local (segmentación)** | SAM ViT-Base ONNX q8 → WASM/WebGPU |
| lucide-react | iconos | NO usar emojis como iconos (regla UX) |
| sonner | toasts | visibles, con tema claro |

## Otras utilidades (opcionales)
`clsx`, `tailwind-merge`, `class-variance-authority` (shadcn), `@radix-ui/*` (primitivas), `zustand` (estado global simple).

## Modelo IA (no es dependencia npm)
- `Xenova/sam-vit-base` (HF Hub, revision `e9ff25bcbb`) — imagen-encoder ViT-Base + mask-decoder, ONNX **quantizado (`dtype: 'q8'` pinneado)** ≈ 101 MB (encoder 96.4 + decoder 4.7). ⚠️ Sin `q8`, el fp32 son ~375 MB. **Primera carga total ≈ 105–120 MB** (modelo + runtime WASM onnxruntime), ambos cacheados por el navegador. ⚠️ El modelo original `Xenova/mobile-sam` está **gated en HF (401)** desde 2026-08 → reemplazado por `sam-vit-base`.
- Se descarga una vez al primer uso, se cachea (Cache API). Lazy-load: solo si el usuario elige modo IA.

## Configs clave
- `vite.config.ts`: plugin `react()` + `tailwindcss()`, alias `@` → `src`
- `index.css`: `@import url(fonts)` ANTES de `@import "tailwindcss"`; `@custom-variant dark (&:is(.dark *))`
- Tema claro por defecto (`--background: oklch(1 0 0)`)
- `tsconfig.app.json`: `paths: { "@/*": ["./src/*"] }`

## Scripts
```bash
npm run dev       # dev server
npm run build     # tsc -b && vite build → dist/
npm run preview   # servir build local
```
