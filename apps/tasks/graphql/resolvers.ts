import { prisma } from '@taskboard/db'
import type { TokenPayload } from '@taskboard/shared'
import { notifyService } from '../lib/auth-middleware'

export interface GqlContext {
  user: TokenPayload
}

async function assertMember(userId: string, projectId: string) {
  const m = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId, projectId } },
  })
  if (!m) throw new Error('Not a member of this project')
  return m
}

export const resolvers = {
  Query: {
    projects: async (_: unknown, __: unknown, ctx: GqlContext) => {
      return prisma.project.findMany({
        where: { members: { some: { userId: ctx.user.sub } } },
        orderBy: { createdAt: 'desc' },
      })
    },

    project: async (_: unknown, { id }: { id: string }, ctx: GqlContext) => {
      await assertMember(ctx.user.sub, id)
      return prisma.project.findUnique({ where: { id } })
    },

    tasks: async (
      _: unknown,
      { projectId, status }: { projectId: string; status?: string },
      ctx: GqlContext
    ) => {
      await assertMember(ctx.user.sub, projectId)
      return prisma.task.findMany({
        where: { projectId, ...(status ? { status: status as any } : {}) },
        orderBy: { createdAt: 'desc' },
      })
    },

    task: async (_: unknown, { id }: { id: string }, ctx: GqlContext) => {
      const task = await prisma.task.findUnique({ where: { id } })
      if (!task) return null
      await assertMember(ctx.user.sub, task.projectId)
      return task
    },
  },

  Mutation: {
    updateTaskStatus: async (
      _: unknown,
      { id, status }: { id: string; status: string },
      ctx: GqlContext
    ) => {
      const task = await prisma.task.findUniqueOrThrow({ where: { id } })
      await assertMember(ctx.user.sub, task.projectId)

      const updated = await prisma.task.update({
        where: { id },
        data: { status: status as any },
      })
      notifyService({ type: 'task:updated', projectId: task.projectId, payload: updated })
      return updated
    },

    assignTask: async (
      _: unknown,
      { id, assigneeId }: { id: string; assigneeId?: string },
      ctx: GqlContext
    ) => {
      const task = await prisma.task.findUniqueOrThrow({ where: { id } })
      await assertMember(ctx.user.sub, task.projectId)

      if (assigneeId) {
        await assertMember(assigneeId, task.projectId)
      }

      const updated = await prisma.task.update({
        where: { id },
        data: { assigneeId: assigneeId ?? null },
      })
      notifyService({ type: 'task:updated', projectId: task.projectId, payload: updated })
      return updated
    },
  },

  // Field resolvers for nested data
  Project: {
    members: (parent: { id: string }) =>
      prisma.projectMember.findMany({
        where: { projectId: parent.id },
        include: { user: true },
      }),

    tasks: (parent: { id: string }) =>
      prisma.task.findMany({ where: { projectId: parent.id }, orderBy: { createdAt: 'desc' } }),
  },

  Task: {
    assignee: (parent: { assigneeId?: string | null }) =>
      parent.assigneeId
        ? prisma.user.findUnique({ where: { id: parent.assigneeId } })
        : null,

    _commentCount: (parent: { id: string }) =>
      prisma.comment.count({ where: { taskId: parent.id } }),

    comments: (parent: { id: string }) =>
      prisma.comment.findMany({
        where: { taskId: parent.id },
        include: { author: true },
        orderBy: { createdAt: 'asc' },
      }),
  },

  ProjectMember: {
    user: (parent: { userId: string }) =>
      prisma.user.findUnique({ where: { id: parent.userId } }),
  },
}
