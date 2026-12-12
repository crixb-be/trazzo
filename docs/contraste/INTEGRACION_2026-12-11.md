# Integración del contraste RNE · 11 de diciembre de 2026

Se incorporaron el informe, el inventario, los índices documentales y el script de indexación de 091abe5. El catálogo local subió a la versión 12 con 12 fichas corregidas, cinco guías contrastadas y 11 fichas de consulta. La sincronización conserva la ficha contrastada local frente a una fila remota del mismo slug. El seed de Supabase registra la trazabilidad en la nota legal.

Se integraron las correcciones de rampas, escaleras, evacuación, pozos de luz y estacionamientos accesibles, junto con sus diagramas. Evacuación conserva el acceso Pro de la rama actual. Calculadoras incluye el cortante basal de E.030-2026. La Biblioteca de Normativa incorpora nuevas normas, el índice de 218 artículos de A.130 y las definiciones de G.040.

## Cambios fuera del porte

- La calculadora de agua/IS.010, las fichas `dotacion-agua-*` y la desactivación del almacenamiento. Instalaciones mantiene cisterna y tanque elevado habilitados.
- Las calculadoras de aforo, sanitarios e iluminación (`occupancy.ts`, `fixtures.ts`, `daylight.ts` y las herramientas aforo, sanitarios y luz de `RneExtraCalculators`).
- Las correcciones a `altura-libre-minima`, `vano-puerta-altura` y `puerta-ancho-minimo`, y la eliminación de las guías E.020/E.060.
- La biblioteca de teoría internacional de Neufert y Ching, la reclasificación de Medidas y los cambios de recuperación RAG.
- Los cambios de Header, Sidebar, BackupCard, SaveToProject, onboarding, e2e y PLAN_MAESTRO.

Los PDFs del corpus se guardan localmente y están excluidos de Git. La prueba de SHA-256 usa los archivos que estén presentes en las rutas del manifiesto.
