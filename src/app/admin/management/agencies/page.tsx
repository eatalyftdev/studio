
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Building, ShieldCheck, CheckCircle2, Clock, AlertTriangle, Activity, Plus, Globe, Bus, Image as ImageIcon, Camera, Loader2, XCircle } from 'lucide-react';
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
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, doc, query, updateDoc, where } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { VerifiedBadge } from '@/components/shared/VerifiedBadge';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import { createAgencyAction } from '../../admin-actions';
import { useS3Upload } from '@/hooks/use-s3-upload';
import Image from 'next/image';

const CAMEROON_CITIES = [
    'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam', 'Garoua', 'Maroua', 
    'Ngaoundéré', 'Bertoua', 'Ebolowa', 'Buea', 'Kribi', 'Limbe', 
    'Dschang', 'Foumban', 'Kousseri', 'Edéa', 'Kumbo', 'Nkongsamba', 'Tiko', 'Mbalmayo'
];

type Agency = {
  id: string;
  name: string;
  email: string;
  phoneNumber: string;
  isVerified: boolean;
  status: 'active' | 'pending' | 'suspended';
  managerId?: string;
  operatingCities: string[];
  logoUrl?: string;
  fleet: { bus75: number; bus65: number; bus50: number; bus30: number; bus18: number; };
};

const agencySchema = z.object({
  agencyName: z.string().min(2, "Agency name required"),
  managerName: z.string().min(3, "Manager name required"),
  email: z.string().email("Invalid email"),
  phoneNumber: z.string().min(9, "Valid phone required"),
  headOffice: z.string().min(5, "Head office address required"),
  logoUrl: z.string().optional().or(z.literal('')),
  country: z.string().default('Cameroon'),
  cities: z.array(z.string()).min(1, "Select at least one city"),
  password: z.string().min(8, "Security key required (8 chars)"),
  fleet: z.object({
    bus75: z.coerce.number().min(0).default(0),
    bus65: z.coerce.number().min(0).default(0),
    bus50: z.coerce.number().min(0).default(0),
    bus30: z.coerce.number().min(0).default(0),
    bus18: z.coerce.number().min(0).default(0),
  }),
});

type AgencyFormValue = z.infer<typeof agencySchema>;

function AddAgencyForm({ onFormSubmit }: { onFormSubmit: () => void }) {
    const { toast } = useToast();
    const { uploadFile, isUploading } = useS3Upload();
    const [isSubmitting, setIsSubmitting] = React.useState(false);
    const [syncedLogoUrl, setSyncedLogoUrl] = React.useState<string | null>(null);
    
    const form = useForm<AgencyFormValue>({
        resolver: zodResolver(agencySchema),
        defaultValues: {
            agencyName: '',
            managerName: '',
            email: '',
            phoneNumber: '',
            headOffice: '',
            logoUrl: '',
            country: 'Cameroon',
            cities: [],
            password: '',
            fleet: { bus75: 0, bus65: 0, bus50: 0, bus30: 0, bus18: 0 },
        }
    });

    const handleLogoSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const result = await uploadFile(file, 'agencies');
        if (result) {
            setSyncedLogoUrl(result.publicUrl);
            form.setValue('logoUrl', result.publicUrl);
            toast({ title: "Brand Identity Synced" });
        }
    };

    const onSubmit = async (data: AgencyFormValue) => {
        setIsSubmitting(true);
        try {
            const result = await createAgencyAction({ ...data, logoUrl: syncedLogoUrl ?? undefined });
            if (result.success) {
                toast({ title: "Agency Nodes Active", description: "Transport hub and privileged manager identity initialized via Admin SDK." });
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
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4 max-h-[70vh] overflow-y-auto no-scrollbar px-1">
                
                <div className="flex flex-col items-center py-8 bg-secondary/30 rounded-[2.5rem] border border-border/50 shadow-inner relative group">
                    <div className="size-24 rounded-2xl overflow-hidden relative border-2 border-primary/20 shadow-xl bg-background flex items-center justify-center">
                        {syncedLogoUrl ? (
                            <Image 
                                src={syncedLogoUrl} 
                                alt="Logo" 
                                fill 
                                className="object-contain p-2" 
                                unoptimized={syncedLogoUrl.startsWith('blob:')}
                            />
                        ) : (
                            <Building size={32} className="text-muted-foreground opacity-20" />
                        )}
                        {isUploading && <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-20"><Loader2 className="animate-spin text-white" /></div>}
                    </div>
                    <input type="file" id="agency-logo-upload" className="sr-only" onChange={handleLogoSync} accept="image/*" disabled={isUploading} />
                    <Label htmlFor="agency-logo-upload" className="mt-4 px-5 h-10 rounded-xl bg-primary text-white font-black uppercase text-[8px] tracking-[0.2em] cursor-pointer hover:bg-red-600 transition-all shadow-lg active:scale-95 flex items-center gap-2">
                        <Camera size={14} /> {isUploading ? 'SYNCING...' : 'SYNC LOGO'}
                    </Label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField control={form.control} name="agencyName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Agency Identity</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Inter-City Express" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="managerName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Chief Administrator</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Full Name" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField control={form.control} name="email" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Digital Terminal (Email)</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="manager@agency.cm" {...field} /></FormControl>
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

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Operational Mobile</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="+237..." {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="headOffice" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">HQ Terminal Node</FormLabel>
                            <FormControl><Input className="h-12 bg-secondary/50 border-none rounded-xl font-bold" placeholder="Akwa, Douala" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <div className="space-y-4 p-6 rounded-2xl bg-secondary/30 border border-border/50 shadow-inner">
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
                        <Globe size={14} /> Network Jurisdiction
                    </h3>
                    <ScrollArea className="h-40 pt-2">
                        <div className="grid grid-cols-2 gap-3 pr-4">
                            {CAMEROON_CITIES.map(city => (
                                <label key={city} className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border/50 cursor-pointer hover:border-primary/30 transition-all">
                                    <Checkbox 
                                        checked={form.watch('cities').includes(city)}
                                        onCheckedChange={(checked) => {
                                            const current = form.getValues('cities');
                                            if (checked) form.setValue('cities', [...current, city]);
                                            else form.setValue('cities', current.filter(c => c !== city));
                                        }}
                                    />
                                    <span className="text-[10px] font-black uppercase tracking-widest truncate">{city}</span>
                                </label>
                            ))}
                        </div>
                    </ScrollArea>
                </div>

                <div className="space-y-4 p-6 rounded-2xl bg-secondary/30 border border-border/50 shadow-inner">
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-2">
                        <Bus size={14} /> Fleet Configuration
                    </h3>
                    <div className="grid grid-cols-5 gap-4">
                        {['bus75', 'bus65', 'bus50', 'bus30', 'bus18'].map((bus) => (
                            <div key={bus} className="space-y-1">
                                <Label className="text-[8px] font-black uppercase text-muted-foreground">{bus.replace('bus', '')} Seat</Label>
                                <Input type="number" {...form.register(`fleet.${bus}` as any)} className="h-10 bg-card font-black text-center text-xs" />
                            </div>
                        ))}
                    </div>
                </div>

                <div className="p-4 rounded-xl bg-primary/5 border border-primary/10 flex items-start gap-3">
                    <AlertTriangle className="size-4 text-primary shrink-0 mt-0.5" />
                    <p className="text-[9px] font-bold text-muted-foreground leading-relaxed uppercase">
                        Admin SDK Protocol: This operation bypasses client rules to atomically create both database nodes and authentication credentials.
                    </p>
                </div>

                <Button type="submit" disabled={isSubmitting || isUploading} className="w-full h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 transition-all active:scale-[0.98]">
                    {isSubmitting ? 'Syncing Network...' : 'Initialize Agency'}
                </Button>
            </form>
        </Form>
    );
}

const StaffCluster = ({ agencyId }: { agencyId: string }) => {
    const firestore = useFirestore();
    const staffQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'sub_agents'), where('managedAgencyId', '==', agencyId));
    }, [firestore, agencyId]);

    const { data: staff, isLoading } = useCollection<any>(staffQuery);

    if (isLoading) return <div className="h-6 w-20 bg-muted animate-pulse rounded-full"></div>;

    const filteredStaff = staff?.filter(s => s.id !== '_init') || [];

    if (filteredStaff.length === 0) {
        return <span className="text-[10px] font-bold text-muted-foreground uppercase opacity-50 tracking-widest">Unassigned</span>;
    }

    return (
        <div className="flex -space-x-2 overflow-hidden">
            <TooltipProvider>
                {filteredStaff.slice(0, 4).map((member) => (
                    <Tooltip key={member.id}>
                        <TooltipTrigger asChild>
                            <Avatar className="size-7 border-2 border-background ring-1 ring-primary/10 cursor-help">
                                <AvatarImage src={member.photoURL} />
                                <AvatarFallback className="text-[8px] font-black bg-secondary text-primary">
                                    {(member.firstName || member.name || '?')[0]}{member.lastName?.[0] || ''}
                                </AvatarFallback>
                            </Avatar>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p className="text-[10px] font-bold uppercase tracking-widest">{member.firstName} {member.lastName}</p>
                            <p className="text-[8px] opacity-60 uppercase">{member.role?.replace('_', ' ')}</p>
                        </TooltipContent>
                    </Tooltip>
                ))}
                {filteredStaff.length > 4 && (
                    <div className="size-7 rounded-full bg-secondary border-2 border-background flex items-center justify-center text-[8px] font-black text-muted-foreground">
                        +{filteredStaff.length - 4}
                    </div>
                )}
            </TooltipProvider>
        </div>
    );
};

export default function AgenciesManagementPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [isCreateOpen, setIsCreateOpen] = React.useState(false);

    const agenciesQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'agencies'));
    }, [firestore]);

    const { data: agencies, isLoading } = useCollection<Agency>(agenciesQuery);

    const toggleVerification = async (agency: Agency) => {
        if (!firestore) return;
        try {
            const agencyRef = doc(firestore, 'agencies', agency.id);
            await updateDoc(agencyRef, { isVerified: !agency.isVerified });
            toast({ title: "Trust Score Updated", description: `${agency.name} verification status changed.` });
        } catch (error) {
toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        }
    };

    const handleStatusUpdate = async (agencyId: string, status: Agency['status']) => {
        if (!firestore) return;
        try {
            const agencyRef = doc(firestore, 'agencies', agencyId);
            const updates: Record<string, any> = { status };
            if (status === 'active') updates.isVerified = true;
            if (status === 'suspended') updates.isVerified = false;
            await updateDoc(agencyRef, updates);
            toast({ title: "Lifecycle Synchronized", description: `Agency status has been set to ${status.toUpperCase()}.` });
        } catch (error) {
            toast({ title: "Error", description: (error as Error).message, variant: "destructive" });
        }
    };

    const columns: ColumnDef<Agency>[] = [
        {
            accessorKey: 'name',
            header: 'Agency Partner',
            cell: ({ row }) => {
                const logo = row.original.logoUrl;
                const isUrlMalformed = !logo || logo.includes('https://.s3') || !logo.startsWith('http');
                const finalLogo = isUrlMalformed ? null : logo;

                return (
                    <div className="flex items-center gap-3">
                        <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm border border-primary/5 overflow-hidden relative">
                            <Avatar className="size-full rounded-none">
                                <AvatarImage src={finalLogo || ""} className="object-cover" />
                                <AvatarFallback className="bg-transparent"><Building size={20} /></AvatarFallback>
                            </Avatar>
                        </div>
                        <div className="flex flex-col">
                            <span className="font-black text-sm text-foreground uppercase tracking-tighter">{row.original.name}</span>
                            <span className="text-[9px] text-muted-foreground font-black uppercase tracking-widest">{(row.original.operatingCities?.length || 0)} Hub Cities</span>
                        </div>
                    </div>
                );
            }
        },
        {
            accessorKey: 'isVerified',
            header: 'Trust Score',
            cell: ({ row }) => row.original.isVerified ? (
                <div className="flex items-center gap-1.5">
                    <VerifiedBadge size="sm" />
                    <span className="text-[10px] font-black text-blue-500 uppercase tracking-wider">Verified</span>
                </div>
            ) : (
                <Badge variant="outline" className="opacity-40 h-6 text-[9px] font-black uppercase px-2.5 tracking-widest">Unverified</Badge>
            )
        },
        {
            accessorKey: 'staff',
            header: 'Operational Staff',
            cell: ({ row }) => <StaffCluster agencyId={row.original.id} />
        },
        {
            accessorKey: 'status',
            header: 'Protocol State',
            cell: ({ row }) => {
                const status = row.original.status || 'pending';
                const config = {
                    active: { label: 'Active Node', color: 'bg-green-500/10 text-green-500 border-green-500/20' },
                    pending: { label: 'In Review', color: 'bg-orange-500/10 text-orange-500 border-orange-500/20' },
                    suspended: { label: 'Offline Lock', color: 'bg-destructive/10 text-destructive border-destructive/20' }
                };
                const { label, color } = config[status] || config.pending;
                return (
                    <Badge variant="outline" className={cn("capitalize h-6 text-[9px] font-black px-2.5 tracking-widest", color)}>
                        {label}
                    </Badge>
                );
            },
        },
        {
            id: 'actions',
            cell: ({ row }) => {
                const agency = row.original;
                return (
                    <div className="flex justify-end">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="h-9 w-9 p-0 hover:bg-secondary rounded-xl transition-all">
                                    <MoreHorizontal className="h-5 w-5" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64 rounded-2xl p-2 shadow-2xl border-border/50">
                                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground px-3 py-2.5">Mission Parameters</DropdownMenuLabel>
                                
                                {agency.status !== 'active' && (
                                    <DropdownMenuItem onSelect={() => handleStatusUpdate(agency.id, 'active')} className="text-green-500 font-bold gap-3 py-3 px-3 rounded-xl cursor-pointer">
                                        <CheckCircle2 size={16} /> Approve Terminal
                                    </DropdownMenuItem>
                                )}
                                
                                {agency.status !== 'pending' && (
                                    <DropdownMenuItem onSelect={() => handleStatusUpdate(agency.id, 'pending')} className="gap-3 py-3 px-3 rounded-xl cursor-pointer">
                                        <Clock size={16} /> Mark Under Review
                                    </DropdownMenuItem>
                                )}

                                <DropdownMenuSeparator className="my-1.5 opacity-50" />
                                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground px-3 py-2.5">Delegation Core</DropdownMenuLabel>
                                
                                <DropdownMenuItem onSelect={() => toggleVerification(agency)} className="gap-3 py-3 px-3 rounded-xl cursor-pointer font-bold">
                                    <ShieldCheck size={16} /> {agency.isVerified ? 'Revoke Protocol' : 'Verify Intelligence'}
                                </DropdownMenuItem>
                                
                                <DropdownMenuSeparator className="my-1.5 opacity-50" />
                                
                                <DropdownMenuItem 
                                    className="text-destructive font-bold gap-3 py-3 px-3 rounded-xl cursor-pointer" 
                                    onSelect={() => handleStatusUpdate(agency.id, 'suspended')}
                                >
                                    <AlertTriangle size={16} /> Execute Lock
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                );
            },
        },
    ];

    const filteredAgencies = agencies?.filter(a => a.id !== '_init') || [];

    return (
        <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
                        <Building size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter">Agency Network</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60">National Transport Hub Administration</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[9px] uppercase tracking-[0.3em] bg-background/50 border-primary/20 text-primary hidden md:flex">
                        <Activity className="size-3.5 mr-2 animate-pulse" /> Live Cluster Sync
                    </Badge>
                    <Button onClick={() => setIsCreateOpen(true)} className="h-12 px-8 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 gap-3 transition-all active:scale-[0.98]">
                        <Plus size={18} />
                        Register New Hub
                    </Button>
                </div>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8">
                    <CardTitle className="text-xl font-black uppercase tracking-tight">Authorized Carriers</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
                        <div className="overflow-x-auto no-scrollbar">
                            <DataTable columns={columns} data={filteredAgencies} filterColumn="name" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="max-w-2xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3">
                            <Plus className="text-primary size-6 animate-pulse" /> Agency Onboarding
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Deploy a new transport node using the privileged Admin SDK.</DialogDescription>
                    </DialogHeader>
                    <div className="p-8">
                        <AddAgencyForm onFormSubmit={() => setIsCreateOpen(false)} />
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
