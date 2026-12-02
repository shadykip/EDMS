import React, { useEffect, useState } from 'react';
import { Building2, ShieldAlert, Trash2, User as UserIcon, UserPlus } from 'lucide-react';
import { api, type ResourcePermissionGrant, type User } from '../../api/client';

interface AccessControlPanelProps {
  resourceType: 'document' | 'folder';
  resourceId: string;
  canManage: boolean;
  onChanged?: (message: string) => void;
}

export function AccessControlPanel({
  resourceType,
  resourceId,
  canManage,
  onChanged,
}: AccessControlPanelProps) {
  const [grants, setGrants] = useState<ResourcePermissionGrant[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [granteeType, setGranteeType] = useState<'user' | 'department'>('user');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [departmentInput, setDepartmentInput] = useState('');
  const [accessLevel, setAccessLevel] = useState<'view' | 'manage'>('view');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadAll();
  }, [resourceType, resourceId]);

  async function loadAll() {
    setLoading(true);
    try {
      const [permRes, usersRes] = await Promise.all([
        api.request<{ data: ResourcePermissionGrant[] }>(
          `/permissions?resource_type=${resourceType}&resource_id=${resourceId}`
        ),
        api.request<{ data: User[]; departments: string[] }>('/users'),
      ]);
      setGrants(permRes.data);
      setUsers(usersRes.data);
      setDepartments(usersRes.departments);
      if (usersRes.data.length > 0 && !selectedUserId) {
        setSelectedUserId(String(usersRes.data[0].id));
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleGrant(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const targetId = granteeType === 'user' ? selectedUserId : departmentInput.trim();
    if (!targetId) {
      setError(granteeType === 'user' ? 'Select a workspace user.' : 'Enter a department name.');
      return;
    }

    setSubmitting(true);
    try {
      await api.request('/permissions', {
        method: 'POST',
        body: JSON.stringify({
          resource_type: resourceType,
          resource_id: resourceId,
          grantee_type: granteeType,
          grantee_id: targetId,
          access_level: accessLevel,
        }),
      });
      if (granteeType === 'department') setDepartmentInput('');
      await loadAll();
      const targetName =
        granteeType === 'user'
          ? users.find((u) => String(u.id) === targetId)?.name ?? 'user'
          : targetId;
      onChanged?.(`Granted ${accessLevel === 'manage' ? 'Edit / Manage' : 'View Only'} access to ${targetName}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(grant: ResourcePermissionGrant) {
    setError(null);
    try {
      await api.request(`/permissions/${grant.id}`, { method: 'DELETE' });
      await loadAll();
      onChanged?.(`Revoked access for ${grant.grantee_label}`);
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6 text-sm">
      {canManage && (
        <form onSubmit={handleGrant} className="p-4 rounded-lg border border-zinc-200 bg-zinc-50/70 space-y-3.5">
          <div>
            <h3 className="font-semibold text-zinc-900">Grant Resource Access</h3>
            <p className="text-zinc-500 mt-0.5">
              Assign explicit View-Only or Manage privileges to an individual user or an entire department.
            </p>
          </div>

          {error && (
            <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Principal Type</label>
              <select
                value={granteeType}
                onChange={(e) => {
                  setGranteeType(e.target.value as 'user' | 'department');
                  setError(null);
                }}
                className="w-full h-9 rounded-md border border-zinc-300 px-2.5 bg-white text-zinc-900 focus:outline-none focus:border-zinc-500"
              >
                <option value="user">Workspace User</option>
                <option value="department">Department</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Access Level</label>
              <select
                value={accessLevel}
                onChange={(e) => setAccessLevel(e.target.value as 'view' | 'manage')}
                className="w-full h-9 rounded-md border border-zinc-300 px-2.5 bg-white text-zinc-900 focus:outline-none focus:border-zinc-500"
              >
                <option value="view">View Only</option>
                <option value="manage">Edit / Manage</option>
              </select>
            </div>
          </div>

          {granteeType === 'user' ? (
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Select User</label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full h-9 rounded-md border border-zinc-300 px-2.5 bg-white text-zinc-900 focus:outline-none focus:border-zinc-500"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email}){u.department ? ` — ${u.department}` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1">Department Name</label>
              <input
                type="text"
                list="workspace-departments"
                required
                value={departmentInput}
                onChange={(e) => setDepartmentInput(e.target.value)}
                placeholder="Select or type department (e.g. Legal)"
                className="w-full h-9 rounded-md border border-zinc-300 px-3 bg-white text-zinc-900 focus:outline-none focus:border-zinc-500"
              />
              <datalist id="workspace-departments">
                {departments.map((dept) => (
                  <option key={dept} value={dept} />
                ))}
              </datalist>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="h-9 px-3.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-white rounded-md font-medium inline-flex items-center gap-1.5 transition"
          >
            <UserPlus className="w-4 h-4" />
            <span>{submitting ? 'Granting...' : 'Add Permission'}</span>
          </button>
        </form>
      )}

      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="font-semibold text-zinc-900">Active Access Grants ({grants.length})</h4>
          <span className="text-xs text-zinc-500">Owners & Admins retain full access</span>
        </div>

        {loading ? (
          <div className="p-4 text-center text-zinc-400 border border-zinc-200 rounded-lg">
            Loading permissions...
          </div>
        ) : grants.length === 0 ? (
          <div className="p-4 text-center text-zinc-500 border border-dashed border-zinc-300 rounded-lg">
            No explicit grants assigned on this {resourceType}.
          </div>
        ) : (
          <div className="border border-zinc-200 rounded-lg divide-y divide-zinc-100 bg-white">
            {grants.map((g) => (
              <div key={g.id} className="p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-zinc-100 text-zinc-600 flex items-center justify-center shrink-0">
                    {g.grantee_type === 'user' ? (
                      <UserIcon className="w-4 h-4" />
                    ) : (
                      <Building2 className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-900 truncate">{g.grantee_label}</div>
                    <div className="text-xs text-zinc-500 capitalize">
                      {g.grantee_type}
                      {g.grantee_meta ? ` · ${g.grantee_meta}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-medium ${
                      g.access_level === 'manage'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-zinc-100 text-zinc-700 border border-zinc-200'
                    }`}
                  >
                    {g.access_level === 'manage' ? 'Edit / Manage' : 'View Only'}
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleRevoke(g)}
                      title="Revoke access"
                      className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
