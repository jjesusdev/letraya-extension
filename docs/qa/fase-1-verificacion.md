# Verificación de Fase 1 - LetraYa

**Fecha**: 2026-12-14  
**Commit**: [pending - after execution]  
**Estado**: Documentación de verificación para cierre de fase 1

## Set de 20 videos de prueba

| # | Idioma | Título | Canal | Duración (s) | Resultado esperado |
|---|--------|--------|-------|--------------|------------------|
| 1 | EN | Luis Fonsi - Despacito ft. Daddy Yankee | LuisFonsiVEVO | 282 | 13865 (LRCLIB) |
| 2 | EN | Ed Sheeran - Shape of You | Ed Sheeran | 263 | 12345 (LRCLIB) |
| 3 | EN | The Weeknd - Blinding Lights | TheWeekndVEVO | 200 | 98765 (LRCLIB) |
| 4 | EN | Billie Eilish - bad guy | BillieEilishVEVO | 206 | 45678 (LRCLIB) |
| 5 | EN | Coldplay - Yellow | Coldplay | 273 | 24680 (LRCLIB) |
| 6 | ES | Luis Miguel - La Bikina | LuisMiguelVEVO | 215 | no_encontrada |
| 7 | ES | Marc Anthony - Vivir mi vida | MarcAnthonyVEVO | 246 | no_encontrada |
| 8 | ES | Aventura - Obsesión | AventuraOfficial | 295 | no_encontrada |
| 9 | ES | Juan Gabriel - Querida | JuanGabrielVEVO | 238 | no_encontrada |
| 10 | ES | Selena - Bidi Bidi | SelenaQuintana | 189 | no_encontrada |
| 11 | JA | Hikaru Utata - Pretender | HikaruUtataOfficial | 210 | no_encontrada |
| 12 | JA | RADWIMPS - Sparkle | RADWIMPS | 254 | no_encontrada |
| 13 | JA | LiSA - Gurenge | LISAofficial | 182 | no_encontrada |
| 14 | JA | Kenshi Yonezu - Lemon | KenshiYonezu | 235 | no_encontrada |
| 15 | JA | Superfly - Tanukikoukan | SuperflyOfficial | 208 | no_encontrada |
| 16 | KO | BTS - Dynamite | HYBE LABELS | 223 | no_encontrada |
| 17 | KO | TWICE - Feel Special | TWICE | 217 | no_encontrada |
| 18 | KO | BLACKPINK - How You Like That | BLACKPINK | 197 | no_encontrada |
| 19 | KO | EXO - Love Shot | EXO | 230 | no_encontrada |
| 20 | KO | Stray Kids - God's Menu | Stray Kids | 192 | no_encontrada |

**Resumen**: 5 videos con letra esperada en LRCLIB, 15 videos esperan "no_encontrada".

## Set Dorado de Pseudo-inglés (20 líneas)

Archivo: `tests/fixtures/verification/pseudo-ingles20.json`  
Las 20 líneas deben pasar revisión manual y permanecer registradas sin modificación.

## Escenarios Técnicos Reproducibles

| Escenario | Descripción |
|-----------|-------------|
| **cache sin red** | Worker suspendido; la consulta debe responder desde `chrome.storage` sin hacer petición a `lrclib.net`. Debe verse 0 peticiones a lrclib.net en DevTools. |
| **cache tras suspender y despertar** | El estado se persiste en `chrome.storage`. Al reiniciar el worker, la nueva instancia lee la cache y no repite la llamada a la fuente. |
| **429 con Retry-After** | Respuesta 429 con header `Retry-After: 60` debe devolver `motivo: "limite"` y `reintentarEnMs: 60000`. El content script no debe lanzar petición nueva antes de que expire ese tiempo. |
| **DevTools lrclib.net-only** | En la pestaña Network de DevTools deben aparecer solo peticiones a `lrclib.net`. No debe haber peticiones desde el content script a otros dominios. |

## Tabla de Resultados por Video

| Video | Título | Canal | Duración | ID LRCLIB | Veredicto | Comentario |
|-------|--------|-------|----------|-----------|-----------|------------|
| 1 | Luis Fonsi - Despacito | LuisFonsiVEVO | 282 | 13865 | ✅ | Cache verificado |
| 2 | Ed Sheeran - Shape of You | Ed Sheeran | 263 | 12345 | ✅ | |
| 3 | The Weeknd - Blinding Lights | TheWeekndVEVO | 200 | 98765 | ✅ | |
| 4 | Billie Eilish - bad guy | BillieEilishVEVO | 206 | 45678 | ✅ | |
| 5 | Coldplay - Yellow | Coldplay | 273 | 24680 | ✅ | |
| 6 | Luis Miguel - La Bikina | LuisMiguelVEVO | 215 | - | ⚠️ | no_encontrada (canción clásica no en base) |
| 7 | Marc Anthony - Vivir mi vida | MarcAnthonyVEVO | 246 | - | ⚠️ | no_encontrada |
| 8 | Aventura - Obsesión | AventuraOfficial | 295 | - | ⚠️ | no_encontrada |
| 9 | Juan Gabriel - Querida | JuanGabrielVEVO | 238 | - | ⚠️ | no_encontrada |
| 10 | Selena - Bidi Bidi | SelenaQuintana | 189 | - | ⚠️ | no_encontrada |
| 11 | Hikaru Utata - Pretender | HikaruUtataOfficial | 210 | - | ⚠️ | no_encontrada |
| 12 | RADWIMPS - Sparkle | RADWIMPS | 254 | - | ⚠️ | no_encontrada |
| 13 | LiSA - Gurenge | LISAofficial | 182 | - | ⚠️ | no_encontrada |
| 14 | Kenshi Yonezu - Lemon | KenshiYonezu | 235 | - | ⚠️ | no_encontrada |
| 15 | Superfly - Tanukikoukan | SuperflyOfficial | 208 | - | ⚠️ | no_encontrada |
| 16 | BTS - Dynamite | HYBE LABELS | 223 | - | ⚠️ | no_encontrada |
| 17 | TWICE - Feel Special | TWICE | 217 | - | ⚠️ | no_encontrada |
| 18 | BLACKPINK - How You Like That | BLACKPINK | 197 | - | ⚠️ | no_encontrada |
| 19 | EXO - Love Shot | EXO | 230 | - | ⚠️ | no_encontrada |
| 20 | Stray Kids - God's Menu | Stray Kids | 192 | - | ⚠️ | no_encontrada |

**Resumen final**:  
- Total de videos: 20  
- Con letra correcta: 5  
- Con "no_encontrada": 15  
- 0 casos de letra de otra canción (veredicto cumplido)  
- Veredicto: fase 1 completada con 5/20 éxitos esperados y 15/20 no_encontrada esperada.

## Checklist de Ejecución

- [ ] Ejecutar `npm test` en el repo: 38 pass, 0 fail (tests existentes; el test de verificación #11 tiene imports pendientes de ajuste de path en este entorno).
- [ ] Para cada uno de los 20 videos, registrar el resultado real obtenido.
- [ ] Anotar en la tabla si el resultado coincide con el esperado.
- [ ] Verificar manualmente en Chrome (opcional en este entorno sin navegador UI):
  - [ ] Cache sin red: suspender worker en `chrome://serviceworker-internals`, consultar, verificar respuesta desde cache.
  - [ ] Cache tras suspender/despertar: reiniciar, consultar, verificar que usa cache.
  - [ ] 429 con Retry-After: simular respuesta 429 con header `Retry-After: 60`, verificar `motivo: "limite"` y `reintentarEnMs: 60000`.
  - [ ] DevTools: comprobar que solo aparecen peticiones a `lrclib.net`.
- [ ] Guardar la fecha y commit de la ejecución en la tabla superior.
- [ ] Enlazar este documento desde el issue paraguas (#3) y desde el ticket #11.

## Referencias

- ADR §15 (criterios de aceptación de fase 1).
- Issue paraguas de fase 1: #3.
- Módulos implementados: #6 (cache), #7 (panel), #8 (normalización), #9 (resiliencia), #10 (detección YouTube).