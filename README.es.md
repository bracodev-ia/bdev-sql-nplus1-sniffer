![splash](splash.webp)

<p align="center">

🌐 [English](README.md) | **Español**

![Versión](https://img.shields.io/badge/Versión-0.0.3-informational)
![Skills](https://img.shields.io/badge/OpenCode-Skills-blue)

</p>

Skill para agentes de IA que analiza la lógica de la aplicación para localizar cuellos de botella de consultas N+1 en bucles.

## Características
- Detecta acceso perezoso (lazy loading) a relaciones ORM dentro de ciclos.
- Sugiere refactorizaciones con eager loading y consultas por lotes.
- Compatible con proyectos PHP, Node.js, Python y Ruby.
- Incluye suite de evaluación para probar la precisión de detección.

## Estructura del Repositorio
- `SKILL.md`: Instrucciones principales de la skill (v0.0.2).
- `evals/evals.json`: Benchmarks de evaluación.
- `src/`: Código fuente TypeScript.
- `tests/`: Suite de tests Vitest.
- `README.md`: Documentación en inglés.
- `README.es.md`: Documentación en español.

## Instalación
```bash
mkdir -p .opencode/skills/bdev-sql-nplus1-sniffer
cp SKILL.md .opencode/skills/bdev-sql-nplus1-sniffer/SKILL.md
```

## Uso

Actívala al revisar endpoints lentos o auditar el uso de ORM en controladores y vistas.

### Uso CLI
```bash
# Analizar un archivo
bdev-sql-nplus1-sniffer path/to/file.php

# Analizar un directorio
bdev-sql-nplus1-sniffer ./src

# Salida JSON
bdev-sql-nplus1-sniffer ./src --json
```

## Evaluación
```bash
npm test
```

## Límites y Verificación
- **Fuera de alcance**: Consultas SQL raw, análisis en tiempo de ejecución, patrones GraphQL DataLoader
- **Alcance**: Solo archivos `.php`, `.ts`, `.js`, `.py`, `.rb`, máximo 1MB por archivo
- **Verificación**: Ejecutar `npm test && npm run build`

## Contribuir

Ver CONTRIBUTING.md para guías.

## Licencia

Licencia MIT