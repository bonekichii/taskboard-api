import { z } from 'zod'

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name:  z.string().min(1).max(100),
})

export const LoginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(1),
})

export type RegisterInput = z.infer<typeof RegisterSchema>
export type LoginInput    = z.infer<typeof LoginSchema>

// ─── Projects ─────────────────────────────────────────────────────────────────

export const CreateProjectSchema = z.object({
  name: z.string().min(1).max(100),
})

export type CreateProjectInput = z.infer<typeof CreateProjectSchema>

// ─── Tasks ────────────────────────────────────────────────────────────────────

export const TaskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'])

export const CreateTaskSchema = z.object({
  title:       z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  status:      TaskStatusSchema.default('TODO'),
  assigneeId:  z.string().cuid().optional(),
})

export const UpdateTaskSchema = CreateTaskSchema.partial()

export type CreateTaskInput = z.infer<typeof CreateTaskSchema>
export type UpdateTaskInput = z.infer<typeof UpdateTaskSchema>

// ─── Comments ─────────────────────────────────────────────────────────────────

export const CreateCommentSchema = z.object({
  body: z.string().min(1).max(2000),
})

export type CreateCommentInput = z.infer<typeof CreateCommentSchema>
