
'use client';

import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, doc, deleteDoc, setDoc } from 'firebase/firestore';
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

const userSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Invalid email address'),
  phoneNumber: z.string().optional(),
});

type UserFormValue = z.infer<typeof userSchema>;

function AddUserForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const firestore = useFirestore();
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
        if (!firestore) return;
        setIsSubmitting(true);
        try {
            // In a real app, this would involve Firebase Auth creation first.
            // For this admin panel, we are creating a Firestore record.
            const newDocRef = doc(collection(firestore, 'users'));
            await setDoc(newDocRef, {
                id: newDocRef.id,
                ...data,
                walletBalance: 0, // Default value
            });
            toast({ title: "User Created", description: `${data.firstName} ${data.lastName} has been added.` });
            form.reset();
            onFormSubmit();
        } catch (error) {
            console.error("Error creating user:", error);
            toast({ title: "Error", description: "Could not create user.", variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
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
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isCreateOpen, setIsCreateOpen] = useState(false);

    const usersQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'users'));
    }, [firestore]);

    const { data: users, isLoading } = useCollection<User>(usersQuery);

    const handleDeleteUser = useCallback(async (userId: string) => {
        if (!firestore) return;
        if (confirm('Are you sure you want to delete this user? This action cannot be undone.')) {
            try {
                await deleteDoc(doc(firestore, 'users', userId));
                toast({
                    title: 'User Deleted',
                    description: 'The user has been successfully removed.',
                });
            } catch (error) {
                 toast({
                    variant: 'destructive',
                    title: 'Error',
                    description: 'Could not delete the user.',
                });
            }
        }
    }, [firestore, toast]);
    
    const tableColumns = useMemo(() => columns(handleDeleteUser), [handleDeleteUser]);

    const filteredUsers = users?.filter(u => u.id !== '_init');

  return (
    <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
            <Card>
                <CardHeader>
                <CardTitle>User Management</CardTitle>
                <CardDescription>View and manage all registered users on the platform.</CardDescription>
                </CardHeader>
                <CardContent>
                    {isLoading && <p>Loading users...</p>}
                    {filteredUsers ? (
                        <DataTable 
                            columns={tableColumns} 
                            data={filteredUsers} 
                            filterColumn="email"
                            onAddClick={() => setIsCreateOpen(true)}
                        />
                    ) : <p>No users found.</p>}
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
  );
}
