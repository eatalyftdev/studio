'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Wrench, Clock, MapPin, CheckCircle, Activity, User, Trash2 } from 'lucide-react';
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
import { format } from 'date-fns';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { updateMissionStatusAction, adminDeleteDocument } from '../../admin-actions';

type HandymanJob = {
  id: string;
  userId: string;
  handymanId: string;
  category: string;
  status: 'requested' | 'accepted' | 'in_progress' | 'completed' | 'cancelled';
  scheduledAt: any;
  estimatedCost: number;
  address: string;
};

const ProfileDisplay = ({ id, collectionName }: { id: string, collectionName: 'users' | 'handymen' }) => {
    const firestore = useFirestore();
    const [profile, setProfile] = React.useState<{ name: string; avatar: string } | null>(null);

    React.useEffect(() => {
        if (!firestore || !id) return;
        getDoc(doc(firestore, collectionName, id)).then(snap => {
            if (snap.exists()) {
                const data = snap.data();
                setProfile({
                    name: `${data.firstName} ${data.lastName?.[0] || ''}.`,
                    avatar: data.photoURL || data.profileImageUrl || ''
                });
            }
        });
    }, [firestore, id, collectionName]);

    if (!profile) return <div className="h-4 w-24 bg-muted animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-2">
            <Avatar className="h-6 w-6 border border-border/50">
                <AvatarImage src={profile.avatar} />
                <AvatarFallback className="text-[8px] font-black">{profile.name[0]}</AvatarFallback>
            </Avatar>
            <span className="text-xs font-bold text-foreground truncate max-w-[100px]">{profile.name}</span>
        </div>
    );
};

export default function HandymanJobsManagementPage() {
    const firestore = useFirestore();
    const { toast } = useToast();

    const jobsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'handyman_jobs'), orderBy('scheduledAt', 'desc'));
    }, [firestore]);

    const { data: jobs, isLoading } = useCollection<HandymanJob>(jobsQuery);

    const handleStatusUpdate = async (id: string, status: HandymanJob['status']) => {
        const result = await updateMissionStatusAction('handyman', id, status);
        if (result.success) toast({ title: "Manifest Updated", description: `Job state synchronized to ${status.toUpperCase()}.` });
    };

    const handleDelete = async (id: string) => {
        const result = await adminDeleteDocument('handyman_jobs', id);
        if (result.success) toast({ title: "Node Erased", description: "Mission scrubbed from the cluster." });
    };

    const columns: ColumnDef<HandymanJob>[] = [
      {
        accessorKey: 'id',
        header: 'Mission ID',
        cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase text-muted-foreground">#{row.original.id.substring(0, 8)}</span>
      },
      {
        accessorKey: 'userId',
        header: 'Customer',
        cell: ({ row }) => <ProfileDisplay id={row.original.userId} collectionName="users" />
      },
      {
        accessorKey: 'handymanId',
        header: 'Technician',
        cell: ({ row }) => <ProfileDisplay id={row.original.handymanId} collectionName="handymen" />
      },
      {
        accessorKey: 'category',
        header: 'Vertical',
        cell: ({ row }) => <Badge variant="outline" className="capitalize text-[9px] font-black h-5 px-2 bg-primary/5 border-primary/20 text-primary">{row.original.category}</Badge>
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
            const status = row.original.status || 'requested';
            const colors = {
                requested: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
                accepted: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
                in_progress: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
                completed: 'bg-green-500/10 text-green-500 border-green-500/20',
                cancelled: 'bg-destructive/10 text-destructive border-destructive/20'
            };
            return <Badge variant="outline" className={cn("capitalize h-5 text-[9px] font-black px-2", colors[status])}>{status.replace('_', ' ')}</Badge>
        },
      },
      {
        accessorKey: 'estimatedCost',
        header: () => <div className="text-right">Ledger Value</div>,
        cell: ({ row }) => <div className="text-right font-black text-foreground">₣{(row.original.estimatedCost || 0).toLocaleString()}</div>
      },
      {
        id: 'actions',
        cell: ({ row }) => (
          <div className="flex justify-end">
              <DropdownMenu>
              <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl p-2 shadow-2xl">
                  <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Admin Sync</DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'accepted')}>Mark Accepted</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'in_progress')}>Mark In Transit</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => handleStatusUpdate(row.original.id, 'completed')} className="text-green-500 font-bold">Force Complete</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive font-bold" onSelect={() => handleDelete(row.original.id)}>
                      <Trash2 size={16} className="mr-2" /> Erase Mission
                  </DropdownMenuItem>
              </DropdownMenuContent>
              </DropdownMenu>
          </div>
        ),
      },
    ];

    const filteredJobs = jobs?.filter(j => j.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <Wrench size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">FixHub History</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Platform-wide technical mission audit</CardDescription>
                    </div>
                </div>
                <Badge variant="outline" className="h-9 px-4 rounded-xl border-primary/20 text-primary font-black text-[9px] uppercase tracking-widest bg-background/50">
                    <Activity className="size-3 mr-2 animate-pulse" /> SDK Master active
                </Badge>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12"><LoadingSpinner /></div> : (
                    <div className="overflow-x-auto">
                        <DataTable columns={columns} data={filteredJobs} filterColumn="id" />
                    </div>
                )}
            </CardContent>
        </Card>
    </div>
  );
}
