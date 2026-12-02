# bdev-sql-nplus1-sniffer

Skill para agentes de IA que analiza la lógica de la aplicación para localizar cuellos de botella de consultas N+1.

## Características
- Detecta acceso perezoso (lazy loading) a relaciones ORM dentro de ciclos.
- Sugiere refactorizaciones con eager loading y consultas por lotes.
- Compatible con proyectos PHP, Node.js, Python y Ruby.

## Estructura del Repositorio
- `SKILL.md`: Instrucciones principales de la skill.
- `README.md`: Documentación en inglés.
- `README.es.md`: Documentación en español e inglés.

## Instalación
```bash
mkdir -p .opencode/skills/bdev-sql-nplus1-sniffer
cp SKILL.md .opencode/skills/bdev-sql-nplus1-sniffer/SKILL.md
```

## Uso

Actívala al revisar endpoints lentos o auditar el uso de ORM en controladores y vistas.

## Licencia

Licencia MIT

## English Overview

An AI agent skill that scans application logic to locate N+1 query bottlenecks inside loops and recommends eager loading fixes. Licensed under MIT.