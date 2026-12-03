#!/usr/bin/env node

import { readFileSync, readdirSync, statSync } from 'fs';
import { join, basename, extname } from 'path';
import type { 
    NPlus1Pattern, 
    SnifferFramework, 
    Language,
    SnifferConfig,
    SnifferResult,
    FileAnalysis
} from './models/sniffer.js';
import { 
    LaravelParser, 
    SymfonyParser, 
    PrismaParser, 
    TypeORMParser,
    DjangoParser,
    SQLAlchemyParser,
    PARSERS 
} from './parsers/sniffer-parsers.js';

export type { 
    NPlus1Pattern,
    SnifferFramework,
    Language,
    SnifferConfig,
    SnifferResult,
    FileAnalysis
};

export const DEFAULT_SNIFFER_CONFIG: SnifferConfig = {
    allowedFrameworks: ['laravel', 'symfony', 'express-prisma', 'express-typeorm', 'nestjs-typeorm', 'django', 'fastapi-sqlalchemy', 'flask-sqlalchemy'],
    allowedLanguages: ['php', 'typescript', 'python', 'ruby', 'javascript'],
    maxFileSize: 1024 * 1024, // 1MB
    maxFilesPerDirectory: 1000,
    enableStrictMode: false,
    failOnWarning: false,
    maxIssues: 100,
    allowedExtensions: ['.php', '.ts', '.js', '.py', '.rb'],
    excludePatterns: ['node_modules', 'vendor', '.git', 'dist', 'build', '__pycache__']
};

export class NPlus1Sniffer {
    private parserMap: Map<SnifferFramework, (typeof PARSERS)[number]> = new Map();
    private config: SnifferConfig;

    constructor(config?: Partial<SnifferConfig>) {
        this.config = { ...DEFAULT_SNIFFER_CONFIG, ...config };
        
        for (const parser of PARSERS) {
            this.parserMap.set(parser.framework, parser);
        }
    }

    analyzeFile(filePath: string, content?: string): FileAnalysis {
        let fileContent: string;
        
        if (content !== undefined) {
            // Content provided - use it directly
            fileContent = content;
        } else {
            // No content - read from file
            try {
                fileContent = this.readFileSafely(filePath);
            } catch {
                return {
                    filePath,
                    fileName: basename(filePath),
                    language: this.detectLanguage(filePath),
                    framework: 'laravel' as SnifferFramework,
                    patterns: [],
                    linesOfCode: 0,
                    analyzedAt: new Date()
                };
            }
        }
        
        const parser = this.detectFramework(fileContent, filePath);
        
        if (!parser) {
            return {
                filePath,
                fileName: basename(filePath),
                language: this.detectLanguage(filePath),
                framework: 'laravel' as SnifferFramework,
                patterns: [],
                linesOfCode: fileContent.split('\n').length,
                analyzedAt: new Date()
            };
        }

        const patterns = parser.parse(fileContent, filePath);
        
        return {
            filePath,
            fileName: basename(filePath),
            language: parser.language,
            framework: parser.framework,
            patterns,
            linesOfCode: fileContent.split('\n').length,
            analyzedAt: new Date()
        };
    }

    analyzeDirectory(directoryPath: string, recursive: boolean = true): SnifferResult {
        const files = this.getSourceFiles(directoryPath, recursive);
        const fileAnalyses: FileAnalysis[] = [];
        
        let totalPatterns = 0;
        let errors = 0;
        let warnings = 0;
        let info = 0;

        for (const filePath of files) {
            try {
                const analysis = this.analyzeFile(filePath);
                fileAnalyses.push(analysis);
                
                totalPatterns += analysis.patterns.length;
                for (const pattern of analysis.patterns) {
                    if (pattern.severity === 'error') errors++;
                    else if (pattern.severity === 'warning') warnings++;
                    else info++;
                }
            } catch (error) {
                console.error(`Error analyzing ${filePath}: ${(error as Error).message}`);
            }
        }

        return {
            isValid: errors === 0,
            files: fileAnalyses,
            summary: {
                totalFiles: fileAnalyses.length,
                totalPatterns,
                errors,
                warnings,
                info
            }
        };
    }

    detectFramework(content: string, filePath: string): (typeof PARSERS)[number] | null {
        for (const parser of PARSERS) {
            if (this.isFrameworkAllowed(parser.framework) && parser.canParse(content, filePath)) {
                return parser;
            }
        }
        
        return null;
    }

    getSupportedFrameworks(): SnifferFramework[] {
        return Array.from(this.parserMap.keys());
    }

    getConfig(): SnifferConfig {
        return { ...this.config };
    }

    private readFileSafely(filePath: string): string {
        return readFileSync(filePath, 'utf-8');
    }

    private isFrameworkAllowed(framework: SnifferFramework): boolean {
        return this.config.allowedFrameworks.includes(framework);
    }

    private detectLanguage(filePath: string): Language {
        const ext = extname(filePath).toLowerCase();
        const langMap: Record<string, Language> = {
            '.php': 'php',
            '.ts': 'typescript',
            '.js': 'javascript',
            '.py': 'python',
            '.rb': 'ruby'
        };
        return langMap[ext] || 'javascript';
    }

    private getSourceFiles(directoryPath: string, recursive: boolean): string[] {
        const files: string[] = [];
        
        try {
            const entries = readdirSync(directoryPath);
            
            for (const entry of entries) {
                if (this.config.excludePatterns.some(p => entry.includes(p))) {
                    continue;
                }
                
                const fullPath = join(directoryPath, entry);
                
                try {
                    const stat = statSync(fullPath);
                    
                    if (stat.isDirectory() && recursive) {
                        files.push(...this.getSourceFiles(fullPath, recursive));
                    } else if (stat.isFile() && this.isSourceFile(fullPath)) {
                        files.push(fullPath);
                    }
                } catch {
                    // Skip inaccessible files
                }
            }
        } catch {
            // Directory doesn't exist
        }
        
        return files;
    }

    private isSourceFile(filePath: string): boolean {
        const extension = extname(filePath).toLowerCase();
        return this.config.allowedExtensions.includes(extension);
    }
}

export function createSniffer(config?: Partial<SnifferConfig>): NPlus1Sniffer {
    return new NPlus1Sniffer(config);
}

export function analyzePath(path: string, config?: Partial<SnifferConfig>): SnifferResult {
    const sniffer = new NPlus1Sniffer(config);
    const stat = statSync(path);
    
    if (stat.isDirectory()) {
        return sniffer.analyzeDirectory(path);
    } else {
        const analysis = sniffer.analyzeFile(path);
        return {
            isValid: analysis.patterns.filter(p => p.severity === 'error').length === 0,
            files: [analysis],
            summary: {
                totalFiles: 1,
                totalPatterns: analysis.patterns.length,
                errors: analysis.patterns.filter(p => p.severity === 'error').length,
                warnings: analysis.patterns.filter(p => p.severity === 'warning').length,
                info: analysis.patterns.filter(p => p.severity === 'info').length
            }
        };
    }
}

// CLI execution - only run when executed directly
function runCLI(): void {
    const args = process.argv.slice(2);
    const path = args[0] || '.';
    
    const jsonOutput = args.includes('--json');
    const verbose = args.includes('--verbose');
    
    try {
        const result = analyzePath(path);
        
        if (jsonOutput) {
            console.log(JSON.stringify(result, null, 2));
        } else {
            console.log(`\n🕵️ SQL N+1 Sniffer Results\n`);
            console.log(`Files analyzed: ${result.summary.totalFiles}`);
            console.log(`Total patterns found: ${result.summary.totalPatterns}`);
            console.log(`  Errors: ${result.summary.errors}`);
            console.log(`  Warnings: ${result.summary.warnings}`);
            console.log(`  Info: ${result.summary.info}\n`);
            
            for (const file of result.files) {
                if (file.patterns.length > 0) {
                    console.log(`📁 ${file.fileName}`);
                    
                    for (const pattern of file.patterns) {
                        const icon = pattern.severity === 'error' ? '❌' : 
                                    pattern.severity === 'warning' ? '⚠️' : 'ℹ️';
                        
                        console.log(`   ${icon} Line ${pattern.line}: ${pattern.type}`);
                        if (verbose) {
                            console.log(`      Code: ${pattern.codeSnippet.substring(0, 60)}...`);
                            console.log(`      Fix: ${pattern.suggestedFix}`);
                        }
                    }
                    console.log('');
                }
            }
        }
        
        process.exit(result.isValid ? 0 : 1);
    } catch (error) {
        if (jsonOutput) {
            console.error(JSON.stringify({ error: (error as Error).message }, null, 2));
        } else {
            console.error(`Error: ${(error as Error).message}`);
        }
        process.exit(1);
    }
}

// Only run CLI when file is executed directly (not imported)
if (import.meta.url === `file://${process.argv[1]}`) {
    runCLI();
}