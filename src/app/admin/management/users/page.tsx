
'use client';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { columns } from './columns';
import { DataTable } from './data-table';
import { User } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useState, useMemo, useCallback } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, doc } from 'firebase/firestore';
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

const userSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email address'),
  phoneNumber: z.string().optional(),
});

type UserFormValue = z.infer<typeof userSchema>;

function AddUserForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    const form = useForm<UserFormValue>({
        resolver: zodResolver(userSchema),
        defaultValues: {
            firstName: '',
            lastName: '',
            email: '',
            phoneNumber: '',
        }
    });

    const onSubmit = async (data: UserFormValue) => {
        setIsSubmitting(true);
        // Data submission is disabled for security. A cloud function would handle this.
        toast({ title: "Action Disabled", description: "User creation is disabled on the client. This should be a server-side action." });
        console.log("Simulating user creation with data:", data);
        setTimeout(() => {
            setIsSubmitting(false);
            onFormSubmit();
        }, 1000);
    };
    
    return (
       <Form {...form}>
           <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                    control={form.control}
                    name="firstName"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>First Name</FormLabel>
                            <FormControl><Input placeholder="John" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="lastName"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Last Name</FormLabel>
                            <FormControl><Input placeholder="Doe" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                 <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Email</FormLabel>
                            <FormControl><Input placeholder="user@example.com" type="email" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                 <FormField
                    control={form.control}
                    name="phoneNumber"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Phone Number</FormLabel>
                            <FormControl><Input placeholder="+237..." type="tel" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <Button type="submit" disabled={isSubmitting} className="w-full">
                   {isSubmitting ? 'Creating...' : 'Create User'}
                </Button>
            </form>
       </Form>
    )
}


export default function UsersPage() {
    const { toast } = useToast();
    const firestore = useFirestore();
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [userToDelete, setUserToDelete] = useState<{ id: string; name: string } | null>(null);

    const usersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'users'));
    }, [firestore]);

    const { data: users, isLoading } = useCollection<User>(usersQuery);

    const handleDeleteUser = useCallback(async () => {
        if (!userToDelete || !firestore) return;

        // Note: This only deletes the Firestore record.
        // A robust solution requires a Cloud Function to delete the Firebase Auth user as well.
        const userRef = doc(firestore, 'users', userToDelete.id);
        deleteDocumentNonBlocking(userRef);

        toast({
            variant: 'default',
            title: 'User Removed',
            description: `${userToDelete.name} has been removed from Firestore. Remember to delete from Firebase Auth.`,
        });
        setUserToDelete(null);
    }, [firestore, userToDelete, toast]);

    const openDeleteDialog = useCallback((id: string, name: string) => {
        setUserToDelete({ id, name });
    }, []);
    
    const tableColumns = useMemo(() => columns(openDeleteDialog), [openDeleteDialog]);

    const filteredUsers = users?.filter(u => u.id !== '_init') || [];

  return (
    <>
    <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
            <Card>
                <CardHeader>
                <CardTitle>User Management</CardTitle>
                <CardDescription>View and manage all registered users on the platform.</CardDescription>
                </CardHeader>
                <CardContent>
                    {isLoading ? <p>Loading users...</p> : (
                        <DataTable 
                            columns={tableColumns} 
                            data={filteredUsers} 
                            filterColumn="email"
                            onAddClick={() => setIsCreateOpen(true)}
                        />
                    )}
                </CardContent>
            </Card>
        </div>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Add New User</DialogTitle>
            </DialogHeader>
            <AddUserForm onFormSubmit={() => setIsCreateOpen(false)} />
        </DialogContent>
    </Dialog>
    <AlertDialog open={!!userToDelete} onOpenChange={(open) => !open && setUserToDelete(null)}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                    This will permanently delete the user <strong>{userToDelete?.name}</strong>. This action cannot be undone.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDeleteUser} className="bg-destructive hover:bg-destructive/80">Delete</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
