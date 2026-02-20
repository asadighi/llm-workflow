# project scaffold prompt (adapt to user's setup)

Use this prompt to generate a project structure. It supports **monorepos, single projects, and integration into existing codebases**. Adapt everything to the user's interview answers.

---

## step 1: determine project structure

Based on the interview, determine which mode applies:

### Mode A: Greenfield monorepo

The user wants a new project with multiple packages (e.g., frontend, backend, shared, AI/MCP).

### Mode B: Greenfield single project

The user wants a new project as a single package (e.g., a single Next.js app, a single API server, a CLI tool).

### Mode C: Existing codebase integration

The user has an existing project structure. Generate only the spec/workflow/tasks/architecture layer. Do NOT generate a project scaffold — instead produce a `PROJECT_INTEGRATION.md` describing how the llm-workflow system integrates with their setup.

---

## Mode A: Monorepo scaffold

### recommended package separation (adapt as needed)

#### Shared package
- shared types, schemas, validators, and utilities
- must be usable by all other packages
- **no** environment-specific code (no DOM, no Node APIs unless explicitly allowed)

#### Backend package
- API server, persistence layer, business logic
- integrates with external systems
- owns database migrations and data access

#### Frontend package (if applicable)
- UI app (web, mobile, CLI)
- talks to backend via typed client
- minimal business logic; mostly presentation + orchestration

#### AI / MCP package (if applicable)
Purpose: isolate "model behavior" and tool definitions.

- prompt registry + versioning
- adapters to providers (OpenAI/Anthropic/etc.) behind an interface
- evaluation harness (golden fixtures, schema validation)
- optional: MCP server exposing tools to other agents/clients

If you anticipate multiple AI/MCP packages, prefer one of these layouts:
- `packages/mcp-core` + `packages/mcp-<domain>`
- multiple: `packages/mcp-<domain>` with a shared foundation

**Note:** A dedicated AI/MCP package is recommended when:
- multiple services need access to the same prompts/models
- you want to test and version prompt behavior independently
- you have complex tool surfaces

For simpler projects, model behavior can live inside the backend.

### suggested stack (only as defaults — override per user choices)

- **language**: TypeScript (or whatever the user chose)
- **monorepo**: npm workspaces / pnpm / yarn workspaces / Nx / Turborepo (user's choice)
- **backend**: user's choice (Node/Express, Fastify, Nest, Python/FastAPI, Go, etc.)
- **frontend**: user's choice (Next.js, Vite+React, SvelteKit, Nuxt, etc.)
- **shared**: Zod for schemas (TypeScript) or equivalent for user's language
- **testing**: user's choice (Vitest, Jest, pytest, Go test, etc.)
- **lint/format**: language-appropriate (ESLint+Prettier, Ruff, golangci-lint, etc.)
- **ORM**: user's choice if applicable (Prisma, Drizzle, SQLAlchemy, GORM, etc.)

### root configuration pattern (TypeScript/npm workspaces example)

Below is an **example** for npm workspaces. Adapt for the user's chosen tooling:

```json
{
  "name": "{{project-name}}",
  "version": "0.1.0",
  "private": true,
  "workspaces": [
    "packages/*"
  ],
  "scripts": {
    "dev": "concurrently -n \"backend,frontend\" -c \"green,blue\" \"npm run dev --workspace=packages/backend\" \"npm run dev --workspace=packages/frontend\"",
    "dev:backend": "npm run dev --workspace=packages/backend",
    "dev:frontend": "npm run dev --workspace=packages/frontend",
    "build": "npm run build --workspaces",
    "test": "npm run test --workspaces --if-present",
    "typecheck": "tsc --build",
    "lint": "eslint ."
  }
}
```

Adapt for pnpm, yarn, Nx, Turborepo, or other tooling as needed.

---

## Mode B: Single project scaffold

For a single-project structure, generate:

- A single `package.json` (or equivalent for the user's language)
- A `src/` directory with clear module separation
- Separate `src/` subdirectories for concerns (routes, services, models, prompts, etc.)
- Test structure mirroring `src/`
- Config files (tsconfig, eslint, etc.)

The key principle: even in a single project, keep boundaries clear between:
- Business logic
- API layer
- Data access
- AI/prompt behavior (if applicable)

---

## Mode C: Existing codebase integration

If the user has an existing project, **do NOT generate a project scaffold**. Instead:

1. Generate only the spec/workflow/tasks/architecture folders at the project root (or wherever the user prefers)
2. Generate a `PROJECT_INTEGRATION.md` explaining:
   - Where the blueprint folders should live
   - How to reference spec files from existing code
   - How to wire the prompt/fragment system (if applicable) into their existing architecture
   - Any adapter patterns needed
3. Respect existing build systems, test frameworks, and CI pipelines

---

## prompt and fragment system (if AI/MCP package is chosen)

This is the system for managing LLM prompts as versioned, testable infrastructure. **All LLM interactions should go through this system — no hardcoded prompts.**

### directory structure

```
prompts/
  README.md
  _fragments/
    README.md
    style_and_language_rules.md
    safety_rules.md
    {{domain_fragment}}.md
  {{tool_name}}/
    README.md
    fragments.json
    v1.0.0.md
    v1.1.0.md
```

This can live inside a dedicated `packages/mcp/prompts/` (monorepo), `src/prompts/` (single project), or wherever makes sense for the user's codebase.

### prompt file format

```markdown
# {{Tool Name}} Prompt v1.0.0

## Description
Brief description of what this prompt does and when it's used.

## Schema Type
The expected output schema (must match a schema from spec/prompt-schemas.md)

## System Prompt
{{SYSTEM PROMPT TEXT}}

## Prompt Content
{{PROMPT TEXT WITH VARIABLES AND FRAGMENTS}}

You can use {{variable_name}} syntax for variable injection.
You can use {{fragment:fragment_name}} for fragment injection.
```

### fragment dependency system

Each prompt directory can include a `fragments.json` declaring which shared fragments it needs:

```json
{
  "fragments": [
    "safety_rules",
    "style_and_language_rules"
  ]
}
```

Fragments are stored in `prompts/_fragments/{{name}}.md` and injected at render time by replacing `{{fragment:name}}` placeholders in the prompt content.

### fragment file format

```markdown
## {{Fragment Name}}

{{RULES AND INSTRUCTIONS}}

Variables available: {{variable_name}}
```

### prompt versioning

- **Folder name** = `promptId` (e.g., `scenario_generate`)
- **File name** = `v{version}.md` (e.g., `v1.0.0.md`)
- **Version format**: Semantic versioning (major.minor.patch)
  - Patch (1.0.1): Minor fixes, typos
  - Minor (1.1.0): Small improvements, clarifications
  - Major (2.0.0): Significant changes, new structure

### seed script (if using a database for prompt registry)

Prompts can be seeded into the database via a `seed-prompts` script:

```bash
# Seed all prompts
npm run seed:prompts

# Seed and activate latest versions
npm run seed:prompts -- --activate

# Seed specific prompt only
npm run seed:prompts -- --prompt={{tool_name}}
```

The seed script:
- Scans the `prompts/` directory for all prompt folders
- Reads each version file
- Upserts into the database (prompt_id, version, content, schema_type)
- Optionally activates the latest version

If the user doesn't use a database for prompts, the file-based system works standalone.

### prompt rendering at runtime

Services use a `renderPromptFromRegistry(promptId, vars)` function that:
1. Loads the active version of the prompt from DB (or file fallback)
2. Resolves `{{fragment:name}}` placeholders by loading fragment files
3. Replaces `{{variable}}` placeholders with provided values
4. Returns the rendered prompt string

---

## production / deployment readiness (if applicable)

If the user has chosen a deployment target, the scaffold should account for production patterns. See `blueprint/11-DEPLOYMENT_GUIDE.md` for platform-specific patterns and gotchas.

If the user will handle deployment themselves, skip deployment configuration entirely.

---

## scaffold requirements (what to generate)

### for any project type

- Project configuration file(s) appropriate to the language/tooling
- A `.gitignore` appropriate to the stack
- An `env.example` listing required environment variables
- A `README.md` with setup instructions

### for monorepos

Each package must have:
- Package manifest (e.g., `package.json`) with workspace dependency references
- Language config (e.g., `tsconfig.json` extending root)
- `src/` with an obvious entrypoint
- Minimal test setup

### hello world requirements

The scaffold must be runnable out of the box:

1. Backend (or API) serves a `/health` endpoint returning `{ status: "ok" }`
2. Frontend (if applicable) shows a page and calls `/health`
3. Shared types (if applicable) export at least one typed schema used by multiple packages
4. AI/MCP package (if applicable) exports a minimal prompt registry + schema validation

### logging (if applicable)

Include a minimal logging implementation:
- Request/correlation ID middleware (framework equivalent)
- Structured logs (see `blueprint/06-LOGGING_OBSERVABILITY_STANDARD.md`)

### fixtures (if applicable)

Include a minimal fixtures system:
- `manual-fixtures/` with a README and a sample JSON fixture pair
- A test that loads and validates the fixture against the shared schema

---

## generation instructions (what the LLM should output)

1. Print a file tree of the scaffold.
2. Generate full contents for all files required for a "hello world" (see above).
3. Include the prompt/fragment system if the user chose a dedicated AI package.
4. Include logging and fixtures systems if applicable.
5. Ensure the project runs out of the box with the standard commands for the chosen tooling.
6. Ensure tests run with at least one passing test.

Stop after generating the scaffold and ask which milestone/task to execute first.
