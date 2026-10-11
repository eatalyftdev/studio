'use client';

import React, { useState, useEffect, useCallback, useTransition } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuLabel,
  DropdownMenuItem, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  MoreHorizontal, PlusCircle, Trash2, ShieldCheck, RefreshCw,
  Eye, EyeOff, Loader2, Shield, ShieldAlert, Users, Copy, Check,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAdmin, SUPER_ADMIN_UID } from '@/hooks/use-admin';
import {
  bootstrapSuperAdminAction, createAdminAction, updateAdminPermissionsAction,
  deleteAdminAction, listAdminsAction, assignRoleToAdminAction, listRolesAction,
  type RoleRecord,
} from '../../admin-actions';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/* ─────────────────────────────────────────────────────────────
   Permission sections definition
───────────────────────────────────────────────────────────── */
const PERMISSION_GROUPS = [
  {
    label: 'Fleet & Personnel',
    sections: [
      { id: 'users', label: 'Users' },
      { id: 'dispatch', label: 'Dispatch Hub' },
      { id: 'accountants', label: 'Ledger Personnel' },
      { id: 'drivers', label: 'Pilots' },
      { id: 'agents', label: 'Delivery Agents' },
      { id: 'vendors', label: 'Vendors' },
      { id: 'influencers', label: 'Influencers' },
    ],
  },
  {
    label: 'Services & Booking',
    sections: [
      { id: 'hotels', label: 'Hotels' },
      { id: 'rooms', label: 'Room Registry' },
      { id: 'hotel_bookings', label: 'Stay Manifests' },
      { id: 'handymen', label: 'Technicians' },
      { id: 'nannies', label: 'Caregivers' },
      { id: 'agencies', label: 'Agencies' },
      { id: 'trips', label: 'Inter-City Missions' },
      { id: 'menu', label: 'Global Menu' },
      { id: 'bus_tickets', label: 'Bus Tickets' },
    ],
  },
  {
    label: 'Mission History',
    sections: [
      { id: 'rides', label: 'Mobility Log' },
      { id: 'food_orders', label: 'Food Orders' },
      { id: 'parcels', label: 'Parcels' },
      { id: 'handyman_jobs', label: 'FixHub Log' },
      { id: 'nanny_jobs', label: 'LyftCare Log' },
    ],
  },
  {
    label: 'Finance & Communication',
    sections: [
      { id: 'transactions', label: 'Ledger Audit' },
      { id: 'payouts', label: 'Payout Hub' },
      { id: 'promotions', label: 'Promo Codes' },
      { id: 'broadcasts', label: 'Push Hub' },
      { id: 'tickets', label: 'Support Nexus' },
      { id: 'email_compose', label: 'Email Composer' },
      { id: 'email_logs', label: 'Email Registry' },
      { id: 'email_templates', label: 'Template Builder' },
      { id: 'campaigns', label: 'Campaign Engine' },
      { id: 'messages', label: 'Inter-App Comms' },
    ],
  },
  {
    label: 'Content & Infrastructure',
    sections: [
      { id: 'content', label: 'Content Management' },
      { id: 'assets', label: 'Asset Audit' },
      { id: 'fleet', label: 'Fleet Audit' },
      { id: 'settings', label: 'System Settings' },
    ],
  },
];

const ALL_SECTION_IDS = PERMISSION_GROUPS.flatMap(g => g.sections.map(s => s.id));

/* ─────────────────────────────────────────────────────────────
   Types
───────────────────────────────────────────────────────────── */
type AdminRecord = {
  id: string;
  email: string;
  displayName: string;
  role: 'super_admin' | 'admin';
  permissions: string[];
  isSuperAdmin: boolean;
  createdAt: string | null;
  createdBy: string;
  roleId?: string;
};

/* ─────────────────────────────────────────────────────────────
   Permissions grid component
───────────────────────────────────────────────────────────── */
function PermissionsGrid({
  selected, onChange, disabled,
}: { selected: string[]; onChange: (ids: string[]) => void; disabled?: boolean }) {
  const toggle = (id: string) => {
    if (selected.includes(id)) onChange(selected.filter(s => s !== id));
    else onChange([...selected, id]);
  };

  const toggleGroup = (sections: { id: string }[]) => {
    const ids = sections.map(s => s.id);
    const allOn = ids.every(id => selected.includes(id));
    if (allOn) onChange(selected.filter(id => !ids.includes(id)));
    else onChange([...new Set([...selected, ...ids])]);
  };

  const toggleAll = () => {
    if (selected.length === ALL_SECTION_IDS.length) onChange([]);
    else onChange([...ALL_SECTION_IDS]);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {selected.length} / {ALL_SECTION_IDS.length} sections enabled
        </span>
        <button
          type="button"
          onClick={toggleAll}
          disabled={disabled}
          className="text-xs font-bold text-primary hover:underline disabled:opacity-50"
        >
          {selected.length === ALL_SECTION_IDS.length ? 'Deselect All' : 'Select All'}
        </button>
      </div>
      {PERMISSION_GROUPS.map(group => {
        const allOn = group.sections.every(s => selected.includes(s.id));
        const someOn = group.sections.some(s => selected.includes(s.id));
        return (
          <div key={group.label} className="border rounded-xl overflow-hidden">
            <div className={cn(
              'flex items-center justify-between px-4 py-2.5 border-b',
              'bg-muted/40 cursor-pointer hover:bg-muted/60 transition-colors',
            )}
              onClick={() => !disabled && toggleGroup(group.sections)}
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
              {group.sections.map(section => (
                <label key={section.id} className={cn(
                  'flex items-center gap-2 p-2 rounded-lg cursor-pointer text-xs font-medium transition-colors',
                  selected.includes(section.id) ? 'bg-primary/10 text-primary' : 'hover:bg-muted/60 text-muted-foreground',
                  disabled && 'cursor-not-allowed opacity-60',
                )}>
                  <Checkbox
                    checked={selected.includes(section.id)}
                    onCheckedChange={() => !disabled && toggle(section.id)}
                    disabled={disabled}
                    className="size-3.5"
                  />
                  {section.label}
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Create Admin Dialog
───────────────────────────────────────────────────────────── */
function CreateAdminDialog({
  open, onClose, onCreated, creatorUid,
}: { open: boolean; onClose: () => void; onCreated: () => void; creatorUid: string }) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [showPw, setShowPw] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [form, setForm] = useState({ displayName: '', email: '', password: '' });
  const [copied, setCopied] = useState(false);

  const reset = () => {
    setForm({ displayName: '', email: '', password: '' });
    setSelectedPerms([]);
    setIsSuperAdmin(false);
    setShowPw(false);
  };

  const generatePassword = () => {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
    const pw = Array.from({ length: 12 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    setForm(f => ({ ...f, password: pw }));
  };

  const copyPassword = () => {
    navigator.clipboard.writeText(form.password).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.displayName || !form.email || !form.password) {
      toast({ title: 'All fields are required', variant: 'destructive' });
      return;
    }
    if (!isSuperAdmin && selectedPerms.length === 0) {
      toast({ title: 'Select at least one permission', variant: 'destructive' });
      return;
    }
    startTransition(async () => {
      const res = await createAdminAction({
        email: form.email,
        password: form.password,
        displayName: form.displayName,
        role: isSuperAdmin ? 'super_admin' : 'admin',
        permissions: isSuperAdmin ? ['*'] : selectedPerms,
        createdBy: creatorUid,
      });
      if (res.success) {
        toast({ title: 'Admin Created', description: `${form.displayName} can now log in to the admin panel.` });
        reset();
        onCreated();
        onClose();
      } else {
        toast({ title: 'Failed to create admin', description: res.error, variant: 'destructive' });
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { reset(); onClose(); } }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PlusCircle className="size-5 text-primary" /> Add New Administrator
          </DialogTitle>
          <DialogDescription>
            Create a Firebase Auth account and assign role + section access.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="cn-name">Display Name</Label>
              <Input id="cn-name" placeholder="Jane Doe" value={form.displayName}
                onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cn-email">Email Address</Label>
              <Input id="cn-email" type="email" placeholder="jane@eatalyft.cm" value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cn-pw">Temporary Password</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input id="cn-pw" type={showPw ? 'text' : 'password'} placeholder="Min. 8 characters"
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  className="pr-10"
                />
                <button type="button" onClick={() => setShowPw(s => !s)} aria-label="Show or hide password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={generatePassword} className="shrink-0">
                Generate
              </Button>
              <Button type="button" variant="outline" size="icon" onClick={copyPassword}
                className="shrink-0" disabled={!form.password}>
                {copied ? <Check className="size-4 text-green-500" /> : <Copy className="size-4" />}
              </Button>
            </div>
          </div>

          <div className="rounded-xl border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold text-sm">Super Admin (God Mode)</p>
                <p className="text-xs text-muted-foreground">Full access to all sections. Cannot be restricted.</p>
              </div>
              <Switch checked={isSuperAdmin} onCheckedChange={setIsSuperAdmin} />
            </div>
          </div>

          {!isSuperAdmin && (
            <div className="space-y-2">
              <Label className="text-sm font-bold">Section Permissions</Label>
              <PermissionsGrid selected={selectedPerms} onChange={setSelectedPerms} />
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => { reset(); onClose(); }}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending} className="gap-2">
              {isPending && <Loader2 className="size-4 animate-spin" />}
              {isPending ? 'Creating...' : 'Create Admin'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ─────────────────────────────────────────────────────────────
   Edit Permissions Dialog
───────────────────────────────────────────────────────────── */
function EditPermissionsDialog({
  admin, onClose, onSaved,
}: { admin: AdminRecord | null; onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);

  useEffect(() => {
    if (admin) {
      const sa = admin.role === 'super_admin';
      setIsSuperAdmin(sa);
      setSelectedPerms(sa ? ALL_SECTION_IDS : (admin.permissions.includes('*') ? ALL_SECTION_IDS : admin.permissions));
    }
  }, [admin]);

  const handleSave = () => {
    if (!admin) return;
    startTransition(async () => {
      const perms = isSuperAdmin ? ['*'] : selectedPerms;
      const role = isSuperAdmin ? 'super_admin' : 'admin';
      const res = await updateAdminPermissionsAction(admin.id, perms, role);
      if (res.success) {
        toast({ title: 'Permissions Updated' });
        onSaved();
        onClose();
      } else {
        toast({ title: 'Failed to update', description: res.error, variant: 'destructive' });
      }
    });
  };

  return (
    <Dialog open={!!admin} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            Edit Permissions — {admin?.displayName}
          </DialogTitle>
          <DialogDescription>{admin?.email}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="rounded-xl border p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold text-sm">Super Admin (God Mode)</p>
                <p className="text-xs text-muted-foreground">Full access to all sections.</p>
              </div>
              <Switch checked={isSuperAdmin} onCheckedChange={setIsSuperAdmin} />
            </div>
          </div>
          {!isSuperAdmin && (
            <PermissionsGrid selected={selectedPerms} onChange={setSelectedPerms} />
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={isPending} className="gap-2">
            {isPending && <Loader2 className="size-4 animate-spin" />}
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ─────────────────────────────────────────────────────────────
   Assign Role Dialog
───────────────────────────────────────────────────────────── */
function AssignRoleDialog({
  admin, onClose, onSaved, assignerUid,
}: { admin: AdminRecord | null; onClose: () => void; onSaved: () => void; assignerUid: string }) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('none');

  useEffect(() => {
    if (!admin) return;
    setSelectedRoleId(admin.roleId || 'none');
    listRolesAction().then(res => { if (res.success) setRoles(res.roles); });
  }, [admin]);

  const handleSave = () => {
    if (!admin) return;
    startTransition(async () => {
      const roleId = selectedRoleId === 'none' ? null : selectedRoleId;
      const res = await assignRoleToAdminAction(admin.id, roleId, assignerUid);
      if (res.success) {
        toast({ title: 'Role Updated', description: roleId ? `Role assigned successfully.` : 'Role removed from admin.' });
        onSaved();
        onClose();
      } else {
        toast({ title: 'Failed', description: res.error, variant: 'destructive' });
      }
    });
  };

  return (
    <Dialog open={!!admin} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            Assign Role — {admin?.displayName}
          </DialogTitle>
          <DialogDescription>
            Assign a custom role to supplement or replace direct permissions. Role permissions are merged in real-time.
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 space-y-3">
          <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Custom Role</Label>
          <Select value={selectedRoleId} onValueChange={setSelectedRoleId}>
            <SelectTrigger className="h-10">
              <SelectValue placeholder="Select a role..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No role (direct permissions only)</SelectItem>
              {roles.map(r => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name} ({r.permissions.length} perms)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {roles.length === 0 && (
            <p className="text-xs text-muted-foreground">No custom roles created yet. Create roles in the Role Management page.</p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={handleSave} disabled={isPending} className="gap-2">
            {isPending && <Loader2 className="size-4 animate-spin" />}
            Save Assignment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ─────────────────────────────────────────────────────────────
   Admin Row Card
───────────────────────────────────────────────────────────── */
function AdminCard({
  admin, onEdit, onDelete, onAssignRole,
}: { admin: AdminRecord; onEdit: (a: AdminRecord) => void; onDelete: (a: AdminRecord) => void; onAssignRole: (a: AdminRecord) => void }) {
  const isSA = admin.isSuperAdmin || admin.role === 'super_admin';
  const permCount = admin.permissions.includes('*') ? 'All sections' : `${admin.permissions.length} section${admin.permissions.length !== 1 ? 's' : ''}`;
  const isProtected = admin.id === SUPER_ADMIN_UID;

  return (
    <div className={cn(
      'flex items-center justify-between gap-4 p-4 rounded-xl border transition-colors',
      isSA ? 'bg-primary/5 border-primary/20' : 'bg-card hover:bg-muted/30',
    )}>
      <div className="flex items-center gap-3 min-w-0">
        <div className={cn(
          'size-10 rounded-xl flex items-center justify-center shrink-0 font-black text-base',
          isSA ? 'bg-primary text-white' : 'bg-muted text-muted-foreground',
        )}>
          {isSA ? <Shield className="size-5" /> : (admin.displayName?.[0]?.toUpperCase() || 'A')}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-bold text-sm truncate">{admin.displayName || 'Unnamed'}</p>
            {isSA ? (
              <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-black px-2">
                SUPER ADMIN
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-[10px] font-bold px-2">ADMIN</Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground truncate">{admin.email}</p>
          <p className="text-[10px] text-muted-foreground/70 mt-0.5 font-medium">{permCount}</p>
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8 shrink-0">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="rounded-xl">
          <DropdownMenuLabel>Actions</DropdownMenuLabel>
          <DropdownMenuItem
            className="gap-2 cursor-pointer"
            onSelect={() => onEdit(admin)}
            disabled={isProtected}
          >
            <ShieldCheck className="size-4" /> Edit Permissions
          </DropdownMenuItem>
          <DropdownMenuItem
            className="gap-2 cursor-pointer"
            onSelect={() => onAssignRole(admin)}
            disabled={isProtected}
          >
            <Shield className="size-4" /> Assign Role
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive gap-2 cursor-pointer"
            onSelect={() => onDelete(admin)}
            disabled={isProtected}
          >
            <Trash2 className="size-4" /> Remove Admin
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Main Page
───────────────────────────────────────────────────────────── */
export default function AdminsPage() {
  const { toast } = useToast();
  const { user, isSuperAdmin: viewerIsSuperAdmin } = useAdmin();
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isBootstrapping, startBootstrap] = useTransition();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AdminRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminRecord | null>(null);
  const [assignRoleTarget, setAssignRoleTarget] = useState<AdminRecord | null>(null);
  const [isDeleting, startDelete] = useTransition();
  const [filter, setFilter] = useState<'all' | 'super_admin' | 'admin'>('all');

  const loadAdmins = useCallback(async () => {
    setIsLoading(true);
    const res = await listAdminsAction();
    if (res.success) setAdmins(res.admins as AdminRecord[]);
    else toast({ title: 'Failed to load admins', description: res.error, variant: 'destructive' });
    setIsLoading(false);
  }, [toast]);

  useEffect(() => { loadAdmins(); }, [loadAdmins]);

  const handleBootstrap = () => {
    startBootstrap(async () => {
      const res = await bootstrapSuperAdminAction();
      if (res.success) {
        toast({ title: 'Super Admin Bootstrapped', description: 'Firestore document created via Admin SDK.' });
        loadAdmins();
      } else {
        toast({ title: 'Bootstrap Failed', description: res.error, variant: 'destructive' });
      }
    });
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    startDelete(async () => {
      const res = await deleteAdminAction(deleteTarget.id);
      if (res.success) {
        toast({ title: 'Admin Removed', description: `${deleteTarget.displayName} has been removed.` });
        setDeleteTarget(null);
        loadAdmins();
      } else {
        toast({ title: 'Delete Failed', description: res.error, variant: 'destructive' });
      }
    });
  };

  const filtered = admins.filter(a => filter === 'all' || a.role === filter);
  const superAdminCount = admins.filter(a => a.role === 'super_admin').length;
  const hasBootstrapped = admins.some(a => a.id === SUPER_ADMIN_UID);

  return (
    <div className="flex-1 space-y-6 p-4 pt-6 md:p-8">
      {/* Bootstrap Banner */}
      {!hasBootstrapped && !isLoading && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start gap-3">
          <ShieldAlert className="size-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-sm text-amber-700 dark:text-amber-400">Super Admin Not Registered</p>
            <p className="text-xs text-amber-600 dark:text-amber-500 mt-0.5">
              The super admin Firestore document doesn&apos;t exist yet. Click below to bootstrap it using the Admin SDK (bypasses all rules).
            </p>
          </div>
          <Button size="sm" onClick={handleBootstrap} disabled={isBootstrapping}
            className="shrink-0 bg-amber-500 hover:bg-amber-600 text-white border-none gap-2">
            {isBootstrapping && <Loader2 className="size-3 animate-spin" />}
            Bootstrap Now
          </Button>
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="size-5 text-primary" /> Admin Management
            </CardTitle>
            <CardDescription className="mt-1">
              Create sub-admins and control which sections they can access.
              {admins.length > 0 && ` ${admins.length} admin${admins.length !== 1 ? 's' : ''} registered.`}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="icon" onClick={loadAdmins} disabled={isLoading} title="Refresh">
              <RefreshCw className={cn('size-4', isLoading && 'animate-spin')} />
            </Button>
            <Button onClick={() => setIsCreateOpen(true)} className="gap-2">
              <PlusCircle className="size-4" /> Add Admin
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={filter} onValueChange={v => setFilter(v as any)}>
            <TabsList className="h-9">
              <TabsTrigger value="all" className="text-xs font-bold">All ({admins.length})</TabsTrigger>
              <TabsTrigger value="super_admin" className="text-xs font-bold">Super Admins ({superAdminCount})</TabsTrigger>
              <TabsTrigger value="admin" className="text-xs font-bold">Admins ({admins.length - superAdminCount})</TabsTrigger>
            </TabsList>
          </Tabs>

          {isLoading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground gap-3">
              <Loader2 className="size-5 animate-spin" />
              <span className="text-sm font-medium">Loading admins...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
              <Shield className="size-10 opacity-20" />
              <p className="text-sm font-bold uppercase tracking-widest">No admins found</p>
              <p className="text-xs opacity-60">Click &quot;Add Admin&quot; to get started</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filtered.map(admin => (
                <AdminCard
                  key={admin.id}
                  admin={admin}
                  onEdit={setEditTarget}
                  onDelete={setDeleteTarget}
                  onAssignRole={setAssignRoleTarget}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <CreateAdminDialog
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={loadAdmins}
        creatorUid={user?.uid || SUPER_ADMIN_UID}
      />

      <EditPermissionsDialog
        admin={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={loadAdmins}
      />

      <AssignRoleDialog
        admin={assignRoleTarget}
        onClose={() => setAssignRoleTarget(null)}
        onSaved={loadAdmins}
        assignerUid={user?.uid || SUPER_ADMIN_UID}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Admin Account?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete <strong>{deleteTarget?.displayName}</strong>&apos;s admin account
              from Firebase Auth and Firestore. They will immediately lose all access.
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
              Remove Admin
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
