'use client';

import React, { useState, useEffect, useCallback, useTransition } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  MoreHorizontal, PlusCircle, Trash2, Pencil, Lock, Loader2, Check,
  Shield, RefreshCw, BookOpen, Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAdmin } from '@/hooks/use-admin';
import {
  listRolesAction, createRoleAction, updateRoleAction, deleteRoleAction,
  type RoleRecord,
} from '../../admin-actions';
import { PERMISSION_REGISTRY, ALL_PERMISSION_IDS, STANDARD_ROLE_TEMPLATES, getPermissionLabel } from '@/lib/permissions';
import { formatDistanceToNow } from 'date-fns';

/* ─────────────────────────────────────────────────────────
   Permission Grid
───────────────────────────────────────────────────────── */
function PermissionGrid({
  selected, onChange, disabled,
}: { selected: string[]; onChange: (ids: string[]) => void; disabled?: boolean }) {
  const toggle = (id: string) => {
    onChange(selected.includes(id) ? selected.filter(s => s !== id) : [...selected, id]);
  };

  const toggleGroup = (ids: string[]) => {
    const allOn = ids.every(id => selected.includes(id));
    onChange(allOn ? selected.filter(id => !ids.includes(id)) : [...new Set([...selected, ...ids])]);
  };

  const toggleAll = () => {
    onChange(selected.length === ALL_PERMISSION_IDS.length ? [] : [...ALL_PERMISSION_IDS]);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {selected.length} / {ALL_PERMISSION_IDS.length} permissions enabled
        </span>
        <button
          type="button"
          onClick={toggleAll}
          disabled={disabled}
          className="text-xs font-bold text-primary hover:underline disabled:opacity-50"
        >
          {selected.length === ALL_PERMISSION_IDS.length ? 'Deselect All' : 'Select All'}
        </button>
      </div>
      {PERMISSION_REGISTRY.map(group => {
        const ids = group.permissions.map(p => p.id);
        const allOn = ids.every(id => selected.includes(id));
        const someOn = ids.some(id => selected.includes(id));
        return (
          <div key={group.id} className="border rounded-xl overflow-hidden">
            <div
              className="flex items-center justify-between px-4 py-2.5 border-b bg-muted/40 cursor-pointer hover:bg-muted/60 transition-colors"
              onClick={() => !disabled && toggleGroup(ids)}
            >
              <span className="text-[11px] font-black uppercase tracking-widest text-foreground">
                {group.label}
              </span>
              <div className={cn(
                'size-4 rounded flex items-center justify-center border transition-colors',
                allOn ? 'bg-primary border-primary' : someOn ? 'bg-primary/40 border-primary/40' : 'border-muted-foreground/30',
              )}>
                {allOn && <Check className="size-3 text-white" strokeWidth={3} />}
                {someOn && !allOn && <div className="size-1.5 bg-primary rounded-full" />}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 p-3">
              {group.permissions.map(perm => (
                <label key={perm.id} className={cn(
                  'flex items-center gap-2 p-2 rounded-lg cursor-pointer text-xs font-medium transition-colors',
                  selected.includes(perm.id) ? 'bg-primary/10 text-primary' : 'hover:bg-muted/60 text-muted-foreground',
                  disabled && 'cursor-not-allowed opacity-60',
                )} title={perm.description}>
                  <Checkbox
                    checked={selected.includes(perm.id)}
                    onCheckedChange={() => !disabled && toggle(perm.id)}
                    disabled={disabled}
                    className="size-3.5"
                  />
                  {perm.label}
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   Role Form Dialog (Create / Edit)
───────────────────────────────────────────────────────── */
function RoleFormDialog({
  open, onClose, onSaved, creatorUid, editTarget,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  creatorUid: string;
  editTarget: RoleRecord | null;
}) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState({ name: '', description: '' });
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);

  const isEdit = !!editTarget;

  useEffect(() => {
    if (editTarget) {
      setForm({ name: editTarget.name, description: editTarget.description });
      setSelectedPerms(editTarget.permissions);
    } else {
      setForm({ name: '', description: '' });
      setSelectedPerms([]);
    }
  }, [editTarget, open]);

  const applyTemplate = (templateKey: string) => {
    const t = STANDARD_ROLE_TEMPLATES[templateKey];
    if (!t) return;
    setForm({ name: t.label, description: t.description });
    setSelectedPerms(t.permissions);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast({ title: 'Role name is required', variant: 'destructive' });
      return;
    }
    if (selectedPerms.length === 0) {
      toast({ title: 'Select at least one permission', variant: 'destructive' });
      return;
    }
    startTransition(async () => {
      let res: { success: boolean; error?: string };
      if (isEdit && editTarget) {
        res = await updateRoleAction(editTarget.id, {
          name: form.name,
          description: form.description,
          permissions: selectedPerms,
        }, creatorUid);
      } else {
        res = await createRoleAction({
          name: form.name,
          description: form.description,
          permissions: selectedPerms,
          createdBy: creatorUid,
        });
      }
      if (res.success) {
        toast({ title: isEdit ? 'Role Updated' : 'Role Created' });
        onSaved();
        onClose();
      } else {
        toast({ title: 'Operation failed', description: res.error, variant: 'destructive' });
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isEdit ? <Pencil className="size-5 text-primary" /> : <PlusCircle className="size-5 text-primary" />}
            {isEdit ? 'Edit Role' : 'Create New Role'}
          </DialogTitle>
          <DialogDescription>
            {isEdit ? 'Update this role\'s name, description, and permissions.' : 'Define a custom role with granular section permissions.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          {!isEdit && (
            <div className="space-y-2">
              <Label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Start from a template</Label>
              <div className="flex flex-wrap gap-2">
                {Object.entries(STANDARD_ROLE_TEMPLATES).map(([key, t]) => (
                  <Button key={key} type="button" variant="outline" size="sm"
                    onClick={() => applyTemplate(key)}
                    className="text-xs h-8 rounded-lg">
                    <BookOpen className="size-3 mr-1" /> {t.label}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="role-name">Role Name</Label>
              <Input id="role-name" placeholder="e.g. Support Agent"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="role-desc">Description</Label>
              <Input id="role-desc" placeholder="Brief description of this role"
                value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-bold">Section Permissions</Label>
            <PermissionGrid selected={selectedPerms} onChange={setSelectedPerms} />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="gap-2">
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {isPending ? (isEdit ? 'Saving...' : 'Creating...') : (isEdit ? 'Save Changes' : 'Create Role')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ─────────────────────────────────────────────────────────
   Role Card
───────────────────────────────────────────────────────── */
function RoleCard({
  role, onEdit, onDelete,
}: { role: RoleRecord; onEdit: (r: RoleRecord) => void; onDelete: (r: RoleRecord) => void }) {
  const permCount = role.permissions.length;
  const sample = role.permissions.slice(0, 3).map(getPermissionLabel);

  return (
    <div className={cn(
      'flex items-start justify-between gap-4 p-5 rounded-2xl border transition-colors',
      role.isSystem ? 'bg-amber-50/50 border-amber-200/60 dark:bg-amber-900/10 dark:border-amber-800/40' : 'bg-card hover:bg-muted/30',
    )}>
      <div className="flex items-start gap-3 min-w-0">
        <div className={cn(
          'size-10 rounded-xl flex items-center justify-center shrink-0',
          role.isSystem ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40' : 'bg-primary/10 text-primary',
        )}>
          {role.isSystem ? <Shield className="size-5" /> : <Lock className="size-5" />}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-bold text-sm truncate">{role.name}</p>
            {role.isSystem && (
              <Badge variant="outline" className="text-[10px] font-black px-2 border-amber-400/50 text-amber-700 dark:text-amber-400">
                SYSTEM
              </Badge>
            )}
          </div>
          {role.description && (
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{role.description}</p>
          )}
          <div className="flex flex-wrap gap-1 mt-2">
            {sample.map(p => (
              <Badge key={p} variant="secondary" className="text-[10px] px-1.5 py-0">{p}</Badge>
            ))}
            {permCount > 3 && (
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">+{permCount - 3} more</Badge>
            )}
          </div>
          {role.createdAt && (
            <p className="text-[10px] text-muted-foreground/60 mt-1.5 font-medium">
              Created {formatDistanceToNow(new Date(role.createdAt), { addSuffix: true })}
            </p>
          )}
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8 shrink-0" disabled={role.isSystem}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="rounded-xl">
          <DropdownMenuLabel>Actions</DropdownMenuLabel>
          <DropdownMenuItem className="gap-2 cursor-pointer" onSelect={() => onEdit(role)}>
            <Pencil className="size-4" /> Edit Role
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive gap-2 cursor-pointer"
            onSelect={() => onDelete(role)}
          >
            <Trash2 className="size-4" /> Delete Role
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────
   Main Page
───────────────────────────────────────────────────────── */
export default function RolesPage() {
  const { toast } = useToast();
  const { user, isSuperAdmin } = useAdmin();
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<RoleRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleRecord | null>(null);
  const [isDeleting, startDelete] = useTransition();

  const loadRoles = useCallback(async () => {
    setIsLoading(true);
    const res = await listRolesAction();
    if (res.success) setRoles(res.roles);
    else toast({ title: 'Failed to load roles', description: res.error, variant: 'destructive' });
    setIsLoading(false);
  }, [toast]);

  useEffect(() => { loadRoles(); }, [loadRoles]);

  const handleDelete = () => {
    if (!deleteTarget || !user) return;
    startDelete(async () => {
      const res = await deleteRoleAction(deleteTarget.id, user.uid);
      if (res.success) {
        toast({ title: 'Role Deleted', description: `"${deleteTarget.name}" has been removed.` });
        setDeleteTarget(null);
        loadRoles();
      } else {
        toast({ title: 'Delete Failed', description: res.error, variant: 'destructive' });
      }
    });
  };

  if (!isSuperAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center">
        <Shield className="size-12 text-muted-foreground/30" />
        <p className="font-bold text-lg text-foreground">Access Restricted</p>
        <p className="text-sm text-muted-foreground">Only Super Admins can manage custom roles.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-foreground">Role Management</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Create and manage custom roles with granular permission sets. Assign roles to admin users.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={loadRoles} className="gap-2 h-9">
            <RefreshCw className="size-4" /> Refresh
          </Button>
          <Button size="sm" onClick={() => setIsCreateOpen(true)} className="gap-2 h-9">
            <PlusCircle className="size-4" /> New Role
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border-none shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Total Roles</p>
            <p className="text-3xl font-black mt-1">{roles.length}</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Custom Roles</p>
            <p className="text-3xl font-black mt-1">{roles.filter(r => !r.isSystem).length}</p>
          </CardContent>
        </Card>
        <Card className="border-none shadow-sm">
          <CardContent className="p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Available Permissions</p>
            <p className="text-3xl font-black mt-1">{ALL_PERMISSION_IDS.length}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-none shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-black flex items-center gap-2">
            <Lock className="size-4 text-primary" /> Custom Roles
          </CardTitle>
          <CardDescription>
            Define permission bundles that can be assigned to admin users. Changes take effect immediately via real-time sync.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-6 animate-spin text-primary" />
            </div>
          ) : roles.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Lock className="size-10 mx-auto opacity-20 mb-3" />
              <p className="font-bold text-sm uppercase tracking-widest">No roles defined</p>
              <p className="text-xs mt-1">Create your first role to start building your access control structure.</p>
              <Button size="sm" onClick={() => setIsCreateOpen(true)} className="mt-4 gap-2">
                <PlusCircle className="size-4" /> Create First Role
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {roles.map(role => (
                <RoleCard
                  key={role.id}
                  role={role}
                  onEdit={r => setEditTarget(r)}
                  onDelete={r => setDeleteTarget(r)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <RoleFormDialog
        open={isCreateOpen || !!editTarget}
        onClose={() => { setIsCreateOpen(false); setEditTarget(null); }}
        onSaved={loadRoles}
        creatorUid={user?.uid || ''}
        editTarget={editTarget}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={v => { if (!v) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Role</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteTarget?.name}</strong>?
              Admins assigned this role will lose its permissions immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90 gap-2"
            >
              {isDeleting && <Loader2 className="size-4 animate-spin" />}
              Delete Role
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
