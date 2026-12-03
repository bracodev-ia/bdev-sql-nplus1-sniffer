export type SnifferFramework = 
    | 'laravel' 
    | 'symfony' 
    | 'express-prisma' 
    | 'express-sequelize' 
    | 'express-typeorm'
    | 'nestjs-typeorm'
    | 'django' 
    | 'fastapi-sqlalchemy' 
    | 'flask-sqlalchemy'
    | 'rails' 
    | 'sinatra';

export type Language = 'php' | 'typescript' | 'python' | 'ruby' | 'javascript';

export type Severity = 'error' | 'warning' | 'info';

export interface NPlus1Pattern {
    id: string;
    type: 'lazy-relation' | 'n+1-query' | 'missing-eager-load';
    language: Language;
    framework: SnifferFramework;
    line: number;
    column?: number;
    filePath?: string;
    codeSnippet: string;
    suggestedFix: string;
    severity: Severity;
    iterationConstruct?: string;
    relationAccess?: string;
    queryCount?: number;
}

export interface SnifferConfig {
    allowedFrameworks: SnifferFramework[];
    allowedLanguages: Language[];
    maxFileSize: number;
    maxFilesPerDirectory: number;
    enableStrictMode: boolean;
    failOnWarning: boolean;
    maxIssues: number;
    allowedExtensions: string[];
    excludePatterns: string[];
}

export interface FileAnalysis {
    filePath: string;
    fileName: string;
    language: Language;
    framework: SnifferFramework;
    patterns: NPlus1Pattern[];
    linesOfCode: number;
    analyzedAt: Date;
}

export interface SnifferResult {
    isValid: boolean;
    files: FileAnalysis[];
    summary: {
        totalFiles: number;
        totalPatterns: number;
        errors: number;
        warnings: number;
        info: number;
    };
}

export interface FrameworkParser {
    framework: SnifferFramework;
    language: Language;
    canParse(content: string, filePath: string): boolean;
    parse(content: string, filePath: string): NPlus1Pattern[];
    detectIterationConstructs(content: string): Array<{ construct: string; line: number }>;
}