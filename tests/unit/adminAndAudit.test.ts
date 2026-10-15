import { describe, it, expect, beforeEach, vi } from 'vitest';
import { adminService } from '../../src/services/adminService';
import { TEST_USER_STUDENT as DEMO_USER_STUDENT } from '../fixtures/testData';
import { resetTestDb } from '../helpers/mockDb';

vi.mock('../../src/lib/supabase', async () => {
  const { mockSupabase } = await import('../helpers/mockDb');
  return {
    isSupabaseConfigured: true,
    supabase: mockSupabase,
    missingConfigVars: [],
    getSupabaseConfigStatus: () => ({ isConfigured: true, projectUrl: 'https://test.supabase.co', hasPublishableKey: true, missingVariables: [] }),
  };
});

describe('Stage 6: Administrator Governance & Security Audit Trails', () => {
  beforeEach(() => {
    resetTestDb();
  });

  describe('1. Platform Telemetry Metrics', () => {
    it('returns aggregated platform health and usage statistics', async () => {
      const metrics = await adminService.getPlatformMetrics();

      expect(metrics).toBeDefined();
      expect(metrics.total_users).toBeGreaterThan(0);
      expect(metrics.total_teachers).toBeGreaterThan(0);
      expect(metrics.total_students).toBeGreaterThan(0);
      expect(metrics.total_admins).toBeGreaterThan(0);
      expect(metrics.total_quizzes).toBeGreaterThan(0);
      expect(metrics.total_completed_attempts).toBeGreaterThan(0);
    });
  });

  describe('2. User Governance & Role Assignment', () => {
    it('fetches users with role and status filtering', async () => {
      const allUsers = await adminService.getUsers({ role: 'all', status: 'all' });
      expect(allUsers.length).toBeGreaterThanOrEqual(3);

      const teachersOnly = await adminService.getUsers({ role: 'teacher' });
      expect(teachersOnly.every((u) => u.role === 'teacher')).toBe(true);

      const searchResult = await adminService.getUsers({ search: 'Sarah' });
      expect(searchResult.some((u) => u.full_name.includes('Sarah'))).toBe(true);
    });

    it('securely elevates a student to a teacher role and logs an audit entry', async () => {
      const targetUserId = DEMO_USER_STUDENT.id;

      const res = await adminService.updateUserRole(targetUserId, 'teacher');
      expect(res.success).toBe(true);

      const users = await adminService.getUsers({ role: 'teacher' });
      const updatedUser = users.find((u) => u.id === targetUserId);
      expect(updatedUser?.role).toBe('teacher');

      // Verify audit log entry was created
      const auditLogs = await adminService.getAuditEvents({
        eventType: 'SECURITY_ROLE_CHANGE',
      });
      expect(auditLogs.length).toBeGreaterThan(0);
      const log = auditLogs[0]!;
      expect(log.event_type).toBe('SECURITY_ROLE_CHANGE');
      expect(log.entity_id).toBe(targetUserId);
      expect(log.action).toBe('UPDATE_ROLE');
      expect(log.payload.new_role).toBe('teacher');
    });

    it('toggles user account suspension and creates corresponding audit record', async () => {
      const targetUserId = DEMO_USER_STUDENT.id;

      // Suspend
      const suspendRes = await adminService.setUserSuspension(targetUserId, true);
      expect(suspendRes.success).toBe(true);

      let users = await adminService.getUsers({ status: 'suspended' });
      expect(users.some((u) => u.id === targetUserId)).toBe(true);

      // Verify audit
      let auditLogs = await adminService.getAuditEvents({
        eventType: 'USER_STATUS_CHANGE',
      });
      expect(auditLogs.some((l) => l.action === 'SUSPEND_USER')).toBe(true);

      // Reactivate
      const reactivateRes = await adminService.setUserSuspension(targetUserId, false);
      expect(reactivateRes.success).toBe(true);

      users = await adminService.getUsers({ status: 'active' });
      expect(users.some((u) => u.id === targetUserId)).toBe(true);

      auditLogs = await adminService.getAuditEvents({
        eventType: 'USER_STATUS_CHANGE',
      });
      expect(auditLogs.some((l) => l.action === 'ACTIVATE_USER')).toBe(true);
    });
  });

  describe('3. Global Live Room Moderation & Emergency Kill-Switch', () => {
    it('retrieves active live sessions across all instructors', async () => {
      const rooms = await adminService.getActiveRooms();
      expect(rooms.length).toBeGreaterThan(0);
      expect(rooms[0]!.code).toBeDefined();
      expect(rooms[0]!.teacher_name).toBeDefined();
    });

    it('terminates a live room and records emergency kill in audit trail', async () => {
      const roomsBefore = await adminService.getActiveRooms();
      const targetRoom = roomsBefore[0]!;

      const res = await adminService.terminateRoom(targetRoom.id);
      expect(res.success).toBe(true);

      const roomsAfter = await adminService.getActiveRooms();
      expect(roomsAfter.some((r) => r.id === targetRoom.id)).toBe(false);

      const auditLogs = await adminService.getAuditEvents({
        eventType: 'EMERGENCY_ROOM_KILL',
      });
      expect(auditLogs.length).toBeGreaterThan(0);
      expect(auditLogs[0]!.entity_id).toBe(targetRoom.id);
      expect(auditLogs[0]!.payload.room_code).toBe(targetRoom.code);
    });
  });

  describe('4. Platform Settings Governance', () => {
    it('reads and updates platform configuration flags with audit attribution', async () => {
      const initialSettings = await adminService.getPlatformSettings();
      expect(initialSettings.some((s) => s.key === 'maintenance_mode')).toBe(true);

      // Update maintenance mode
      const updateRes = await adminService.updatePlatformSetting('maintenance_mode', true);
      expect(updateRes.success).toBe(true);

      const updatedSettings = await adminService.getPlatformSettings();
      const maintSetting = updatedSettings.find((s) => s.key === 'maintenance_mode');
      expect(maintSetting?.value).toBe(true);

      const auditLogs = await adminService.getAuditEvents({
        eventType: 'PLATFORM_SETTING_CHANGE',
      });
      expect(auditLogs.length).toBeGreaterThan(0);
      expect(auditLogs[0]!.payload.key).toBe('maintenance_mode');
      expect(auditLogs[0]!.payload.value).toBe(true);
    });
  });
});
