
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '../users/data-table';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collectionGroup, query, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { format } from 'date-fns';

type Transaction = {
  id: string;
  userId: string;
  amount: number;
  type: 'credit' | 'debit';
  status: 'completed' | 'pending' | 'failed';
  transactionDate: any;
  serviceType?: string;
  details?: string;
};

const UserDisplay = ({ userId }: { userId?: string }) => {
    const firestore = useFirestore();
    const [name, setName] = React.useState('N/A');

    React.useEffect(() => {
        if (!firestore || !userId) {
            setName('System');
            return;
        };
        const fetchUser = async () => {
            const userRef = doc(firestore, 'users', userId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const userData = userSnap.data();
                setName(`${userData.firstName} ${userData.lastName?.[0] || ''}.`);
            } else {
                 setName('Not Found');
            }
        };
        fetchUser();
    }, [firestore, userId]);

    return <span>{name}</span>;
}

const getColumns = (): ColumnDef<Transaction>[] => [
  {
    accessorKey: 'id',
    header: 'Transaction ID',
    cell: ({ row }) => <span className="font-mono text-xs">{row.original.id}</span>
  },
  {
    accessorKey: 'userId',
    header: 'User',
    cell: ({ row }) => <UserDisplay userId={row.original.userId} />
  },
  {
    accessorKey: 'type',
    header: 'Type',
    cell: ({ row }) => {
        const type = row.original.type;
        const variant = type === 'credit' ? 'default' : 'secondary';
        return <Badge variant={variant} className={`capitalize ${type === 'credit' ? 'bg-green-500/20 text-green-400 border-green-500/30' : 'bg-destructive/10 text-destructive border-destructive/20'}`}>{type}</Badge>
    },
  },
   {
    accessorKey: 'serviceType',
    header: 'Service',
    cell: ({ row }) => row.original.serviceType || 'N/A',
  },
  {
    accessorKey: 'transactionDate',
    header: 'Date',
    cell: ({ row }) => {
        const { transactionDate } = row.original;
        if (!transactionDate) return 'N/A';
        const date = transactionDate.toDate ? transactionDate.toDate() : new Date(transactionDate);
        try {
            return format(date, 'PPP p');
        } catch {
            return 'Invalid Date';
        }
    }
  },
   {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
        const status = row.original.status;
        const variant = status === 'completed' ? 'default' : (status === 'failed' ? 'destructive' : 'secondary');
        return <Badge variant={variant} className="capitalize">{status}</Badge>
    },
  },
   {
    accessorKey: 'amount',
    header: ({ column }) => (
        <div className="text-right">
             <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}>
                Amount <ArrowUpDown className="ml-2 h-4 w-4" />
            </Button>
        </div>
    ),
    cell: ({ row }) => <div className="text-right font-bold">₣{row.original.amount.toFixed(2)}</div>
  },
];

export default function TransactionsPage() {
    const firestore = useFirestore();

    const transactionsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collectionGroup(firestore, 'transactions'), orderBy('transactionDate', 'desc'));
    }, [firestore]);

    const { data: transactions, isLoading } = useCollection<Transaction>(transactionsQuery);
    
    const columns = React.useMemo(() => getColumns(), []);
    const filteredTransactions = transactions?.filter(p => p.id !== '_init') || [];

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      <Card>
        <CardHeader>
          <CardTitle>System Transactions</CardTitle>
          <CardDescription>A complete log of all financial transactions across the platform.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? <LoadingSpinner /> : (
            <DataTable columns={columns} data={filteredTransactions} filterColumn="id" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
