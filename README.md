# Team Task Tracker API

A production-ready REST API for team-based task management with authentication, RBAC, Redis caching, and Docker deployment.

---

## Quick Start

```bash
docker compose up --build
```

The API will be available at `http://localhost:5000`.  
---

## Tech Stack

- **Runtime**: Node.js + Express.js
- **Database**: MongoDB + Mongoose
- **Cache**: Redis (ioredis)
- **Auth**: JWT (access token + refresh token rotation)
- **Container**: Docker + Docker Compose

---

## API Endpoints

### Auth
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/api/auth/register` | Public | Register user (+ create org with `orgName`) |
| POST | `/api/auth/login` | Public | Login, returns access + refresh tokens |
| POST | `/api/auth/refresh` | Public | Rotate refresh token |
| POST | `/api/auth/logout` | Auth | Invalidate refresh token |

### Users (ADMIN only)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/users` | List all users in org |
| DELETE | `/api/users/:id` | Delete a user |
| PATCH | `/api/users/:id/role` | Update user role |

### Projects
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/projects` | All | List projects |
| POST | `/api/projects` | ADMIN, MANAGER | Create project |
| DELETE | `/api/projects/:id` | ADMIN | Delete project |

### Tasks
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/api/tasks` | All | List tasks (paginated, filtered) |
| POST | `/api/tasks` | ADMIN, MANAGER | Create task |
| GET | `/api/tasks/:id` | All | Get single task |
| PUT | `/api/tasks/:id` | ADMIN, MANAGER, assignee | Update task |
| DELETE | `/api/tasks/:id` | ADMIN, MANAGER | Delete task |
| PATCH | `/api/tasks/:id/status` | Assignee, MANAGER, ADMIN | Advance status |
| GET | `/api/tasks/analytics` | ADMIN, MANAGER | Overdue count + avg completion time |

### Query Params for GET /api/tasks
```
?page=1&limit=10&status=TODO&priority=HIGH&assigneeId=<id>
```

---

## Role Permissions

| Action | ADMIN | MANAGER | MEMBER |
|--------|-------|---------|--------|
| Manage users | ✅ | ❌ | ❌ |
| Manage projects | ✅ | ✅ | ❌ |
| Create tasks | ✅ | ✅ | ❌ |
| View all tasks | ✅ | ✅ | ❌ |
| View own tasks | ✅ | ✅ | ✅ |
| Update own tasks | ✅ | ✅ | ✅ |
| Advance task status | ✅ | ✅ | Own only |

---

## Status Transitions

```
TODO → IN_PROGRESS → IN_REVIEW → DONE
  ↘         ↘            ↘
          BLOCKED (from any active state)

BLOCKED → TODO (restart)
DONE    → (terminal, no further transitions)
```

---

## Caching Strategy

**What is cached:**
- Task list per assignee: `tasks:org:{orgId}:assignee:{assigneeId}` — TTL 5 min
- Full org task list (for ADMIN/MANAGER): `tasks:org:{orgId}:all` — TTL 5 min

**When cache is invalidated:**
On every task create, update, delete, or status change:
1. The affected assignee's cache key is deleted
2. The org-wide cache key is deleted

This ensures:
- A MEMBER always sees fresh data for their own tasks
- An ADMIN/MANAGER always sees fresh org-wide task data
- Filtered queries (by status, priority, etc.) are never cached — they always hit the DB

**Why this approach:**
Write-through or TTL-only caching risks stale data for task status updates (critical in a tracker). Explicit invalidation on mutation gives us consistency without over-fetching.

---

## Database Design Decisions

### Indexes

```javascript
// status + organizationId — most list queries filter by both
taskSchema.index({ status: 1, organizationId: 1 });

// assigneeId + organizationId — MEMBER task lookups + cache key pattern
taskSchema.index({ assigneeId: 1, organizationId: 1 });

// due_date — overdue analytics and due-date sorting
taskSchema.index({ due_date: 1 });
```

**Why compound index on `{ status, organizationId }` instead of separate indexes?**  
Task list queries almost always scope to an organization first, then filter by status. A compound index serves this query in one index scan instead of two. MongoDB can also use the leading field `organizationId` alone, so we don't need a separate single-field index on `organizationId`.

### Schema Decision: `organizationId` on every document
Every model (User, Project, Task) carries `organizationId`. This is denormalization — it avoids multi-collection joins for the most common query pattern: "give me all tasks in this org". The tradeoff is slightly more storage, but the query performance gain is significant at scale.

---

## Error Response Format

All errors follow a consistent shape:

```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": "due_date must be a future date"
}
```

---

## Running Tests

```bash
# Requires local MongoDB on port 27017
npm test
```

Tests cover:
- Auth: register, login, duplicate email, missing fields
- Task status transitions: valid, invalid, RBAC enforcement
- Task RBAC: MEMBER cannot create, can only see own tasks

---

## What I Would Improve Given More Time

1. **Refresh token hashing** — currently stored as plain string; should be hashed with bcrypt before DB storage
2. **WebSocket notifications** — real-time push when task status changes using Socket.io
3. **Pagination cursor-based** — replace page/limit with cursor pagination for large datasets
4. **Input validation library** — replace manual checks with Joi or Zod schemas
5. **Swagger/OpenAPI** — auto-generate docs from route definitions
6. **Soft deletes** — add `deletedAt` instead of hard deletes for audit trail
7. **Test coverage** — add project CRUD tests and analytics endpoint tests
