---
name: bdev-sql-nplus1-sniffer
description: Identifies N+1 database query patterns inside loops and missing eager-loading directives across PHP, Node.js, Python, and Ruby frameworks. Use when detecting slow database queries, auditing ORM performance, reviewing data access patterns, or optimizing N+1 bottlenecks.
metadata:
  version: "0.0.3"
  categories: [performance, database, code-quality]
  risk: safe
---

# SQL N+1 Sniffer

Inspect data access layers, ORM models, and controllers to catch queries executed inside iteration blocks.

## Supported Technologies & Frameworks

| Technology | Popular Frameworks |
|------------|-------------------|
| **PHP** | Laravel, Symfony |
| **Node.js** | Express.js, NestJS |
| **Python** | Django, FastAPI, Flask |
| **Ruby** | Ruby on Rails, Sinatra |

## Detection by Technology

### PHP (Laravel / Eloquent)
- **Loop detection**: `foreach`, `@foreach`, `.each()`, `for`, `while`
- **ORM**: Eloquent ORM
- **N+1 pattern**:
  ```php
  // ❌ N+1 - relación no cargada
  $users = User::all();
  foreach ($users as $user) {
      echo $user->profile->email; // query por cada iteración
  }
  ```
- **Fix**: `with()`, `load()`, or eager loading constraints
  ```php
  // ✅ Solución
  $users = User::with('profile')->get();
  foreach ($users as $user) {
      echo $user->profile->email;
  }
  ```

### PHP (Symfony / Doctrine)
- **N+1 pattern**:
  ```php
  // ❌ N+1
  $products = $entityManager->getRepository(Product::class)->findAll();
  foreach ($products as $product) {
      echo $product->getCategory()->getName(); // query por cada iteración
  }
  ```
- **Fix**: `join()`, `fetchJoin()`, or DQL WITH
  ```php
  // ✅ Solución
  $dql = "SELECT p, c FROM Product p JOIN p.category c";
  $products = $entityManager->createQuery($dql)->getResult();
  ```

### Node.js (Express / Prisma)
- **Loop detection**: `for`, `for...of`, `.forEach()`, `.map()`, `while`
- **ORM**: Prisma, Sequelize, TypeORM
- **N+1 pattern** (Prisma):
  ```typescript
  // ❌ N+1
  const users = await prisma.user.findMany();
  for (const user of users) {
      const profile = await prisma.profile.findUnique({
          where: { userId: user.id }
      }); // query por cada iteración
  }
  ```
- **Fix**: `include` or `fetch`
  ```typescript
  // ✅ Solución
  const users = await prisma.user.findMany({
      include: { profile: true }
  });
  ```

### Node.js (NestJS / TypeORM)
- **N+1 pattern**:
  ```typescript
  // ❌ N+1
  const orders = await this.orderRepository.find();
  for (const order of orders) {
      const customer = await this.customerRepository.findOne({
          where: { id: order.customerId }
      });
  }
  ```
- **Fix**: `relations` or `@EntityRelationLoader`
  ```typescript
  // ✅ Solución
  const orders = await this.orderRepository.find({
      relations: ['customer']
  });
  ```

### Python (Django ORM)
- **Loop detection**: `for`, `while`, `.filter()`, `.all()` en iteración
- **N+1 pattern**:
  ```python
  # ❌ N+1
  products = Product.objects.all()
  for product in products:
      print(product.category.name)  # query por cada iteración
  ```
- **Fix**: `select_related()` o `prefetch_related()`
  ```python
  # ✅ Solución (clave foránea)
  products = Product.objects.select_related('category').all()
  # ✅ Solución (relación ManyToMany/Reverse)
  products = Product.objects.prefetch_related('tags').all()
  ```

### Python (FastAPI / SQLAlchemy)
- **N+1 pattern**:
  ```python
  # ❌ N+1
  products = session.query(Product).all()
  for product in products:
      print(product.category.name)  # query por cada iteración
  ```
- **Fix**: `joinedload()`, `selectinload()`
  ```python
  # ✅ Solución
  from sqlalchemy.orm import joinedload
  
  products = session.query(Product).options(
      joinedload(Product.category)
  ).all()
  ```

### Python (Flask / SQLAlchemy)
- Same patterns as FastAPI

### Ruby (Ruby on Rails / ActiveRecord)
- **Loop detection**: `.each`, `.map`, `.where`, `for`, `while`
- **N+1 pattern**:
  ```ruby
  # ❌ N+1
  users = User.all
  users.each do |user|
    puts user.profile.email  # query por cada iteración
  end
  ```
- **Fix**: `includes`, `eager_load`, `preload`
  ```ruby
  # ✅ Solución
  users = User.includes(:profile).all
  users.each do |user|
    puts user.profile.email
  end
  ```

### Ruby (Sinatra / ActiveRecord)
- Same patterns as Rails

## Workflow
1. Identify the technology stack from project files (`package.json`, `composer.json`, `requirements.txt`, `Gemfile`, `*.php`, `*.rb`)
2. Locate loops (`foreach`, `for`, `map`, `each`, `while`, `.each`, `.map`) across controllers, services, models, and templates.
3. Detect lazy-loaded relations or direct database queries triggered inside each iteration.
4. Recommend eager loading specific to the framework:
   - **PHP/Laravel**: `with()`, `load()`, `whereHas()`
   - **PHP/Symphony**: `JOIN`, `fetchJoin()`
   - **Node.js/Prisma**: `include`, `fetch`
   - **Node.js/TypeORM**: `relations`, `join`
   - **Python/Django**: `select_related()`, `prefetch_related()`
   - **Python/SQLAlchemy**: `joinedload()`, `selectinload()`
   - **Ruby/Rails**: `includes`, `eager_load`, `preload`
5. Provide a before-and-after code diff for each detected hotspot.

## Edge Cases

- **Nested loops**: Handle multiple loop levels causing cascade queries
- **Conditional lazy loading**: Detect queries inside if blocks within loops
- **Dynamic relations**: Handle relation names from variables
- **Transaction blocks**: Warn about queries inside transactions that could be batched

## Guardrails
- **Out of scope**: Raw SQL queries executed directly via `query()` or `raw()`
- **Out of scope**: Runtime query analysis or database monitoring
- **Out of scope**: GraphQL DataLoader patterns (handled by different tools)
- **Scope boundary**: Only analyzes `.php`, `.ts`, `.js`, `.py`, `.rb` files
- **Scope boundary**: Maximum file size 1MB, directory max 1000 files

## Verification
Detection is successful when:
1. Framework is correctly identified from code patterns
2. N+1 pattern detected inside iteration constructs
3. Suggested fix uses correct eager loading syntax for the framework
4. Exit code 0 when no patterns found, 1 when patterns detected

Run verification:
```bash
npm test
npm run build
```

## Output

```json
{
  "file": "src/users.ts",
  "line": 15,
  "pattern": "N+1 query",
  "framework": "Prisma (Node.js)",
  "issue": "Query inside loop: await prisma.profile.findUnique()",
  "fix": "Use include: { profile: true } in findMany()"
}
```