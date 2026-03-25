'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, UserCog, Mail, Phone, ShieldCheck, Activity, Plus, Trash, Edit, ArrowRight, Lock, Loader2, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { cn } from '@/lib/utils';
import { createDispatchAction, deleteUserAction, adminUpdateDocument } from '../../admin-actions';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

type Dispatcher = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  status: 'active' | 'suspended';
  createdAt: any;
};

const dispatchSchema = z.object({
  firstName: z.string().min(1, "First name required"),
  lastName: z.string().min(1, "Last name required"),
  email: z.string().email("Invalid email"),
  phoneNumber: z.string().optional(),
  password: z.string().min(8, "Security key required (8 chars)"),
});

type DispatchFormValue = z.infer<typeof dispatchSchema>;

function AddDispatchForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    
    const form = useForm<DispatchFormValue>({
        resolver: zodResolver(dispatchSchema),
        defaultValues: {
            firstName: '',
            lastName: '',
            email: '',
            phoneNumber: '',
            password: '',
        }
    });

    const onSubmit = async (data: DispatchFormValue) => {
        setIsSubmitting(true);
        try {
            const result = await createDispatchAction(data);
            if (result.success) {
                toast({ title: "Dispatcher Initialized", description: "High-authority node deployed via Admin SDK." });
                onFormSubmit();
            } else {
                throw new Error((result as { error?: string }).error);
            }
        } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="firstName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">First Name</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="lastName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Last Name</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="space-y-2">
                    <FormField control={form.control} name="email" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Corporate Email</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Phone Proxy</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="+237..." {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Master Access Key</FormLabel>
                            <FormControl><Input type="password" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="••••••••" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 flex items-start gap-3">
                    <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
                    <p className="text-[9px] font-bold text-muted-foreground leading-relaxed uppercase">
                        Admin SDK Handshake: This operation bypasses client rules to atomically create both database nodes and authentication credentials for the Dispatch vertical.
                    </p>
                </div>

                <Button type="submit" disabled={isSubmitting} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                    {isSubmitting ? 'Syncing Network...' : 'Authorize Dispatcher'}
                </Button>
            </form>
        </Form>
    );
}

export default function DispatchManagementPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  
  const [dispatcherToDelete, setDispatcherToDelete] = React.useState<{id: string, name: string} | null>(null);
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);

  const dispatchersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'users'), where('role', '==', 'dispatch'));
  }, [firestore]);

  const { data: dispatchers, isLoading } = useCollection<Dispatcher>(dispatchersQuery);

  const handleDeleteDispatcher = async () => {
    if (!dispatcherToDelete) return;
    const result = await deleteUserAction(dispatcherToDelete.id);
    if (result.success) {
        toast({ title: 'Node Purged', description: `${dispatcherToDelete.name} has been scrubbed from the command core.` });
    } else {
        toast({ variant: 'destructive', title: 'Wipe Failed', description: (result as { error?: string }).error });
    }
    setDispatcherToDelete(null);
  };

  const handleStatusUpdate = async (id: string, status: 'active' | 'suspended') => {
      const result = await adminUpdateDocument('users', id, { status });
      if (result.success) {
          toast({ title: "Protocol Updated", description: `Dispatcher status set to ${status.toUpperCase()}.` });
      }
  };
  
  const columns: ColumnDef<Dispatcher>[] = [
    {
      accessorKey: 'firstName',
      header: 'Command Personnel',
      cell: ({ row }) => (
          <div className="flex items-center gap-3">
              <Avatar className="h-9 w-9 rounded-xl border border-border/50">
                  <AvatarFallback className="font-black bg-secondary text-primary uppercase text-xs">{(row.original.firstName?.[0] || 'D')}</AvatarFallback>
              </Avatar>
              <div className="flex flex-col">
                  <span className="font-bold text-sm text-foreground uppercase tracking-tighter">{row.original.firstName} {row.original.lastName}</span>
                  <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">{row.original.email}</span>
              </div>
          </div>
      )
    },
    {
      accessorKey: 'email',
      header: 'Email Registry',
      cell: ({ row }) => <span className="text-xs font-medium text-muted-foreground">{row.original.email}</span>
    },
    {
      accessorKey: 'status',
      header: 'Node Status',
      cell: ({ row }) => {
          const status = row.original.status || 'active';
          return (
              <Badge variant="outline" className={cn(
                  "capitalize h-5 text-[9px] font-black px-2 tracking-widest",
                  status === 'active' ? "bg-green-500/10 text-green-500 border-green-500/20" : "bg-destructive/10 text-destructive border-destructive/20"
              )}>
                  {status}
              </Badge>
          );
      }
    },
    {
      accessorKey: 'phoneNumber',
      header: 'Communication Proxy',
      cell: ({ row }) => <span className="text-xs font-medium text-muted-foreground">{row.original.phoneNumber || 'N/A'}</span>
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        const d = row.original;
        return (
          <div className="flex justify-end">
              <DropdownMenu>
              <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl p-2 shadow-2xl">
                  <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest opacity-60">Admin Protocol</DropdownMenuLabel>
                  {d.status !== 'active' && (
                      <DropdownMenuItem onSelect={() => handleStatusUpdate(d.id, 'active')} className="text-green-500 font-bold">Activate Node</DropdownMenuItem>
                  )}
                  {d.status !== 'suspended' && (
                      <DropdownMenuItem onSelect={() => handleStatusUpdate(d.id, 'suspended')} className="text-destructive font-bold">Suspend Node</DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive font-bold gap-2" onSelect={() => setDispatcherToDelete({id: d.id, name: `${d.firstName} ${d.lastName}`})}>
                      <Trash className="size-4" /> Nuclear Wipe
                  </DropdownMenuItem>
              </DropdownMenuContent>
              </DropdownMenu>
          </div>
        );
      },
    },
  ];

  const filteredDispatchers = dispatchers?.filter(d => d.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
                <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl border border-primary/10">
                    <UserCog size={28} />
                </div>
                <div>
                    <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Dispatch Hub</h2>
                    <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1 opacity-60">Global Workforce Management</p>
                </div>
            </div>
            <div className="flex items-center gap-3">
                <Badge variant="outline" className="h-9 px-4 rounded-xl border-primary/20 text-primary font-black text-[9px] uppercase tracking-widest bg-primary/5">
                    <Activity size={14} className="mr-2 animate-pulse" /> Dispatch Matrix Sync
                </Badge>
                <Button onClick={() => setIsCreateOpen(true)} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 transition-all gap-2">
                    <Plus size={16} /> Register Dispatcher
                </Button>
            </div>
        </div>

        <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <Zap size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Active Command Personnel</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">High-authority terminal administrators</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12 text-center"><LoadingSpinner /></div> : (
                    <DataTable columns={columns} data={filteredDispatchers} filterColumn="email" />
                )}
            </CardContent>
        </Card>

        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogContent className="max-w-md rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                    <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                        <Plus className="text-primary size-6" /> Node Authorization
                    </DialogTitle>
                    <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-1">Deploy a new high-authority dispatcher node.</DialogDescription>
                </DialogHeader>
                <div className="p-8 pt-4">
                    <AddDispatchForm onFormSubmit={() => setIsCreateOpen(false)} />
                </div>
            </DialogContent>
        </Dialog>

        <AlertDialog open={!!dispatcherToDelete} onOpenChange={(open) => !open && setDispatcherToDelete(null)}>
            <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="font-black uppercase tracking-tighter text-xl text-destructive text-center">Execute Nuclear Wipe</AlertDialogTitle>
                    <AlertDialogDescription className="text-center font-medium leading-relaxed mt-2 text-foreground/80">
                        Permanently erase <strong>{dispatcherToDelete?.name}</strong> from the command core via Admin SDK. Terminal action is irreversible.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="flex-col gap-2 mt-6">
                    <AlertDialogAction onClick={handleDeleteDispatcher} className="w-full h-14 rounded-2xl bg-destructive hover:bg-red-700 font-black uppercase tracking-widest text-xs shadow-xl shadow-destructive/20">Execute Wipe</AlertDialogAction>
                    <AlertDialogCancel className="w-full h-14 rounded-2xl font-bold uppercase tracking-widest text-xs border-border/50">Abort Protocol</AlertDialogCancel>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
  );
}
