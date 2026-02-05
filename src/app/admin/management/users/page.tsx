'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { columns } from './columns';
import { DataTable } from './data-table';
import { User } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, doc, writeBatch } from 'firebase/firestore';
import { deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Users, UserPlus } from 'lucide-react';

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
        toast({ title: "Action Restricted", description: "User creation is managed via the secure onboarding flow.", variant: "destructive" });
        setTimeout(() => {
            setIsSubmitting(false);
            onFormSubmit();
        }, 1000);
    };
    
    return (
       <Form {...form}>
           <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="firstName" render={({ field }) => (
                        <FormItem><FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">First Name</FormLabel><FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="John" {...field} /></FormControl><FormMessage /></FormItem>
                    )}/>
                    <FormField control={form.control} name="lastName" render={({ field }) => (
                        <FormItem><FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Last Name</FormLabel><FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Doe" {...field} /></FormControl><FormMessage /></FormItem>
                    )}/>
                </div>
                 <FormField control={form.control} name="email" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Email Address</FormLabel><FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="user@example.com" type="email" {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
                 <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                    <FormItem><FormLabel className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground ml-1">Phone Number</FormLabel><FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="+237..." type="tel" {...field} /></FormControl><FormMessage /></FormItem>
                )}/>
                <Button type="submit" disabled={isSubmitting} className="w-full h-12 mt-2 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                   {isSubmitting ? 'Syncing...' : 'Request Creation'}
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

        const batch = writeBatch(firestore);
        
        // 1. Delete main user doc
        const userRef = doc(firestore, 'users', userToDelete.id);
        batch.delete(userRef);

        // 2. Delete wallet doc
        const walletRef = doc(firestore, 'wallets', userToDelete.id);
        batch.delete(walletRef);

        try {
            await batch.commit();
            toast({
                title: 'User Nuclear Wipe Complete',
                description: `${userToDelete.name} has been scrubbed from the ecosystem.`,
            });
        } catch (error: any) {
            toast({ variant: 'destructive', title: 'Deletion Error', description: error.message });
        } finally {
            setUserToDelete(null);
        }
    }, [firestore, userToDelete, toast]);

    const openDeleteDialog = useCallback((id: string, name: string) => {
        setUserToDelete({ id, name });
    }, []);
    
    const tableColumns = useMemo(() => columns(openDeleteDialog), [openDeleteDialog]);
    const filteredUsers = users?.filter(u => u.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
                <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">User Management</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Audit and regulate global ecosystem identities</p>
            </div>
            <Button onClick={() => setIsCreateOpen(true)} className="h-11 px-6 font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20">
                <UserPlus className="mr-2" size={16} /> New User Account
            </Button>
        </div>

        <Card className="border-none shadow-sm bg-card overflow-hidden">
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
                {isLoading ? <div className="p-12 text-center"><p className="text-xs font-bold uppercase tracking-widest animate-pulse">Syncing User Core...</p></div> : (
                    <div className="overflow-x-auto">
                        <DataTable 
                            columns={tableColumns} 
                            data={filteredUsers} 
                            filterColumn="email"
                        />
                    </div>
                )}
            </CardContent>
        </Card>

        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogContent className="max-w-md rounded-2xl">
                <DialogHeader>
                    <DialogTitle className="font-black uppercase tracking-tighter text-xl text-primary text-center">Register New Identity</DialogTitle>
                </DialogHeader>
                <AddUserForm onFormSubmit={() => setIsCreateOpen(false)} />
            </DialogContent>
        </Dialog>

        <AlertDialog open={!!userToDelete} onOpenChange={(open) => !open && setUserToDelete(null)}>
            <AlertDialogContent className="rounded-2xl border-none shadow-2xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="font-black uppercase tracking-tighter text-xl text-destructive text-center">Nuclear Deletion Confirm</AlertDialogTitle>
                    <AlertDialogDescription className="text-center font-medium leading-relaxed">
                        This will permanently erase <strong>{userToDelete?.name}</strong> and their associated <strong>EataPay Wallet</strong>. This action is terminal and cannot be reversed.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="gap-2 sm:gap-0">
                    <AlertDialogCancel className="rounded-xl h-12 font-bold uppercase tracking-widest text-xs">Abort</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDeleteUser} className="bg-destructive hover:bg-destructive/90 rounded-xl h-12 font-black uppercase tracking-widest text-xs shadow-lg shadow-destructive/20">Execute Wipe</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
  );
}