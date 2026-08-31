# MCP inControl 1.20.1

Servidor MCP para asistir a agentes en el uso del mod inControl para Minecraft Forge 1.20.1, especialmente al crear, revisar y depurar reglas JSON.

- `app-ingestion`: ingesta incremental (fetch/parse/normalizacion/hash/upsert/indexado/metricas)
- `app-mcp-server`: exposicion de herramientas MCP por `stdio`

## Arquitectura

### Estructura de carpetas

```text
.
|- apps/
|  |- app-ingestion/src/
|  |  |- fetchers.ts
|  |  |- parser.ts
|  |  |- normalizer.ts
|  |  |- source-loader.ts
|  |  |- ingest-service.ts
|  |  |- index.ts
|  |- app-mcp-server/src/
|  |  |- response.ts
|  |  |- tools.ts
|  |  |- index.ts
|- libs/
|  |- database/src/
|  |  |- db.ts
|  |  |- migrations.ts
|  |- catalog/src/
|  |  |- repositories.ts
|  |  |- knowledge-service.ts
|  |  |- slug.ts
|  |- search/src/
|  |  |- search-service.ts
|  |- types/src/
|  |  |- schemas.ts
|  |- versioning/src/
|  |  |- hash.ts
|- config/
|  |- sources.json
|  |- sample-knowledge.json
|  |- mcp-client.stdio.example.json
|- tests/
|  |- parser-normalizer.test.ts
|  |- repositories.test.ts
|  |- search.test.ts
|  |- mcp-tools.test.ts
|- package.json
|- tsconfig.json
|- vitest.config.ts
```

### Modulos compartidos

- `libs/database`: apertura SQLite y migraciones versionadas.
- `libs/catalog`: repositorios por entidad + `KnowledgeService` de dominio.
- `libs/search`: indexado y consultas FTS5.
- `libs/types`: contratos `zod` para ingesta y herramientas MCP.
- `libs/versioning`: hash estable SHA-256 por item/fuente.

### Separacion de capas

- Dominio y acceso a datos: `libs/*`
- Adaptador MCP (protocolo/stdio): `apps/app-mcp-server`
- Pipeline de ingesta: `apps/app-ingestion`

## Flujo de ingestion

1. Carga fuentes configurables desde `KNOWLEDGE_SOURCES_FILE`.
2. Extrae contenido bruto (`file`, `url`, `api`).
3. Parsea y normaliza a esquema canonico.
4. Calcula hash por documento para detectar cambios.
5. Upsert incremental en SQLite (`new`, `updated`, `unchanged`).
6. Reindexa campos clave en FTS (`documents_fts`).
7. Registra metricas por fuente (`newItems`, `updatedItems`, `unchangedItems`, `failedItems`).

## Guia: como generar la ingesta correctamente

### 1. Definir fuentes en `config/sources.json`

Cada fuente requiere `name`, `type` (`file`, `url` o `api`) y `location`. El campo `headers` es opcional para APIs autenticadas.

```json
[
  {
    "name": "mi-fuente-local",
    "type": "file",
    "location": "./config/mi-conocimiento.json"
  },
  {
    "name": "mi-api-externa",
    "type": "url",
    "location": "https://api.ejemplo.com/docs",
    "headers": { "Authorization": "Bearer TOKEN" }
  }
]
```

### 2. Preparar el payload de conocimiento

Cada archivo o respuesta de API debe ser un **objeto JSON** con la siguiente estructura canonica. Todos los campos son opcionales excepto `title` y `content` en cada documento.

```json
{
  "documents": [
    {
      "id": "identificador-unico-estable",
      "slug": "slug-legible",
      "title": "Titulo del documento",
      "content": "Cuerpo completo del contenido en texto plano.",
      "topics": ["tema-1", "tema-2"],
      "entities": [
        { "type": "concepto", "name": "NombreEntidad", "description": "Descripcion opcional" }
      ],
      "examples": [
        { "title": "Ejemplo basico", "content": "Descripcion del ejemplo.", "tags": ["etiqueta"] }
      ],
      "metadata": { "version": "1.0", "autor": "equipo" }
    }
  ],
  "actions": [
    {
      "goalPattern": "iniciar|arrancar|setup",
      "actionName": "bootstrap_project",
      "description": "Pasos para inicializar el proyecto desde cero.",
      "template": {
        "steps": ["instalar_deps", "configurar_fuentes", "ingestar", "arrancar_mcp"],
        "required": ["fuente", "db"]
      }
    }
  ]
}
```

> **Nota:** si el payload es un array de objetos en lugar de un objeto raiz, se interpreta como `documents[]` directamente.

### 3. Principios que garantizan ingesta correcta

| Principio | Descripcion |
|---|---|
| **ID estable** | Usa siempre el mismo `id` o `slug` para el mismo item entre ejecuciones. Si cambia, se crea un nuevo registro. |
| **Hash deterministico** | El sistema calcula `SHA-256(sourceName + canonical_item)`. Solo persiste si el hash es distinto al almacenado. |
| **Upsert sin duplicados** | La clave de unicidad es `(source_id, external_id)`. Nunca se duplica un documento por reingesta. |
| **Fallo aislado** | Si un documento falla validacion o parseo, se cuenta como `failedItems` pero el resto del lote continua. |
| **Indexado incremental** | FTS solo se actualiza para items `new` o `updated`, no para `unchanged`. |
| **Relaciones por coocurrencia** | Topics que aparecen juntos en un documento quedan relacionados automaticamente en `topic_relations`. |

### 4. Ejecutar la ingesta

```bash
# Primera vez (aplica migraciones y crea DB automaticamente)
npm run ingest

# Re-ingesta incremental (detecta nuevos o modificados)
npm run ingest

# Apuntar a fuentes o DB alternativas sin modificar codigo
DB_PATH=./data/staging.db KNOWLEDGE_SOURCES_FILE=./config/other-sources.json npm run ingest
```

La salida esperada es una linea por fuente:

```
[ingest] source=mi-fuente-local new=5 updated=1 unchanged=12 failed=0
```

### 5. Antipatrones que rompen la ingesta

- **Cambiar el `id` o `slug` entre ejecuciones**: genera duplicados logicos (el item antiguo permanece, se crea uno nuevo).
- **Enviar arrays anidados sin campo `title`/`content`**: falla validacion y se cuenta como `failedItems`.
- **Modificar `sources.json` con otro `name` para la misma fuente**: el sistema la trata como fuente nueva y vuelve a marcar todo como `new`.
- **Usar `type: "url"` sin CORS o acceso real**: la ingesta fallara completa para esa fuente con `failedItems += 1`.

## Herramientas MCP

- `search_docs(query, filtros?)`: busca la referencia y recetas de inControl.
- `get_page(id|slug)`: recupera una pagina indexada de la documentacion.
- `get_example(filtro?)`: recupera una receta JSON lista para adaptar.
- `suggest_actions_for_goal(goal)`: propone el flujo de implementacion para un objetivo.
- `generate_incontrol_rule(ruleFile, goal, params?)`: genera una regla base para `spawn.json`, `spawner.json`, `loot.json`, `experience.json`, `phases.json` o `events.json`.
- `validate_incontrol_rule(ruleFile, rule)`: valida campos obligatorios y errores frecuentes de `spawn.json` y `spawner.json`.

Las herramientas genericas restantes se mantienen por compatibilidad, pero un agente debe priorizar las herramientas de reglas de inControl.

### Flujo recomendado para un agente

1. Consultar `search_docs` para identificar archivo, condiciones y acciones compatibles.
2. Usar `generate_incontrol_rule` como base y completar las condiciones del objetivo.
3. Ejecutar `validate_incontrol_rule` antes de escribir el JSON en `config/incontrol/<archivo>`.
4. En el juego, ejecutar `/incontrol reload`; si la regla no coincide, usar `/incontrol debug` y `/incontrol showstats`.

Todas responden en formato normalizado:

```json
{
  "status": "ok|error",
  "data": {},
  "errors": [],
  "hints": []
}
```

## Variables de entorno

- `DB_PATH` (default: `./data/knowledge.db`)
- `KNOWLEDGE_SOURCES_FILE` (default: `./config/sources.json`)

## Arranque local

```bash
npm install
npm run build
npm run ingest
npm run mcp
```

## Scripts

- `npm run build`: compila TypeScript.
- `npm run ingest`: ejecuta pipeline de ingesta.
- `npm run mcp`: levanta servidor MCP por stdio.
- `npm test`: ejecuta pruebas.

## Pruebas incluidas

- Parser/normalizador
- Repositorios
- Busqueda FTS
- 3 herramientas MCP (`search_docs`, `validate_config`, `get_page`)

## Configuracion de cliente MCP (stdio)

Antes de conectar un agente, instala dependencias, compila el servidor e ingesta el conocimiento. El proceso MCP escribe exclusivamente por `stdio`, por lo que el cliente debe iniciarlo y gestionarlo.

```bash
npm install
npm run build
npm run ingest
```

Copia el contenido de [config/mcp-client.stdio.example.json](config/mcp-client.stdio.example.json) en la configuracion MCP de tu agente. El ejemplo usa el ejecutable compilado y la ruta absoluta de este repositorio:

```json
{
  "mcpServers": {
    "knowledgebase": {
      "command": "node",
      "args": ["dist/apps/app-mcp-server/src/index.js"],
      "cwd": "d:/NestJS/mcp-incontroller-2",
      "env": {
        "DB_PATH": "./data/knowledge.db",
        "KNOWLEDGE_SOURCES_FILE": "./config/sources.json"
      }
    }
  }
}
```

Tras guardar la configuracion, reinicia o recarga el cliente MCP. Para implementar reglas, el agente debe usar `search_docs`, `generate_incontrol_rule` y `validate_incontrol_rule`.

## Alcance

El conocimiento y las herramientas se orientan a inControl 1.20.1 y Forge. Las reglas generadas son una base y deben ajustarse a los IDs, dimensiones y mods reales del modpack.
