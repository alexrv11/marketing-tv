# marketing-tv — Claude Context

## Project overview

A multi-tenant digital signage platform. Companies register, upload ads and groups of images, and a public display page (`/`) cycles through them on screen. An admin panel (`/admin`) lets each company manage their content.

## Stack

| Layer | Tech |
|-------|------|
| IaC / deploy | SST v2 (2.43.4) on AWS, region `us-east-1` |
| Frontend | React 18 + Vite, TypeScript |
| Backend | Go 1.21 Lambda functions (runtime `go1.x`) |
| Database | DynamoDB single-table (`Ads`) |
| Storage | S3 (`AdAssets`) — presigned URLs for upload & read |
| Domain | `tv.ventulab.com` (prod only), API at `api.tv.ventulab.com` |
| AWS profile | `alex-dev` (or `AWS_PROFILE` env var) |

## Repository layout

```
sst.config.ts                   # SST app config (name: marketing-tv)
stacks/
  Storage.ts                    # DynamoDB table + S3 bucket
  API.ts                        # API Gateway + Lambda routes
  Web.ts                        # StaticSite (Vite build)
packages/
  functions/                    # Go module: github.com/ventulab/marketing-tv
    go.mod / go.sum
    internal/auth/token.go      # JWT helpers (BearerToken, ParseToken)
    cmd/
      health/main.go            # GET /health
      auth/main.go              # POST /api/v1/auth/register|login
      ads/main.go               # CRUD /api/v1/ads  +  GET /api/v1/my/ads
      groups/main.go            # CRUD /api/v1/groups  +  GET /api/v1/my/groups
      settings/main.go          # GET|PUT /api/v1/settings
      upload/main.go            # POST /api/v1/upload  (presigned S3 PUT)
  web/                          # React + Vite app
    src/
      App.tsx                   # Router: /, /admin, /admin/login, /admin/register
      pages/
        Home.tsx                # Public display — cycles ads/groups
        Admin.tsx               # Admin panel (ads + groups + settings)
        AdminLogin.tsx
        AdminRegister.tsx
      components/
        admin/AdsSection.tsx
        admin/GroupsSection.tsx
        admin/SettingsSection.tsx
        RichEditor.tsx
    public/logo.jpeg            # Logo shown between ad cycles
```

## DynamoDB data model (single table)

| pk pattern | Entity |
|------------|--------|
| `<uuid>` | Ad — has `side`, `type`, `title`, `content`, `imageKey`, `status`, `companyId` |
| `group#<uuid>` | Group — has `title`, `description`, `imageKeys[]`, `status`, `companyId` |
| `user#<email>` | User — has `companyId`, `passwordHash`, `role` |
| `company#<uuid>` | Company — has `name` |
| `settings` | Global display settings (left/right side timing, colors) |

## API routes

| Method | Path | Auth | Handler |
|--------|------|------|---------|
| GET | /health | no | health |
| POST | /api/v1/auth/register | no | auth (requires INVITATION_CODE) |
| POST | /api/v1/auth/login | no | auth |
| GET | /api/v1/ads | no | ads — all active ads (public display) |
| GET | /api/v1/my/ads | JWT | ads — company-scoped |
| POST | /api/v1/ads | JWT | ads — create |
| GET | /api/v1/ads/{id} | no | ads — get single |
| DELETE | /api/v1/ads/{id} | JWT | ads — ownership-checked delete |
| GET | /api/v1/groups | no | groups — all |
| GET | /api/v1/my/groups | JWT | groups — company-scoped |
| POST | /api/v1/groups | JWT | groups — create (requires imageKeys) |
| DELETE | /api/v1/groups/{id} | JWT | groups — ownership-checked delete |
| POST | /api/v1/upload | JWT | upload — returns presigned S3 PUT URL |
| GET | /api/v1/settings | no | settings |
| PUT | /api/v1/settings | no | settings |

## Auth system

- Custom HMAC-SHA256 token (not standard JWT): `base64(payload).sig`
- Payload: `{ email, companyId, exp }`
- Secret from `JWT_SECRET` env var (default `change-me-in-production`)
- Registration gated by `INVITATION_CODE` env var

## Display settings defaults

```
Left side:  duration=30000ms, logoDuration=20000ms, bg=#0f0f0f, text=#ffffff
Right side: duration=6000ms,  logoDuration=20000ms, bg=#0f0f0f, text=#ffffff
```

## Key conventions

- Each Lambda is a standalone Go binary in `cmd/<name>/main.go`
- All handlers use `events.APIGatewayV2HTTPRequest` (HTTP API, not REST API)
- CORS: `Access-Control-Allow-Origin: *` on all responses
- S3 presigned GET URLs expire in 1 hour; presigned PUT URLs expire in 15 minutes
- S3 keys for ads: `ads/<uuid>/<filename>`
- Non-prod stages use `setDefaultRemovalPolicy("destroy")`
- Custom domains applied on `prod` stage only

## Environment variables (Lambda)

| Var | Used by |
|-----|---------|
| `TABLE_NAME` | all except upload |
| `BUCKET_NAME` | ads, groups, upload |
| `JWT_SECRET` | ads, groups, auth |
| `INVITATION_CODE` | auth (register only) |
| `REGION` | ads, groups |

## Development commands

```bash
# Install deps
npm install               # root workspace (also installs web deps)

# Deploy
npx sst deploy            # dev stage
npx sst deploy --stage prod

# Frontend dev (Vite)
cd packages/web && pnpm dev

# Build Go functions (SST handles this on deploy)
cd packages/functions && go build ./...
```

---

## Agent definitions

### agent:api-dev
**Purpose:** Add or modify Go Lambda handlers.

**Rules:**
- Each command lives in its own `packages/functions/cmd/<name>/main.go`
- Use `events.APIGatewayV2HTTPRequest` / `events.APIGatewayV2HTTPResponse`
- Auth via `internal/auth.BearerToken` + `auth.ParseToken`
- Always check ownership before mutating another company's data
- Return CORS headers on every response using the local `headers()` helper
- Register new routes in `stacks/API.ts` with the correct handler path

### agent:frontend-dev
**Purpose:** Build or modify React pages and components.

**Rules:**
- Pages live in `packages/web/src/pages/`, shared components in `src/components/`
- Use React Router v6 (`useNavigate`, `<Link>`, `<Routes>`)
- Fetch API base URL comes from SST env bindings (`import.meta.env`)
- Auth token stored in `localStorage` as `token`; send as `Authorization: Bearer <token>`
- Keep UI minimal and functional — this is an internal admin tool

### agent:infra
**Purpose:** Modify SST stacks or AWS infrastructure.

**Rules:**
- Stacks: `Storage.ts` → `API.ts` → `Web.ts` (load order matters)
- Custom domains only in `if (isProd)` blocks
- New Lambda functions need a route entry in `stacks/API.ts` and a new `cmd/<name>/` directory
- New AWS resources (tables, buckets, queues) belong in `stacks/Storage.ts` and must be returned and consumed via `use(Storage)`
- Do not change `sst.config.ts` region or app name

### agent:data-model
**Purpose:** Reason about or extend the DynamoDB schema.

**Rules:**
- Single table, partition key `pk` (string), no sort key
- Entity prefixes: ads have no prefix (raw UUID), groups use `group#`, users use `user#`, companies use `company#`
- `settings` is a singleton item with pk=`"settings"`
- Avoid scans where possible; prefer pk lookups. Current code uses Scan + FilterExpression due to single-table design without GSIs
- If adding a GSI, define it in `stacks/Storage.ts`
