import { Server } from 'socket.io';
import { AuthenticatedSocket } from '../middleware/authMiddleware';
import { taskService, TaskItem } from '../../services/taskService';
import { teamService } from '../../services/teamService';

export function registerTaskHandler(io: Server, socket: AuthenticatedSocket) {
  const userId = socket.user?.uid;

  // 1. Fetch all tasks for user's active team workspace
  socket.on('task:get_all', async (data: {}, callback: (response: any) => void) => {
    if (!userId) {
      return callback({ success: false, error: 'User session is not authenticated.' });
    }

    try {
      const team = await teamService.getTeamForUser(userId);
      if (!team) {
        return callback({ success: false, error: 'User does not belong to a workspace squad.' });
      }

      const tasks = await taskService.getTasksForTeam(team.id);
      callback({ success: true, tasks });
    } catch (e: any) {
      console.error('❌ task:get_all failed:', e);
      callback({ success: false, error: e.message || 'Failed to fetch tasks.' });
    }
  });

  // 2. Create a new task and broadcast to squad members
  socket.on('task:create', async (data: { task: Omit<TaskItem, 'id' | 'column'>; column: 'todo' | 'progress' | 'done' }, callback: (response: any) => void) => {
    if (!userId) {
      return callback({ success: false, error: 'User session is not authenticated.' });
    }

    try {
      const team = await teamService.getTeamForUser(userId);
      if (!team) {
        return callback({ success: false, error: 'User does not belong to a workspace squad.' });
      }

      const newTask: TaskItem = {
        ...data.task,
        id: `task-${Date.now()}`,
        column: data.column,
      };

      const savedTask = await taskService.saveTask(team.id, newTask);

      // Broadcast to other squad members in real-time
      const teamRoom = `team:${team.id}`;
      socket.to(teamRoom).emit('task:created', { task: savedTask });

      callback({ success: true, task: savedTask });
    } catch (e: any) {
      console.error('❌ task:create failed:', e);
      callback({ success: false, error: e.message || 'Failed to create task.' });
    }
  });

  // 3. Move/Update task status and broadcast to squad members
  socket.on('task:move', async (data: { taskId: string; column: 'todo' | 'progress' | 'done' }, callback: (response: any) => void) => {
    if (!userId) {
      return callback({ success: false, error: 'User session is not authenticated.' });
    }

    try {
      const team = await teamService.getTeamForUser(userId);
      if (!team) {
        return callback({ success: false, error: 'User does not belong to a workspace squad.' });
      }

      const updatedTask = await taskService.moveTask(team.id, data.taskId, data.column, socket.user?.name);
      if (!updatedTask) {
        return callback({ success: false, error: 'Task not found.' });
      }

      // Broadcast to other squad members in real-time
      const teamRoom = `team:${team.id}`;
      socket.to(teamRoom).emit('task:moved', {
        taskId: data.taskId,
        column: data.column,
        completedBy: updatedTask.completedBy,
      });

      callback({ success: true, task: updatedTask });
    } catch (e: any) {
      console.error('❌ task:move failed:', e);
      callback({ success: false, error: e.message || 'Failed to move task.' });
    }
  });
}
