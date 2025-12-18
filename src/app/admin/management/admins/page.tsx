
'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { useCollection, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { collection, query, doc, deleteDoc, setDoc } from 'firebase/firestore';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';

type Admin = {
  id: string;
  email: string;
  role: 'super_admin' | 'admin';
  displayName?: string;
  createdAt: { toDate: () => Date };
};

const adminSchema = z.object({
  displayName: z.string().min(1, 'Display name is required'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['admin', 'super_admin']),
});

type AdminFormValue = z.infer<typeof adminSchema>;

function AddAdminForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    // This is a placeholder for creating a user. In a real app, this would be a secure backend process.
    const handleCreateAdmin = async (data: AdminFormValue) => {
        setIsSubmitting(true);
        try {
            // NOTE: This is a client-side simulation of admin creation.
            // In a production environment, this should be a secure backend function
            // that uses the Firebase Admin SDK.
            toast({
                title: "Admin Creation Simulated",
                description: `In a real app, a secure backend function would create ${data.email}.`,
            });
            console.log("Simulating admin creation with data:", data);
            // Simulate success
            onFormSubmit();
        } catch (error) {
            console.error("Error creating admin:", error);
            toast({ title: "Error", description: "Could not create admin.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };
    
    const form = useForm<AdminFormValue>({
        resolver: zodResolver(adminSchema),
        defaultValues: {
            displayName: '',
            email: '',
            password: '',
            role: 'admin',
        }
    });

    return (
       <Form {...form}>
           <form onSubmit={form.handleSubmit(handleCreateAdmin)} className="space-y-4">
                <FormField control={form.control} name="displayName" render={({ field }) => (
                    <FormItem><FormLabel>Display Name</FormLabel><FormControl><Input placeholder="John Doe" {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
                 <FormField control={form.control} name="email" render={({ field }) => (
                    <FormItem><FormLabel>Email</FormLabel><FormControl><Input placeholder="admin@example.com" type="email" {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
                <FormField control={form.control} name="password" render={({ field }) => (
                    <FormItem><FormLabel>Temporary Password</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
                <Controller
                    name="role"
                    control={form.control}
                    render={({ field }) => (
                        <FormItem className="space-y-3">
                        <FormLabel>Role</FormLabel>
                        <FormControl>
                            <RadioGroup onValueChange={field.onChange} defaultValue={field.value} className="flex flex-col space-y-1">
                                <FormItem className="flex items-center space-x-3 space-y-0">
                                    <FormControl><RadioGroupItem value="admin" /></FormControl>
                                    <FormLabel className="font-normal">Admin (Limited Permissions)</FormLabel>
                                </FormItem>
                                <FormItem className="flex items-center space-x-3 space-y-0">
                                    <FormControl><RadioGroupItem value="super_admin" /></FormControl>
                                    <FormLabel className="font-normal">Super Admin (Full Access)</FormLabel>
                                </FormItem>
                            </RadioGroup>
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
                <Button type="submit" disabled={isSubmitting} className="w-full">
                   {isSubmitting ? 'Creating...' : 'Create Admin'}
                </Button>
            </form>
       </Form>
    )
}

const getColumns = (deleteAdmin: (adminId: string) => void): ColumnDef<Admin>[] => [
    { accessorKey: 'displayName', header: 'Name' },
    { accessorKey: 'email', header: 'Email' },
    { 
        accessorKey: 'role', 
        header: 'Role',
        cell: ({ row }) => <Badge variant={row.original.role === 'super_admin' ? 'default' : 'secondary'} className="capitalize">{row.original.role.replace('_', ' ')}</Badge>
    },
    { 
        accessorKey: 'createdAt', 
        header: 'Created At',
        cell: ({ row }) => new Date(row.original.createdAt.toDate()).toLocaleDateString()
    },
];

export default function AdminsPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isCreateOpen, setIsCreateOpen] = useState(false);

    const adminsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        // Corrected path from 'system/admins' to 'admins'
        return query(collection(firestore, 'admins'));
    }, [firestore]);

    const { data: admins, isLoading } = useCollection<Admin>(adminsQuery);

    const handleDeleteAdmin = useCallback(async (adminId: string) => {
        if (!firestore) return;
        toast({ title: 'Action Not Implemented', description: 'Admin deletion needs a secure backend function.', variant: 'destructive'});
    }, [firestore, toast]);
    
    const tableColumns = useMemo(() => getColumns(handleDeleteAdmin), [handleDeleteAdmin]);
    const filteredAdmins = admins?.filter(a => a.id !== 'placeholder');

  return (
    <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
            <Card>
                <CardHeader>
                <CardTitle>Admin Management</CardTitle>
                <CardDescription>Create, view, and manage administrator accounts.</CardDescription>
                </CardHeader>
                <CardContent>
                    {isLoading && <p>Loading admins...</p>}
                    {filteredAdmins ? (
                        <DataTable 
                            columns={tableColumns} 
                            data={filteredAdmins}
                            filterColumn='email'
                            onAddClick={() => setIsCreateOpen(true)}
                        />
                    ) : <p>No admins found.</p>}
                </CardContent>
            </Card>
        </div>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Add New Administrator</DialogTitle>
            </DialogHeader>
            <AddAdminForm onFormSubmit={() => setIsCreateOpen(false)} />
        </DialogContent>
    </Dialog>
  );
}
