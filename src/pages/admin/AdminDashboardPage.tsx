import React, { useState } from 'react';
import {
  Shield,
  Users,
  Radio,
  Database,
} from 'lucide-react';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { isSupabaseConfigured } from '../../lib/supabase';

interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'teacher' | 'student';
  status: 'active' | 'suspended';
  created: string;
}

export const AdminDashboardPage: React.FC = () => {
  const [userList, setUserList] = useState<UserRecord[]>([
    {
      id: 'usr-1',
      name: 'Dr. Sarah Mitchell',
      email: 'teacher@quizsphere.edu',
      role: 'teacher',
      status: 'active',
      created: '2026-09-01',
    },
    {
      id: 'usr-2',
      name: 'Alex Rivera',
      email: 'alex.rivera@student.edu',
      role: 'student',
      status: 'active',
      created: '2026-09-05',
    },
    {
      id: 'usr-3',
      name: 'Admin Supervisor',
      email: 'admin@quizsphere.edu',
      role: 'admin',
      status: 'active',
      created: '2026-08-15',
    },
    {
      id: 'usr-4',
      name: 'Marcus Brody',
      email: 'marcus.b@student.edu',
      role: 'student',
      status: 'active',
      created: '2026-10-02',
    },
  ]);

  const [activeRooms, setActiveRooms] = useState([
    { code: 'BIO99', teacher: 'Dr. Sarah Mitchell', participants: 24, mode: 'student_paced' },
    { code: 'MATH42', teacher: 'Prof. David Chen', participants: 38, mode: 'teacher_paced' },
  ]);

  const handleToggleStatus = (id: string) => {
    setUserList((prev) =>
      prev.map((u) =>
        u.id === id ? { ...u, status: u.status === 'active' ? 'suspended' : 'active' } : u
      )
    );
  };

  const handleTerminateRoom = (code: string) => {
    setActiveRooms((prev) => prev.filter((r) => r.code !== code));
  };

  return (
    <AdminLayout>
      <div className="space-y-8">
        {/* Header */}
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-navy-950 dark:text-white">
            System Oversight &amp; Governance
          </h1>
          <p className="text-sm text-navy-500 dark:text-navy-400 mt-1">
            Global audit records, user permissions, and room moderation controls.
          </p>
        </div>

        {/* System Health Metric Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-navy-100 text-navy-800 dark:bg-navy-800 dark:text-navy-200 flex items-center justify-center">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-navy-500 uppercase">Registered Users</p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">1,248</h4>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-400 flex items-center justify-center">
                <Radio className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-navy-500 uppercase">Active Live Rooms</p>
                <h4 className="text-2xl font-bold text-navy-900 dark:text-white mt-0.5">
                  {activeRooms.length}
                </h4>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950 dark:text-teal-400 flex items-center justify-center">
                <Database className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-navy-500 uppercase">Backend State</p>
                <h4 className="text-sm font-bold text-navy-900 dark:text-white mt-1">
                  {isSupabaseConfigured ? 'Connected (Supabase)' : 'Local Mock Mode'}
                </h4>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 flex items-center justify-center">
                <Shield className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-semibold text-navy-500 uppercase">RLS Security</p>
                <h4 className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  Enforced (100%)
                </h4>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Active Rooms Oversight */}
        <Card>
          <CardHeader>
            <CardTitle>Global Live Room Moderation</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-navy-50 dark:bg-navy-900 text-xs font-bold text-navy-500 border-b border-navy-200 dark:border-navy-800">
                <tr>
                  <th className="py-3 px-4">Room PIN</th>
                  <th className="py-3 px-4">Instructor</th>
                  <th className="py-3 px-4">Participants</th>
                  <th className="py-3 px-4">Delivery Mode</th>
                  <th className="py-3 px-4 text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100 dark:divide-navy-800 text-xs font-medium">
                {activeRooms.map((room) => (
                  <tr key={room.code}>
                    <td className="py-3 px-4 font-mono font-bold text-brand-600 dark:text-brand-400">
                      {room.code}
                    </td>
                    <td className="py-3 px-4 text-navy-900 dark:text-white">{room.teacher}</td>
                    <td className="py-3 px-4">{room.participants} connected</td>
                    <td className="py-3 px-4">
                      <Badge variant="teal">{room.mode}</Badge>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleTerminateRoom(room.code)}
                      >
                        Terminate Room
                      </Button>
                    </td>
                  </tr>
                ))}
                {activeRooms.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-navy-400">
                      No live rooms currently active.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* User Accounts Management */}
        <Card>
          <CardHeader>
            <CardTitle>User Governance &amp; Role Enforcement</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-navy-50 dark:bg-navy-900 text-xs font-bold text-navy-500 border-b border-navy-200 dark:border-navy-800">
                <tr>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Assigned Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100 dark:divide-navy-800 text-xs font-medium">
                {userList.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4">
                      <span className="font-bold text-navy-900 dark:text-white block">
                        {u.name}
                      </span>
                      <span className="text-[11px] text-navy-400">{u.email}</span>
                    </td>
                    <td className="py-3 px-4">
                      <Badge
                        variant={u.role === 'admin' ? 'danger' : u.role === 'teacher' ? 'teal' : 'navy'}
                      >
                        {u.role.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={u.status === 'active' ? 'success' : 'outline'}>
                        {u.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-navy-500">{u.created}</td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        variant={u.status === 'active' ? 'outline' : 'secondary'}
                        size="sm"
                        onClick={() => handleToggleStatus(u.id)}
                      >
                        {u.status === 'active' ? 'Suspend' : 'Activate'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
};
