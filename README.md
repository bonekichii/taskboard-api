# TaskBoard API

A portfolio project demonstrating four API patterns — **REST**, **GraphQL**, **WebSockets**, and **microservices** — built with Node.js + TypeScript and deployed to Vercel.

## Architecture

Three independent services, each deployed as its own Vercel project, plus a gateway that proxies all traffic from a single domain.

```
gateway.vercel.app
  /api/auth/*     →  auth-taskboard.vercel.app    (REST)
  /api/projects/* →  tasks-taskboard.vercel.app   (REST)
  /api/tasks/*    →  tasks-taskboard.vercel.app   (REST)
  /api/graphql    →  tasks-taskboard.vercel.app   (GraphQL)
  /api/pusher/*   →  notif-taskboard.vercel.app   (Pusher auth)
```

Real-time events are delivered via **Pusher** private channels — the standard WebSocket pattern for Vercel serverless.

See [`ARCHITECTURE.md`](./ARCHITECTURE.md) for the full ADR including data model, trade-offs, and scale considerations.

---

## Tech Stack

| Layer | Choice |
|-------|--------|
| Runtime | Node.js 20 + TypeScript |
| REST framework | Hono (edge-native) |
| GraphQL | Apollo Server v4 |
| Real-time | Pusher |
| ORM | Prisma |
| Database | Neon (serverless Postgres) |
| Monorepo | Turborepo |
| Validation | Zod |
| Deploy | Vercel |

---

## Project Structure

```
taskboard-api/
├── apps/
│   ├── auth/           REST: register, login, refresh, logout
│   ├── tasks/          REST: projects & tasks CRUD + GraphQL
│   ├── notifications/  Pusher trigger + channel auth
│   └── gateway/        vercel.json proxy rewrites
├── packages/
│   ├── db/             Prisma schema + client singleton
│   └── shared/         TypeScript types + Zod schemas
├── turbo.json
└── package.json
```

---

## Getting Started

### Prerequisites

- Node.js 20+
- [Vercel CLI](https://vercel.com/docs/cli): `npm i -g vercel`
- A [Neon](https://neon.tech) project (free tier)
- A [Pusher](https://pusher.com) app (free tier — Channels)

### 1. Clone and install

```bash
git clone https://github.com/your-username/taskboard-api
cd taskboard-api
npm install
```

### 2. Set up the database

```bash
# Generate Prisma client
npm run db:generate

# Push schema to Neon (first time)
cd packages/db
npx prisma db push
```

### 3. Environment variables

Each service needs its own `.env`. Copy the example and fill in your values:

**`apps/auth/.env`**
```
DATABASE_URL=postgresql://...        # Neon pooled connection
DIRECT_URL=postgresql://...          # Neon direct connection (for migrations)
JWT_SECRET=your-secret-here
REFRESH_TOKEN_SECRET=another-secret
INTERNAL_SECRET=service-to-service-secret
```

**`apps/tasks/.env`**
```
DATABASE_URL=postgresql://...
DIRECT_URL=postgresql://...
JWT_SECRET=your-secret-here          # same as auth service
INTERNAL_SECRET=service-to-service-secret
NOTIFICATIONS_SERVICE_URL=https://notif-taskboard.vercel.app
```

**`apps/notifications/.env`**
```
PUSHER_APP_ID=your-app-id
PUSHER_KEY=your-key
PUSHER_SECRET=your-secret
PUSHER_CLUSTER=eu                    # match your Pusher region
JWT_SECRET=your-secret-here
INTERNAL_SECRET=service-to-service-secret
DATABASE_URL=postgresql://...
DIRECT_URL=postgresql://...
```

### 4. Deploy

Each app is a separate Vercel project:

```bash
# Auth service
cd apps/auth && vercel deploy --prod

# Tasks service
cd apps/tasks && vercel deploy --prod

# Notifications service
cd apps/notifications && vercel deploy --prod

# Gateway (update apps/gateway/vercel.json with your actual deployment URLs first)
cd apps/gateway && vercel deploy --prod
```

Set environment variables in each Vercel project's dashboard under Settings → Environment Variables.

---

## API Reference

### Auth Service

| Method | Path | Body | Description |
|--------|------|------|-------------|
| POST | `/api/auth/register` | `{ email, password, name }` | Create account |
| POST | `/api/auth/login` | `{ email, password }` | Get tokens |
| POST | `/api/auth/refresh` | — (reads cookie) | Rotate tokens |
| POST | `/api/auth/logout` | — (reads cookie) | Revoke refresh token |

All authenticated endpoints expect: `Authorization: Bearer <accessToken>`

### Tasks Service — REST

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/projects` | List my projects |
| POST | `/api/projects` | Create project |
| GET | `/api/projects/:id/tasks` | List tasks in project |
| POST | `/api/projects/:id/tasks` | Create task |
| PUT | `/api/tasks/:id` | Update task |
| DELETE | `/api/tasks/:id` | Delete task |

### Tasks Service — GraphQL

**Endpoint:** `POST /api/graphql`

```graphql
# Fetch a project board in one query
query Board($id: ID!) {
  project(id: $id) {
    name
    members { user { name avatarUrl } role }
    tasks {
      id title status
      assignee { name avatarUrl }
      _commentCount
    }
  }
}

# Move a task
mutation Move($id: ID!, $status: TaskStatus!) {
  updateTaskStatus(id: $id, status: $status) {
    id status updatedAt
  }
}
```

### Real-time (Pusher)

Clients subscribe to `private-project-{projectId}` using the [Pusher JS SDK](https://pusher.com/docs/channels/getting_started/javascript/):

```ts
import Pusher from 'pusher-js'

const pusher = new Pusher(PUSHER_KEY, {
  cluster: PUSHER_CLUSTER,
  authEndpoint: 'https://gateway.vercel.app/api/pusher/auth',
  auth: { headers: { Authorization: `Bearer ${accessToken}` } },
})

const channel = pusher.subscribe(`private-project-${projectId}`)

channel.bind('task:created', (task) => { /* add to board */ })
channel.bind('task:updated', (task) => { /* update card  */ })
channel.bind('task:deleted', ({ id }) => { /* remove card */ })
```

---

## Scripts

```bash
npm run build        # build all packages
npm run type-check   # TypeScript check across all apps
npm run db:generate  # regenerate Prisma client after schema changes
npm run db:migrate   # run migrations against Neon
```
