
'use client';

import React, { useState, useMemo, useCallback } from 'react';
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
import { MoreHorizontal, ArrowUpDown, Trash } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, serverTimestamp, writeBatch, query } from 'firebase/firestore';
import { deleteDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuLabel, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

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
  // We can't set password from here for security reasons, so we remove it.
  // The system would typically send an invite email.
  role: z.enum(['admin', 'super_admin']),
});

type AdminFormValue = z.infer<typeof adminSchema>;

function AddAdminForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    // In a real app, this would call a Cloud Function to create an auth user
    // and send an invite, then create the Firestore docs.
    const handleCreateAdmin = async (data: AdminFormValue) => {
        setIsSubmitting(true);
        toast({
            title: "Action Disabled",
            description: `Admin creation is currently disabled. This requires a secure server-side function.`,
            variant: "destructive"
        });
        console.log("Simulating admin creation with data:", data);
        setTimeout(() => {
            setIsSubmitting(false);
            onFormSubmit();
        }, 1000);
    };
    
    const form = useForm<AdminFormValue>({
        resolver: zodResolver(adminSchema),
        defaultValues: {
            displayName: '',
            email: '',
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

const getColumns = (openDeleteDialog: (adminId: string, adminName: string) => void): ColumnDef<Admin>[] => [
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
        cell: ({ row }) => row.original.createdAt ? new Date(row.original.createdAt.toDate()).toLocaleDateString() : 'N/A'
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        const admin = row.original;
        // Prevent deleting the main super admin
        if (admin.id === 'pIjFp8ajD0ZLIE4rCqucJQFMQwZ2') {
            return null;
        }

        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              <DropdownMenuItem disabled>Edit Permissions</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive flex items-center gap-2"
                onSelect={() => openDeleteDialog(admin.id, admin.displayName || 'this admin')}
              >
                <Trash className="h-4 w-4" />
                Delete Admin
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
];

export default function AdminsPage() {
    const { toast } = useToast();
    const firestore = useFirestore();
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [adminToDelete, setAdminToDelete] = useState<{ id: string; name: string } | null>(null);

    const adminsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'admins'));
    }, [firestore]);
    const { data: admins, isLoading } = useCollection<Admin>(adminsQuery);

    const handleDeleteAdmin = useCallback(async () => {
        if (!adminToDelete || !firestore) return;
        
        // This is a simplified deletion. In a real app, this should be a Cloud Function
        // that also deletes the user from Firebase Authentication. Deleting from client-side is risky.
        const adminRef = doc(firestore, 'admins', adminToDelete.id);
        deleteDocumentNonBlocking(adminRef);

        // Also remove their user doc to revoke role-based access if any
        const userRef = doc(firestore, 'users', adminToDelete.id);
        deleteDocumentNonBlocking(userRef);

        toast({ title: 'Admin Removed', description: `${adminToDelete.name} has been removed. Remember to delete their auth account.` });
        setAdminToDelete(null);
    }, [firestore, adminToDelete, toast]);
    
    const openDeleteDialog = (id: string, name: string) => {
        setAdminToDelete({ id, name });
    };

    const tableColumns = useMemo(() => getColumns(openDeleteDialog), []);
    const filteredAdmins = admins?.filter(a => a.id !== '_init') || [];

  return (
    <>
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
              <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                      <div>
                        <CardTitle>Admin Management</CardTitle>
                        <CardDescription>Create, view, and manage administrator accounts.</CardDescription>
                      </div>
                       <Button onClick={() => setIsCreateOpen(true)}>Add New Admin</Button>
                  </CardHeader>
                  <CardContent>
                      {isLoading ? <p>Loading admins...</p> : (
                          <DataTable 
                              columns={tableColumns} 
                              data={filteredAdmins}
                              filterColumn='email'
                          />
                      )}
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
      <AlertDialog open={!!adminToDelete} onOpenChange={(open) => !open && setAdminToDelete(null)}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                    This will permanently delete the admin account for <strong>{adminToDelete?.name}</strong>. This action cannot be undone.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteAdmin} className="bg-destructive hover:bg-destructive/80">Delete</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
