import type { 
    NPlus1Pattern, 
    SnifferFramework, 
    Language, 
    FrameworkParser,
    Severity 
} from '../models/sniffer.js';

export class LaravelParser implements FrameworkParser {
    framework: SnifferFramework = 'laravel';
    language: Language = 'php';

    canParse(content: string, filePath: string): boolean {
        if (!filePath.endsWith('.php')) return false;
        
        // Strong Symfony/Doctrine markers - exclude these
        const isDefinitelySymfony = 
            content.includes('EntityRepository') ||
            content.includes('getRepository(') ||
            content.includes('@ORM\\') ||
            content.includes('Doctrine\\ORM');
        
        if (isDefinitelySymfony) return false;
        
        // Laravel markers
        const hasLaravel = 
            content.includes('Eloquent') || 
            content.includes('eloquent') ||
            content.includes('Illuminate\\') ||
            content.includes('Model::');
        
        // Common Laravel patterns like User::all(), ->with(), etc.
        const hasCommonLaravel = 
            content.includes('::all()') ||
            content.includes('::find(') ||
            content.includes('::with(');
        
        return hasLaravel || hasCommonLaravel;
    }

    parse(content: string, filePath: string): NPlus1Pattern[] {
        const patterns: NPlus1Pattern[] = [];
        const iterations = this.detectIterationConstructs(content);
        
        const lines = content.split('\n');
        
        for (const iter of iterations) {
            // Check context around the loop for N+1 patterns
            const contextStart = Math.max(0, iter.line - 1);
            const contextEnd = Math.min(lines.length, iter.line + 15);
            const context = lines.slice(contextStart, contextEnd);
            
            for (let i = 0; i < context.length; i++) {
                const line = context[i];
                const actualLine = contextStart + i;
                
                // Pattern: $user->profile->email (chained relation access)
                const relationMatch = line.match(/\$(\w+)->(\w+)->(\w+)/);
                if (relationMatch) {
                    const relatedEntity = relationMatch[2]; // e.g., "profile"
                    // Check if eager loading exists for this relation (either with or load before this line)
                    const beforeThisLine = lines.slice(0, actualLine + 1).join('\n');
                    const hasEagerLoad = /with\s*\(\s*['"]/.test(beforeThisLine) || 
                                        /load\s*\(\s*['"]/.test(beforeThisLine);
                    
                    if (!hasEagerLoad) {
                        // Check if we're inside or after a loop
                        const isAfterOrInLoop = iterations.some(it => actualLine >= it.line - 1 && actualLine < it.line + 20);
                        if (isAfterOrInLoop) {
                            patterns.push({
                                id: `laravel-lazy-${actualLine}-${i}`,
                                type: 'lazy-relation',
                                language: 'php',
                                framework: 'laravel',
                                line: actualLine + 1,
                                codeSnippet: line.trim(),
                                suggestedFix: 'Use eager loading: Model::with("relation")->get() or Model::load("relation")',
                                severity: 'warning',
                                iterationConstruct: iter.construct,
                                relationAccess: `${relationMatch[1]}->${relationMatch[2]}`
                            });
                        }
                    }
                }
                
                // Pattern: $user->comments()->count() - method call on relation
                const methodCallMatch = line.match(/\$(\w+)->(\w+)\(\)->(\w+)/);
                if (methodCallMatch) {
                    patterns.push({
                        id: `laravel-method-${actualLine}-${i}`,
                        type: 'lazy-relation',
                        language: 'php',
                        framework: 'laravel',
                        line: actualLine + 1,
                        codeSnippet: line.trim(),
                        suggestedFix: 'Use eager loading or count with subquery: withCount("comments")',
                        severity: 'warning',
                        iterationConstruct: iter.construct,
                        relationAccess: `${methodCallMatch[1]}->${methodCallMatch[2]}()`
                    });
                }
                
                // Pattern: DB::table() or Model::find() inside loop
                if (this.isInLoopContext(iter, actualLine, lines)) {
                    if (/DB::table\s*\(/.test(line)) {
                        patterns.push({
                            id: `laravel-db-${actualLine}`,
                            type: 'n+1-query',
                            language: 'php',
                            framework: 'laravel',
                            line: actualLine + 1,
                            codeSnippet: line.trim(),
                            suggestedFix: 'Move query outside loop or use eager loading',
                            severity: 'error',
                            iterationConstruct: iter.construct
                        });
                    }
                }
            }
        }

        return patterns;
    }

    detectIterationConstructs(content: string): Array<{ construct: string; line: number }> {
        const results: Array<{ construct: string; line: number }> = [];
        const lines = content.split('\n');
        
        const patterns = [
            /\b(foreach|for|while)\s*\(/,
            /\.each\s*\(/,
            /@foreach/,
            /@forelse/,
            /@for/
        ];

        for (let i = 0; i < lines.length; i++) {
            for (const pattern of patterns) {
                if (pattern.test(lines[i])) {
                    results.push({ construct: lines[i].trim(), line: i + 1 });
                }
            }
        }

        return results;
    }

    private isInLoopContext(iter: { construct: string; line: number }, currentLine: number, lines: string[]): boolean {
        // Simple check: is the current line within reasonable distance after the loop starts
        return currentLine >= iter.line && currentLine < iter.line + 30;
    }
}

export class SymfonyParser implements FrameworkParser {
    framework: SnifferFramework = 'symfony';
    language: Language = 'php';

    canParse(content: string, filePath: string): boolean {
        if (!filePath.endsWith('.php')) return false;
        // Symfony/Doctrine specific markers (more specific than Laravel)
        return content.includes('EntityRepository') ||
            content.includes('getRepository') ||
            content.includes('@ORM\\') ||
            (content.includes('Doctrine') && content.includes('Entity'));
    }

    parse(content: string, filePath: string): NPlus1Pattern[] {
        const patterns: NPlus1Pattern[] = [];
        const iterations = this.detectIterationConstructs(content);
        const lines = content.split('\n');
        
        for (const iter of iterations) {
            const contextStart = Math.max(0, iter.line - 1);
            const contextEnd = Math.min(lines.length, iter.line + 15);
            const context = lines.slice(contextStart, contextEnd);
            
            for (let i = 0; i < context.length; i++) {
                const line = context[i];
                const actualLine = contextStart + i;
                
                // $product->getCategory()->getName()
                const chainMatch = line.match(/\$(\w+)->get(\w+)\(\)->get(\w+)\(\)/);
                if (chainMatch) {
                    patterns.push({
                        id: `symfony-lazy-${actualLine}-${i}`,
                        type: 'lazy-relation',
                        language: 'php',
                        framework: 'symfony',
                        line: contextStart + i + 1,
                        codeSnippet: line.trim(),
                        suggestedFix: 'Use JOIN in DQL: SELECT p, c FROM Product p JOIN p.category c',
                        severity: 'warning',
                        iterationConstruct: iter.construct,
                        relationAccess: `get${chainMatch[2]}()`
                    });
                }
                
                // $repo->find() inside loop
                const findMatch = line.match(/\$repository\s*->\s*find(?:One)?\s*\(/);
                if (findMatch && i < 10) {
                    patterns.push({
                        id: `symfony-find-${iter.line}-${i}`,
                        type: 'n+1-query',
                        language: 'php',
                        framework: 'symfony',
                        line: contextStart + i + 1,
                        codeSnippet: line.trim(),
                        suggestedFix: 'Use fetchJoin() or eager loading via DQL JOIN',
                        severity: 'warning',
                        iterationConstruct: iter.construct,
                        queryCount: iter.line
                    });
                }
            }
        }

        return patterns;
    }

    detectIterationConstructs(content: string): Array<{ construct: string; line: number }> {
        return new LaravelParser().detectIterationConstructs(content);
    }
}

export class PrismaParser implements FrameworkParser {
    framework: SnifferFramework = 'express-prisma';
    language: Language = 'typescript';

    canParse(content: string, filePath: string): boolean {
        return (filePath.endsWith('.ts') || filePath.endsWith('.js')) && (
            content.includes('prisma.') || 
            content.includes('PrismaClient') ||
            content.includes('@prisma/client')
        );
    }

    parse(content: string, filePath: string): NPlus1Pattern[] {
        const patterns: NPlus1Pattern[] = [];
        const iterations = this.detectIterationConstructs(content);
        const lines = content.split('\n');
        
        // Check if there's include before loops
        const hasInclude = /include\s*:\s*\{/.test(content);
        
        for (const iter of iterations) {
            const contextStart = Math.max(0, iter.line - 1);
            const contextEnd = Math.min(lines.length, iter.line + 15);
            const context = lines.slice(contextStart, contextEnd);
            
            for (let i = 0; i < context.length; i++) {
                const line = context[i];
                const actualLine = contextStart + i;
                
                // await prisma.X.findUnique({ where: { Y: ... } })
                const findInLoop = line.match(/await\s+prisma\.\w+\.(findUnique|findFirst|findMany)\s*\(\s*\{/);
                if (findInLoop && i < 10 && !hasInclude) {
                    patterns.push({
                        id: `prisma-query-${actualLine}-${i}`,
                        type: 'n+1-query',
                        language: 'typescript',
                        framework: 'express-prisma',
                        line: actualLine + 1,
                        codeSnippet: line.trim(),
                        suggestedFix: 'Use include to eager load: prisma.user.findMany({ include: { profile: true } })',
                        severity: 'error',
                        iterationConstruct: iter.construct,
                        queryCount: iter.line
                    });
                }
            }
        }

        // Also detect patterns where we fetch main entities then access relations
        patterns.push(...this.detectMissingInclude(content, filePath));

        return patterns;
    }

    detectMissingInclude(content: string, filePath: string): NPlus1Pattern[] {
        const patterns: NPlus1Pattern[] = [];
        const lines = content.split('\n');
        const hasInclude = /include\s*:\s*\{/.test(content);
        
        if (hasInclude) return patterns;
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // findMany without include followed by relation access
            const findMany = line.match(/prisma\.\w+\.findMany\s*\(\s*\{?\s*\}?\s*\)/);
            if (findMany) {
                // Check next 10 lines for relation access
                const nextLines = lines.slice(i, i + 10);
                const hasRelationAccess = nextLines.some(l => 
                    /\.\w+\.\w+/.test(l) && 
                    !l.includes('include') &&
                    !l.includes('select:')
                );
                
                if (hasRelationAccess) {
                    patterns.push({
                        id: `prisma-missing-include-${i}`,
                        type: 'missing-eager-load',
                        language: 'typescript',
                        framework: 'express-prisma',
                        line: i + 1,
                        codeSnippet: line.trim(),
                        suggestedFix: 'Add include: { relationName: true } to the findMany call',
                        severity: 'warning',
                        iterationConstruct: 'findMany'
                    });
                }
            }
        }
        
        return patterns;
    }

    detectIterationConstructs(content: string): Array<{ construct: string; line: number }> {
        const results: Array<{ construct: string; line: number }> = [];
        const lines = content.split('\n');
        
        const patterns = [
            /\bfor\s*\(/,
            /\bfor\s+\w+\s+of\s+/,
            /\.forEach\s*\(/,
            /\.map\s*\(/,
            /\bwhile\s*\(/
        ];

        for (let i = 0; i < lines.length; i++) {
            for (const pattern of patterns) {
                if (pattern.test(lines[i])) {
                    results.push({ construct: lines[i].trim(), line: i + 1 });
                }
            }
        }

        return results;
    }
}

export class TypeORMParser implements FrameworkParser {
    framework: SnifferFramework = 'express-typeorm';
    language: Language = 'typescript';

    canParse(content: string, filePath: string): boolean {
        const isNestJS = filePath.includes('.service.') || filePath.includes('.controller.');
        this.framework = isNestJS ? 'nestjs-typeorm' : 'express-typeorm';
        
        return (filePath.endsWith('.ts') || filePath.endsWith('.js')) && (
            content.includes('@Entity') ||
            content.includes('Repository') ||
            content.includes('getRepository') ||
            content.includes('findOne') ||
            content.includes('find(')
        );
    }

    parse(content: string, filePath: string): NPlus1Pattern[] {
        const patterns: NPlus1Pattern[] = [];
        const iterations = this.detectIterationConstructs(content);
        const lines = content.split('\n');
        
        for (const iter of iterations) {
            const contextStart = Math.max(0, iter.line - 1);
            const contextEnd = Math.min(lines.length, iter.line + 15);
            const context = lines.slice(contextStart, contextEnd);
            
            for (let i = 0; i < context.length; i++) {
                const line = context[i];
                const actualLine = contextStart + i;
                
                // repository.findOne() or repository.find() in loop
                const repoQuery = line.match(/(?:repository|repo)\s*\.find(?:One)?\s*\(/);
                if (repoQuery && i < 10) {
                    patterns.push({
                        id: `typeorm-query-${actualLine}-${i}`,
                        type: 'n+1-query',
                        language: 'typescript',
                        framework: this.framework,
                        line: actualLine + 1,
                        codeSnippet: line.trim(),
                        suggestedFix: 'Use relations: ["relationName"] or @EntityRelationLoader',
                        severity: 'error',
                        iterationConstruct: iter.construct,
                        queryCount: iter.line
                    });
                }
            }
        }

        // Check for missing relations option
        patterns.push(...this.detectMissingRelations(content, filePath));

        return patterns;
    }

    detectMissingRelations(content: string, filePath: string): NPlus1Pattern[] {
        const patterns: NPlus1Pattern[] = [];
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // find() without relations
            const find = line.match(/\.find\s*\(\s*\{?\s*\}?\s*\)/);
            if (find) {
                const hasRelations = lines.slice(i, i + 5).some(l => 
                    l.includes('relations') || l.includes('join')
                );
                
                if (!hasRelations) {
                    const nextLines = lines.slice(i, i + 15);
                    const hasDotAccess = nextLines.some(l => /\.\w+\.\w+/.test(l));
                    
                    if (hasDotAccess) {
                        patterns.push({
                            id: `typeorm-relations-${i}`,
                            type: 'missing-eager-load',
                            language: 'typescript',
                            framework: this.framework,
                            line: i + 1,
                            codeSnippet: line.trim(),
                            suggestedFix: 'Add relations: ["relationName"] to the find options',
                            severity: 'warning',
                            iterationConstruct: 'find'
                        });
                    }
                }
            }
        }
        
        return patterns;
    }

    detectIterationConstructs(content: string): Array<{ construct: string; line: number }> {
        return new PrismaParser().detectIterationConstructs(content);
    }
}

export class DjangoParser implements FrameworkParser {
    framework: SnifferFramework = 'django';
    language: Language = 'python';

    canParse(content: string, filePath: string): boolean {
        if (!filePath.endsWith('.py')) return false;
        
        // Django-specific markers, exclude generic SQLAlchemy
        const hasSqlAlchemy = content.includes('from sqlalchemy') || 
            content.includes('session.query') ||
            content.includes('relationship(') ||
            content.includes('from sqlalchemy.orm');
        
        const hasDjango = content.includes('from django') ||
            content.includes('models.Model') ||
            content.includes('class ') && content.includes('(models.Model)') ||
            content.includes('.objects.');
        
        // If it has SQLAlchemy specifically, skip Django
        if (hasSqlAlchemy && !hasDjango) return false;
        
        return hasDjango || (content.includes('.objects.all()') && !hasSqlAlchemy);
        
        // If it has SQLAlchemy markers, skip Django
        if (hasSqlAlchemy && !hasDjango) return false;
        
        return hasDjango || (content.includes('.filter(') && content.includes('.all()'));
    }

    parse(content: string, filePath: string): NPlus1Pattern[] {
        const patterns: NPlus1Pattern[] = [];
        const iterations = this.detectIterationConstructs(content);
        const lines = content.split('\n');
        
        // Check for eager loading
        const hasSelectRelated = content.includes('select_related');
        const hasPrefetchRelated = content.includes('prefetch_related');
        
        for (const iter of iterations) {
            const contextStart = Math.max(0, iter.line - 1);
            const contextEnd = Math.min(lines.length, iter.line + 15);
            
            for (let i = contextStart; i < contextEnd; i++) {
                const line = lines[i];
                
                // Model.objects.all() or filter() in loop - already handled by iterations
                // Check for .category.name style access without prefetch
                const relatedAccess = line.match(/\.(\w+)\.(\w+)/);
                if (relatedAccess && !hasSelectRelated && !hasPrefetchRelated) {
                    // Check if in iteration context
                    const isAfterLoop = iterations.some(it => it.line <= i + 1 && i - it.line < 15);
                    if (isAfterLoop) {
                        patterns.push({
                            id: `django-access-${i}`,
                            type: 'lazy-relation',
                            language: 'python',
                            framework: 'django',
                            line: i + 1,
                            codeSnippet: line.trim(),
                            suggestedFix: 'Use select_related("fk_field") or prefetch_related("m2m_field")',
                            severity: 'warning',
                            iterationConstruct: iter.construct,
                            relationAccess: relatedAccess[1]
                        });
                    }
                }
            }
        }

        return patterns;
    }

    detectIterationConstructs(content: string): Array<{ construct: string; line: number }> {
        const results: Array<{ construct: string; line: number }> = [];
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            if (/\b(for|while)\s+/.test(line)) {
                results.push({ construct: line.trim(), line: i + 1 });
            }
            
            // Also check for .filter().all() which might be iterated later
            if (/\.filter\s*\(/.test(line) || /\.all\s*\(\s*\)/.test(line)) {
                results.push({ construct: line.trim(), line: i + 1 });
            }
        }

        return results;
    }
}

export class SQLAlchemyParser implements FrameworkParser {
    framework: SnifferFramework = 'fastapi-sqlalchemy';
    language: Language = 'python';

    canParse(content: string, filePath: string): boolean {
        const isFastAPI = filePath.endsWith('.py') && (
            content.includes('FastAPI') || 
            content.includes('APIRouter')
        );
        const isFlask = filePath.endsWith('.py') && (
            content.includes('Flask') ||
            content.includes('Blueprint')
        );
        
        this.framework = isFastAPI ? 'fastapi-sqlalchemy' : 
                        isFlask ? 'flask-sqlalchemy' : 'fastapi-sqlalchemy';
        
        return filePath.endsWith('.py') && (
            content.includes('sqlalchemy') ||
            content.includes('Column') ||
            content.includes('relationship') ||
            content.includes('session.query')
        );
    }

    parse(content: string, filePath: string): NPlus1Pattern[] {
        const patterns: NPlus1Pattern[] = [];
        const iterations = this.detectIterationConstructs(content);
        const lines = content.split('\n');
        
        // Check for eager loading
        const hasJoinedload = content.includes('joinedload');
        const hasSelectinload = content.includes('selectinload');
        
        for (const iter of iterations) {
            const contextStart = Math.max(0, iter.line - 1);
            const contextEnd = Math.min(lines.length, iter.line + 15);
            
            for (let i = contextStart; i < contextEnd; i++) {
                const line = lines[i];
                
                // session.query(Model).all() in loop
                const queryInLoop = line.match(/session\.query\s*\(/);
                if (queryInLoop && i < 10) {
                    patterns.push({
                        id: `sqlalchemy-query-${i}`,
                        type: 'n+1-query',
                        language: 'python',
                        framework: this.framework,
                        line: i + 1,
                        codeSnippet: line.trim(),
                        suggestedFix: 'Use joinedload(Model.relationship) or selectinload',
                        severity: 'error',
                        iterationConstruct: iter.construct,
                        queryCount: iter.line
                    });
                }
            }
        }

        // Missing eager loading
        patterns.push(...this.detectMissingJoinedload(content, filePath));

        return patterns;
    }

    detectMissingJoinedload(content: string, filePath: string): NPlus1Pattern[] {
        const patterns: NPlus1Pattern[] = [];
        const lines = content.split('\n');
        
        const hasJoinedload = content.includes('joinedload');
        const hasSelectinload = content.includes('selectinload');
        
        if (hasJoinedload || hasSelectinload) return patterns;
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            
            // query(Model).all() without joinedload
            const queryAll = line.match(/query\s*\(\s*\w+\s*\)\s*\.all\s*\(\s*\)/);
            if (queryAll) {
                const nextLines = lines.slice(i, i + 15);
                const hasAttrAccess = nextLines.some(l => 
                    /\.\w+\.\w+/.test(l) && !l.includes('joinedload')
                );
                
                if (hasAttrAccess) {
                    patterns.push({
                        id: `sqlalchemy-eager-${i}`,
                        type: 'missing-eager-load',
                        language: 'python',
                        framework: this.framework,
                        line: i + 1,
                        codeSnippet: line.trim(),
                        suggestedFix: 'Use .options(joinedload(Model.relationship))',
                        severity: 'warning',
                        iterationConstruct: 'query.all()'
                    });
                }
            }
        }
        
        return patterns;
    }

    detectIterationConstructs(content: string): Array<{ construct: string; line: number }> {
        return new DjangoParser().detectIterationConstructs(content);
    }
}

export const PARSERS: FrameworkParser[] = [
    new LaravelParser(),
    new SymfonyParser(),
    new PrismaParser(),
    new TypeORMParser(),
    new SQLAlchemyParser(),  // Check SQLAlchemy before Django (more specific)
    new DjangoParser()
];