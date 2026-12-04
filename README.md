![splash](splash.webp)

<p align="center">

🌐 **English** | [Español](README.es.md)

![Version](https://img.shields.io/badge/Version-0.0.3-informational)
![Skills](https://img.shields.io/badge/OpenCode-Skills-blue)

</p>

An AI agent skill that scans application logic to locate N+1 query bottlenecks inside loops.

## Features
- Detects lazy ORM property access inside iteration loops.
- Suggests eager loading and batch query refactors.
- Works across PHP, Node.js, Python, and Ruby codebases.
- Includes evaluation suite for testing detection accuracy.

## Repository Structure
- `SKILL.md`: Core skill instructions (v0.0.2).
- `evals/evals.json`: Evaluation benchmarks.
- `src/`: TypeScript source code.
- `tests/`: Vitest test suite.
- `README.md`: English documentation.
- `README.es.md`: Spanish documentation.

## Installation
```bash
mkdir -p .opencode/skills/bdev-sql-nplus1-sniffer
cp SKILL.md .opencode/skills/bdev-sql-nplus1-sniffer/SKILL.md
```

## Usage

Trigger when reviewing slow endpoints or auditing ORM usage in controllers and views.

### CLI Usage
```bash
# Analyze a single file
bdev-sql-nplus1-sniffer path/to/file.php

# Analyze a directory
bdev-sql-nplus1-sniffer ./src

# JSON output
bdev-sql-nplus1-sniffer ./src --json
```

## Evaluation
```bash
npm test
```

## Guardrails & Verification
- **Out of scope**: Raw SQL queries, runtime query analysis, GraphQL DataLoader
- **Scope**: Only `.php`, `.ts`, `.js`, `.py`, `.rb` files, max 1MB per file
- **Verification**: Run `npm test && npm run build`

## Contributing

See CONTRIBUTING.md for guidelines.

## License

MIT License