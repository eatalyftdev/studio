'use client';

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { columns } from './columns';
import { DataTable } from './data-table';
import { User } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { sendPasswordReset } from '@/services/auth.service';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Users, UserPlus, Lock, Mail, ShieldCheck, Phone, Car, Wrench, Baby, Building, Zap } from 'lucide-react';

const FALLBACK_ROLE_OPTIONS = [
    { value: 'customer', label: 'Customer', icon: '👤' },
    { value: 'driver', label: 'Driver', icon: '🚗' },
    { value: 'delivery_agent', label: 'Delivery Agent', icon: '🛵' },
    { value: 'vendor', label: 'Vendor', icon: '🏪' },
    { value: 'agency', label: 'Agency', icon: '🚌' },
    { value: 'handyman', label: 'Handyman', icon: '🔧' },
    { value: 'nanny', label: 'Nanny', icon: '👶' },
    { value: 'hotel_manager', label: 'Hotel Manager', icon: '🏨' },
    { value: 'creator', label: 'Creator', icon: '⭐' },
    { value: 'admin', label: 'Administrator', icon: '🛡️' },
    { value: 'super_admin', label: 'Super Administrator', icon: '🔐' },
];

const userSchema = z.object({
    role:        z.string().min(1, 'Role is required'),
    firstName:   z.string().min(1, 'First name is required'),
    lastName:    z.string().min(1, 'Last name is required'),
    email:       z.string().email('Invalid email address'),
    phoneNumber: z.string().optional(),
    password:    z.string().min(8, 'Password must be at least 8 characters'),
    vehicleModel:  z.string().optional(),
    licensePlate:  z.string().optional(),
    vehicleType:   z.string().optional(),
    specialty:     z.string().optional(),
    ratePerHour:   z.coerce.number().optional(),
    hotelName:     z.string().optional(),
});

type UserFormValue = z.infer<typeof userSchema>;

function AddUserForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [roleOptions,setRoleOptions] = useState<Array<{value:string;label:string;icon:string}>>(FALLBACK_ROLE_OPTIONS);
    useEffect(()=>{
        fetch('/api/admin/roles',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{
            if(Array.isArray(j?.roles))setRoleOptions(j.roles.filter((r:any)=>r.isSystem).map((r:any)=>({value:r.slug,label:r.name,icon:'🛡️'})));
        }).catch(()=>undefined);
    },[]);

    const form = useForm<UserFormValue>({
        resolver: zodResolver(userSchema),
        defaultValues: {
            role: 'customer', firstName: '', lastName: '',
            email: '', phoneNumber: '', password: '',
        }
    });

    const selectedRole = form.watch('role');

    const onSubmit = async (data: UserFormValue) => {
        setIsSubmitting(true);
        try {
            const response=await fetch('/api/admin/users',{
                method:'POST',headers:{'Content-Type':'application/json'},
                body:JSON.stringify({role:data.role,fullName:`${data.firstName} ${data.lastName}`.trim(),
                    email:data.email,password:data.password,phone:data.phoneNumber||'',
                    profile:{vehicleModel:data.vehicleModel,licensePlate:data.licensePlate,vehicleType:data.vehicleType,specialty:data.specialty,ratePerHour:data.ratePerHour,hotelName:data.hotelName}}),
            });
            const result=await response.json().catch(()=>({}));
            if(!response.ok)throw new Error(result.error||'USER_CREATE_FAILED');
            toast({title:'Account Created',description:`${data.firstName} ${data.lastName} (${data.role}) has been provisioned.`});
            form.reset();onFormSubmit();
        }catch(error){
            toast({title:'Error',description:(error as Error).message,variant:'destructive'});
        }finally{setIsSubmitting(false);}
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
                <FormField control={form.control} name="role" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Role / Account Type</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                                <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                    <SelectValue placeholder="Select role" />
                                </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                                {roleOptions.map(r => (
                                    <SelectItem key={r.value} value={r.value}>
                                        <span className="flex items-center gap-2">{r.icon} {r.label}</span>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )}/>

                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="firstName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">First Name</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="John" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}/>
                    <FormField control={form.control} name="lastName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Last Name</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Doe" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}/>
                </div>

                <FormField control={form.control} name="email" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Email</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                                <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" placeholder="user@example.com" type="email" {...field} />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}/>

                <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Phone</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                                <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" placeholder="+237..." type="tel" {...field} />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}/>

                <FormField control={form.control} name="password" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Password</FormLabel>
                        <FormControl>
                            <div className="relative group">
                                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                                <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" placeholder="••••••••" type="password" {...field} />
                            </div>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )}/>

                {selectedRole === 'driver' && (
                    <div className="grid grid-cols-2 gap-4">
                        <FormField control={form.control} name="vehicleModel" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Vehicle Model</FormLabel>
                                <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Toyota Corolla" {...field} /></FormControl>
                            </FormItem>
                        )}/>
                        <FormField control={form.control} name="licensePlate" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">License Plate</FormLabel>
                                <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="LT 1234 A" {...field} /></FormControl>
                            </FormItem>
                        )}/>
                    </div>
                )}

                {selectedRole === 'agent' && (
                    <FormField control={form.control} name="vehicleType" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Vehicle Type</FormLabel>
                            <Select onValueChange={field.onChange} defaultValue="bike">
                                <FormControl>
                                    <SelectTrigger className="h-12 bg-secondary/50 border-none rounded-xl font-bold">
                                        <SelectValue />
                                    </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                    <SelectItem value="bike">Motorcycle / Bike</SelectItem>
                                    <SelectItem value="car">Car</SelectItem>
                                    <SelectItem value="van">Van / Minivan</SelectItem>
                                </SelectContent>
                            </Select>
                        </FormItem>
                    )}/>
                )}

                {(selectedRole === 'handyman') && (
                    <div className="grid grid-cols-2 gap-4">
                        <FormField control={form.control} name="specialty" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Specialty</FormLabel>
                                <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Electrician, Plumber..." {...field} /></FormControl>
                            </FormItem>
                        )}/>
                        <FormField control={form.control} name="ratePerHour" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Rate / Hour (₣)</FormLabel>
                                <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" type="number" placeholder="5000" {...field} /></FormControl>
                            </FormItem>
                        )}/>
                    </div>
                )}

                {(selectedRole === 'nanny' || selectedRole === 'maid') && (
                    <FormField control={form.control} name="ratePerHour" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Rate / Hour (₣)</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" type="number" placeholder="3000" {...field} /></FormControl>
                        </FormItem>
                    )}/>
                )}

                {selectedRole === 'hotel_manager' && (
                    <FormField control={form.control} name="hotelName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Hotel Name</FormLabel>
                            <FormControl>
                                <div className="relative group">
                                    <Building className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                                    <Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold pl-10" placeholder="Hotel Hilton Yaoundé" {...field} />
                                </div>
                            </FormControl>
                        </FormItem>
                    )}/>
                )}

                <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 flex items-start gap-3">
                    <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
                    <p className="text-[9px] font-bold text-muted-foreground leading-relaxed uppercase">
                        Secure provisioning: Firebase Authentication creates the identity; MariaDB stores the profile, wallet and assigned role. Permissions are enforced server-side.
                    </p>
                </div>

                <Button type="submit" disabled={isSubmitting} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                    {isSubmitting ? 'Provisioning Account...' : 'Create Account'}
                </Button>
            </form>
        </Form>
    );
}

export default function UsersPage() {
    const { toast } = useToast();
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [userToDelete, setUserToDelete] = useState<{ id: string; name: string } | null>(null);
    const [users,setUsers] = useState<User[]>([]);
    const [isLoading,setIsLoading] = useState(true);
    const [roleTarget,setRoleTarget] = useState<{id:string;name:string;roles:string[]}|null>(null);
    const [availableRoles,setAvailableRoles] = useState<Array<{slug:string;name:string}>>([]);
    const [selectedRole,setSelectedRole] = useState('');
    const [roleSaving,setRoleSaving] = useState(false);

    const refreshUsers = useCallback(async()=>{
        setIsLoading(true);
        try{
            const response=await fetch('/api/admin/users',{cache:'no-store'});
            const data=await response.json().catch(()=>({}));
            if(!response.ok)throw new Error(data.error||'USER_LIST_FAILED');
            setUsers(Array.isArray(data.users)?data.users:[]);
        }catch(error){toast({title:'Could not load users',description:(error as Error).message,variant:'destructive'});}
        finally{setIsLoading(false);}
    },[toast]);

    useEffect(()=>{
        void refreshUsers();
        fetch('/api/admin/roles',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>{
            if(Array.isArray(j?.roles))setAvailableRoles(j.roles.map((r:any)=>({slug:r.slug,name:r.name})));
        }).catch(()=>undefined);
    },[refreshUsers]);

    const handleDeleteUser = useCallback(async () => {
        if (!userToDelete) return;
        try {
            const response=await fetch(`/api/admin/users/${encodeURIComponent(userToDelete.id)}`,{method:'DELETE'});
            const result=await response.json().catch(()=>({}));
            if(!response.ok)throw new Error(result.error||'USER_DELETE_FAILED');
            toast({title:'Account Deactivated',description:`${userToDelete.name} was soft-deleted and sessions were revoked.`});
            await refreshUsers();
        } catch (error) {
            toast({ title: 'Error', description: (error as Error).message, variant: 'destructive' });
        } finally {
            setUserToDelete(null);
        }
    }, [userToDelete, toast, refreshUsers]);

    const handleSuspendUser = useCallback(async (uid: string, name: string) => {
        try {
            const response=await fetch(`/api/admin/users/${encodeURIComponent(uid)}/status`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'suspended'})});
            const result=await response.json().catch(()=>({}));
            if(!response.ok)throw new Error(result.error||'USER_SUSPEND_FAILED');
            toast({title:'Account Suspended',description:`${name} has been suspended and cannot log in.`});
            await refreshUsers();
        } catch (error) {
            toast({ title: 'Error', description: (error as Error).message, variant: 'destructive' });
        }
    }, [toast,refreshUsers]);

    const handleActivateUser = useCallback(async (uid: string, name: string) => {
        try {
            const response=await fetch(`/api/admin/users/${encodeURIComponent(uid)}/status`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'active'})});
            const result=await response.json().catch(()=>({}));
            if(!response.ok)throw new Error(result.error||'USER_ACTIVATE_FAILED');
            toast({title:'Account Activated',description:`${name} can now log in.`});
            await refreshUsers();
        } catch (error) {
            toast({ title: 'Error', description: (error as Error).message, variant: 'destructive' });
        }
    }, [toast,refreshUsers]);

    const handleResetPassword = useCallback(async (email: string) => {
        const { error } = await sendPasswordReset(email);
        if (error) {
            toast({ title: 'Reset Failed', description: error, variant: 'destructive' });
        } else {
            toast({ title: 'Reset Sent', description: `Password reset email sent to ${email}.` });
        }
    }, [toast]);

    const openDeleteDialog = useCallback((id: string, name: string) => {
        setUserToDelete({ id, name });
    }, []);

    const openRoleDialog=useCallback((id:string,name:string,roles:string[])=>{setRoleTarget({id,name,roles});setSelectedRole('');},[]);
    const assignRole=useCallback(async(active:boolean,roleSlug:string)=>{
        if(!roleTarget)return;setRoleSaving(true);
        try{
            const response=await fetch(`/api/admin/users/${encodeURIComponent(roleTarget.id)}/role`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({roleSlug,active})});
            const data=await response.json().catch(()=>({}));
            if(!response.ok)throw new Error(data.error||'ROLE_ASSIGNMENT_FAILED');
            toast({title:active?'Role Assigned':'Role Revoked',description:`${roleSlug} access updated for ${roleTarget.name}. They must sign in again.`});
            await refreshUsers();setRoleTarget(null);
        }catch(error){toast({title:'Role update failed',description:(error as Error).message,variant:'destructive'});}
        finally{setRoleSaving(false);}
    },[roleTarget,toast,refreshUsers]);
    const tableColumns = useMemo(
        () => columns(openDeleteDialog, handleSuspendUser, handleActivateUser, handleResetPassword,openRoleDialog),
        [openDeleteDialog, handleSuspendUser, handleActivateUser, handleResetPassword,openRoleDialog]
    );
    const filteredUsers = users?.filter(u => u.id !== '_init') || [];

    return (
        <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">User Management</h2>
                    <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Audit and regulate global ecosystem identities</p>
                </div>
                <Button asChild variant="outline" className="h-11 px-5 font-bold uppercase tracking-widest text-xs">
                    <Link href="/admin/management/roles">Roles & Permissions</Link>
                </Button>
                <Button onClick={() => setIsCreateOpen(true)} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                    <UserPlus className="mr-2" size={16} /> New Account
                </Button>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                            <Users size={20} />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black uppercase tracking-tight">Identity Registry</CardTitle>
                            <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Platform-wide authorized personnel</CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? (
                        <div className="p-12 text-center"><p className="text-xs font-bold uppercase tracking-widest animate-pulse">Syncing User Core...</p></div>
                    ) : (
                        <div className="overflow-x-auto">
                            <DataTable columns={tableColumns} data={filteredUsers} filterColumn="email" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="max-w-lg rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10 sticky top-0 z-10">
                        <div className="flex items-center justify-center gap-2 mb-1">
                            <Zap className="size-5 text-primary" />
                            <DialogTitle className="font-black uppercase tracking-tighter text-2xl text-primary text-center">God Mode — Create Account</DialogTitle>
                        </div>
                        <DialogDescription className="text-center text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-2">
                            Provision any role instantly via Admin SDK — bypasses all client-side rules.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-8 pt-4">
                        <AddUserForm onFormSubmit={() => {setIsCreateOpen(false);void refreshUsers();}} />
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog open={!!roleTarget} onOpenChange={(open)=>!open&&setRoleTarget(null)}>
                <DialogContent className="max-w-md rounded-2xl">
                    <DialogHeader>
                        <DialogTitle>Manage roles and access</DialogTitle>
                        <DialogDescription>Assign or revoke MariaDB roles for {roleTarget?.name}. Role changes revoke existing sessions.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Current roles</p>
                            {roleTarget?.roles.length ? roleTarget.roles.map(role=>(
                                <div key={role} className="flex items-center justify-between rounded-lg border p-2">
                                    <span className="text-sm font-medium">{role}</span>
                                    <Button size="sm" variant="outline" disabled={roleSaving} onClick={()=>void assignRole(false,role)}>Revoke</Button>
                                </div>
                            )) : <p className="text-sm text-muted-foreground">No active roles assigned.</p>}
                        </div>
                        <div className="space-y-2">
                            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Assign role</p>
                            <Select value={selectedRole} onValueChange={setSelectedRole}>
                                <SelectTrigger><SelectValue placeholder="Choose a role" /></SelectTrigger>
                                <SelectContent>{availableRoles.filter(r=>!roleTarget?.roles.includes(r.slug)).map(r=><SelectItem key={r.slug} value={r.slug}>{r.name}</SelectItem>)}</SelectContent>
                            </Select>
                            <Button className="w-full" disabled={!selectedRole||roleSaving} onClick={()=>void assignRole(true,selectedRole)}>
                                {roleSaving?'Saving…':'Assign role'}
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            <AlertDialog open={!!userToDelete} onOpenChange={(open) => !open && setUserToDelete(null)}>
                <AlertDialogContent className="rounded-2xl border-none shadow-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="font-black uppercase tracking-tighter text-xl text-destructive text-center">Deactivate Account</AlertDialogTitle>
                        <AlertDialogDescription className="text-center font-medium leading-relaxed">
                            This will soft-delete <strong>{userToDelete?.name}</strong>, revoke assigned roles and sessions, and disable Firebase sign-in. Financial records are preserved.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 sm:gap-0">
                        <AlertDialogCancel className="rounded-xl h-12 font-bold uppercase tracking-widest text-xs">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteUser} className="bg-destructive hover:bg-destructive/90 rounded-xl h-12 font-black uppercase tracking-widest text-xs shadow-lg shadow-destructive/20">Delete Account</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
