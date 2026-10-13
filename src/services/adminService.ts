import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  AdminUserRecord,
  AuditEvent,
  PlatformMetrics,
  PlatformSetting,
  UserRole,
} from '../types';
import { DEMO_USER_ADMIN, DEMO_USER_STUDENT, DEMO_USER_TEACHER } from '../lib/mockData';

// Baseline in-memory storage for offline / dev mock mode
let mockUsers: AdminUserRecord[] = [
  {
    id: DEMO_USER_TEACHER.id,
    email: DEMO_USER_TEACHER.email,
    full_name: DEMO_USER_TEACHER.full_name,
    role: 'teacher',
    school_or_institution: DEMO_USER_TEACHER.school_or_institution,
    is_suspended: false,
    created_at: DEMO_USER_TEACHER.created_at,
    updated_at: DEMO_USER_TEACHER.updated_at,
  },
  {
    id: DEMO_USER_STUDENT.id,
    email: DEMO_USER_STUDENT.email,
    full_name: DEMO_USER_STUDENT.full_name,
    role: 'student',
    school_or_institution: DEMO_USER_STUDENT.school_or_institution,
    is_suspended: false,
    created_at: DEMO_USER_STUDENT.created_at,
    updated_at: DEMO_USER_STUDENT.updated_at,
  },
  {
    id: DEMO_USER_ADMIN.id,
    email: DEMO_USER_ADMIN.email,
    full_name: DEMO_USER_ADMIN.full_name,
    role: 'admin',
    school_or_institution: DEMO_USER_ADMIN.school_or_institution,
    is_suspended: false,
    created_at: DEMO_USER_ADMIN.created_at,
    updated_at: DEMO_USER_ADMIN.updated_at,
  },
  {
    id: 'usr-stud-003',
    email: 'maya.chen@student.edu',
    full_name: 'Maya Chen',
    role: 'student',
    school_or_institution: 'Apex Science Academy',
    is_suspended: false,
    created_at: '2026-09-10T11:00:00Z',
    updated_at: '2026-09-10T11:00:00Z',
  },
  {
    id: 'usr-teach-002',
    email: 'marcus.brody@physics.edu',
    full_name: 'Prof. Marcus Brody',
    role: 'teacher',
    school_or_institution: 'State University',
    is_suspended: true, // Example suspended teacher
    created_at: '2026-08-20T14:00:00Z',
    updated_at: '2026-10-05T09:30:00Z',
  },
];

let mockAuditEvents: AuditEvent[] = [
  {
    id: 'aud-001',
    actor_id: DEMO_USER_ADMIN.id,
    actor_email: DEMO_USER_ADMIN.email,
    event_type: 'SECURITY_ROLE_CHANGE',
    entity_name: 'profiles',
    entity_id: 'usr-teach-002',
    action: 'UPDATE_ROLE',
    payload: { old_role: 'student', new_role: 'teacher' },
    ip_address: '127.0.0.1',
    created_at: '2026-10-12T10:15:00Z',
  },
  {
    id: 'aud-002',
    actor_id: DEMO_USER_ADMIN.id,
    actor_email: DEMO_USER_ADMIN.email,
    event_type: 'USER_STATUS_CHANGE',
    entity_name: 'profiles',
    entity_id: 'usr-teach-002',
    action: 'SUSPEND_USER',
    payload: { is_suspended: true, reason: 'Pending credential review' },
    ip_address: '127.0.0.1',
    created_at: '2026-10-12T10:20:00Z',
  },
  {
    id: 'aud-003',
    actor_id: DEMO_USER_TEACHER.id,
    actor_email: DEMO_USER_TEACHER.email,
    event_type: 'ROOM_CREATED',
    entity_name: 'live_sessions',
    entity_id: 'sess-demo-001',
    action: 'CREATE_ROOM',
    payload: { room_code: 'BIO991', mode: 'student_paced' },
    ip_address: '192.168.1.15',
    created_at: '2026-10-13T14:00:00Z',
  },
  {
    id: 'aud-004',
    actor_id: DEMO_USER_TEACHER.id,
    actor_email: DEMO_USER_TEACHER.email,
    event_type: 'SESSION_RESULTS_RELEASED',
    entity_name: 'live_sessions',
    entity_id: 'sess-demo-001',
    action: 'RELEASE_RESULTS',
    payload: { is_released: true },
    ip_address: '192.168.1.15',
    created_at: '2026-10-13T15:30:00Z',
  },
];

let mockPlatformSettings: PlatformSetting[] = [
  {
    key: 'maintenance_mode',
    value: false,
    description: 'Toggle platform-wide maintenance mode to restrict non-admin access',
    updated_at: '2026-10-01T00:00:00Z',
  },
  {
    key: 'allow_guest_join',
    value: true,
    description: 'Allow anonymous/guest students to join live rooms using PINs',
    updated_at: '2026-10-01T00:00:00Z',
  },
  {
    key: 'max_room_duration_hours',
    value: 4,
    description: 'Maximum permitted duration for live classroom assessment sessions',
    updated_at: '2026-10-01T00:00:00Z',
  },
  {
    key: 'storage_upload_max_mb',
    value: 5,
    description: 'Maximum file size in megabytes for teacher asset uploads',
    updated_at: '2026-10-01T00:00:00Z',
  },
  {
    key: 'require_email_verification',
    value: false,
    description: 'Enforce verified email before teacher role can author quizzes',
    updated_at: '2026-10-01T00:00:00Z',
  },
];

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

let mockActiveRooms: ActiveRoomModerationItem[] = [
  {
    id: 'sess-demo-001',
    code: 'BIO991',
    quiz_id: 'qz-001',
    quiz_title: 'Cellular Respiration & Krebs Cycle Mastery',
    teacher_id: DEMO_USER_TEACHER.id,
    teacher_name: DEMO_USER_TEACHER.full_name,
    teacher_email: DEMO_USER_TEACHER.email,
    participants_count: 5,
    mode: 'student_paced',
    status: 'active',
    started_at: '2026-10-13T14:00:00Z',
  },
  {
    id: 'sess-mod-002',
    code: 'PHY204',
    quiz_id: 'qz-002',
    quiz_title: 'Classical Mechanics & Optics',
    teacher_id: 'usr-teach-003',
    teacher_name: 'Dr. Alan Grant',
    teacher_email: 'alan.grant@paleo.edu',
    participants_count: 18,
    mode: 'teacher_paced',
    status: 'active',
    started_at: '2026-10-13T14:30:00Z',
  },
];

export const adminService = {
  /**
   * Retrieves high-level platform telemetry metrics.
   */
  async getPlatformMetrics(): Promise<PlatformMetrics> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.rpc('admin_get_platform_metrics');
        if (!error && data) {
          return (data as unknown) as PlatformMetrics;
        }
      } catch (err) {
        console.warn('Falling back to local metrics:', err);
      }
    }

    return {
      total_users: mockUsers.length + 1243,
      total_teachers: mockUsers.filter((u) => u.role === 'teacher').length + 140,
      total_students: mockUsers.filter((u) => u.role === 'student').length + 1100,
      total_admins: mockUsers.filter((u) => u.role === 'admin').length + 3,
      active_live_rooms: mockActiveRooms.filter((r) => r.status === 'active').length,
      total_quizzes: 342,
      total_completed_attempts: 4890,
      total_audit_events: mockAuditEvents.length + 512,
    };
  },

  /**
   * Retrieves all users with filtering.
   */
  async getUsers(filter?: {
    role?: UserRole | 'all';
    status?: 'all' | 'active' | 'suspended';
    search?: string;
  }): Promise<AdminUserRecord[]> {
    if (isSupabaseConfigured) {
      try {
        let query = supabase.from('profiles').select('*');
        if (filter?.role && filter.role !== 'all') {
          query = query.eq('role', filter.role);
        }
        if (filter?.status && filter.status !== 'all') {
          query = query.eq('is_suspended' as any, filter.status === 'suspended');
        }
        if (filter?.search) {
          query = query.or(
            `full_name.ilike.%${filter.search}%,email.ilike.%${filter.search}%`
          );
        }
        const { data, error } = await query.order('created_at', { ascending: false });
        if (!error && data) {
          return data.map((d: any) => ({
            id: d.id,
            email: d.email,
            full_name: d.full_name,
            role: d.role as UserRole,
            school_or_institution: d.school_or_institution,
            is_suspended: !!d.is_suspended,
            created_at: d.created_at,
            updated_at: d.updated_at,
          }));
        }
      } catch (err) {
        console.warn('Falling back to local user list:', err);
      }
    }

    let result = [...mockUsers];
    if (filter?.role && filter.role !== 'all') {
      result = result.filter((u) => u.role === filter.role);
    }
    if (filter?.status && filter.status !== 'all') {
      result = result.filter((u) =>
        filter.status === 'suspended' ? u.is_suspended : !u.is_suspended
      );
    }
    if (filter?.search) {
      const q = filter.search.toLowerCase();
      result = result.filter(
        (u) =>
          u.full_name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.school_or_institution && u.school_or_institution.toLowerCase().includes(q))
      );
    }
    return result;
  },

  /**
   * Securely assigns a user role (Admin only).
   */
  async updateUserRole(targetUserId: string, newRole: UserRole): Promise<{ success: boolean }> {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.rpc('admin_set_user_role', {
          p_target_user_id: targetUserId,
          p_new_role: newRole,
        });
        if (error) throw error;
        return { success: true };
      } catch (err) {
        console.warn('Remote role assignment failed, fallback to local store:', err);
      }
    }

    const user = mockUsers.find((u) => u.id === targetUserId);
    if (!user) throw new Error(`User ${targetUserId} not found.`);

    const oldRole = user.role;
    user.role = newRole;
    user.updated_at = new Date().toISOString();

    await this.logAuditEvent({
      eventType: 'SECURITY_ROLE_CHANGE',
      entityName: 'profiles',
      entityId: targetUserId,
      action: 'UPDATE_ROLE',
      payload: { old_role: oldRole, new_role: newRole, target_email: user.email },
    });

    return { success: true };
  },

  /**
   * Toggles a user's suspension status.
   */
  async setUserSuspension(
    targetUserId: string,
    isSuspended: boolean
  ): Promise<{ success: boolean }> {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.rpc('admin_set_user_status', {
          p_target_user_id: targetUserId,
          p_is_suspended: isSuspended,
        });
        if (error) throw error;
        return { success: true };
      } catch (err) {
        console.warn('Remote suspension toggle failed, fallback to local store:', err);
      }
    }

    const user = mockUsers.find((u) => u.id === targetUserId);
    if (!user) throw new Error(`User ${targetUserId} not found.`);

    user.is_suspended = isSuspended;
    user.updated_at = new Date().toISOString();

    await this.logAuditEvent({
      eventType: 'USER_STATUS_CHANGE',
      entityName: 'profiles',
      entityId: targetUserId,
      action: isSuspended ? 'SUSPEND_USER' : 'ACTIVATE_USER',
      payload: { target_email: user.email, is_suspended: isSuspended },
    });

    return { success: true };
  },

  /**
   * Retrieves active rooms across all instructors for global moderation.
   */
  async getActiveRooms(): Promise<ActiveRoomModerationItem[]> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('live_sessions')
          .select('id, room_code, quiz_id, teacher_id, mode, status, started_at')
          .in('status', ['waiting', 'active']);

        if (!error && data) {
          return data.map((d: any) => ({
            id: d.id,
            code: d.room_code,
            quiz_id: d.quiz_id,
            quiz_title: 'Live Assessment Session',
            teacher_id: d.teacher_id,
            teacher_name: 'Instructor',
            teacher_email: 'instructor@school.edu',
            participants_count: 0,
            mode: d.mode,
            status: d.status,
            started_at: d.started_at || new Date().toISOString(),
          }));
        }
      } catch (err) {
        console.warn('Fallback to local rooms:', err);
      }
    }

    return [...mockActiveRooms];
  },

  /**
   * Terminates a live room immediately via emergency administrative kill-switch.
   */
  async terminateRoom(sessionId: string): Promise<{ success: boolean }> {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.rpc('admin_terminate_session', {
          p_session_id: sessionId,
        });
        if (error) throw error;
        return { success: true };
      } catch (err) {
        console.warn('Remote room termination failed, fallback to local store:', err);
      }
    }

    const roomIndex = mockActiveRooms.findIndex((r) => r.id === sessionId);
    if (roomIndex !== -1) {
      const room = mockActiveRooms[roomIndex];
      if (room) {
        mockActiveRooms.splice(roomIndex, 1);

        await this.logAuditEvent({
          eventType: 'EMERGENCY_ROOM_KILL',
          entityName: 'live_sessions',
          entityId: sessionId,
          action: 'TERMINATE_SESSION',
          payload: { room_code: room.code, teacher_id: room.teacher_id },
        });
      }
    }

    return { success: true };
  },

  /**
   * Queries immutable audit event records.
   */
  async getAuditEvents(filter?: {
    eventType?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<AuditEvent[]> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.rpc('get_audit_events', {
          p_limit: filter?.limit || 50,
          p_offset: filter?.offset || 0,
          p_event_type: filter?.eventType || null,
          p_search: filter?.search || null,
        });
        if (!error && data) {
          return data as unknown as AuditEvent[];
        }
      } catch (err) {
        console.warn('Fallback to local audit events:', err);
      }
    }

    let result = [...mockAuditEvents];
    if (filter?.eventType && filter.eventType !== 'all') {
      result = result.filter((e) => e.event_type === filter.eventType);
    }
    if (filter?.search) {
      const q = filter.search.toLowerCase();
      result = result.filter(
        (e) =>
          (e.actor_email && e.actor_email.toLowerCase().includes(q)) ||
          e.action.toLowerCase().includes(q) ||
          e.entity_name.toLowerCase().includes(q)
      );
    }
    return result.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  /**
   * Appends an audit event to the record log.
   */
  async logAuditEvent(params: {
    eventType: string;
    entityName: string;
    entityId: string;
    action: string;
    payload?: Record<string, unknown>;
  }): Promise<AuditEvent> {
    const newEntry: AuditEvent = {
      id: `aud-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      actor_id: DEMO_USER_ADMIN.id,
      actor_email: DEMO_USER_ADMIN.email,
      event_type: params.eventType,
      entity_name: params.entityName,
      entity_id: params.entityId,
      action: params.action,
      payload: params.payload || {},
      ip_address: '127.0.0.1',
      created_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured) {
      try {
        await supabase.rpc('log_audit_event', {
          p_event_type: params.eventType,
          p_entity_name: params.entityName,
          p_entity_id: params.entityId,
          p_action: params.action,
          p_payload: (params.payload || {}) as any,
        });
      } catch (err) {
        console.warn('Remote audit logging failed, appended to local store:', err);
      }
    }

    mockAuditEvents.unshift(newEntry);
    return newEntry;
  },

  /**
   * Retrieves platform-wide configuration settings.
   */
  async getPlatformSettings(): Promise<PlatformSetting[]> {
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.from('platform_settings').select('*');
        if (!error && data) {
          return (data as unknown) as PlatformSetting[];
        }
      } catch (err) {
        console.warn('Fallback to local platform settings:', err);
      }
    }

    return [...mockPlatformSettings];
  },

  /**
   * Updates a platform setting.
   */
  async updatePlatformSetting(key: string, value: unknown): Promise<{ success: boolean }> {
    if (isSupabaseConfigured) {
      try {
        const { error } = await supabase.rpc('admin_update_platform_setting', {
          p_key: key,
          p_value: value as any,
        });
        if (error) throw error;
        return { success: true };
      } catch (err) {
        console.warn('Remote setting update failed, fallback to local store:', err);
      }
    }

    const setting = mockPlatformSettings.find((s) => s.key === key);
    if (setting) {
      setting.value = value;
      setting.updated_at = new Date().toISOString();
    } else {
      mockPlatformSettings.push({
        key,
        value,
        updated_at: new Date().toISOString(),
      });
    }

    await this.logAuditEvent({
      eventType: 'PLATFORM_SETTING_CHANGE',
      entityName: 'platform_settings',
      entityId: key,
      action: 'UPDATE_SETTING',
      payload: { key, value },
    });

    return { success: true };
  },

  /**
   * Helper to expose memory store for testing.
   */
  _getMemoryStore() {
    return {
      users: mockUsers,
      auditEvents: mockAuditEvents,
      platformSettings: mockPlatformSettings,
      activeRooms: mockActiveRooms,
    };
  },

  /**
   * Helper to reset memory store for test isolation.
   */
  _resetMemoryStore() {
    mockUsers = [
      {
        id: DEMO_USER_TEACHER.id,
        email: DEMO_USER_TEACHER.email,
        full_name: DEMO_USER_TEACHER.full_name,
        role: 'teacher',
        school_or_institution: DEMO_USER_TEACHER.school_or_institution,
        is_suspended: false,
        created_at: DEMO_USER_TEACHER.created_at,
        updated_at: DEMO_USER_TEACHER.updated_at,
      },
      {
        id: DEMO_USER_STUDENT.id,
        email: DEMO_USER_STUDENT.email,
        full_name: DEMO_USER_STUDENT.full_name,
        role: 'student',
        school_or_institution: DEMO_USER_STUDENT.school_or_institution,
        is_suspended: false,
        created_at: DEMO_USER_STUDENT.created_at,
        updated_at: DEMO_USER_STUDENT.updated_at,
      },
      {
        id: DEMO_USER_ADMIN.id,
        email: DEMO_USER_ADMIN.email,
        full_name: DEMO_USER_ADMIN.full_name,
        role: 'admin',
        school_or_institution: DEMO_USER_ADMIN.school_or_institution,
        is_suspended: false,
        created_at: DEMO_USER_ADMIN.created_at,
        updated_at: DEMO_USER_ADMIN.updated_at,
      },
    ];
    mockAuditEvents = [];
  },
};
