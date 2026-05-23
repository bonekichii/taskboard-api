# TaskBoard API — Architecture Decision Record

## Context

A portfolio project demonstrating four API patterns in a single coherent system:
REST, GraphQL, WebSockets (via Pusher), and a microservices architecture — all
deployed to Vercel with a serverless-first design.

The domain: a real-time collaborative task board (think mini Linear). Users create
projects, manage tasks, and see live updates when collaborators make changes.

---

## Constraints

- **Deployment**: Vercel (serverless functions, no persistent processes)
- **Stack**: Node.js + TypeScript
- **Budget**: Free tier only (Vercel, Neon, Upstash, Pusher)
- **Goal**: Portfolio showcase — clarity and breadth over production scale

---

## Architecture Overview

```
                        ┌─────────────────────────────────────┐
                        │           CLIENT (browser)           │
                        │  REST calls │ GraphQL │ Pusher SDK   │
                        └──────┬──────┴────┬────┴──────┬───────┘
                               │           │           │
              ┌────────────────▼───────────▼───────────▼────────────────┐
              │                    VERCEL EDGE NETWORK                   │
              │              (rewrites route by path prefix)             │
              └────────┬─────────────────┬──────────────────┬───────────┘
                       │                 │                  │
              ┌────────▼───────┐ ┌───────▼──────┐ ┌────────▼───────┐
              │  Auth Service  │ │ Tasks Service│ │  Notif Service │
              │  Vercel Proj   │ │  Vercel Proj │ │  Vercel Proj   │
              │                │ │              │ │                │
              │ POST /register │ │ REST CRUD    │ │ Pusher trigger │
              │ POST /login    │ │ GET /tasks   │ │ POST /notify   │
              │ POST /refresh  │ │ POST /tasks  │ │ POST /pusher/  │
              │ POST /logout   │ │ PUT  /tasks/:│ │      auth      │
              │                │ │ DEL  /tasks/:│ └────────┬───────┘
              └────────┬───────┘ │              │          │
                       │         │ POST /graphql│          │
                       │         └───────┬──────┘          │
                       │                 │                  │
              ┌────────▼─────────────────▼──────────────────▼────────┐
              │                   Shared Infrastructure               │
              │   Neon (Postgres)  │  Upstash Redis  │  Pusher        │
              └───────────────────────────────────────────────────────┘
```

---

## Services

### 1. Auth Service (`apps/auth`)
**Pattern**: REST  
**Deploy**: `auth-taskboard.vercel.app`

Handles identity. Issues short-lived JWTs (15 min) and long-lived refresh tokens
(7 days) stored as httpOnly cookies.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Get access + refresh tokens |
| POST | `/api/auth/refresh` | Rotate tokens |
| POST | `/api/auth/logout` | Clear refresh token |

**Why separate?** Auth logic is isolated — swap providers (e.g. Auth0) later without
touching other services.

---

### 2. Tasks Service (`apps/tasks`)
**Patterns**: REST + GraphQL  
**Deploy**: `tasks-taskboard.vercel.app`

The core domain. Exposes the same data two ways:

- **REST** — simple CRUD, good for mutations and straightforward reads
- **GraphQL** (Apollo Server v4) — flexible querying: fetch a project with nested
  tasks, assignees, and comment counts in one request

REST endpoints:

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/projects` | List projects |
| POST | `/api/projects` | Create project |
| GET | `/api/projects/:id/tasks` | List tasks in project |
| POST | `/api/projects/:id/tasks` | Create task |
| PUT | `/api/tasks/:id` | Update task (status, assignee, title) |
| DELETE | `/api/tasks/:id` | Delete task |

GraphQL endpoint: `POST /api/graphql`

Example query:
```graphql
query ProjectBoard($id: ID!) {
  project(id: $id) {
    name
    tasks {
      id
      title
      status
      assignee { name avatarUrl }
      _commentCount
    }
  }
}
```

After every mutation, Tasks Service fires an event to **Notifications Service** via
an internal HTTP call (service-to-service, auth'd with a shared secret).

---

### 3. Notifications Service (`apps/notifications`)
**Pattern**: WebSockets (via Pusher)  
**Deploy**: `notif-taskboard.vercel.app`

Vercel serverless functions can't hold open WebSocket connections — they terminate
after the response. The standard pattern is to use **Pusher** as the WebSocket
broker: your server triggers events, clients subscribe via the Pusher JS SDK.

This still fully demonstrates real-time/WebSocket architecture — the client uses
`new Pusher(key)` and subscribes to channels. The difference is Pusher manages the
persistent socket, not our server.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/notify` | Internal — Tasks Service calls this to fire events |
| POST | `/api/pusher/auth` | Pusher private channel auth |

Events emitted:
- `task:created` — new task in a project
- `task:updated` — status/assignee/title changed
- `task:deleted` — task removed
- `member:joined` — new project member

Clients subscribe to a private channel per project: `private-project-{id}`

---

## Data Model (Prisma + Neon Postgres)

```prisma
model User {
  id           String    @id @default(cuid())
  email        String    @unique
  passwordHash String
  name         String
  avatarUrl    String?
  createdAt    DateTime  @default(now())
  projects     ProjectMember[]
  tasks        Task[]    @relation("AssignedTasks")
  refreshTokens RefreshToken[]
}

model RefreshToken {
  id        String   @id @default(cuid())
  token     String   @unique
  userId    String
  user      User     @relation(fields: [userId], references: [id])
  expiresAt DateTime
  createdAt DateTime @default(now())
}

model Project {
  id        String    @id @default(cuid())
  name      String
  createdAt DateTime  @default(now())
  members   ProjectMember[]
  tasks     Task[]
}

model ProjectMember {
  userId    String
  projectId String
  role      Role      @default(MEMBER)
  user      User      @relation(fields: [userId], references: [id])
  project   Project   @relation(fields: [projectId], references: [id])
  @@id([userId, projectId])
}

model Task {
  id          String     @id @default(cuid())
  title       String
  description String?
  status      TaskStatus @default(TODO)
  projectId   String
  assigneeId  String?
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt
  project     Project    @relation(fields: [projectId], references: [id])
  assignee    User?      @relation("AssignedTasks", fields: [assigneeId], references: [id])
  comments    Comment[]
}

model Comment {
  id        String   @id @default(cuid())
  body      String
  taskId    String
  authorId  String
  createdAt DateTime @default(now())
  task      Task     @relation(fields: [taskId], references: [id])
}

enum TaskStatus { TODO IN_PROGRESS IN_REVIEW DONE }
enum Role      { OWNER MEMBER }
```

---

## Monorepo Structure

```
taskboard-api/
├── apps/
│   ├── auth/
│   │   ├── api/
│   │   │   └── auth/
│   │   │       ├── register.ts
│   │   │       ├── login.ts
│   │   │       ├── refresh.ts
│   │   │       └── logout.ts
│   │   ├── lib/
│   │   │   └── jwt.ts
│   │   ├── package.json
│   │   └── vercel.json
│   ├── tasks/
│   │   ├── api/
│   │   │   ├── projects/
│   │   │   │   ├── index.ts          # GET, POST /projects
│   │   │   │   └── [id]/
│   │   │   │       ├── index.ts      # GET /projects/:id
│   │   │   │       └── tasks.ts      # GET, POST /projects/:id/tasks
│   │   │   ├── tasks/
│   │   │   │   └── [id].ts           # GET, PUT, DELETE /tasks/:id
│   │   │   └── graphql.ts            # Apollo Server handler
│   │   ├── graphql/
│   │   │   ├── schema.ts
│   │   │   └── resolvers.ts
│   │   ├── package.json
│   │   └── vercel.json
│   └── notifications/
│       ├── api/
│       │   ├── notify.ts             # Internal event trigger
│       │   └── pusher/
│       │       └── auth.ts           # Pusher channel auth
│       ├── package.json
│       └── vercel.json
├── packages/
│   ├── db/
│   │   ├── prisma/
│   │   │   └── schema.prisma
│   │   ├── index.ts                  # exports PrismaClient singleton
│   │   └── package.json
│   └── shared/
│       ├── types.ts                  # shared TS interfaces
│       ├── validation.ts             # Zod schemas
│       └── package.json
├── turbo.json
└── package.json
```

---

## Tech Choices

| Concern | Choice | Why |
|---------|--------|-----|
| Runtime | Node.js 20 + TypeScript | Vercel native, strong ecosystem |
| REST framework | Hono | Tiny, fast, built for edge/serverless |
| GraphQL | Apollo Server v4 | Industry standard, serverless handler built-in |
| WebSockets | Pusher (free tier) | Only viable option on Vercel serverless |
| ORM | Prisma | Best TypeScript DX, Neon Postgres adapter |
| Database | Neon | Serverless Postgres, Vercel integration, free tier |
| Caching | Upstash Redis | Serverless Redis, free tier, rate limiting |
| Monorepo | Turborepo | Vercel-native, fast builds, workspace caching |
| Validation | Zod | TypeScript-first, shared between services |
| Auth | JWT (jsonwebtoken) | Stateless, works across services |

---

## Environment Variables (per service)

**Auth + Tasks:**
```
DATABASE_URL=          # Neon connection string
JWT_SECRET=            # Sign access tokens
REFRESH_TOKEN_SECRET=  # Sign refresh tokens
INTERNAL_SECRET=       # Service-to-service calls
```

**Notifications:**
```
PUSHER_APP_ID=
PUSHER_KEY=
PUSHER_SECRET=
PUSHER_CLUSTER=
INTERNAL_SECRET=       # Verify calls from Tasks Service
```

---

## Trade-offs & What I'd Change at Scale

| Decision | Trade-off | At scale, I'd... |
|----------|-----------|-----------------|
| Pusher for WebSockets | Vendor dependency, 100 conn free limit | Self-host a WebSocket server on Railway/Fly |
| HTTP for service comms | Synchronous, adds latency | Move to a message queue (BullMQ + Upstash) |
| Shared Prisma schema | Services share DB — not true isolation | Give each service its own DB schema |
| JWT only | No real-time revocation | Add Redis token denylist |
| No rate limiting | Open to abuse | Add Upstash Redis rate limiter middleware |
