# LetraYa (letraya-extension)

## Objetivo
Extensión de navegador para YouTube que muestra letras de canciones:
- Letra en idioma original.
- Opción de traducción al español.
- Para canciones en inglés, modo "pseudo-inglés" (letra escrita como suena para hispanohablantes).

## Idioma (obligatorio)
- Responde siempre en español.
- Commits, mensajes de commit, issues, PRs, comentarios y documentación en español.
- Mantén en inglés solo las palabras técnicas que no tengan traducción natural (API, endpoint, scraper, commit, PR, CI, cache, token, branch).

## Reglas de producto y técnica
- Antes de construir, decidir la fuente de letras (API o scraping) con una spec/decisión de arquitectura documentada en un issue.
- Preferir fuentes con permiso/licencia clara; dejar el riesgo legal/térmico documentado si se considera scraping.
- No inventar letras ni traducciones: mostrar el origen y marcar cuando algo es generado.
- La extensión no debe romper YouTube ni depender de selectores frágiles sin plan de fallback.

## Flujo de trabajo
- Trabajo por issues con labels: `spec`, `ready`, `in-progress`, `blocked`, `in-review`, `approved`, `verified`.
- Spec Writer define alcance; Architect define decisión técnica; Implementer construye; Reviewer/Observability verifican.
- Cada cambio trae evidencia: cómo se probó y qué se vio.

## Repo
- GitHub: `jjesusdev/letraya-extension` (privado)
- Rama por defecto: `main`
