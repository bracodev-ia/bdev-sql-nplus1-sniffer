# bdev-sql-nplus1-sniffer

An AI agent skill that scans application logic to locate N+1 query bottlenecks inside loops.

## Features
- Detects lazy ORM property access inside iteration loops.
- Suggests eager loading and batch query refactors.
- Works across PHP, Node.js, Python, and Ruby codebases.

## Repository Structure
- `SKILL.md`: Core skill instructions.
- `README.md`: English documentation.
- `README.es.md`: Bilingual documentation (Spanish / English).

## Installation
```bash
mkdir -p .opencode/skills/bdev-sql-nplus1-sniffer
cp SKILL.md .opencode/skills/bdev-sql-nplus1-sniffer/SKILL.md
```

## Usage

Trigger when reviewing slow endpoints or auditing ORM usage in controllers and views.

## License

MIT License