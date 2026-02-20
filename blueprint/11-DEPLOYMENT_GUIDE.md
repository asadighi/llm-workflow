# deployment guide (platform-agnostic)

This guide captures **production deployment patterns** applicable to any hosting platform. It is organized as:

1. **Universal principles** that apply everywhere
2. **Docker patterns** for containerized deployments
3. **Platform-specific appendices** with gotchas and templates

**Read the universal principles before generating any deployment config.** Then consult the relevant platform appendix.

---

## universal deployment principles

### 1. Environment variable strategy

- All configuration via environment variables (no hardcoded values)
- Maintain an `env.example` at the project root listing all required variables
- Separate build-time vs runtime env vars:
  - **Build-time:** Variables baked into client bundles during build (e.g., `NEXT_PUBLIC_*` in Next.js, `VITE_*` in Vite)
  - **Runtime:** Variables available to the running process (e.g., `DATABASE_URL`, `API_KEY`)
- Secrets (API keys, tokens, DB passwords) must NEVER be committed to git
- Use your platform's secrets management (e.g., `fly secrets`, AWS SSM, Vercel env vars, k8s secrets)

### 2. Build-time vs runtime vars (critical for frontend apps)

**Problem:** Frontend frameworks bake `NEXT_PUBLIC_*` / `VITE_*` variables into the client bundle at build time. Setting them at container runtime has **no effect**.

**Solution:**
- In Docker: pass them as `--build-arg` values
- In Vercel/Netlify: set them in the platform's environment settings before deploy
- In CI/CD: inject them during the build step

### 3. Separate start scripts for dev vs production

Always provide distinct scripts for development and production:

```json
{
  "scripts": {
    "start": "node dist/index.js",
    "start:dev": "node --env-file=.env dist/index.js",
    "dev": "tsx watch src/index.ts"
  }
}
```

Production scripts should NOT depend on local `.env` files — the platform injects env vars.

### 4. Health check endpoint

Every backend service must expose a `/health` endpoint:

```json
{ "status": "ok" }
```

This is used by load balancers, orchestrators, and monitoring systems.

### 5. Host binding

Containerized apps must listen on `0.0.0.0`, not `127.0.0.1`:
- Express/Fastify: `app.listen(PORT)` — binds to `0.0.0.0` by default
- Next.js in Docker: set `HOSTNAME=0.0.0.0` environment variable
- Go: `http.ListenAndServe(":PORT", handler)`

### 6. Logging in production

- Structured JSON logs to stdout (not to files)
- Include correlation IDs, service name, and log level
- Let the platform's log aggregation collect from stdout
- See `blueprint/06-LOGGING_OBSERVABILITY_STANDARD.md`

---

## Docker patterns (if using containers)

### multi-stage builds

Use multi-stage Docker builds to keep production images small:

1. **deps stage:** Install all dependencies (including devDependencies for build tooling)
2. **build stage:** Compile/build the application
3. **production stage:** Install only production dependencies, copy built artifacts

### monorepo Docker pattern

When Dockerizing a monorepo, copy only the package manifests first (for layer caching), then copy source code:

```dockerfile
# Stage 1: deps (cached if package.json unchanged)
FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/backend/package.json packages/backend/
RUN npm ci

# Stage 2: build
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/backend/ packages/backend/
RUN npm run build --workspace=packages/shared
RUN npm run build --workspace=packages/backend

# Stage 3: production
FROM node:20-slim AS production
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/backend/package.json packages/backend/
RUN npm ci --omit=dev
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/backend/dist packages/backend/dist
EXPOSE 3001
CMD ["node", "packages/backend/dist/index.js"]
```

### .dockerignore

```
node_modules
.git
.gitignore
.env
.env.*
*.md
# Keep prompt markdown files if using prompt-as-infrastructure
!packages/mcp/prompts/**/*.md

# Build artifacts (rebuilt in Docker)
**/dist
**/.next
**/out

# Dev / test files
manual-fixtures
workflow
tasks
spec
blueprint
.cursor
.vscode
*.test.ts
*.test.tsx
__tests__
coverage
```

### frontend (Next.js) Docker pattern

```dockerfile
FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/frontend/package.json packages/frontend/
RUN npm ci

FROM deps AS build
# Build-time env vars must be ARG + ENV
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
COPY tsconfig.base.json ./
COPY packages/shared/ packages/shared/
COPY packages/frontend/ packages/frontend/
RUN npm run build --workspace=packages/shared
RUN npm run build --workspace=packages/frontend

FROM node:20-slim AS production
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
COPY --from=build /app/packages/frontend/.next/standalone ./
COPY --from=build /app/packages/frontend/.next/static ./packages/frontend/.next/static
EXPOSE 3000
CMD ["node", "packages/frontend/server.js"]
```

**Note:** Next.js `output: "standalone"` preserves the monorepo directory structure. The server entry point is at `packages/frontend/server.js`, not at the root.

---

## common gotchas (read before deploying)

### Prisma ESM import issue (TypeScript + Prisma v7)

**Problem:** Prisma v7 generates extensionless ESM imports. Node.js ESM mode requires `.js` extensions, so `node dist/index.js` crashes with `ERR_MODULE_NOT_FOUND`.

**Symptom:** `Cannot find module '/app/packages/backend/dist/generated/prisma/internal/class'`

**Solution:** Use `tsx` as the production runtime:
```json
{
  "dependencies": { "tsx": "^4.19.0" },
  "scripts": { "start": "tsx dist/index.js" }
}
```
```dockerfile
CMD ["npx", "tsx", "packages/backend/dist/index.js"]
```

### `node --env-file` fails if file is missing

`node --env-file=.env` crashes if the file doesn't exist (common in production containers). Use separate `start` and `start:dev` scripts.

### `dotenv` config safely no-ops in production

If your config files use `dotenv` to load from `.env`, this is safe in production — `dotenv`'s `config()` silently does nothing if the file doesn't exist, and platform-injected env vars take precedence.

### Docker layer caching can hide fixes

Remote Docker builders (e.g., Depot) aggressively cache layers. If you suspect stale cache, use `--no-cache` or modify a file that invalidates the relevant layer.

### CORS with separate frontend/backend deployments

When frontend and backend are on different domains/subdomains:
- CORS must be configured with the exact frontend origin (not `*`) and `credentials: true`
- Frontend `fetch()` calls must include `credentials: "include"`
- Check your platform for cookie behavior — some domains (like `fly.dev`) are on the Public Suffix List, which affects `sameSite` cookie behavior

### Database migration in containerized environments

- Always run migration commands from the package that owns the schema (not from monorepo root)
- If the database is on an internal network (e.g., Fly Postgres, AWS RDS), you may need a tunnel/proxy to run migrations from your local machine

---

## platform-specific appendices

The following sections provide platform-specific templates. **Only use the one that matches the user's deployment choice from the interview.**

---

### Appendix A: Fly.io

#### fly.toml templates

**Backend:**
```toml
app = "{{PROJECT}}-api"
primary_region = "sjc"

[build]
  dockerfile = "Dockerfile.backend"

[env]
  PORT = "3001"
  NODE_ENV = "production"

[http_service]
  internal_port = 3001
  force_https = true
  auto_stop_machines = "stop"
  auto_start_machines = true
  min_machines_running = 0

  [http_service.concurrency]
    type = "requests"
    hard_limit = 250
    soft_limit = 200

[[vm]]
  memory = "512mb"
  cpu_kind = "shared"
  cpus = 1
```

**Frontend:**
```toml
app = "{{PROJECT}}-web"
primary_region = "sjc"

[build]
  dockerfile = "Dockerfile.frontend"
  [build.args]
    NEXT_PUBLIC_API_URL = "https://{{PROJECT}}-api.fly.dev"

[env]
  NODE_ENV = "production"
  PORT = "3000"

[http_service]
  internal_port = 3000
  force_https = true
  auto_stop_machines = "stop"
  auto_start_machines = true
  min_machines_running = 0
```

#### Fly.io-specific gotchas

- **`fly.dev` is on the Public Suffix List:** Browsers treat `app-web.fly.dev` and `app-api.fly.dev` as different **sites** (not just different origins). Session cookies with `sameSite: "lax"` will NOT be sent cross-site. Use `sameSite: "none"` + `secure: true` in production, or use a custom domain.
- **Fly Postgres internal addresses** (e.g., `*.flycast:5432`) only reachable from Fly machines. Use `fly proxy` to tunnel for local admin commands.
- **Cold starts:** `auto_stop_machines = "stop"` means idle machines stop. First request after idle takes ~1-3s. Set `min_machines_running = 1` to avoid.

#### Fly.io deployment sequence

```bash
# 1. Install
brew install flyctl && fly auth login

# 2. Create Postgres
fly postgres create --name {{PROJECT}}-db --region sjc

# 3. Backend
fly apps create {{PROJECT}}-api --machines
fly postgres attach {{PROJECT}}-db --app {{PROJECT}}-api
fly secrets set SESSION_SECRET="$(openssl rand -hex 32)" --app {{PROJECT}}-api
fly deploy --config fly.backend.toml

# 4. Frontend
fly apps create {{PROJECT}}-web --machines
fly deploy --config fly.frontend.toml \
  --build-arg NEXT_PUBLIC_API_URL=https://{{PROJECT}}-api.fly.dev
```

#### Useful Fly commands

| Command | Description |
|---------|-------------|
| `fly logs --app APP` | Stream logs |
| `fly status --app APP` | Machine status |
| `fly secrets set KEY=VAL --app APP` | Set a secret |
| `fly proxy 15432:5432 --app DB-APP` | Tunnel to Postgres |
| `fly deploy --config fly.toml --no-cache` | Force fresh build |

---

### Appendix B: Vercel

- Frontend deploys automatically from git push
- Use Vercel environment variables UI for `NEXT_PUBLIC_*` vars
- Backend must be deployed separately (Vercel Serverless, or a different platform)
- For monorepos: set the "Root Directory" in Vercel project settings to `packages/frontend`

---

### Appendix C: AWS (ECS / App Runner / Lambda)

- Use ECR for container images
- ECS Fargate for containerized services (similar Docker patterns as above)
- App Runner for simpler deployments (auto-scaling, no infrastructure management)
- Lambda for event-driven / API Gateway setups
- Use AWS SSM Parameter Store or Secrets Manager for secrets
- RDS for managed Postgres

---

### Appendix D: Railway / Render

- Automatic deployments from git
- Set environment variables in the platform UI
- Dockerfile-based or Nixpacks-based builds
- Managed Postgres available as add-on
- Similar Docker patterns as above

---

### Appendix E: Kubernetes

- Generate Kubernetes manifests (Deployment, Service, Ingress, ConfigMap, Secret)
- Use Helm charts for parameterized deployments
- ConfigMaps for non-secret config, Secrets for sensitive values
- Liveness and readiness probes pointing to `/health`
- Use namespaces for environment isolation

---

### Appendix F: Self-managed / VPS

- Use Docker Compose for multi-service deployments
- Nginx or Caddy as reverse proxy with TLS
- systemd for process management (if not using Docker)
- Ensure firewall rules, SSH key access, and log rotation
