import admin, { adminDb, isFirebaseMock } from '../config/firebase';

export interface TaskItem {
  id: string;
  title: string;
  desc: string;
  priority: 'High' | 'Medium' | 'Low';
  checklist: string;
  assignee: string;
  dueDate?: string;
  column: 'todo' | 'progress' | 'done';
  completedBy?: string;
}

// In-memory task store for Developer Sandbox fallback
const inMemoryTasks = new Map<string, TaskItem[]>(); // teamId -> tasks

export const taskService = {
  // Fetch all tasks for a specific team
  async getTasksForTeam(teamId: string): Promise<TaskItem[]> {
    if (!isFirebaseMock && adminDb) {
      try {
        const snapshot = await adminDb.collection('teams').doc(teamId).collection('tasks').get();
        const tasks: TaskItem[] = [];
        snapshot.forEach((doc: any) => {
          tasks.push(doc.data() as TaskItem);
        });
        return tasks;
      } catch (e) {
        console.error('❌ Firestore getTasksForTeam failed, falling back to memory:', e);
      }
    }
    return inMemoryTasks.get(teamId) || [];
  },

  // Create or Update a task
  async saveTask(teamId: string, task: TaskItem): Promise<TaskItem> {
    if (!isFirebaseMock && adminDb) {
      try {
        await adminDb.collection('teams').doc(teamId).collection('tasks').doc(task.id).set(task);
        return task;
      } catch (e) {
        console.error('❌ Firestore saveTask failed, falling back to memory:', e);
      }
    }
    const current = inMemoryTasks.get(teamId) || [];
    const index = current.findIndex((t) => t.id === task.id);
    if (index >= 0) {
      current[index] = task;
    } else {
      current.push(task);
    }
    inMemoryTasks.set(teamId, current);
    return task;
  },

  // Move task to a different column
  async moveTask(teamId: string, taskId: string, column: 'todo' | 'progress' | 'done', completedBy?: string): Promise<TaskItem | null> {
    if (!isFirebaseMock && adminDb) {
      try {
        const docRef = adminDb.collection('teams').doc(teamId).collection('tasks').doc(taskId);
        const doc = await docRef.get();
        if (doc.exists) {
          const task = doc.data() as TaskItem;
          task.column = column;
          const match = (task.checklist || '').match(/(\d+)\/(\d+)/);
          const total = match ? match[2] : '1';
          const checklist = column === 'done' ? `${total}/${total} completed` : `0/${total} pending`;
          task.checklist = checklist;
          const completedByVal = column === 'done' ? (completedBy || 'Anonymous') : admin.firestore.FieldValue.delete();
          
          if (column === 'done') {
            task.completedBy = completedBy || 'Anonymous';
            await docRef.set({ column, checklist, completedBy: completedByVal }, { merge: true });
          } else {
            delete task.completedBy;
            await docRef.set({ column, checklist, completedBy: completedByVal }, { merge: true });
          }
          
          return task;
        }
      } catch (e) {
        console.error('❌ Firestore moveTask failed, falling back to memory:', e);
      }
    }
    const current = inMemoryTasks.get(teamId) || [];
    const task = current.find((t) => t.id === taskId);
    if (task) {
      task.column = column;
      const match = (task.checklist || '').match(/(\d+)\/(\d+)/);
      const total = match ? match[2] : '1';
      task.checklist = column === 'done' ? `${total}/${total} completed` : `0/${total} pending`;
      if (column === 'done') {
        task.completedBy = completedBy || 'Anonymous';
      } else {
        delete task.completedBy;
      }
      return task;
    }
    return null;
  }
};
