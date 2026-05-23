// ─── Enums ────────────────────────────────────────────────────────────────────

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE'
export type ProjectRole = 'OWNER' | 'MEMBER'

// ─── Domain types ─────────────────────────────────────────────────────────────

export interface User {
  id: string
  email: string
  name: string
  avatarUrl?: string | null
  createdAt: string
}

export interface Project {
  id: string
  name: string
  createdAt: string
  members?: ProjectMember[]
  tasks?: Task[]
}

export interface ProjectMember {
  userId: string
  projectId: string
  role: ProjectRole
  user?: User
}

export interface Task {
  id: string
  title: string
  description?: string | null
  status: TaskStatus
  projectId: string
  assigneeId?: string | null
  assignee?: User | null
  createdAt: string
  updatedAt: string
  _commentCount?: number
}

export interface Comment {
  id: string
  body: string
  taskId: string
  authorId: string
  author?: User
  createdAt: string
}

// ─── API response wrappers ────────────────────────────────────────────────────

export interface ApiSuccess<T> {
  data: T
}

export interface ApiError {
  error: string
  code?: string
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError

// ─── Auth types ───────────────────────────────────────────────────────────────

export interface TokenPayload {
  sub: string        // user id
  email: string
  iat?: number
  exp?: number
}

export interface AuthTokens {
  accessToken: string
  expiresIn: number
}

// ─── Pusher event payloads ────────────────────────────────────────────────────

export type PusherEvent =
  | { type: 'task:created';  payload: Task }
  | { type: 'task:updated';  payload: Task }
  | { type: 'task:deleted';  payload: { id: string } }
  | { type: 'member:joined'; payload: ProjectMember }
