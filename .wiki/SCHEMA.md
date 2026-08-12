# SCHEMA — Convenciones del Wiki (PaintWall)

## Propósito
Repositorio de conocimiento persistente del proyecto. Todo lo aprendido, decidido o configurado se documenta aquí.

## Tags sugeridos
- `#decision` — ADR (decisión de arquitectura)
- `#stack` — tecnología / versiones
- `#cv` — visión por computadora / segmentación
- `#blending` — mezcla de capas, Canvas
- `#ux` — interfaz, diseño
- `#deploy` — despliegue

## Reglas
1. `log.md`: entradas cronológicas (`YYYY-MM-DD`), una por sesión/avance
2. `decisions/`: un archivo por ADR, formato `ADR-NNN-nombre.md` (Contexto → Decisión → Consecuencias)
3. `tech-stack.md`: versiones EXACTAS instaladas + fragmentos de config
4. `design-preferences.md`: paleta, tipografía, estilos decididos
5. NUNCA credenciales reales en Markdown → `.env` o gestor de secretos
6. Al cerrar sesión, documentar en `log.md` lo hecho y lo pendiente
