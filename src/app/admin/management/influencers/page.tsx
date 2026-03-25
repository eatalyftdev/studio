'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Star, Wallet, Edit, Trash, UserPlus, ShieldCheck, Mail, Phone, Activity, Plus, TrendingUp } from 'lucide-react';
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
import { collection, query, doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { cn } from '@/lib/utils';
import { createInfluencerAction, deleteUserAction, adminUpdateDocument } from '../../admin-actions';

type Influencer = {
  id: string;
  name: string;
  phoneNumber: string;
  revenue: number;
  promoCodesUsed: number;
  balance: number;
  photoUrl?: string;
  createdAt: any;
};

const influencerSchema = z.object({
  name: z.string().min(1, "Full name required"),
  email: z.string().email("Invalid email"),
  phoneNumber: z.string().min(9, "Valid phone required"),
  password: z.string().min(8, "Security key required (8 chars)"),
});

type InfluencerFormValue = z.infer<typeof influencerSchema>;

function AddInfluencerForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    
    const form = useForm<InfluencerFormValue>({
        resolver: zodResolver(influencerSchema),
        defaultValues: {
            name: '',
            email: '',
            phoneNumber: '',
            password: '',
        }
    });

    const onSubmit = async (data: InfluencerFormValue) => {
        setIsSubmitting(true);
        try {
            const result = await createInfluencerAction(data);
            if (result.success) {
                toast({ title: "Influencer Onboarded", description: "Growth partner initialized via Admin SDK." });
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
                <FormField control={form.control} name="name" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Full Legal Name</FormLabel>
                        <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                        <FormMessage />
                    </FormItem>
                )} />

                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="email" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Digital Terminal</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="password" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Access Key</FormLabel>
                            <FormControl><Input type="password" className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Operational Mobile</FormLabel>
                        <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" {...field} /></FormControl>
                        <FormMessage />
                    </FormItem>
                )} />

                <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 flex items-start gap-3">
                    <ShieldCheck className="size-4 text-primary shrink-0 mt-0.5" />
                    <p className="text-[9px] font-bold text-muted-foreground leading-relaxed uppercase">
                        Admin SDK Protocol: This operation bypasses client rules to atomically create both database nodes and authentication credentials.
                    </p>
                </div>

                <Button type="submit" disabled={isSubmitting} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                    {isSubmitting ? 'Syncing Network...' : 'Initialize Influencer'}
                </Button>
            </form>
        </Form>
    );
}

export default function InfluencersManagementPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [influencerToDelete, setInfluencerToDelete] = React.useState<{id: string, name: string} | null>(null);
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);

  const influencersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'influencers'));
  }, [firestore]);

  const { data: influencers, isLoading } = useCollection<Influencer>(influencersQuery);

  const handleDeleteInfluencer = async () => {
    if (!influencerToDelete) return;
    const result = await deleteUserAction(influencerToDelete.id);
    if (result.success) {
        toast({ title: 'Partner Node Scrubbed', description: `${influencerToDelete.name} erased from core.` });
    } else {
        toast({ variant: 'destructive', title: 'Deletion Error', description: (result as { error?: string }).error });
    }
    setInfluencerToDelete(null);
  };
  
  const columns: ColumnDef<Influencer>[] = [
    {
      accessorKey: 'name',
      header: 'Partner Identity',
      cell: ({ row }) => (
          <div className="flex items-center gap-3">
              <Avatar className="h-9 w-9 border border-border/50">
                  <AvatarImage src={row.original.photoUrl} alt={row.original.name} />
                  <AvatarFallback className="font-black bg-secondary text-primary">{row.original.name[0]}</AvatarFallback>
              </Avatar>
              <div className="flex flex-col">
                  <span className="font-bold text-sm text-foreground uppercase tracking-tighter">{row.original.name}</span>
                  <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">{row.original.phoneNumber}</span>
              </div>
          </div>
      )
    },
    {
      accessorKey: 'revenue',
      header: () => <div className="text-right">Total Revenue</div>,
      cell: ({ row }) => <div className="text-right font-black text-foreground">₣{(row.original.revenue || 0).toLocaleString()}</div>
    },
    {
      accessorKey: 'promoCodesUsed',
      header: () => <div className="text-center">Redemptions</div>,
      cell: ({ row }) => (
          <div className="text-center">
              <Badge variant="outline" className="font-black text-[10px] h-6 px-3 bg-secondary/50 border-primary/20 text-primary">
                  {row.original.promoCodesUsed || 0}
              </Badge>
          </div>
      )
    },
    {
      accessorKey: 'balance',
      header: () => <div className="text-right">Unpaid Balance</div>,
      cell: ({ row }) => <div className="text-right font-black text-primary">₣{(row.original.balance || 0).toLocaleString()}</div>
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        const influencer = row.original;
        return (
          <div className="flex justify-end">
              <DropdownMenu>
              <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                  <MoreHorizontal className="h-4 w-4" />
                  </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl">
                  <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Admin Command</DropdownMenuLabel>
                  <DropdownMenuItem asChild>
                      <Link href={`/admin/management/users/${influencer.id}/edit`} className="flex items-center gap-2 cursor-pointer">
                          <Edit className="size-4" /> Edit Profile
                      </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                      <Link href={`/admin/management/users/${influencer.id}/wallet`} className="flex items-center gap-2 cursor-pointer">
                          <Wallet className="size-4" /> Manage Ledger
                      </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive font-bold gap-2" onSelect={() => setInfluencerToDelete({id: influencer.id, name: influencer.name})}>
                      <Trash className="size-4" /> Nuclear Wipe
                  </DropdownMenuItem>
              </DropdownMenuContent>
              </DropdownMenu>
          </div>
        );
      },
    },
  ];

  const filteredInfluencers = influencers?.filter(i => i.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-700">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
                <h2 className="text-3xl font-black uppercase tracking-tight text-foreground">Influencer Fleet</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Audit and regulate growth partners</p>
            </div>
            <div className="flex items-center gap-3">
                <Badge variant="outline" className="h-9 px-4 rounded-xl border-primary/20 text-primary font-black text-[9px] uppercase tracking-widest bg-primary/5">
                    <Activity className="size-3 mr-2 animate-pulse" /> Admin SDK Control
                </Badge>
                <Button onClick={() => setIsCreateOpen(true)} className="h-9 px-4 rounded-xl font-black text-[10px] uppercase tracking-widest gap-2">
                    <Plus size={14} /> Register Partner
                </Button>
            </div>
        </div>

        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <Star size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Partner Registry</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">High-authority influencer node management</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12 text-center"><LoadingSpinner /></div> : (
                    <DataTable columns={columns} data={filteredInfluencers} filterColumn="name" />
                )}
            </CardContent>
        </Card>

        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogContent className="max-w-md rounded-[2rem] p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-6 bg-secondary/30 border-b border-border/10">
                    <DialogTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-2">
                        <Plus className="text-primary size-5" /> Growth Onboarding
                    </DialogTitle>
                    <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-1">Deploy a new high-impact partner node.</DialogDescription>
                </DialogHeader>
                <div className="p-6">
                    <AddInfluencerForm onFormSubmit={() => setIsCreateOpen(false)} />
                </div>
            </DialogContent>
        </Dialog>

        <AlertDialog open={!!influencerToDelete} onOpenChange={(open) => !open && setInfluencerToDelete(null)}>
            <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl">
                <AlertDialogHeader>
                    <AlertDialogTitle className="font-black uppercase tracking-tighter text-xl text-destructive text-center">Execute Nuclear Wipe</AlertDialogTitle>
                    <AlertDialogDescription className="text-center font-medium leading-relaxed mt-2">
                        Permanently erase <strong>{influencerToDelete?.name}</strong> from the ecosystem via Admin SDK. Terminal action.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="flex-col gap-2">
                    <AlertDialogAction onClick={handleDeleteInfluencer} className="w-full h-14 rounded-2xl bg-destructive hover:bg-red-700 font-black uppercase tracking-widest text-xs shadow-xl shadow-destructive/20">Execute Wipe</AlertDialogAction>
                    <AlertDialogCancel className="w-full h-14 rounded-2xl font-bold uppercase tracking-widest text-xs">Abort</AlertDialogCancel>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </div>
  );
}
