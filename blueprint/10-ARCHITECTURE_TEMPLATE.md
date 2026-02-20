# architecture pack template (optional but recommended)

If the project has non-trivial complexity, generate an `/architecture` folder (or keep architecture docs under `/spec`).

Goal: make major decisions explicit so execution doesn't drift.

Every architecture file below includes a **full structural template** showing expected sections and depth. Adapt content to the domain; preserve the structure.

---

## authority rule

If architecture docs exist, `spec/readme.md` must state whether architecture overrides implementation details, and how conflicts are resolved.

Recommended: `/spec` always overrides `/architecture`. Architecture guides implementation but does not define scope.

---

## recommended files

---

### `architecture/architecture-overview.md`

**Required sections:**

```markdown
# architecture overview

## system diagram

(Text or mermaid diagram showing major components and their relationships)

\```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Frontend    │────▶│  Backend    │────▶│  Database   │
│  (Next.js)   │     │  (Express)  │     │  (Postgres) │
└─────────────┘     └──────┬──────┘     └─────────────┘
                           │
                    ┌──────▼──────┐
                    │    MCP      │
                    │  (Prompts)  │
                    └─────────────┘
\```

---

## package boundaries

### packages/frontend
- {{WHAT IT OWNS}}
- {{WHAT IT DOES NOT OWN}}

### packages/backend
- {{WHAT IT OWNS}}
- {{WHAT IT DOES NOT OWN}}

### packages/shared
- {{WHAT IT OWNS}}
- {{WHAT IT DOES NOT OWN}}

### packages/mcp
- {{WHAT IT OWNS}}
- {{WHAT IT DOES NOT OWN}}

---

## main request flows

### {{FLOW NAME}} (e.g., "user explores spectrum")
1. Frontend: {{ACTION}}
2. Backend: {{ACTION}}
3. MCP: {{ACTION}}
4. Response: {{ACTION}}

### {{FLOW NAME}} (e.g., "scenario generation")
1. {{STEP}}
2. {{STEP}}

(Include 3-5 main flows)

---

## failure modes

| Failure | Impact | Mitigation |
|---------|--------|------------|
| {{FAILURE}} | {{IMPACT}} | {{MITIGATION}} |

---

## cross-cutting concerns

- logging: see docs/logging-observability.md
- auth: see architecture/auth-and-security.md
- caching: {{BRIEF DESCRIPTION}}
```

---

### `architecture/tech-stack.md`

**Required sections:**

```markdown
# tech stack

## chosen stack

| Layer | Choice | Version | Rationale |
|-------|--------|---------|-----------|
| Language | TypeScript | 5.x | Type safety across all packages |
| Frontend | {{FRAMEWORK}} | {{VERSION}} | {{REASON}} |
| Backend | {{FRAMEWORK}} | {{VERSION}} | {{REASON}} |
| Database | {{DATABASE}} | {{VERSION}} | {{REASON}} |
| ORM | {{ORM}} | {{VERSION}} | {{REASON}} |
| Auth | {{STRATEGY}} | - | {{REASON}} |
| Model Provider | {{PROVIDER}} | - | {{REASON}} |
| Test Runner | {{RUNNER}} | {{VERSION}} | {{REASON}} |
| Monorepo | {{TOOL}} | - | {{REASON}} |

---

## operational constraints

- hosting: {{WHERE AND HOW}}
- build: {{BUILD TOOL AND STRATEGY}}
- CI: {{CI STATUS AND PLAN}}

---

## key dependencies

List major npm packages that are architectural choices (not just utilities):
- {{PACKAGE}}: {{WHY}}
- {{PACKAGE}}: {{WHY}}

---

## alternatives considered

| Choice | Alternative | Why Not |
|--------|-------------|---------|
| {{CHOSEN}} | {{ALTERNATIVE}} | {{REASON}} |
```

---

### `architecture/data-persistence.md`

**Required sections:**

```markdown
# data persistence

## entity model

List all core entities with their key fields and relationships:

### {{Entity Name}}
- {{field}}: {{type}} – {{purpose}}
- {{field}}: {{type}} – {{purpose}}
- relationships: {{DESCRIPTION}}

(Repeat for all entities from interview Q10)

---

## invariants

- {{RULE THAT MUST ALWAYS BE TRUE}}
- {{RULE THAT MUST ALWAYS BE TRUE}}

---

## migrations strategy

- tool: {{ORM/MIGRATION TOOL}}
- workflow: {{HOW MIGRATIONS ARE CREATED AND APPLIED}}
- environments: {{DEV/STAGING/PROD DIFFERENCES}}

---

## caching strategy (if applicable)

- what is cached: {{DESCRIPTION}}
- cache key format: {{FORMAT}}
- invalidation: {{STRATEGY}}
- storage: {{WHERE – Postgres, Redis, in-memory}}

---

## backup and restore

- {{BACKUP EXPECTATIONS FOR MVP}}
```

---

### `architecture/auth-and-security.md`

**Required sections:**

```markdown
# auth and security

## auth model

- {{AUTH STRATEGY FROM INTERVIEW – anonymous, OAuth, SSO, etc.}}
- user roles: {{LIST ROLES}}
- what each role can do: {{PERMISSIONS TABLE OR LIST}}

---

## session and token strategy

- session type: {{JWT, cookie, etc.}}
- token storage: {{WHERE}}
- refresh strategy: {{HOW}}
- anonymous session handling: {{HOW}}

---

## secret management

- API keys: {{WHERE STORED – env vars, vault, etc.}}
- OAuth credentials: {{WHERE STORED}}
- database credentials: {{WHERE STORED}}

---

## redaction policy

- see docs/logging-observability.md for redaction rules
- PII fields: {{LIST}}
- never log: {{LIST}}
```

---

### `architecture/deployment-hosting.md`

**Required sections:**

> **Note:** Read `blueprint/11-DEPLOYMENT_GUIDE.md` before generating deployment config. It contains platform-agnostic patterns and platform-specific gotchas that prevent common debugging sessions.

```markdown
# deployment and hosting

## environments

| Environment | Purpose | URL |
|-------------|---------|-----|
| local | development | localhost |
| staging | {{IF APPLICABLE}} | {{URL}} |
| production | user-facing | {{URL}} |

---

## deployment method

- platform: {{HOSTING PLATFORM FROM INTERVIEW}}
- deployment: {{HOW – git push, CLI, CI/CD, existing pipeline}}
- containerized: {{YES/NO — if yes, describe image strategy}}
- see: blueprint/11-DEPLOYMENT_GUIDE.md for platform-specific patterns

---

## config and env var strategy

- all config via environment variables
- env.example at project root lists all required vars
- secrets managed via {{PLATFORM SECRET MANAGEMENT — e.g., fly secrets, AWS SSM, k8s secrets, Vault}}
- build-time vars (e.g., NEXT_PUBLIC_*, VITE_*) injected during build step
- runtime vars injected by the platform at container/process start

---

## production runtime notes

- {{RUNTIME-SPECIFIC NOTES FROM INTERVIEW}}
- {{ANY ORM/FRAMEWORK GOTCHAS — see blueprint/11-DEPLOYMENT_GUIDE.md}}
- services must listen on 0.0.0.0 for containerized deployments

---

## database operations

- {{DATABASE ACCESS PATTERN — managed service, self-hosted, serverless}}
- {{MIGRATION STRATEGY — how migrations are run in each environment}}
- {{LOCAL DEV ACCESS — direct connection, tunnel, proxy}}

---

## scaling expectations (MVP)

- {{WHAT LEVEL OF SCALE IS EXPECTED}}
- {{WHAT IS EXPLICITLY NOT NEEDED}}
```

---

### `architecture/llm-integration.md`

**Required sections:**

```markdown
# llm integration

## architecture

- {{DESCRIBE HOW LLM OPERATIONS ARE STRUCTURED — dedicated package, embedded in backend, standalone service, etc.}}
- all LLM operations go through a structured prompt system with well-defined contracts
- prompt behavior is versioned, tested, and observable

---

## provider

- {{MODEL PROVIDER}}
- model(s): {{SPECIFIC MODELS IF KNOWN}}

---

## output format

- structured JSON outputs
- validate against schemas from spec/prompt-schemas.md
- fail closed and ask clarifying question on validation failure

---

## prompt storage

- all prompts stored as versioned files (e.g., md files in a prompts/ directory)
- versioned via filenames (v1.0.0.md, v1.1.0.md, etc)
- prompt registry maps prompt id to file path and version
- optionally seeded into database via seed script
- no hardcoded prompts in service code

---

## fragment system

- common prompt sections extracted into reusable fragments
- fragments stored in prompts/_fragments/
- each prompt declares fragment dependencies via fragments.json
- fragments automatically injected during prompt rendering using {{fragment:name}} placeholders

---

## what is model-driven vs deterministic

| Operation | Model-Driven | Deterministic |
|-----------|:---:|:---:|
| {{OPERATION}} | ✓ | |
| {{OPERATION}} | | ✓ |

---

## cost and latency controls

- {{CACHING STRATEGY}}
- {{TEMPERATURE SETTINGS}}
- {{TOKEN BUDGET IF ANY}}

---

## safety

- {{SAFETY RULES FOR LLM OPERATIONS}}
- all LLM operations go through MCP with validation
- test suite ensures no regressions
```

---

### `architecture/mcp-architecture.md` (if using dedicated AI/MCP package)

**Only generate this file if the user chose a dedicated AI/MCP package in the interview.**

**Required sections:**

```markdown
# AI / MCP architecture

## overview

{{DESCRIBE HOW LLM BEHAVIOR IS ISOLATED — dedicated package, embedded module, standalone service, etc.}}

---

## tools / capabilities

Each LLM operation is exposed as a tool or service method:

- `{{tool_name}}` - {{DESCRIPTION}}
- `{{tool_name}}` - {{DESCRIPTION}}

---

## contracts

Each tool/capability has:
- defined input schema
- defined output schema (validated against spec/prompt-schemas.md)
- error handling contract
- versioning strategy

---

## prompt management

All prompts stored as versioned files:
- each prompt has its own directory
- versions are files (v1.0.0.md, v1.1.0.md)
- optionally seeded into database via seed script
- services use a render function to load and hydrate prompts
- no hardcoded prompts in service code

Shared fragments:
- fragment dependency system via fragments.json per prompt
- fragments automatically injected using {{fragment:name}} placeholders

---

## integration testing

Test suite with:
- human-readable test cases
- covers all tools, scenarios, and edge cases
- can run independently via CLI
- validates against expected outputs
- catches regressions and hallucinations

---

## deployment

{{DESCRIBE DEPLOYMENT STRATEGY — embedded in backend, standalone service, serverless, etc.}}
```

---

## architecture README (optional)

If generating an architecture folder, include an `architecture/README.md` that lists all architecture files and states the authority relationship with `/spec`.
