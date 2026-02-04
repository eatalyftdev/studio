
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, LifeBuoy, User, Clock, CheckCircle, AlertTriangle, ShieldAlert } from 'lucide-react';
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
import Link from 'next/link';
import { cn } from '@/lib/utils';

type SupportTicket = {
  id: string;
  userId: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  createdAt: any;
};

const CustomerDisplay = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [customer, setCustomer] = React.useState<{ name: string; avatar: string } | null>(null);

    React.useEffect(() => {
        if (!firestore || !userId) return;
        const fetchCustomer = async () => {
            const userRef = doc(firestore, 'users', userId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const data = userSnap.data();
                setCustomer({
                    name: `${data.firstName} ${data.lastName?.[0] || ''}.`,
                    avatar: data.photoURL || ''
                });
            } else {
                setCustomer({ name: 'Unknown', avatar: '' });
            }
        };
        fetchCustomer();
    }, [firestore, userId]);

    if (!customer) return <div className="h-4 w-20 bg-muted animate-pulse rounded"></div>;

    return (
        <div className="flex items-center gap-2">
            <Avatar className="h-6 w-6 border border-border/50">
                <AvatarImage src={customer.avatar} />
                <AvatarFallback className="text-[10px] font-black">{customer.name[0]}</AvatarFallback>
            </Avatar>
            <span className="text-xs font-bold text-foreground truncate max-w-[100px]">{customer.name}</span>
        </div>
    );
};

const getColumns = (): ColumnDef<SupportTicket>[] => [
  {
    accessorKey: 'id',
    header: 'Ticket ID',
    cell: ({ row }) => <span className="font-mono text-[10px] font-black uppercase text-muted-foreground">#{row.original.id.substring(0, 8)}</span>
  },
  {
    accessorKey: 'subject',
    header: 'Subject',
    cell: ({ row }) => (
        <div className="flex flex-col">
            <span className="text-xs font-bold text-foreground truncate max-w-[200px]">{row.original.subject}</span>
            <span className="text-[10px] text-muted-foreground truncate max-w-[200px] mt-0.5">{row.original.message}</span>
        </div>
    )
  },
  {
    accessorKey: 'userId',
    header: 'Customer',
    cell: ({ row }) => <CustomerDisplay userId={row.original.userId} />
  },
  {
    accessorKey: 'createdAt',
    header: 'Submitted',
    cell: ({ row }) => {
        const date = row.original.createdAt?.toDate?.() || new Date();
        return <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap uppercase">{format(date, 'MMM d, p')}</span>;
    }
  },
  {
    accessorKey: 'priority',
    header: 'Priority',
    cell: ({ row }) => {
        const priority = row.original.priority;
        const variant = priority === 'urgent' ? 'destructive' : (priority === 'high' ? 'default' : 'secondary');
        return (
            <Badge variant={variant} className="capitalize text-[9px] font-black px-2 h-5 tracking-widest">
                {priority}
            </Badge>
        );
    }
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
        const status = row.original.status || 'open';
        const colorClass = 
            status === 'open' ? 'bg-orange-500/10 text-orange-500 border-orange-500/20' :
            status === 'in_progress' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
            status === 'resolved' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
            'bg-slate-500/10 text-slate-500 border-slate-500/20';
        
        return (
            <Badge variant="outline" className={cn("capitalize text-[9px] font-black px-2 h-5 border", colorClass)}>
                {status.replace('_', ' ')}
            </Badge>
        );
    },
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      return (
        <div className="flex justify-end">
            <Button asChild variant="ghost" size="sm" className="h-8 font-bold text-xs uppercase tracking-widest text-primary hover:text-primary hover:bg-primary/5">
                <Link href={`/admin/management/tickets/${row.original.id}`}>Reply</Link>
            </Button>
        </div>
      );
    },
  },
];

export default function SupportTicketsPage() {
    const firestore = useFirestore();
    const { toast } = useToast();

    const ticketsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'support_tickets'), orderBy('createdAt', 'desc'));
    }, [firestore]);

    const { data: tickets, isLoading } = useCollection<SupportTicket>(ticketsQuery);

    const columns = React.useMemo(() => getColumns(), []);
    const filteredTickets = tickets?.filter(t => t.id !== '_init') || [];

  return (
    <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
                <h2 className="text-3xl font-black tracking-tighter uppercase text-foreground">Support Nexus</h2>
                <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest mt-1">Global customer experience monitoring</p>
            </div>
            <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="h-9 rounded-lg font-bold text-xs uppercase tracking-widest shadow-sm">
                    <ShieldAlert className="size-3 mr-2 text-primary" /> Urgent Only
                </Button>
            </div>
        </div>

        <Card className="border-none shadow-sm bg-card overflow-hidden">
            <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6">
                <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shadow-sm">
                        <LifeBuoy size={20} />
                    </div>
                    <div>
                        <CardTitle className="text-xl font-black uppercase tracking-tight">Active Inquiries</CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-widest mt-1">Pending administrative resolution</CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? <div className="p-12"><LoadingSpinner /></div> : (
                    <div className="overflow-x-auto">
                        <DataTable columns={columns} data={filteredTickets} filterColumn="subject" />
                    </div>
                )}
            </CardContent>
        </Card>
    </div>
  );
}
