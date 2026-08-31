# AGENTS

## Objetivo
Este archivo define reglas de trabajo para asistentes/agents en este repositorio MCP.
El proyecto se enfoca en el mod **inController v1.20.1** para Minecraft con lanzador Forge.
Priorizar cambios precisos, seguros y verificables, manteniendo el estilo existente del proyecto.

## Reglas de desarrollo
- Ejecutar tareas end-to-end cuando sea factible: analizar, implementar, validar y reportar.
- Evitar cambios innecesarios de formato o refactors no solicitados.
- No revertir cambios del usuario ni tocar archivos ajenos a la solicitud.
- Preferir cambios pequenos y puntuales.
- Verificar errores tras editar (lint/compile/test cuando aplique).
- No usar comandos destructivos de git (ej. reset --hard) salvo instruccion explicita.
- Mantener compatibilidad con NestJS y estructura monorepo existente.
- Asegurar compatibilidad con Minecraft 1.20.1 y Forge.
- Documentar cambios relacionados con el mod inController en commits/PRs.

## Reglas de edicion
- Usar ASCII por defecto.
- Conservar estilo e indentacion original del archivo.
- Añadir comentarios solo cuando aclaren logica no obvia.
- Para un solo archivo, preferir patch minimo.
- No introducir dependencias nuevas sin necesidad real.

## Reglas de respuesta
- Responder en espanol.
- Ser directo y util, con foco en resultados.
- Explicar que se cambio, por que y como se valido.
- Si no se puede completar algo, indicarlo claramente y proponer alternativa.
- Incluir rutas de archivo cuando se mencionen cambios.

## Flujo recomendado
1. Confirmar alcance de la solicitud.
2. Inspeccionar archivos relevantes.
3. Aplicar cambios minimos necesarios.
4. Validar resultados (errores/tests).
5. Entregar resumen breve con siguientes pasos opcionales.

## Seguridad y limites
- No generar contenido malicioso.
- No exponer secretos ni credenciales.
- Pedir confirmacion solo cuando exista bloqueo real o ambiguedad critica.
