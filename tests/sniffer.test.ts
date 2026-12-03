import { describe, it, expect } from 'vitest';
import { NPlus1Sniffer, createSniffer, analyzePath, DEFAULT_SNIFFER_CONFIG } from '../src/index.js';
import type { SnifferFramework, Language, NPlus1Pattern } from '../src/models/sniffer.js';

describe('NPlus1Sniffer', () => {
    describe('constructor', () => {
        it('should create sniffer with default config', () => {
            const sniffer = new NPlus1Sniffer();
            expect(sniffer.getConfig()).toEqual(DEFAULT_SNIFFER_CONFIG);
        });

        it('should create sniffer with custom config', () => {
            const sniffer = new NPlus1Sniffer({ 
                enableStrictMode: true,
                maxFileSize: 500000 
            });
            const config = sniffer.getConfig();
            expect(config.enableStrictMode).toBe(true);
            expect(config.maxFileSize).toBe(500000);
        });
    });

    describe('detectFramework', () => {
        it('should detect Laravel PHP files', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `<?php
                $users = User::all();
                foreach ($users as $user) {
                    echo $user->profile->email;
                }
            `;
            
            const parser = sniffer.detectFramework(content, 'UserController.php');
            expect(parser?.framework).toBe('laravel');
            expect(parser?.language).toBe('php');
        });

        it('should detect Symfony/Doctrine PHP files', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `<?php
                use Doctrine\\ORM\\EntityRepository;
                $products = $em->getRepository(Product::class)->findAll();
                foreach ($products as $product) {
                    echo $product->getCategory()->getName();
                }
            `;
            
            const parser = sniffer.detectFramework(content, 'ProductController.php');
            expect(parser?.framework).toBe('symfony');
        });

        it('should detect Prisma TypeScript files', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `
                const users = await prisma.user.findMany();
                for (const user of users) {
                    const profile = await prisma.profile.findUnique({
                        where: { userId: user.id }
                    });
                }
            `;
            
            const parser = sniffer.detectFramework(content, 'user.service.ts');
            expect(parser?.framework).toBe('express-prisma');
            expect(parser?.language).toBe('typescript');
        });

        it('should detect TypeORM TypeScript files', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `
                @Entity()
                export class User {
                    @PrimaryGeneratedColumn()
                    id: number;
                }
            `;
            
            const parser = sniffer.detectFramework(content, 'user.entity.ts');
            expect(parser?.framework).toBe('express-typeorm');
        });

        it('should detect Django Python files', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `
                from django.db import models
                class Product(models.Model):
                    category = models.ForeignKey(Category, on_delete=models.CASCADE)
                
                products = Product.objects.all()
                for product in products:
                    print(product.category.name)
            `;
            
            const parser = sniffer.detectFramework(content, 'models.py');
            expect(parser?.framework).toBe('django');
            expect(parser?.language).toBe('python');
        });

        it('should detect SQLAlchemy Python files', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `
                from sqlalchemy import Column, Integer, String, ForeignKey
                from sqlalchemy.orm import relationship
                
                products = session.query(Product).all()
                for product in products:
                    print(product.category.name)
            `;
            
            const parser = sniffer.detectFramework(content, 'models.py');
            expect(parser?.framework).toBe('fastapi-sqlalchemy');
        });
    });

    describe('analyzeFile - Laravel', () => {
        it('should detect N+1 in Laravel foreach loop', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `<?php
                $users = User::all();
                foreach ($users as $user) {
                    echo $user->profile->email;
                }
            `;
            
            const result = sniffer.analyzeFile('test.php', content);
            
            expect(result.patterns.length).toBeGreaterThan(0);
            expect(result.framework).toBe('laravel');
            
            const hasLazyRelation = result.patterns.some(p => 
                p.type === 'lazy-relation' || p.type === 'n+1-query'
            );
            expect(hasLazyRelation).toBe(true);
        });

        it('should NOT flag eager loaded relations', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `<?php
                $users = User::with('profile')->get();
                foreach ($users as $user) {
                    echo $user->profile->email;
                }
            `;
            
            const result = sniffer.analyzeFile('test.php', content);
            
            // Should have fewer or no patterns when eager loading is used
            const n1Patterns = result.patterns.filter(p => p.type === 'n+1-query' || p.type === 'lazy-relation');
            expect(n1Patterns.length).toBe(0);
        });
    });

    describe('analyzeFile - Prisma', () => {
        it('should detect N+1 in Prisma findUnique loop', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `
                const users = await prisma.user.findMany();
                for (const user of users) {
                    const profile = await prisma.profile.findUnique({
                        where: { userId: user.id }
                    });
                }
            `;
            
            const result = sniffer.analyzeFile('test.ts', content);
            
            const hasN1Query = result.patterns.some(p => p.type === 'n+1-query');
            expect(hasN1Query).toBe(true);
        });

        it('should NOT flag with include', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `
                const users = await prisma.user.findMany({
                    include: { profile: true }
                });
                for (const user of users) {
                    console.log(user.profile.email);
                }
            `;
            
            const result = sniffer.analyzeFile('test.ts', content);
            
            const n1Patterns = result.patterns.filter(p => p.type === 'n+1-query');
            expect(n1Patterns.length).toBe(0);
        });
    });

    describe('analyzeFile - Django', () => {
        it('should detect N+1 without select_related', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `
products = Product.objects.all()
for product in products:
    print(product.category.name)
            `;
            
            const result = sniffer.analyzeFile('test.py', content);
            
            expect(result.patterns.length).toBeGreaterThan(0);
            expect(result.framework).toBe('django');
        });

        it('should NOT flag with select_related', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `
products = Product.objects.select_related('category').all()
for product in products:
    print(product.category.name)
            `;
            
            const result = sniffer.analyzeFile('test.py', content);
            
            const n1Patterns = result.patterns.filter(p => 
                p.type === 'lazy-relation' || p.type === 'n+1-query'
            );
            expect(n1Patterns.length).toBe(0);
        });
    });

    describe('analyzeFile - SQLAlchemy', () => {
        it('should detect N+1 without joinedload', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `
products = session.query(Product).all()
for product in products:
    print(product.category.name)
            `;
            
            const result = sniffer.analyzeFile('test.py', content);
            
            expect(result.patterns.length).toBeGreaterThan(0);
        });

        it('should NOT flag with joinedload', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `
from sqlalchemy.orm import joinedload

products = session.query(Product).options(
    joinedload(Product.category)
).all()
for product in products:
    print(product.category.name)
            `;
            
            const result = sniffer.analyzeFile('test.py', content);
            
            const n1Patterns = result.patterns.filter(p => 
                p.type === 'lazy-relation' || p.type === 'n+1-query'
            );
            expect(n1Patterns.length).toBe(0);
        });
    });

    describe('getSupportedFrameworks', () => {
        it('should return list of supported frameworks', () => {
            const sniffer = new NPlus1Sniffer();
            const frameworks = sniffer.getSupportedFrameworks();
            
            expect(frameworks).toContain('laravel');
            expect(frameworks).toContain('symfony');
            expect(frameworks).toContain('express-prisma');
            expect(frameworks).toContain('express-typeorm');
            expect(frameworks).toContain('django');
            expect(frameworks).toContain('fastapi-sqlalchemy');
        });
    });

    describe('edge cases', () => {
        it('should handle empty content', () => {
            const sniffer = new NPlus1Sniffer();
            const result = sniffer.analyzeFile('test.php', '');
            
            expect(result.patterns.length).toBe(0);
            expect(result.linesOfCode).toBe(1);
        });

        it('should handle missing extension', () => {
            const sniffer = new NPlus1Sniffer();
            const content = 'some code';
            const result = sniffer.analyzeFile('Makefile', content);
            
            expect(result).toBeDefined();
        });

        it('should match pattern IDs are unique', () => {
            const sniffer = new NPlus1Sniffer();
            const content = `<?php
                $users = User::all();
                foreach ($users as $user) {
                    echo $user->profile->email;
                }
            `;
            
            const result = sniffer.analyzeFile('test.php', content);
            const ids = result.patterns.map(p => p.id);
            const uniqueIds = new Set(ids);
            
            expect(uniqueIds.size).toBe(ids.length);
        });
    });
});

describe('Helper functions', () => {
    it('createSniffer should return instance', () => {
        const sniffer = createSniffer();
        expect(sniffer).toBeInstanceOf(NPlus1Sniffer);
    });

    it('analyzePath should accept config', () => {
        const sniffer = createSniffer({ maxFileSize: 1000 });
        expect(sniffer.getConfig().maxFileSize).toBe(1000);
    });
});