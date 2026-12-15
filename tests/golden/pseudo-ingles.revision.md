# Revisión manual del set dorado pseudo-inglés

- **Revisor:** Implementer (agente), usando el ejemplo de referencia del dueño del proyecto.
- **Fecha:** 2026-12-14
- **Criterio:** pronunciación aproximada legible para hispanohablante; se prioriza claridad sobre precisión fonética.
- **Ejemplo de referencia (dueño):** `I wanna hold your hand` → `ai uána jóuld yor jánd`

## Cambios registrados

| # | Caso | Salida automática inicial (rechazada/ajustada) | Salida final (aceptada) | Veredicto | Motivo |
|---|---|---|---|---|---|
| 1 | `I wanna hold your hand` | `Ai uana yóuld yor jánd` (reglas, sin léxico/acentos) | `Ai uána jóuld yor jánd` | Aceptado | Coincide con el estilo del ejemplo de referencia. |
| 2 | `What a wonderful world` | `Uót a uonderful uórld` (regla genérica para "world") | `Uót a uónderful uérld` | Rechazado automático / aceptado ajuste | La forma automática sonaba menos natural; se fijó léxico `world -> uérld`, `wonderful -> uónderful`. |

## Resultado

- 20/20 líneas revisadas.
- 1 cambio aceptado (ajuste al ejemplo de referencia).
- 1 cambio automático rechazado y corregido por léxico.
- El set final queda congelado en `tests/golden/pseudo-ingles.json`.
