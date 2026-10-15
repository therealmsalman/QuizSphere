import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  AdminInvitation,
  AdminUserRecord,
  AuditEvent,
  PlatformMetrics,
  PlatformSetting,
  UserRole,
} from '../types';

export interface ActiveRoomModerationItem {
  id: string;
  code: string;
  quiz_id: string;
  quiz_title: string;
  teacher_id: string;
  teacher_name: string;
  teacher_email: string;
  participants_count: number;
  mode: string;
  status: string;
  started_at: string;
}

export const adminService = {
  /**
   * Check if one-time first administrator setup is available on the platform.
   */
  async isFirstAdminSetupAvailable(): Promise<boolean> {
    if (!isSupabaseConfigured) {
      return false;
    }

    const { data, error } = await (supabase.rpc as any)('is_first_admin_setup_available');
    if (error) {
      console.warn('[adminService] Error checking first admin availability:', error.message);
      return false;
    }
    return Boolean(data);
  },

  /**
   * One-time bootstrap procedure to grant first administrator privileges using the server secret key.
   */
  async setupFirstAdmin(setupKey: string): Promise<{ success: boolean; message: string }> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await (supabase.rpc as any)('setup_first_admin', {
      p_setup_key: setupKey.trim(),
    });

    if (error) {
      throw new Error(error.message);
    }

    return data as { success: boolean; message: string };
  },

  /**
   * Claim an invitation token issued by an existing administrator.
   */
  async claimAdminInvitation(token: string): Promise<{ success: boolean; message: string }> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await (supabase.rpc as any)('claim_admin_invitation', {
      p_token: token.trim(),
    });

    if (error) {
      throw new Error(error.message);
    }

    return data as { success: boolean; message: string };
  },

  /**
   * Issue a secure administrator invitation for an email address.
   */
  async createAdminInvitation(
    invitedEmail: string,
    expiresDays = 7
  ): Promise<AdminInvitation> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await (supabase.rpc as any)('create_admin_invitation', {
      p_invited_email: invitedEmail.trim().toLowerCase(),
      p_expires_days: expiresDays,
    });

    if (error || !data) {
      throw new Error(error?.message || 'Failed to generate administrator invitation.');
    }

    const res = data as any;
    return {
      id: res.invitation_id,
      token: res.token,
      invited_email: res.invited_email,
      is_claimed: false,
      expires_at: res.expires_at,
      created_at: new Date().toISOString(),
    };
  },

  /**
   * List all administrator invitations (admins only).
   */
  async getAdminInvitations(): Promise<AdminInvitation[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await (supabase as any)
      .from('admin_invitations')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to load administrator invitations: ${error.message}`);
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      token: row.token,
      invited_email: row.invited_email,
      invited_by: row.invited_by,
      is_claimed: Boolean(row.is_claimed),
      claimed_by: row.claimed_by,
      claimed_at: row.claimed_at,
      expires_at: row.expires_at,
      created_at: row.created_at,
    }));
  },

  /**
   * Revoke an unclaimed administrator invitation.
   */
  async revokeAdminInvitation(invitationId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await (supabase as any)
      .from('admin_invitations')
      .delete()
      .eq('id', invitationId);

    if (error) {
      throw new Error(`Failed to revoke invitation: ${error.message}`);
    }
  },

  /**
   * Retrieves authentic telemetry metrics calculated from live database records.
   */
  async getPlatformMetrics(): Promise<PlatformMetrics> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    // 1. Try server-side RPC if available
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc('admin_get_platform_metrics');
      if (!rpcError && rpcData) {
        return rpcData as unknown as PlatformMetrics;
      }
    } catch {
      // Fallback to exact count queries below
    }

    // 2. Exact database count queries
    const [
      usersRes,
      teachersRes,
      studentsRes,
      adminsRes,
      roomsRes,
      quizzesRes,
      attemptsRes,
      auditsRes,
    ] = await Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'teacher'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin'),
      supabase.from('live_sessions').select('id', { count: 'exact', head: true }).eq('status', 'active'),
      supabase.from('quizzes').select('id', { count: 'exact', head: true }),
      supabase.from('attempts').select('id', { count: 'exact', head: true }).in('status', ['submitted', 'graded']),
      supabase.from('audit_events').select('id', { count: 'exact', head: true }),
    ]);

    if (usersRes.error) {
      throw new Error(`Failed to fetch platform metrics: ${usersRes.error.message}`);
    }

    return {
      total_users: usersRes.count ?? 0,
      total_teachers: teachersRes.count ?? 0,
      total_students: studentsRes.count ?? 0,
      total_admins: adminsRes.count ?? 0,
      active_live_rooms: roomsRes.count ?? 0,
      total_quizzes: quizzesRes.count ?? 0,
      total_completed_attempts: attemptsRes.count ?? 0,
      total_audit_events: auditsRes.count ?? 0,
    };
  },

  /**
   * Retrieves all users from public.profiles with filtering.
   */
  async getUsers(filter?: {
    role?: UserRole | 'all';
    status?: 'all' | 'active' | 'suspended';
    search?: string;
  }): Promise<AdminUserRecord[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    let query = supabase.from('profiles').select('*');

    if (filter?.role && filter.role !== 'all') {
      query = query.eq('role', filter.role);
    }
    if (filter?.status && filter.status !== 'all') {
      query = query.eq('is_suspended', filter.status === 'suspended');
    }
    if (filter?.search && filter.search.trim()) {
      const term = filter.search.trim();
      query = query.or(`full_name.ilike.%${term}%,email.ilike.%${term}%`);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to load users: ${error.message}`);
    }

    return (data || []).map((d: any) => ({
      id: d.id,
      email: d.email,
      full_name: d.full_name,
      role: d.role as UserRole,
      school_or_institution: d.school_or_institution,
      student_id_number: d.student_id_number,
      is_suspended: Boolean(d.is_suspended),
      created_at: d.created_at,
      updated_at: d.updated_at,
    }));
  },

  async updateUserRole(targetUserId: string, newRole: UserRole): Promise<{ success: boolean }> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase.rpc('admin_set_user_role', {
      p_target_user_id: targetUserId,
      p_new_role: newRole,
    });

    if (error) {
      throw new Error(`Failed to assign role: ${error.message}`);
    }

    return { success: true };
  },

  /**
   * Suspends or unsuspends an account via the admin procedure.
   */
  async setUserSuspended(targetUserId: string, isSuspended: boolean): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase.rpc('admin_set_user_status', {
      p_target_user_id: targetUserId,
      p_is_suspended: isSuspended,
    });

    if (error) {
      throw new Error(`Failed to change account status: ${error.message}`);
    }
  },

  /**
   * Alias for setUserSuspended returning { success: boolean } for test compatibility.
   */
  async setUserSuspension(targetUserId: string, isSuspended: boolean): Promise<{ success: boolean }> {
    await this.setUserSuspended(targetUserId, isSuspended);
    return { success: true };
  },

  /**
   * Retrieves live active assessment sessions with instructor info and participant tallies.
   */
  async getActiveRooms(): Promise<ActiveRoomModerationItem[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('live_sessions')
      .select('id, room_code, quiz_id, teacher_id, mode, status, started_at, created_at')
      .in('status', ['waiting', 'active', 'paused'])
      .order('started_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to load active rooms: ${error.message}`);
    }

    if (!data || data.length === 0) {
      return [];
    }

    // The schema stores these as separate quizzes, profiles, and participants tables.
    // Avoid selecting denormalized columns or relationships that do not exist in live_sessions.
    const sessionIds = data.map((session) => session.id);
    const quizIds = [...new Set(data.map((session) => session.quiz_id))];
    const teacherIds = [...new Set(data.map((session) => session.teacher_id))];
    const [partsResult, quizzesResult, teachersResult] = await Promise.all([
      supabase.from('participants').select('session_id, id').in('session_id', sessionIds),
      supabase.from('quizzes').select('id, title').in('id', quizIds),
      supabase.from('profiles').select('id, full_name, email').in('id', teacherIds),
    ]);

    if (partsResult.error) {
      throw new Error(`Failed to load room participants: ${partsResult.error.message}`);
    }
    if (quizzesResult.error) {
      throw new Error(`Failed to load room assessments: ${quizzesResult.error.message}`);
    }
    if (teachersResult.error) {
      throw new Error(`Failed to load room instructors: ${teachersResult.error.message}`);
    }

    const countsMap: Record<string, number> = {};
    partsResult.data.forEach((participant) => {
      countsMap[participant.session_id] = (countsMap[participant.session_id] || 0) + 1;
    });
    const quizTitles = new Map(quizzesResult.data.map((quiz) => [quiz.id, quiz.title]));
    const teachers = new Map(teachersResult.data.map((teacher) => [teacher.id, teacher]));

    return data.map((item) => {
      const teacher = teachers.get(item.teacher_id);
      return {
      id: item.id,
      code: item.room_code,
      quiz_id: item.quiz_id,
      quiz_title: quizTitles.get(item.quiz_id) || 'Untitled Assessment',
      teacher_id: item.teacher_id,
      teacher_name: teacher?.full_name || 'Instructor',
      teacher_email: teacher?.email || '',
      participants_count: countsMap[item.id] || 0,
      mode: item.mode,
      status: item.status,
      started_at: item.started_at || item.created_at,
      };
    });
  },

  /**
   * Emergency terminates a live session via admin procedure.
   */
  async terminateSession(sessionId: string): Promise<void> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase.rpc('admin_terminate_session', {
      p_session_id: sessionId,
    });

    if (error) {
      throw new Error(`Failed to terminate session: ${error.message}`);
    }
  },

  /**
   * Alias for terminateSession returning { success: boolean } for test compatibility.
   */
  async terminateRoom(sessionId: string): Promise<{ success: boolean }> {
    await this.terminateSession(sessionId);
    return { success: true };
  },

  /**
   * Retrieves security audit events.
   */
  async getAuditEvents(filter?: {
    eventType?: string;
    search?: string;
    limit?: number;
  }): Promise<AuditEvent[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    let query = supabase.from('audit_events').select('*');

    if (filter?.eventType && filter.eventType !== 'all') {
      query = query.eq('event_type', filter.eventType);
    }
    if (filter?.search && filter.search.trim()) {
      const term = filter.search.trim();
      query = query.or(`actor_email.ilike.%${term}%,action.ilike.%${term}%,entity_name.ilike.%${term}%`);
    }

    const limit = filter?.limit || 50;
    const { data, error } = await query
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(`Failed to load audit events: ${error.message}`);
    }

    return (data || []).map((row: any) => ({
      id: row.id,
      actor_id: row.actor_id,
      actor_email: row.actor_email,
      event_type: row.event_type,
      entity_name: row.entity_name,
      entity_id: row.entity_id,
      action: row.action,
      payload: (row.payload as Record<string, unknown>) || {},
      ip_address: row.ip_address,
      user_agent: row.user_agent,
      created_at: row.created_at,
    }));
  },

  /**
   * Retrieves platform settings.
   */
  async getPlatformSettings(): Promise<PlatformSetting[]> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { data, error } = await supabase
      .from('platform_settings')
      .select('*')
      .order('key', { ascending: true });

    if (error) {
      throw new Error(`Failed to load platform settings: ${error.message}`);
    }

    return (data || []).map((row: any) => ({
      key: row.key,
      value: row.value,
      description: row.description,
      updated_by: row.updated_by,
      updated_at: row.updated_at,
    }));
  },

  /**
   * Updates a platform setting via the admin procedure.
   */
  async updatePlatformSetting(key: string, value: unknown): Promise<{ success: boolean }> {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase client is not configured.');
    }

    const { error } = await supabase.rpc('admin_update_platform_setting', {
      p_key: key,
      p_value: JSON.stringify(value),
    });

    if (error) {
      throw new Error(`Failed to update setting: ${error.message}`);
    }

    return { success: true };
  },
};
