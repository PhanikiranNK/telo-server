import admin, { adminDb, isFirebaseMock } from '../config/firebase';

export interface TeamMember {
  uid: string;
  name: string;
  email?: string;
  status: 'online' | 'away' | 'offline';
}

export interface Team {
  id: string;
  name: string;
  code: string;
  ownerId: string;
  members: TeamMember[];
  createdAt: string;
}

// In-memory memory structures to support developer sandbox offline modes
const inMemoryTeams = new Map<string, Team>();
const inMemoryUsers = new Map<string, { uid: string; teamId: string | null }>();

// Generate a clean 6-digit unique alphanumeric uppercase join code
function generateTeamCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export const teamService = {
  // Create a new team
  async createTeam(name: string, ownerId: string, ownerName: string, ownerEmail?: string): Promise<Team> {
    const code = generateTeamCode();
    const id = `team-${Date.now()}`;
    const initialMember: TeamMember = {
      uid: ownerId,
      name: ownerName,
      status: 'online',
    };
    if (ownerEmail) {
      initialMember.email = ownerEmail;
    }

    const team: Team = {
      id,
      name,
      code,
      ownerId,
      members: [initialMember],
      createdAt: new Date().toISOString(),
    };

    if (!isFirebaseMock && adminDb) {
      try {
        const teamRef = adminDb.collection('teams').doc(id);
        await teamRef.set(team);

        // Update creator user profile doc
        const userRef = adminDb.collection('users').doc(ownerId);
        await userRef.set({ teamId: id }, { merge: true });

        console.log(`🔥 [Firestore] Team ${name} (${code}) created successfully.`);
        return team;
      } catch (e) {
        console.error('❌ Firestore createTeam failed, falling back to memory:', e);
      }
    }

    // Sandbox/Fallback In-Memory
    inMemoryTeams.set(id, team);
    inMemoryUsers.set(ownerId, { uid: ownerId, teamId: id });
    console.log(`⚠️ [Sandbox] Team ${name} (${code}) created in memory.`);
    return team;
  },

  // Join an existing team using a 6-digit code
  async joinTeam(code: string, userId: string, userName: string, userEmail?: string): Promise<Team | null> {
    const uppercaseCode = code.trim().toUpperCase();

    if (!isFirebaseMock && adminDb) {
      try {
        const teamsSnapshot = await adminDb.collection('teams').where('code', '==', uppercaseCode).limit(1).get();
        if (!teamsSnapshot.empty) {
          const teamDoc = teamsSnapshot.docs[0];
          const team = teamDoc.data() as Team;

          // Check if already a member
          const exists = team.members.some((m) => m.uid === userId);
          if (!exists) {
            const newMember: TeamMember = {
              uid: userId,
              name: userName,
              status: 'online',
            };
            if (userEmail) {
              newMember.email = userEmail;
            }
            team.members.push(newMember);
            await teamDoc.ref.update({ members: team.members });
          }

          // Update user doc
          const userRef = adminDb.collection('users').doc(userId);
          await userRef.set({ teamId: team.id }, { merge: true });

          console.log(`🔥 [Firestore] User ${userName} joined team ${team.name}`);
          return team;
        }
      } catch (e) {
        console.error('❌ Firestore joinTeam failed, falling back to memory:', e);
      }
    }

    // Sandbox/Fallback In-Memory
    let matchedTeam: Team | null = null;
    for (const team of inMemoryTeams.values()) {
      if (team.code === uppercaseCode) {
        matchedTeam = team;
        break;
      }
    }

    if (matchedTeam) {
      const exists = matchedTeam.members.some((m) => m.uid === userId);
      if (!exists) {
        const newMember: TeamMember = {
          uid: userId,
          name: userName,
          status: 'online',
        };
        if (userEmail) {
          newMember.email = userEmail;
        }
        matchedTeam.members.push(newMember);
      }
      inMemoryUsers.set(userId, { uid: userId, teamId: matchedTeam.id });
      console.log(`⚠️ [Sandbox] User ${userName} joined team ${matchedTeam.name} in memory.`);
      return matchedTeam;
    }

    return null;
  },

  // Fetch team details
  async getTeamForUser(userId: string): Promise<Team | null> {
    if (!isFirebaseMock && adminDb) {
      try {
        const userDoc = await adminDb.collection('users').doc(userId).get();
        if (userDoc.exists) {
          const userData = userDoc.data();
          if (userData?.teamId) {
            const teamDoc = await adminDb.collection('teams').doc(userData.teamId).get();
            if (teamDoc.exists) {
              return teamDoc.data() as Team;
            }
          }
        }
      } catch (e) {
        console.error('❌ Firestore getTeamForUser failed, falling back to memory:', e);
      }
    }

    // Sandbox/Fallback In-Memory
    const user = inMemoryUsers.get(userId);
    if (user?.teamId) {
      return inMemoryTeams.get(user.teamId) || null;
    }

    return null;
  },

  // Update member active/offline status
  async updateMemberPresence(userId: string, status: 'online' | 'away' | 'offline'): Promise<void> {
    if (!isFirebaseMock && adminDb) {
      try {
        const userDoc = await adminDb.collection('users').doc(userId).get();
        if (userDoc.exists) {
          const userData = userDoc.data();
          if (userData?.teamId) {
            const teamRef = adminDb.collection('teams').doc(userData.teamId);
            const teamSnap = await teamRef.get();
            if (teamSnap.exists) {
              const team = teamSnap.data() as Team;
              const member = team.members.find((m) => m.uid === userId);
              if (member) {
                member.status = status;
                await teamRef.update({ members: team.members });
                console.log(`🔥 [Firestore] Updated user ${userId} presence to ${status} in team ${team.name}`);
              }
            }
          }
        }
      } catch (e) {
        console.error('❌ Firestore updateMemberPresence failed:', e);
      }
    }

    // Sandbox/Fallback In-Memory
    const user = inMemoryUsers.get(userId);
    if (user?.teamId) {
      const team = inMemoryTeams.get(user.teamId);
      if (team) {
        const member = team.members.find((m) => m.uid === userId);
        if (member) {
          member.status = status;
        }
      }
    }
  },

  // Remove a member from the team (Owner Only)
  async removeMember(teamId: string, memberId: string): Promise<Team | null> {
    if (!isFirebaseMock && adminDb) {
      try {
        const teamRef = adminDb.collection('teams').doc(teamId);
        const teamSnap = await teamRef.get();
        if (teamSnap.exists) {
          const team = teamSnap.data() as Team;
          team.members = team.members.filter((m) => m.uid !== memberId);
          await teamRef.update({ members: team.members });

          // Clear user teamId doc
          const userRef = adminDb.collection('users').doc(memberId);
          await userRef.update({ teamId: admin.firestore.FieldValue.delete() });

          console.log(`🔥 [Firestore] Member ${memberId} removed from team ${team.name}`);
          return team;
        }
      } catch (e) {
        console.error('❌ Firestore removeMember failed, falling back to memory:', e);
      }
    }

    // Sandbox/Fallback In-Memory
    const team = inMemoryTeams.get(teamId);
    if (team) {
      team.members = team.members.filter((m) => m.uid !== memberId);
      const user = inMemoryUsers.get(memberId);
      if (user) {
        user.teamId = null;
      }
      console.log(`⚠️ [Sandbox] Member ${memberId} removed from team ${team.name} in memory.`);
      return team;
    }

    return null;
  }
};
