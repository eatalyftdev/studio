'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Baby, Star, Plus, ShieldCheck, Trash, Edit, Mail, Phone, Activity, MapPin, Sparkles, Heart, Briefcase, Zap } from 'lucide-react';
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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { deleteUserAction, adminUpdateDocument } from '../../admin-actions';
import LoadingSpinner from '@/components/loading-spinner';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

const nannySchema = z.object({
  firstName: z.string().min(1, 'First name required'),
  lastName: z.string().min(1, 'Last name required'),
  email: z.string().email('Invalid email'),
  phoneNumber: z.string().min(9, 'Valid phone required'),
  serviceType: z.string().min(1, 'Service type required'),
  ratePerHour: z.coerce.number().min(500, 'Min ₣500/hr'),
  bio: z.string().optional(),
  standardRate: z.coerce.number().optional(),
  installRate: z.coerce.number().optional(),
  emergencyRate: z.coerce.number().optional(),
  consultationRate: z.coerce.number().optional(),
});

type NannyFormValue = z.infer<typeof nannySchema>;

export default function NanniesManagementPage() {
  const { toast } = useToast();
  const firestore = useFirestore();
  const [editingPro, setEditingPro] = React.useState<any>(null);
  const [nannyToDelete, setNannyToDelete] = React.useState<{id: string, name: string} | null>(null);

  const nanniesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'nannies'));
  }, [firestore]);

  const { data: nannies, isLoading } = useCollection<any>(nanniesQuery);

  const editForm = useForm<NannyFormValue>({
    resolver: zodResolver(nannySchema),
  });

  React.useEffect(() => {
    if (editingPro) {
        editForm.reset({
            firstName: editingPro.firstName,
            lastName: editingPro.lastName,
            email: editingPro.email || '',
            phoneNumber: editingPro.phoneNumber || '',
            serviceType: editingPro.serviceType,
            ratePerHour: editingPro.ratePerHour,
            bio: editingPro.bio || '',
            standardRate: editingPro.rates?.standard || editingPro.ratePerHour,
            installRate: editingPro.rates?.install || Math.round(editingPro.ratePerHour * 1.5),
            emergencyRate: editingPro.rates?.emergency || Math.round(editingPro.ratePerHour * 2.5),
            consultationRate: editingPro.rates?.consultation || Math.round(editingPro.ratePerHour * 0.5),
        });
    }
  }, [editingPro, editForm]);

  const handleUpdatePro = async (data: NannyFormValue) => {
    if (!editingPro) return;
    try {
        const result = await adminUpdateDocument('nannies', editingPro.id, {
            ...data,
            rates: {
                standard: data.standardRate || data.ratePerHour,
                install: data.installRate || Math.round(data.ratePerHour * 1.5),
                emergency: data.emergencyRate || Math.round(data.ratePerHour * 2.5),
                consultation: data.consultationRate || Math.round(data.ratePerHour * 0.5),
            }
        });
        if (result.success) {
            toast({ title: "Care Node Updated", description: "Caregiver credentials synchronized via Admin SDK." });
            setEditingPro(null);
        } else throw new Error((result as { error?: string }).error);
    } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
    }
  };

  const toggleVerification = async (id: string, current: boolean) => {
      const result = await adminUpdateDocument('nannies', id, { isVerified: !current });
      if (result.success) toast({ title: "Trust Score Synchronized" });
  };

  const handleDelete = async () => {
    if (!nannyToDelete) return;
    const result = await deleteUserAction(nannyToDelete.id);
    if (result.success) toast({ title: "Node Erased" });
    setNannyToDelete(null);
  };
  
  const columns: ColumnDef<any>[] = [
    {
      accessorKey: 'name',
      header: 'Elite Caregiver',
      cell: ({ row }) => (
          <div className="flex items-center gap-3">
              <Avatar className="size-9 border-2 border-primary/20 p-0.5 shadow-sm">
                  <AvatarImage src={row.original.profileImageUrl} />
                  <AvatarFallback className="font-black bg-secondary text-primary">{row.original.firstName[0]}</AvatarFallback>
              </Avatar>
              <div className="flex flex-col">
                  <span className="font-bold text-sm uppercase tracking-tighter">{row.original.firstName} {row.original.lastName}</span>
                  <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">{row.original.serviceType}</span>
              </div>
          </div>
      )
    },
    {
      accessorKey: 'ratePerHour',
      header: 'Base Rate',
      cell: ({ row }) => <span className="font-black text-primary">₣{row.original.ratePerHour?.toLocaleString()}/hr</span>
    },
    {
      accessorKey: 'isVerified',
      header: 'Audit Status',
      cell: ({ row }) => row.original.isVerified ? (
          <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20 text-[8px] font-black uppercase">Verified Node</Badge>
      ) : (
          <Badge variant="secondary" className="text-[8px] font-black uppercase opacity-40">Pending</Badge>
      )
    },
    {
      id: 'actions',
      cell: ({ row }) => (
        <div className="flex justify-end">
            <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="rounded-full"><MoreHorizontal className="h-4" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 rounded-xl p-2 shadow-2xl">
                    <DropdownMenuLabel className="text-[10px] font-black uppercase opacity-60">Admin Override</DropdownMenuLabel>
                    <DropdownMenuItem onSelect={() => setEditingPro(row.original)}>
                        <Edit size={14} className="mr-2" /> Edit Manifest
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => toggleVerification(row.original.id, row.original.isVerified)}>
                        {row.original.isVerified ? 'Revoke Verification' : 'Verify Caregiver'}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-destructive font-bold gap-2" onSelect={() => setNannyToDelete({ id: row.original.id, name: row.original.firstName })}>
                        <Trash className="size-4" /> Nuclear Wipe
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
      )
    }
  ];

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-700">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
                <h2 className="text-3xl font-black uppercase tracking-tight">CareHub Fleet</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Manage professional care assets</p>
            </div>
            <div className="flex items-center gap-3">
                <Badge variant="outline" className="h-9 px-4 rounded-xl border-primary/20 text-primary font-black text-[9px] uppercase tracking-widest bg-primary/5">
                    <Activity className="size-3 mr-2 animate-pulse" /> SDK Master Active
                </Badge>
            </div>
        </div>

        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm"><Baby size={20} /></div>
                    <CardTitle className="text-xl font-black uppercase tracking-tight">Care Roster</CardTitle>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12 text-center"><LoadingSpinner /></div> : <DataTable columns={columns} data={nannies?.filter(n => n.id !== '_init') || []} filterColumn="firstName" />}
            </CardContent>
        </Card>

        {/* Edit Caregiver Manifest Dialog */}
        <Dialog open={!!editingPro} onOpenChange={(open) => !open && setEditingPro(null)}>
            <DialogContent className="max-w-2xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                <DialogHeader className="p-8 bg-secondary/30 border-b">
                    <DialogTitle className="text-xl font-black uppercase tracking-tighter flex items-center gap-2"><Edit className="text-primary size-5" /> Manifest Override</DialogTitle>
                    <DialogDescription className="text-[10px] font-bold uppercase tracking-widest">Update caregiver credentials and specialized settlement rates.</DialogDescription>
                </DialogHeader>
                <div className="p-8">
                    <Form {...editForm}>
                        <form onSubmit={editForm.handleSubmit(handleUpdatePro)} className="space-y-6 max-h-[60vh] overflow-y-auto no-scrollbar px-1">
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={editForm.control} name="firstName" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">First Name</FormLabel><FormControl><Input className="h-12 bg-secondary/50 border-none font-bold" {...field} /></FormControl></FormItem>
                                )} />
                                <FormField control={editForm.control} name="lastName" render={({ field }) => (
                                    <FormItem><FormLabel className="text-[10px] font-black uppercase">Last Name</FormLabel><FormControl><Input className="h-12 bg-secondary/50 border-none font-bold" {...field} /></FormControl></FormItem>
                                )} />
                            </div>

                            <FormField control={editForm.control} name="bio" render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase">Professional Bio</FormLabel><FormControl><Textarea className="bg-secondary/50 border-none font-medium text-sm leading-relaxed min-h-[100px]" {...field} /></FormControl></FormItem>
                            )} />

                            <div className="space-y-4">
                                <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">Settlement Rate Manifest</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <FormField control={editForm.control} name="standardRate" render={({ field }) => (
                                        <FormItem><FormLabel className="text-[9px] font-black uppercase flex items-center gap-2"><Baby size={12}/> Standard Care (₣/hr)</FormLabel><FormControl><Input type="number" className="h-12 bg-secondary/50 border-none font-black" {...field} /></FormControl></FormItem>
                                    )} />
                                    <FormField control={editForm.control} name="installRate" render={({ field }) => (
                                        <FormItem><FormLabel className="text-[9px] font-black uppercase flex items-center gap-2"><Sparkles size={12}/> Sanitization (₣/hr)</FormLabel><FormControl><Input type="number" className="h-12 bg-secondary/50 border-none font-black" {...field} /></FormControl></FormItem>
                                    )} />
                                    <FormField control={editForm.control} name="emergencyRate" render={({ field }) => (
                                        <FormItem><FormLabel className="text-[9px] font-black uppercase flex items-center gap-2"><Zap size={12}/> Emergency Dispatch (₣/fix)</FormLabel><FormControl><Input type="number" className="h-12 bg-secondary/50 border-none font-black" {...field} /></FormControl></FormItem>
                                    )} />
                                    <FormField control={editForm.control} name="consultationRate" render={({ field }) => (
                                        <FormItem><FormLabel className="text-[9px] font-black uppercase flex items-center gap-2"><Briefcase size={12}/> Consultation (₣/hr)</FormLabel><FormControl><Input type="number" className="h-12 bg-secondary/50 border-none font-black" {...field} /></FormControl></FormItem>
                                    )} />
                                </div>
                            </div>

                            <Button type="submit" className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl transition-all">
                                Synchronize Node
                            </Button>
                        </form>
                    </Form>
                </div>
            </DialogContent>
        </Dialog>

        <AlertDialog open={!!nannyToDelete} onOpenChange={(open) => !open && setNannyToDelete(null)}>
            <AlertDialogContent className="rounded-2xl border-none shadow-2xl"><AlertDialogHeader><AlertDialogTitle className="font-black text-xl text-destructive text-center">Execute Wipe</AlertDialogTitle><AlertDialogDescription className="text-center font-medium leading-relaxed">Scrub <strong>{nannyToDelete?.name}</strong> from the care core via Admin SDK.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter className="flex-col gap-2"><AlertDialogAction onClick={handleDelete} className="w-full h-14 rounded-2xl bg-destructive hover:bg-red-700 font-black uppercase tracking-widest text-xs shadow-xl shadow-destructive/20">Execute Wipe</AlertDialogAction><AlertDialogCancel className="w-full h-14 rounded-2xl font-bold uppercase tracking-widest text-xs">Abort</AlertDialogCancel></AlertDialogFooter></AlertDialogContent>
        </AlertDialog>
    </div>
  );
}
