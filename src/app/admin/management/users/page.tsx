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
        // Data submission is disabled.
        toast({ title: "Action Disabled", description: "User creation is currently disabled." });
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
    const [isCreateOpen, setIsCreateOpen] = useState(false);

    // Data fetching is disabled. Using static empty array.
    const users: User[] = [];
    const isLoading = false;

    const handleDeleteUser = useCallback(async (userId: string) => {
        toast({
            variant: 'destructive',
            title: 'Action Disabled',
            description: 'User deletion is currently disabled.',
        });
    }, [toast]);
    
    const tableColumns = useMemo(() => columns(handleDeleteUser), [handleDeleteUser]);

  return (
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
                            data={users} 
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
  );
}
