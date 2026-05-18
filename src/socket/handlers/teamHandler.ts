// server/src/socket/handlers/teamHandler.ts
import { Server } from 'socket.io';
import { AuthenticatedSocket } from '../middleware/authMiddleware';
import { teamService } from '../../services/teamService';

export function registerTeamHandler(io: Server, socket: AuthenticatedSocket) {
  const userId = socket.user?.uid;
  const userName = socket.user?.name || 'Anonymous';
  const userEmail = socket.user?.email;

  // Handle Team Creation
  socket.on('team:create', async (data: { teamName: string }, callback: (response: any) => void) => {
    if (!userId) {
      return callback({ success: false, error: 'User session is not authenticated.' });
    }

    try {
      const team = await teamService.createTeam(data.teamName, userId, userName, userEmail);
      
      // Join the socket room for real-time team-wide broadcasts
      const teamRoom = `team:${team.id}`;
      socket.join(teamRoom);

      callback({ success: true, team });
    } catch (e: any) {
      console.error('❌ team:create failed:', e);
      callback({ success: false, error: e.message || 'Failed to create team.' });
    }
  });

  // Handle Joining a Team by Code
  socket.on('team:join', async (data: { code: string }, callback: (response: any) => void) => {
    if (!userId) {
      return callback({ success: false, error: 'User session is not authenticated.' });
    }

    try {
      const team = await teamService.joinTeam(data.code, userId, userName, userEmail);
      if (!team) {
        return callback({ success: false, error: 'Invalid join code. Team not found.' });
      }

      // Join the socket room
      const teamRoom = `team:${team.id}`;
      socket.join(teamRoom);

      // Notify other active members that someone has joined the squad!
      socket.to(teamRoom).emit('team:member_joined', {
        member: {
          uid: userId,
          name: userName,
          email: userEmail,
          status: 'online',
        }
      });

      // Broadcast an updated team status to everyone in the room
      io.to(teamRoom).emit('team:update', team);

      callback({ success: true, team });
    } catch (e: any) {
      console.error('❌ team:join failed:', e);
      callback({ success: false, error: e.message || 'Failed to join team.' });
    }
  });

  // Handle Fetching Current Team Details
  socket.on('team:get', async (data: {}, callback: (response: any) => void) => {
    if (!userId) {
      return callback({ success: false, error: 'User session is not authenticated.' });
    }

    try {
      const team = await teamService.getTeamForUser(userId);
      if (team) {
        // Join the socket room
        const teamRoom = `team:${team.id}`;
        socket.join(teamRoom);

        // Mark the member as online in the database
        await teamService.updateMemberPresence(userId, 'online');
        
        // Notify others
        io.to(teamRoom).emit('team:member_status', { userId, status: 'online' });

        callback({ success: true, team });
      } else {
        callback({ success: true, team: null });
      }
    } catch (e: any) {
      console.error('❌ team:get failed:', e);
      callback({ success: false, error: e.message || 'Failed to retrieve team details.' });
    }
  });

  // Handle explicit status updates to team members
  socket.on('team:status_set', async (data: { status: 'online' | 'away' | 'offline' }) => {
    if (!userId) return;

    try {
      const team = await teamService.getTeamForUser(userId);
      if (team) {
        await teamService.updateMemberPresence(userId, data.status);
        const teamRoom = `team:${team.id}`;
        io.to(teamRoom).emit('team:member_status', { userId, status: data.status });
      }
    } catch (e) {
      console.error('❌ team:status_set failed:', e);
    }
  });

  // Handle Removing a Team Member (Owner Only)
  socket.on('team:remove_member', async (data: { memberId: string }, callback: (response: any) => void) => {
    if (!userId) {
      return callback({ success: false, error: 'User session is not authenticated.' });
    }

    try {
      const team = await teamService.getTeamForUser(userId);
      if (!team) {
        return callback({ success: false, error: 'Team not found.' });
      }

      if (team.ownerId !== userId) {
        return callback({ success: false, error: 'Only the team creator can remove members.' });
      }

      const updatedTeam = await teamService.removeMember(team.id, data.memberId);
      if (!updatedTeam) {
        return callback({ success: false, error: 'Failed to remove member.' });
      }

      const teamRoom = `team:${team.id}`;
      // Notify the removed member so they can redirect or clear their view
      io.to(teamRoom).emit('team:member_removed', { userId: data.memberId });
      // Broadcast updated team status to everyone else
      io.to(teamRoom).emit('team:update', updatedTeam);

      callback({ success: true, team: updatedTeam });
    } catch (e: any) {
      console.error('❌ team:remove_member failed:', e);
      callback({ success: false, error: e.message || 'Failed to remove member.' });
    }
  });

  // Handle offline cleanup
  socket.on('disconnect', async () => {
    if (!userId) return;

    try {
      const team = await teamService.getTeamForUser(userId);
      if (team) {
        await teamService.updateMemberPresence(userId, 'offline');
        const teamRoom = `team:${team.id}`;
        io.to(teamRoom).emit('team:member_status', { userId, status: 'offline' });
      }
    } catch (e) {
      console.error('❌ Team disconnect presence cleanup failed:', e);
    }
  });
}
