import type { VercelResponse } from '@vercel/node'
import { prisma } from '@taskboard/db'
import { UpdateTaskSchema } from '@taskboard/shared'
import { withAuth, notifyService, type AuthedRequest } from '../../lib/auth-middleware'

export default withAuth(async (req: AuthedRequest, res: VercelResponse) => {
  const taskId = req.query.id as string

  const task = await prisma.task.findUnique({ where: { id: taskId } })
  if (!task) {
    return res.status(404).json({ error: 'Task not found' })
  }

  // Verify caller is a project member
  const membership = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId: req.user.sub, projectId: task.projectId } },
  })
  if (!membership) {
    return res.status(403).json({ error: 'Not a member of this project' })
  }

  // PUT /api/tasks/:id
  if (req.method === 'PUT') {
    const parsed = UpdateTaskSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() })
    }

    const updated = await prisma.task.update({
      where: { id: taskId },
      data: parsed.data,
      include: { assignee: { select: { id: true, name: true, avatarUrl: true } } },
    })

    notifyService({ type: 'task:updated', projectId: task.projectId, payload: updated })

    return res.status(200).json({ data: updated })
  }

  // DELETE /api/tasks/:id — only OWNER or assignee can delete
  if (req.method === 'DELETE') {
    if (membership.role !== 'OWNER' && task.assigneeId !== req.user.sub) {
      return res.status(403).json({ error: 'Insufficient permissions' })
    }

    await prisma.task.delete({ where: { id: taskId } })
    notifyService({ type: 'task:deleted', projectId: task.projectId, payload: { id: taskId } })

    return res.status(200).json({ data: { message: 'Task deleted' } })
  }

  return res.status(405).json({ error: 'Method not allowed' })
})
