'use client';

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useAdmin } from '@/hooks/use-admin';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, Lock, ShieldCheck, Users, Trash2, Edit3, Save, Loader2, Activity } from 'lucide-react';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

const PERMISSION_GROUPS = [
  { id: 'fleet_personnel', label: 'Fleet & Personnel', permissions: ['users', 'dispatch', 'accountants', 'drivers', 'agents', 'vendors', 'influencers'] },
  { id: 'services_booking', label: 'Services & Booking', permissions: ['hotels', 'rooms', 'hotel_bookings', 'handymen', 'nannies', 'agencies', 'trips', 'menu', 'bus_tickets'] },
  { id: 'finance_comms', label: 'Finance & Communication', permissions: ['transactions', 'payouts', 'commissions', 'promotions', 'broadcasts', 'tickets', 'email_compose', 'email_logs', 'email_templates', 'campaigns', 'messages', 'chat_monitor'] },
  { id: 'notifications', label: 'Notifications', permissions: ['notifications:view', 'notifications:manage', 'notifications:broadcast'] },
  { id: 'fx', label: 'Foreign Exchange', permissions: ['currencies:view', 'currencies:manage', 'rates:override', 'fx_margins:manage'] },
  { id: 'security', label: 'Security & Compliance', permissions: ['deleted_accounts:view', 'kyc:view', 'kyc:review', 'kyc:configure', 'otp:view', 'otp:manage'] },
  { id: 'content_infra', label: 'Content & Infrastructure', permissions: ['content', 'assets', 'fleet', 'settings', 'integrations:manage'] },
];

type RoleRow = { id: number; slug: string; name: string; description: string; isSystem: boolean; permissions: string[] };

const createSchema = z.object({
  slug: z.string().regex(/^[a-z][a-z0-9_]{1,79}$/, 'Lowercase, numbers, underscores only; start with a letter'),
  name: z.string().trim().min(2, 'Name too short').max(120, 'Name too long'),
  description: z.string().trim().max(255, 'Description too long').optional(),
  permissions: z.array(z.string()).max(100),
});

const updateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(255).optional(),
  permissions: z.array(z.string()).max(100).optional(),
});

export default function RolesPage() {
  const { toast } = useToast();
  const { isAdmin, hasPermission, user } = useAdmin();
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [allPermissions, setAllPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editRole, setEditRole] = useState<RoleRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleRow | null>(null);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/roles', { cache: 'no-store' });
      if (!res.ok) throw new Error('ROLE_LIST_FAILED');
      const data = await res.json();
      setRoles(Array.isArray(data.roles) ? data.roles : []);
      setAllPermissions(Array.isArray(data.permissions) ? data.permissions : []);
    } catch (err) {
      toast({ title: 'Could not load roles', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const hasRolesRead = hasPermission('roles.read');
  const hasRolesManage = hasPermission('roles.manage');

  const audit = useCallback(async (action: string, targetType: string, targetId: string, details?: Record<string, unknown>) => {
    await writeAdminAuditLog({
      actorUid: user?.uid || '',
      actorEmail: user?.email || null,
      actorRole: user?.role || null,
      action,
      targetType,
      targetId,
      details,
    });
  }, [user]);

  const groupedPermissions = useMemo(() => {
    const set = new Set(allPermissions);
    return PERMISSION_GROUPS.map(g => ({
      ...g,
      permissions: g.permissions.filter(p => set.has(p)),
    })).filter(g => g.permissions.length > 0);
  }, [allPermissions]);

  const permissionSet = useMemo(() => new Set(allPermissions), [allPermissions]);

  const createForm = useForm({
    resolver: zodResolver(createSchema),
    defaultValues: { slug: '', name: '', description: '', permissions: [] },
  });

  const editForm = useForm({
    resolver: zodResolver(updateSchema),
    defaultValues: { name: '', description: '', permissions: [] },
  });

  const handleCreateSubmit = async (data: z.infer<typeof createSchema>) => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || 'ROLE_CREATE_FAILED');
      toast({ title: 'Role Created', description: `${data.name} provisioned.` });
      await audit('role.create', 'role', result.id || data.slug, { slug: data.slug, permissions: data.permissions });
      setCreateOpen(false);
      createForm.reset();
      await loadRoles();
    } catch (err) {
      toast({ title: 'Create failed', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSubmit = async (data: z.infer<typeof updateSchema>) => {
    if (!editRole) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/roles/${editRole.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || 'ROLE_UPDATE_FAILED');
      toast({ title: 'Role Updated', description: `${editRole.name} saved.` });
      await audit('role.update', 'role', String(editRole.id), { slug: editRole.slug, ...data });
      setEditRole(null);
      editForm.reset();
      await loadRoles();
    } catch (err) {
      toast({ title: 'Update failed', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/roles/${deleteTarget.id}`, { method: 'DELETE' });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || 'ROLE_DELETE_FAILED');
      toast({ title: 'Role Deleted', description: `${deleteTarget.name} removed.` });
      await audit('role.delete', 'role', String(deleteTarget.id), { slug: deleteTarget.slug });
      setDeleteTarget(null);
      await loadRoles();
    } catch (err) {
      toast({ title: 'Delete failed', description: (err as Error).message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const permChecked = (rolePermissions: string[], perm: string) => rolePermissions.includes(perm);

  if (loading) return (
    <div className="flex-1 flex items-center justify-center p-8">
      <Loader2 className="animate-spin size-10 text-primary" />
    </div>
  );

  if (!isAdmin || !hasRolesRead) return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
      <Lock className="size-16 text-muted-foreground mb-4" />
      <h2 className="text-xl font-bold text-foreground uppercase tracking-tight">Access Denied</h2>
      <p className="text-muted-foreground">You do not have permission to view roles.</p>
    </div>
  );

  const canEdit = (role: RoleRow) => !role.isSystem && hasRolesManage;
  const canDelete = (role: RoleRow) => !role.isSystem && hasRolesManage;

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8 animate-in fade-in duration-700">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Role Creator & Permission Matrix</h2>
          <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Create, edit, and assign platform staff roles and permissions</p>
        </div>
        {hasRolesManage && (
          <Button onClick={() => setCreateOpen(true)} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
            <Plus className="mr-2" size={16} /> Create Role
          </Button>
        )}
      </div>

      <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
        <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
              <ShieldCheck size={20} />
            </div>
            <div>
              <CardTitle className="text-xl font-black uppercase tracking-tight">Permission Matrix</CardTitle>
              <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Every role × every permission — check to grant, uncheck to revoke</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto border-b border-border">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-secondary/50">
                  <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Role</th>
                  {groupedPermissions.map(group => (
                    <th key={group.id} className="px-6 py-4 text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground rotate-[-45deg]">
                      {group.label}
                    </th>
                  ))}
                  <th className="px-6 py-4 text-right text-[10px] font-black uppercase tracking-widest text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {roles.map(role => (
                  <tr key={role.id} className="border-b border-border/50 hover:bg-secondary/20 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="size-8 rounded-xl flex items-center justify-center font-bold text-xs uppercase tracking-tighter {role.isSystem ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' : 'bg-primary/10 text-primary border border-primary/10'}">
                          {role.isSystem ? 'SYS' : 'CUSTOM'}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-foreground">{role.name}</div>
                          <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{role.slug}</div>
                          {role.description && <div className="text-[10px] text-muted-foreground">{role.description}</div>}
                        </div>
                      </div>
                    </td>
                    {groupedPermissions.flatMap(g => g.permissions).map(perm => (
                      <td key={perm} className="px-6 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={permChecked(role.permissions, perm)}
                          readOnly
                          className="rounded border-primary/50 accent-primary"
                        />
                      </td>
                    ))}
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {canEdit(role) && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              editForm.reset({ name: role.name, description: role.description, permissions: role.permissions });
                              setEditRole(role);
                            }}
                            disabled={saving}
                          >
                            <Edit3 size={14} className="mr-1" /> Edit
                          </Button>
                        )}
                        {canDelete(role) && (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setDeleteTarget(role)}
                            disabled={saving}
                          >
                            <Trash2 size={14} className="mr-1" /> Delete
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {hasRolesManage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-6">
            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
              <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                <CardTitle className="text-sm font-black uppercase tracking-widest flex items-center gap-2">
                  <Activity size={12} /> Permission Reference
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                {groupedPermissions.map(group => (
                  <div key={group.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{group.label}</span>
                      <Badge className="text-[9px] bg-secondary text-muted-foreground">{group.permissions.length}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {group.permissions.map(perm => (
                        <span key={perm} className="text-[10px] bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-full font-medium">
                          {perm}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Create Role Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10 sticky top-0 z-10">
            <div className="flex items-center justify-center gap-2 mb-1">
              <Plus className="size-5 text-primary" />
              <DialogTitle className="font-black uppercase tracking-tighter text-2xl text-primary text-center">Create Role</DialogTitle>
            </div>
            <DialogDescription className="text-center text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-2">
              New role slugs are immutable — choose carefully.
            </DialogDescription>
          </DialogHeader>
          <div className="p-8 pt-4">
            <Form {...createForm}>
              <form onSubmit={createForm.handleSubmit(handleCreateSubmit)} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={createForm.control}
                    name="slug"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Role Slug</FormLabel>
                        <FormControl>
                          <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold uppercase" placeholder="wallet_operator" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={createForm.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Display Name</FormLabel>
                        <FormControl>
                          <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Wallet Operator" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={createForm.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Description</FormLabel>
                      <FormControl>
                        <textarea className="h-24 bg-secondary/50 border-none rounded-xl font-medium p-4 shadow-inner resize-none" placeholder="What can this role do?" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="space-y-2">
                  <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Permissions</FormLabel>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {groupedPermissions.map(group => (
                      <div key={group.id} className="space-y-2">
                        <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{group.label}</span>
                        <div className="space-y-1">
                          {group.permissions.map(perm => (
                            <label key={perm} className="flex items-center gap-2 text-[10px] font-medium cursor-pointer select-none hover:bg-secondary/20 rounded p-2 transition-colors">
                              <Checkbox checked={createForm.watch('permissions').includes(perm)} onCheckedChange={(checked) => {
                                const current = createForm.watch('permissions');
                                if (checked) createForm.setValue('permissions', [...current, perm]);
                                else createForm.setValue('permissions', current.filter(p => p !== perm));
                              }} />
                              {perm}
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={saving} className="h-12 font-black uppercase tracking-widest text-[10px]">
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving || !createForm.formState.isValid} className="h-12 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                    {saving ? <><Loader2 className="animate-spin mr-2 size-3" /> Creating...</> : <><Save size={14} className="mr-1" /> Create Role</>}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Role Dialog */}
      <Dialog open={!!editRole} onOpenChange={(open) => !open && setEditRole(null)}>
        <DialogContent className="max-w-lg rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10 sticky top-0 z-10">
            <div className="flex items-center justify-center gap-2 mb-1">
              <Edit3 className="size-5 text-primary" />
              <DialogTitle className="font-black uppercase tracking-tighter text-2xl text-primary text-center">Edit Role</DialogTitle>
            </div>
            <DialogDescription className="text-center text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-2">
              System roles cannot be deleted or renamed.
            </DialogDescription>
          </DialogHeader>
          <div className="p-8 pt-4">
            <Form {...editForm}>
              <form onSubmit={editForm.handleSubmit(handleUpdateSubmit)} className="space-y-6">
                <div className="space-y-2">
                  <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Role Slug (immutable)</FormLabel>
                  <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold uppercase" defaultValue={editRole?.slug} readOnly />
                </div>
                <FormField
                  control={editForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Display Name</FormLabel>
                      <FormControl>
                        <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" disabled={editRole?.isSystem} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={editForm.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Description</FormLabel>
                      <FormControl>
                        <textarea className="h-24 bg-secondary/50 border-none rounded-xl font-medium p-4 shadow-inner resize-none" disabled={editRole?.isSystem} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="space-y-2">
                  <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Permissions</FormLabel>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {groupedPermissions.map(group => (
                      <div key={group.id} className="space-y-2">
                        <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{group.label}</span>
                        <div className="space-y-1">
                          {group.permissions.map(perm => (
                            <label key={perm} className={`flex items-center gap-2 text-[10px] font-medium cursor-pointer select-none hover:bg-secondary/20 rounded p-2 transition-colors ${editRole?.isSystem ? 'opacity-50 pointer-events-none' : ''}`}>
                              <Checkbox
                                checked={editForm.watch('permissions')?.includes(perm) ?? false}
                                onCheckedChange={editRole?.isSystem ? undefined : (checked) => {
                                  const current = editForm.watch('permissions') ?? [];
                                  if (checked) editForm.setValue('permissions', [...current, perm]);
                                  else editForm.setValue('permissions', current.filter(p => p !== perm));
                                }}
                                disabled={editRole?.isSystem}
                              />
                              {perm}
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setEditRole(null)} disabled={saving} className="h-12 font-black uppercase tracking-widest text-[10px]">
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving || !editForm.formState.isValid || editRole?.isSystem} className="h-12 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-primary/20">
                    {saving ? <><Loader2 className="animate-spin mr-2 size-3" /> Saving...</> : <><Save size={14} className="mr-1" /> Save Changes</>}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="rounded-2xl border-none shadow-2xl">
          <DialogHeader>
            <DialogTitle className="font-black uppercase tracking-tighter text-xl text-destructive text-center">Delete Role</DialogTitle>
            <DialogDescription className="text-center font-medium leading-relaxed">
              Deleting <strong>{deleteTarget?.name}</strong> is irreversible. Any admin assigned this role will lose access immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)} className="h-12 font-black uppercase tracking-widest text-[10px]">
              Cancel
            </Button>
            <Button type="button" onClick={handleDelete} disabled={saving} className="bg-destructive hover:bg-destructive/90 h-12 font-black uppercase tracking-widest text-[10px] shadow-lg shadow-destructive/20">
              {saving ? <><Loader2 className="animate-spin mr-2 size-3" /> Deleting...</> : <><Trash2 size={14} className="mr-1" /> Delete Role</>}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
