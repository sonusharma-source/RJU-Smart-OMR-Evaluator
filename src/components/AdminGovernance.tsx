import React from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { UserRole } from '../types/omr';

export const AdminGovernance: React.FC = () => {
  const { users, auditLogs, students, currentUser, updateUserRole } = useWorkspace();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Users, RBAC Permissions &amp; Audit Logs
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Manage university staff and student access roles and inspect immutable evaluation audit trails.
        </p>
      </div>

      {/* Role Management Table */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Registered Accounts &amp; Role Access Control
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">User Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Assigned Role</th>
                <th className="px-4 py-3">Linked Student</th>
                <th className="px-4 py-3">Account Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{u.fullName}</td>
                  <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-300">{u.email}</td>
                  <td className="px-4 py-3">
                    <label htmlFor={`role-select-${u.id}`} className="sr-only">
                      Role for {u.email}
                    </label>
                    <select
                      id={`role-select-${u.id}`}
                      disabled={!isSuperAdmin}
                      value={u.role}
                      onChange={(e) => updateUserRole(u.id, e.target.value as UserRole, u.isActive, u.studentId)}
                      className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
                    >
                      <option value="super_admin">Super Administrator</option>
                      <option value="exam_admin">Examination Administrator</option>
                      <option value="examiner">Teacher / Examiner</option>
                      <option value="student">Student</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <label htmlFor={`student-link-${u.id}`} className="sr-only">
                      Linked Student for {u.email}
                    </label>
                    <select
                      id={`student-link-${u.id}`}
                      disabled={!isSuperAdmin || u.role !== 'student'}
                      value={u.studentId ?? ''}
                      onChange={(e) =>
                        updateUserRole(u.id, u.role, u.isActive, e.target.value ? Number(e.target.value) : null)
                      }
                      className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-50"
                    >
                      <option value="">None</option>
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.rollNumber} · {s.fullName}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={!isSuperAdmin}
                      onClick={() => updateUserRole(u.id, u.role, !u.isActive, u.studentId)}
                      className={`text-xs font-semibold ${
                        u.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      } disabled:opacity-60`}
                    >
                      {u.isActive ? 'Active' : 'Suspended'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Examination &amp; Evaluation Audit Trail
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-700 dark:text-slate-300">{log.actorEmail}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{log.action}</td>
                  <td className="px-4 py-3 font-mono text-blue-700 dark:text-blue-400">
                    {log.entityType}: {log.entityId}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{log.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
