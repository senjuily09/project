import { useCallback, useEffect, useState } from 'react';
import { Save, Shield, UserCheck } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatDate } from '../utils/formatters';
import PageHeader from '../components/PageHeader';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import { RoleBadge } from '../components/StatusBadge';

const Settings = () => {
  const { user, isAdmin, updateUserLocal } = useAuth();
  const toast = useToast();

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [updatingUserId, setUpdatingUserId] = useState(null);

  const fetchUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    setUsersError('');
    try {
      const { data } = await api.get('/users');
      setUsers(data.data || []);
    } catch (err) {
      setUsersError(getErrorMessage(err, 'Failed to load user directory.'));
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleProfileSave = async (e) => {
    e.preventDefault();

    if (profileForm.newPassword) {
      if (!profileForm.currentPassword) {
        toast.error('Enter your current password to change it.');
        return;
      }
      if (profileForm.newPassword.length < 6) {
        toast.error('New password must be at least 6 characters.');
        return;
      }
      if (profileForm.newPassword !== profileForm.confirmNewPassword) {
        toast.error('New passwords do not match.');
        return;
      }
    }

    setSavingProfile(true);
    try {
      const payload = { name: profileForm.name.trim() };
      if (profileForm.newPassword) {
        payload.currentPassword = profileForm.currentPassword;
        payload.newPassword = profileForm.newPassword;
      }

      const { data } = await api.put('/auth/profile', payload);
      updateUserLocal(data.user);
      toast.success('Profile settings updated.');
      setProfileForm((prev) => ({
        ...prev,
        currentPassword: '',
        newPassword: '',
        confirmNewPassword: '',
      }));
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdateUser = async (targetUser, changes) => {
    setUpdatingUserId(targetUser._id);
    try {
      const { data } = await api.put(`/users/${targetUser._id}`, changes);
      setUsers((prev) => prev.map((u) => (u._id === targetUser._id ? data.data : u)));
      toast.success(`Updated ${data.data.name}`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update user.'));
    } finally {
      setUpdatingUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile & Settings"
        subtitle="Manage your account preferences and warehouse access controls"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Account Overview */}
        <div className="card p-6 h-fit space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-700 font-bold text-lg">
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-900">{user?.name}</p>
              <p className="truncate text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-slate-100 pt-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Assigned Role</span>
              <RoleBadge role={user?.role} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Member Since</span>
              <span className="font-medium text-slate-700">{formatDate(user?.createdAt)}</span>
            </div>
          </div>
        </div>

        {/* Profile & Password Form */}
        <form onSubmit={handleProfileSave} className="card p-6 space-y-5 lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <UserCheck className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-semibold text-slate-900">Account Details & Password</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profileName" className="label-text">
                Full Name
              </label>
              <input
                id="profileName"
                type="text"
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, name: e.target.value }))}
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="profileEmail" className="label-text">
                Email Address
              </label>
              <input
                id="profileEmail"
                type="email"
                disabled
                value={user?.email || ''}
                className="input-field"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-800">Change Password (Optional)</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="currentPassword" className="label-text">
                  Current Password
                </label>
                <input
                  id="currentPassword"
                  type="password"
                  value={profileForm.currentPassword}
                  onChange={(e) =>
                    setProfileForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="newPassword" className="label-text">
                  New Password
                </label>
                <input
                  id="newPassword"
                  type="password"
                  value={profileForm.newPassword}
                  onChange={(e) =>
                    setProfileForm((prev) => ({ ...prev, newPassword: e.target.value }))
                  }
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="confirmNewPassword" className="label-text">
                  Confirm New Password
                </label>
                <input
                  id="confirmNewPassword"
                  type="password"
                  value={profileForm.confirmNewPassword}
                  onChange={(e) =>
                    setProfileForm((prev) => ({ ...prev, confirmNewPassword: e.target.value }))
                  }
                  className="input-field"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button type="submit" disabled={savingProfile} className="btn-primary">
              <Save className="h-4 w-4" />
              {savingProfile ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>

      {/* Admin User Management Section */}
      {isAdmin && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-blue-600" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">User & Role Management</h2>
                <p className="text-xs text-slate-500">
                  Assign Admin, Manager, or Security permissions and manage account status
                </p>
              </div>
            </div>
          </div>

          {usersError && (
            <div className="p-4">
              <ErrorBanner message={usersError} onRetry={fetchUsers} />
            </div>
          )}

          {loadingUsers ? (
            <LoadingSpinner label="Loading user directory..." />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Joined</th>
                    <th className="px-4 py-3 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {users.map((u) => {
                    const isSelf = u._id === user?._id;
                    const busy = updatingUserId === u._id;
                    return (
                      <tr key={u._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-900">
                            {u.name} {isSelf && <span className="text-xs text-blue-600">(You)</span>}
                          </div>
                          <div className="text-xs text-slate-500">{u.email}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <select
                            aria-label={`Role for ${u.name}`}
                            disabled={isSelf || busy}
                            value={u.role}
                            onChange={(e) => handleUpdateUser(u, { role: e.target.value })}
                            className="input-field w-40 py-1 text-xs"
                          >
                            <option value="admin">Admin</option>
                            <option value="manager">Manager</option>
                            <option value="security">Security</option>
                          </select>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              u.isActive
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
                                : 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20'
                            }`}
                          >
                            {u.isActive ? 'Active' : 'Deactivated'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-500">{formatDate(u.createdAt)}</td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={isSelf || busy}
                            onClick={() => handleUpdateUser(u, { isActive: !u.isActive })}
                            className="btn-secondary px-3 py-1 text-xs"
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Settings;
