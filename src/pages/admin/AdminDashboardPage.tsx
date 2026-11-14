import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Shield,
  Users,
  Radio,
  Database,
  Search,
  Sliders,
  AlertTriangle,
  CheckCircle2,
  Lock,
  UploadCloud,
  Eye,
  RefreshCw,
  FileText,
  UserCheck,
  UserX,
} from 'lucide-react';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Spinner } from '../../components/common/Spinner';
import { isSupabaseConfigured } from '../../lib/supabase';
import {
  adminService,
  ActiveRoomModerationItem,
} from '../../services/adminService';
import { storageService } from '../../services/storageService';
import {
  AdminUserRecord,
  AuditEvent,
  PlatformMetrics,
  PlatformSetting,
  UserRole,
} from '../../types';

export const AdminDashboardPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // Tab routing: '/admin' (overview), '/admin/users', '/admin/audit', '/admin/settings'
  const activeTab = location.pathname.includes('/users')
    ? 'users'
    : location.pathname.includes('/audit')
    ? 'audit'
    : location.pathname.includes('/settings')
    ? 'settings'
    : 'overview';

  // State
  const [metrics, setMetrics] = useState<PlatformMetrics | null>(null);
  const [activeRooms, setActiveRooms] = useState<ActiveRoomModerationItem[]>([]);
  const [userList, setUserList] = useState<AdminUserRecord[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [settings, setSettings] = useState<PlatformSetting[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // User Filter State
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<UserRole | 'all'>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  // Audit Filter State
  const [auditSearch, setAuditSearch] = useState('');
  const [auditTypeFilter, setAuditTypeFilter] = useState('all');

  // Role Assignment Modal State
  const [roleModalUser, setRoleModalUser] = useState<AdminUserRecord | null>(null);
  const [selectedRole, setSelectedRole] = useState<UserRole>('student');
  const [isUpdatingRole, setIsUpdatingRole] = useState(false);

  // Audit Inspect Modal State
  const [inspectAudit, setInspectAudit] = useState<AuditEvent | null>(null);

  // Storage Test State
  const [testImageFile, setTestImageFile] = useState<File | null>(null);
  const [testUploadResult, setTestUploadResult] = useState<string | null>(null);
  const [isUploadingTestImage, setIsUploadingTestImage] = useState(false);

  // Load all initial admin data
  const loadAdminData = async () => {
    try {
      setLoading(true);
      const [metricsData, roomsData, usersData, auditsData, settingsData] = await Promise.all([
        adminService.getPlatformMetrics(),
        adminService.getActiveRooms(),
        adminService.getUsers({
          role: userRoleFilter,
          status: userStatusFilter,
          search: userSearch,
        }),
        adminService.getAuditEvents({
          eventType: auditTypeFilter,
          search: auditSearch,
        }),
        adminService.getPlatformSettings(),
      ]);

      setMetrics(metricsData);
      setActiveRooms(roomsData);
      setUserList(usersData);
      setAuditEvents(auditsData);
      setSettings(settingsData);
    } catch (err: unknown) {
      console.error('Failed to load admin telemetry:', err);
      setActionError('Error synchronizing admin dashboard records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [userRoleFilter, userStatusFilter, auditTypeFilter]);

  // Handle Search Submissions
  const handleUserSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const filteredUsers = await adminService.getUsers({
      role: userRoleFilter,
      status: userStatusFilter,
      search: userSearch,
    });
    setUserList(filteredUsers);
  };

  const handleAuditSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const filteredAudits = await adminService.getAuditEvents({
      eventType: auditTypeFilter,
      search: auditSearch,
    });
    setAuditEvents(filteredAudits);
  };

  // Terminate Live Room (Emergency Kill-Switch)
  const handleTerminateRoom = async (sessionId: string, code: string) => {
    if (!window.confirm(`Are you sure you want to terminate live room ${code}? This will immediately lock the session and disconnect active students.`)) {
      return;
    }
    try {
      await adminService.terminateRoom(sessionId);
      setActiveRooms((prev) => prev.filter((r) => r.id !== sessionId));
      setActionSuccess(`Room ${code} was terminated successfully.`);
      const updatedMetrics = await adminService.getPlatformMetrics();
      setMetrics(updatedMetrics);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to terminate room.';
      setActionError(msg);
    }
  };

  // Toggle User Suspension
  const handleToggleSuspension = async (user: AdminUserRecord) => {
    const nextStatus = !user.is_suspended;
    const confirmMsg = nextStatus
      ? `Suspend user ${user.full_name} (${user.email})? They will be locked out of examinations.`
      : `Reactivate account for ${user.full_name}?`;

    if (!window.confirm(confirmMsg)) return;

    try {
      await adminService.setUserSuspension(user.id, nextStatus);
      setUserList((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, is_suspended: nextStatus } : u))
      );
      setActionSuccess(`User ${user.email} status updated to ${nextStatus ? 'SUSPENDED' : 'ACTIVE'}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to modify suspension status.';
      setActionError(msg);
    }
  };

  // Open Role Assignment Modal
  const handleOpenRoleModal = (user: AdminUserRecord) => {
    setRoleModalUser(user);
    setSelectedRole(user.role);
  };

  // Save New Role
  const handleSaveRole = async () => {
    if (!roleModalUser) return;
    try {
      setIsUpdatingRole(true);
      await adminService.updateUserRole(roleModalUser.id, selectedRole);
      setUserList((prev) =>
        prev.map((u) => (u.id === roleModalUser.id ? { ...u, role: selectedRole } : u))
      );
      setActionSuccess(`Role for ${roleModalUser.email} changed to ${selectedRole.toUpperCase()}.`);
      setRoleModalUser(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Role assignment failed.';
      setActionError(msg);
    } finally {
      setIsUpdatingRole(false);
    }
  };

  // Toggle Platform Setting
  const handleToggleSetting = async (key: string, currentValue: unknown) => {
    try {
      const nextValue = !currentValue;
      await adminService.updatePlatformSetting(key, nextValue);
      setSettings((prev) =>
        prev.map((s) => (s.key === key ? { ...s, value: nextValue } : s))
      );
      setActionSuccess(`Setting '${key}' updated to ${nextValue ? 'ENABLED' : 'DISABLED'}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Setting update failed.';
      setActionError(msg);
    }
  };

  // Handle Storage Test Upload
  const handleStorageTestUpload = async () => {
    if (!testImageFile) return;
    try {
      setIsUploadingTestImage(true);
      setTestUploadResult(null);
      const res = await storageService.uploadQuizImage(testImageFile, 'admin-tester');
      setTestUploadResult(res.publicUrl);
      setActionSuccess('Supabase Storage verification succeeded! Asset uploaded cleanly.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Storage upload test failed.';
      setActionError(msg);
    } finally {
      setIsUploadingTestImage(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header & Quick Sync */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-navy-950 dark:text-white flex items-center gap-2">
              <Shield className="h-7 w-7 text-brand-600 dark:text-brand-400" />
              <span>System Oversight &amp; Governance</span>
            </h1>
            <p className="text-sm text-navy-500 dark:text-navy-400 mt-1">
              Authoritative security auditing, role delegation, live room moderation, and platform settings.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={loadAdminData}
              disabled={loading}
              className="flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Records</span>
            </Button>
          </div>
        </div>

        {/* Global Notifications */}
        {actionSuccess && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-medium flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{actionSuccess}</span>
            </div>
            <button
              onClick={() => setActionSuccess(null)}
              className="text-emerald-700 hover:text-emerald-950 dark:hover:text-white"
              aria-label="Dismiss alert"
            >
              &times;
            </button>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-medium flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{actionError}</span>
            </div>
            <button
              onClick={() => setActionError(null)}
              className="text-rose-700 hover:text-rose-950 dark:hover:text-white"
              aria-label="Dismiss error"
            >
              &times;
            </button>
          </div>
        )}

        {/* System Health Metric Row */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Card hoverEffect>
            <CardContent className="flex flex-col items-start gap-2 p-3.5 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="icon-3d-orb h-10 w-10 shrink-0 rounded-2xl bg-gradient-to-b from-navy-50 to-navy-100 text-navy-800 dark:from-navy-800 dark:to-navy-900 dark:text-navy-200 border border-navy-200/80 dark:border-navy-700 flex items-center justify-center sm:h-12 sm:w-12">
                <Users className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-bold text-navy-500 uppercase sm:text-xs">Registered Users</p>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-0.5">
                  {metrics?.total_users?.toLocaleString() ?? '...'}
                </h4>
                <p className="text-[11px] text-navy-400 mt-0.5">
                  {metrics?.total_teachers ?? 0} Teachers · {metrics?.total_students ?? 0} Students
                </p>
              </div>
            </CardContent>
          </Card>

          <Card hoverEffect>
            <CardContent className="flex flex-col items-start gap-2 p-3.5 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="icon-3d-orb h-10 w-10 shrink-0 rounded-2xl bg-gradient-to-b from-brand-50 to-brand-100/80 text-brand-600 dark:from-brand-950 dark:to-brand-900/60 dark:text-brand-400 border border-brand-200/80 dark:border-brand-800 flex items-center justify-center sm:h-12 sm:w-12">
                <Radio className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-bold text-navy-500 uppercase sm:text-xs">Active Live Rooms</p>
                <h4 className="text-2xl font-extrabold tracking-tight text-navy-950 dark:text-white mt-0.5">
                  {metrics?.active_live_rooms ?? activeRooms.length}
                </h4>
                <p className="text-[11px] text-navy-400 mt-0.5">
                  {metrics?.total_completed_attempts?.toLocaleString() ?? 0} Attempts Recorded
                </p>
              </div>
            </CardContent>
          </Card>

          <Card hoverEffect>
            <CardContent className="flex flex-col items-start gap-2 p-3.5 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="icon-3d-orb h-10 w-10 shrink-0 rounded-2xl bg-gradient-to-b from-teal-50 to-teal-100/80 text-teal-600 dark:from-teal-950 dark:to-teal-900/60 dark:text-teal-400 border border-teal-200/80 dark:border-teal-800 flex items-center justify-center sm:h-12 sm:w-12">
                <Database className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-bold text-navy-500 uppercase sm:text-xs">Backend Storage</p>
                <h4 className="text-sm font-bold text-navy-900 dark:text-white mt-1">
                  {isSupabaseConfigured ? 'Connected (Supabase)' : 'Offline / Standby'}
                </h4>
                <p className="text-[11px] text-teal-600 dark:text-teal-400 mt-0.5">
                  Bucket: quiz-assets (5 MB)
                </p>
              </div>
            </CardContent>
          </Card>

          <Card hoverEffect>
            <CardContent className="flex flex-col items-start gap-2 p-3.5 min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-4 sm:p-5">
              <div className="icon-3d-orb h-10 w-10 shrink-0 rounded-2xl bg-gradient-to-b from-emerald-50 to-emerald-100/80 text-emerald-600 dark:from-emerald-950 dark:to-emerald-900/60 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800 flex items-center justify-center sm:h-12 sm:w-12">
                <Shield className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-[11px] font-bold text-navy-500 uppercase sm:text-xs">Security Audit Log</p>
                <h4 className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  {metrics?.total_audit_events ?? auditEvents.length} Events Logged
                </h4>
                <p className="text-[11px] text-navy-400 mt-0.5">
                  Immutable PostgreSQL Audit Trail
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Tab Selection Bar */}
        <div className="no-scrollbar flex overflow-x-auto border-b border-navy-200 dark:border-navy-800 space-x-2">
          <button
            onClick={() => navigate('/admin')}
            className={`min-h-11 shrink-0 whitespace-nowrap pb-3 px-3 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
              activeTab === 'overview'
                ? 'border-brand-600 text-brand-600 dark:text-brand-400'
                : 'border-transparent text-navy-500 hover:text-navy-900 dark:text-navy-400 dark:hover:text-white'
            }`}
          >
            <Radio className="h-4 w-4" />
            <span>Live Rooms &amp; Moderation</span>
          </button>

          <button
            onClick={() => navigate('/admin/users')}
            className={`min-h-11 shrink-0 whitespace-nowrap pb-3 px-3 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
              activeTab === 'users'
                ? 'border-brand-600 text-brand-600 dark:text-brand-400'
                : 'border-transparent text-navy-500 hover:text-navy-900 dark:text-navy-400 dark:hover:text-white'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>User Governance</span>
          </button>

          <button
            onClick={() => navigate('/admin/audit')}
            className={`min-h-11 shrink-0 whitespace-nowrap pb-3 px-3 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
              activeTab === 'audit'
                ? 'border-brand-600 text-brand-600 dark:text-brand-400'
                : 'border-transparent text-navy-500 hover:text-navy-900 dark:text-navy-400 dark:hover:text-white'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Security Audit Logs</span>
          </button>

          <button
            onClick={() => navigate('/admin/settings')}
            className={`min-h-11 shrink-0 whitespace-nowrap pb-3 px-3 text-sm font-semibold transition-colors flex items-center gap-2 border-b-2 ${
              activeTab === 'settings'
                ? 'border-brand-600 text-brand-600 dark:text-brand-400'
                : 'border-transparent text-navy-500 hover:text-navy-900 dark:text-navy-400 dark:hover:text-white'
            }`}
          >
            <Sliders className="h-4 w-4" />
            <span>Platform &amp; Storage Settings</span>
          </button>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: OVERVIEW & ACTIVE ROOM MODERATION */}
        {/* ========================================================================= */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <CardTitle>Global Live Room Moderation</CardTitle>
                  <p className="text-xs text-navy-500 dark:text-navy-400 mt-0.5">
                    Live active assessment rooms across all teachers. You can inspect or terminate disruptive sessions.
                  </p>
                </div>
                <Badge variant="teal">{activeRooms.length} Rooms Active</Badge>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-left text-sm" aria-label="Active classroom sessions">
                  <thead className="bg-navy-50 dark:bg-navy-900 text-xs font-bold text-navy-500 border-b border-navy-200 dark:border-navy-800">
                    <tr>
                      <th className="py-3 px-4">Room PIN</th>
                      <th className="py-3 px-4">Quiz Title</th>
                      <th className="py-3 px-4">Instructor</th>
                      <th className="py-3 px-4">Participants</th>
                      <th className="py-3 px-4">Delivery Mode</th>
                      <th className="py-3 px-4 text-right">Emergency Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-navy-100 dark:divide-navy-800 text-xs font-medium">
                    {activeRooms.map((room) => (
                      <tr key={room.id} className="hover:bg-navy-50/50 dark:hover:bg-navy-900/40">
                        <td className="py-3 px-4 font-mono font-bold text-brand-600 dark:text-brand-400">
                          {room.code}
                        </td>
                        <td className="py-3 px-4 font-medium text-navy-900 dark:text-white">
                          {room.quiz_title}
                        </td>
                        <td className="py-3 px-4">
                          <span className="block font-semibold text-navy-900 dark:text-white">
                            {room.teacher_name}
                          </span>
                          <span className="text-[11px] text-navy-400">{room.teacher_email}</span>
                        </td>
                        <td className="py-3 px-4 font-semibold text-navy-700 dark:text-navy-300">
                          {room.participants_count} connected
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="teal">{room.mode.replace('_', ' ')}</Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleTerminateRoom(room.id, room.code)}
                            aria-label={`Terminate room ${room.code}`}
                          >
                            Terminate Room
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {activeRooms.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-navy-400">
                          No active sessions.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: USER GOVERNANCE & ROLE MANAGEMENT */}
        {/* ========================================================================= */}
        {activeTab === 'users' && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <CardTitle>User Governance &amp; Privilege Delegation</CardTitle>
                    <p className="text-xs text-navy-500 dark:text-navy-400 mt-0.5">
                      Secure role assignment (admin, teacher, student) and account suspension controls.
                    </p>
                  </div>
                  {/* Filter & Search Bar */}
                  <form onSubmit={handleUserSearchSubmit} className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 absolute left-2.5 top-3 text-navy-400" />
                      <input
                        type="text"
                        placeholder="Search by name, email..."
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-navy-900 dark:text-white"
                      />
                    </div>
                    <select
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value as any)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-navy-900 dark:text-white"
                    >
                      <option value="all">All Roles</option>
                      <option value="admin">Admins</option>
                      <option value="teacher">Teachers</option>
                      <option value="student">Students</option>
                    </select>
                    <select
                      value={userStatusFilter}
                      onChange={(e) => setUserStatusFilter(e.target.value as any)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-navy-900 dark:text-white"
                    >
                      <option value="all">All Statuses</option>
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </select>
                    <Button type="submit" size="sm" variant="secondary">
                      Filter
                    </Button>
                  </form>
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-left text-sm" aria-label="User governance directory">
                  <thead className="bg-navy-50 dark:bg-navy-900 text-xs font-bold text-navy-500 border-b border-navy-200 dark:border-navy-800">
                    <tr>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Institution</th>
                      <th className="py-3 px-4">Assigned Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Joined</th>
                      <th className="py-3 px-4 text-right">Administrative Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-navy-100 dark:divide-navy-800 text-xs font-medium">
                    {userList.map((u) => (
                      <tr key={u.id} className="hover:bg-navy-50/50 dark:hover:bg-navy-900/40">
                        <td className="py-3 px-4">
                          <span className="font-bold text-navy-900 dark:text-white block">
                            {u.full_name}
                          </span>
                          <span className="text-[11px] text-navy-400">{u.email}</span>
                        </td>
                        <td className="py-3 px-4 text-navy-600 dark:text-navy-400">
                          {u.school_or_institution || '—'}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={
                              u.role === 'admin'
                                ? 'danger'
                                : u.role === 'teacher'
                                ? 'teal'
                                : 'navy'
                            }
                          >
                            {u.role.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant={u.is_suspended ? 'danger' : 'success'}>
                            {u.is_suspended ? 'SUSPENDED' : 'ACTIVE'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-navy-500">
                          {new Date(u.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right space-x-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenRoleModal(u)}
                            aria-label={`Change role for ${u.full_name}`}
                          >
                            Assign Role
                          </Button>
                          <Button
                            variant={u.is_suspended ? 'secondary' : 'danger'}
                            size="sm"
                            onClick={() => handleToggleSuspension(u)}
                            aria-label={`${u.is_suspended ? 'Activate' : 'Suspend'} ${u.full_name}`}
                          >
                            {u.is_suspended ? (
                              <span className="flex items-center gap-1">
                                <UserCheck className="h-3 w-3" /> Activate
                              </span>
                            ) : (
                              <span className="flex items-center gap-1">
                                <UserX className="h-3 w-3" /> Suspend
                              </span>
                            )}
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {userList.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-navy-400">
                          No registered users or activity to display.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: IMMUTABLE SECURITY AUDIT LOGS */}
        {/* ========================================================================= */}
        {activeTab === 'audit' && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Lock className="h-4 w-4 text-emerald-600" />
                      <span>Security &amp; Operational Audit Trail</span>
                    </CardTitle>
                    <p className="text-xs text-navy-500 dark:text-navy-400 mt-0.5">
                      Immutable record of privileged operations, role changes, emergency room terminations, and setting updates.
                    </p>
                  </div>
                  {/* Search and Filter */}
                  <form onSubmit={handleAuditSearchSubmit} className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 absolute left-2.5 top-3 text-navy-400" />
                      <input
                        type="text"
                        placeholder="Search audit trail..."
                        value={auditSearch}
                        onChange={(e) => setAuditSearch(e.target.value)}
                        className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-navy-900 dark:text-white"
                      />
                    </div>
                    <select
                      value={auditTypeFilter}
                      onChange={(e) => setAuditTypeFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-navy-900 dark:text-white"
                    >
                      <option value="all">All Events</option>
                      <option value="SECURITY_ROLE_CHANGE">Role Changes</option>
                      <option value="USER_STATUS_CHANGE">User Suspensions</option>
                      <option value="EMERGENCY_ROOM_KILL">Room Terminations</option>
                      <option value="PLATFORM_SETTING_CHANGE">Setting Changes</option>
                      <option value="ROOM_CREATED">Room Launches</option>
                      <option value="SESSION_RESULTS_RELEASED">Result Releases</option>
                    </select>
                    <Button type="submit" size="sm" variant="secondary">
                      Filter
                    </Button>
                  </form>
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-left text-sm" aria-label="Security audit trail">
                  <thead className="bg-navy-50 dark:bg-navy-900 text-xs font-bold text-navy-500 border-b border-navy-200 dark:border-navy-800">
                    <tr>
                      <th className="py-3 px-4">Timestamp (UTC)</th>
                      <th className="py-3 px-4">Event Type</th>
                      <th className="py-3 px-4">Actor</th>
                      <th className="py-3 px-4">Target Entity</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-navy-100 dark:divide-navy-800 text-xs font-medium">
                    {auditEvents.map((evt) => (
                      <tr key={evt.id} className="hover:bg-navy-50/50 dark:hover:bg-navy-900/40">
                        <td className="py-3 px-4 font-mono text-[11px] text-navy-600 dark:text-navy-400">
                          {new Date(evt.created_at).toLocaleString()}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={
                              evt.event_type.includes('SECURITY') || evt.event_type.includes('KILL')
                                ? 'danger'
                                : evt.event_type.includes('CHANGE')
                                ? 'warning'
                                : 'teal'
                            }
                          >
                            {evt.event_type}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-navy-900 dark:text-white">
                          {evt.actor_email || 'System Trigger'}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-navy-500">
                          {evt.entity_name} ({evt.entity_id || '—'})
                        </td>
                        <td className="py-3 px-4 font-semibold text-navy-800 dark:text-navy-200">
                          {evt.action}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setInspectAudit(evt)}
                            aria-label={`Inspect payload for audit event ${evt.id}`}
                          >
                            <Eye className="h-3 w-3 mr-1" />
                            Inspect
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {auditEvents.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-navy-400">
                          No audit events recorded under this filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: PLATFORM SETTINGS & STORAGE GOVERNANCE */}
        {/* ========================================================================= */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            {/* Platform Feature Flags */}
            <Card>
              <CardHeader>
                <CardTitle>Platform Feature Flags &amp; Policies</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {settings.map((setting) => (
                  <div
                    key={setting.key}
                    className="p-4 rounded-xl border border-navy-200 dark:border-navy-800 flex items-center justify-between bg-white dark:bg-navy-900"
                  >
                    <div>
                      <h4 className="text-sm font-bold text-navy-900 dark:text-white capitalize">
                        {setting.key.replace(/_/g, ' ')}
                      </h4>
                      <p className="text-xs text-navy-500 dark:text-navy-400 mt-0.5">
                        {setting.description || 'Configurable system-wide parameter.'}
                      </p>
                    </div>
                    {typeof setting.value === 'boolean' ? (
                      <Button
                        variant={setting.value ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => handleToggleSetting(setting.key, setting.value)}
                      >
                        {setting.value ? 'Enabled' : 'Disabled'}
                      </Button>
                    ) : (
                      <Badge variant="navy">{String(setting.value)}</Badge>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Supabase Storage Verification & Tester */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UploadCloud className="h-5 w-5 text-teal-600" />
                  <span>Supabase Storage Diagnostic &amp; Asset Tester</span>
                </CardTitle>
                <p className="text-xs text-navy-500 dark:text-navy-400">
                  Verify the <code className="bg-navy-100 dark:bg-navy-800 px-1 py-0.5 rounded">quiz-assets</code> bucket, permissions, and safe file uploads directly.
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-xs space-y-2">
                  <div className="font-semibold text-teal-900 dark:text-teal-200">
                    Storage Rules Enforced:
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-teal-800 dark:text-teal-300">
                    <li>Bucket: <strong className="font-mono">quiz-assets</strong> (Public Read enabled)</li>
                    <li>Allowed MIME types: PNG, JPEG, WebP, SVG, GIF</li>
                    <li>Max file size limit: 5.0 MB</li>
                    <li>Row Level Security (RLS): Only authenticated teachers and admins can upload</li>
                  </ul>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setTestImageFile(e.target.files?.[0] || null)}
                    className="text-xs text-navy-600 dark:text-navy-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-navy-900 file:text-white hover:file:bg-navy-800 cursor-pointer"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!testImageFile || isUploadingTestImage}
                    onClick={handleStorageTestUpload}
                  >
                    {isUploadingTestImage ? (
                      <span className="flex items-center gap-1.5">
                        <Spinner size="sm" /> Uploading...
                      </span>
                    ) : (
                      'Run Diagnostic Upload'
                    )}
                  </Button>
                </div>

                {testUploadResult && (
                  <div className="mt-4 p-3 rounded-lg border border-navy-200 dark:border-navy-800 bg-white dark:bg-navy-950 flex items-center gap-4">
                    <img
                      src={testUploadResult}
                      alt="Uploaded test asset"
                      className="h-16 w-16 object-contain rounded border border-navy-200 dark:border-navy-800"
                    />
                    <div className="overflow-hidden text-xs">
                      <p className="font-bold text-navy-900 dark:text-white">Upload Confirmed:</p>
                      <p className="font-mono text-navy-500 truncate">{testUploadResult}</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODAL: ASSIGN PRIVILEGED ROLE */}
        {/* ========================================================================= */}
        {roleModalUser && (
          <Modal
            isOpen={true}
            onClose={() => setRoleModalUser(null)}
            title="Assign User Role"
            description={`Elevate or modify privileges for ${roleModalUser.full_name} (${roleModalUser.email}).`}
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setRoleModalUser(null)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  onClick={handleSaveRole}
                  disabled={isUpdatingRole || selectedRole === roleModalUser.role}
                >
                  {isUpdatingRole ? 'Updating...' : 'Confirm Role'}
                </Button>
              </div>
            }
          >
            <div className="space-y-4 text-sm">
              <div className="p-3 rounded-lg bg-navy-50 dark:bg-navy-900 text-xs">
                <p>
                  <strong>Current Role:</strong> {roleModalUser.role.toUpperCase()}
                </p>
                <p className="text-navy-500 mt-0.5">
                  Changing roles is recorded in the immutable audit log and alters RLS permissions across quizzes and live rooms.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-navy-700 dark:text-navy-300 uppercase mb-1">
                  Select New Role:
                </label>
                <select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value as UserRole)}
                  className="w-full p-2.5 rounded-lg border border-navy-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-sm font-medium"
                >
                  <option value="student">Student (Take quizzes via room codes)</option>
                  <option value="teacher">Teacher (Author quizzes, launch live sessions, grade)</option>
                  <option value="admin">Administrator (Global moderation &amp; user governance)</option>
                </select>
              </div>
            </div>
          </Modal>
        )}

        {/* ========================================================================= */}
        {/* MODAL: INSPECT AUDIT EVENT DETAILS */}
        {/* ========================================================================= */}
        {inspectAudit && (
          <Modal
            isOpen={true}
            onClose={() => setInspectAudit(null)}
            title="Audit Event Details"
            description={`Event ID: ${inspectAudit.id}`}
            maxWidth="lg"
            footer={
              <Button variant="outline" onClick={() => setInspectAudit(null)}>
                Close
              </Button>
            }
          >
            <div className="space-y-4 text-xs font-mono">
              <div className="grid grid-cols-2 gap-2 p-3 rounded-lg bg-navy-50 dark:bg-navy-900 font-sans">
                <div>
                  <span className="text-navy-400 block">Actor Email:</span>
                  <span className="font-semibold">{inspectAudit.actor_email || 'System'}</span>
                </div>
                <div>
                  <span className="text-navy-400 block">Timestamp:</span>
                  <span className="font-semibold">{new Date(inspectAudit.created_at).toUTCString()}</span>
                </div>
                <div>
                  <span className="text-navy-400 block">Event Type:</span>
                  <span className="font-semibold">{inspectAudit.event_type}</span>
                </div>
                <div>
                  <span className="text-navy-400 block">Target:</span>
                  <span className="font-semibold">{inspectAudit.entity_name} ({inspectAudit.entity_id})</span>
                </div>
              </div>

              <div>
                <div className="font-bold text-navy-700 dark:text-navy-300 mb-1 font-sans">
                  Payload Metadata:
                </div>
                <pre className="p-3 rounded-lg bg-navy-950 text-teal-300 overflow-x-auto text-[11px] leading-relaxed">
                  {JSON.stringify(inspectAudit.payload, null, 2)}
                </pre>
              </div>
            </div>
          </Modal>
        )}
      </div>
    </AdminLayout>
  );
};

export default AdminDashboardPage;
