'use client';

import React from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ArrowUpDown, Star, Edit, Wallet, Trash, User as UserIcon, ShieldOff, ShieldCheck, KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Checkbox } from '@/components/ui/checkbox';
import { User } from '@/lib/types';
import Link from 'next/link';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';

const WalletBalanceCell = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const walletRef = useMemoFirebase(() => firestore ? doc(firestore, 'wallets', userId) : null, [firestore, userId]);
    const { data: wallet, isLoading } = useDoc(walletRef);

    if (isLoading) return <div className="h-4 w-16 bg-muted animate-pulse rounded ml-auto"></div>;

    const amount = parseFloat(String(wallet?.balance || 0));
    const formatted = `₣${amount.toLocaleString()}`;

    return (
        <div className="text-right flex flex-col items-end">
            <span className="font-black text-primary">{formatted}</span>
            <div className="flex items-center gap-1 text-[9px] font-bold text-amber-600 uppercase tracking-tighter mt-0.5">
                <Star className="size-2.5 fill-current" />
                {(wallet?.points || 0).toLocaleString()} Stars
            </div>
        </div>
    );
};

const STATUS_STYLES: Record<string, string> = {
    active:    'bg-green-500/10 text-green-600 border-green-500/20',
    pending:   'bg-amber-500/10 text-amber-600 border-amber-500/20',
    suspended: 'bg-red-500/10 text-red-600 border-red-500/20',
};

export const columns = (
    deleteUser:    (userId: string, userName: string) => void,
    suspendUser:   (userId: string, userName: string) => void,
    activateUser:  (userId: string, userName: string) => void,
    resetPassword: (email: string) => void,
): ColumnDef<User>[] => [
  {
    id: 'select',
    header: ({ table }) => (
      <Checkbox
        checked={table.getIsAllPageRowsSelected()}
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
        aria-label="Select all"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label="Select row"
      />
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    accessorKey: 'firstName',
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} className="text-[10px] font-black uppercase tracking-widest">
        Name <ArrowUpDown className="ml-2 h-3 w-3" />
      </Button>
    ),
    cell: ({ row }) => {
      const user = row.original;
      const status: string = (user as any).status || 'active';
      return (
          <div className="flex flex-col gap-1">
              <span className="font-bold text-sm text-foreground">{`${user.firstName} ${user.lastName}`}</span>
              <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-tighter">{user.role || 'user'}</span>
                  <Badge variant="outline" className={`text-[8px] font-black uppercase tracking-widest px-1.5 py-0 h-4 border ${STATUS_STYLES[status] || STATUS_STYLES.active}`}>
                      {status}
                  </Badge>
              </div>
          </div>
      );
    }
  },
  {
    accessorKey: 'email',
    header: ({ column }) => (
      <Button variant="ghost" onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')} className="text-[10px] font-black uppercase tracking-widest">
        Email <ArrowUpDown className="ml-2 h-3 w-3" />
      </Button>
    ),
    cell: ({ row }) => <span className="text-xs font-medium text-muted-foreground">{row.original.email}</span>
  },
  {
    id: 'wallet',
    header: () => <div className="text-right text-[10px] font-black uppercase tracking-widest pr-4">Wallet & Rewards</div>,
    cell: ({ row }) => <WalletBalanceCell userId={row.original.id} />,
  },
  {
    id: 'kyc',
    header: () => <div className="text-[10px] font-black uppercase tracking-widest">KYC</div>,
    cell: ({ row }) => {
      const status: string = (row.original as any).kycStatus || 'unverified';
      const tier: number = (row.original as any).kycTier ?? 0;
      const style = status === 'approved'
        ? 'bg-green-500/10 text-green-600 border-green-500/20'
        : status === 'pending'
          ? 'bg-amber-500/10 text-amber-600 border-amber-500/20'
          : status === 'rejected'
            ? 'bg-red-500/10 text-red-600 border-red-500/20'
            : 'bg-muted text-muted-foreground border-border';
      return (
        <div className="flex flex-col gap-1">
          <Badge variant="outline" className={`text-[8px] font-black uppercase tracking-widest px-1.5 py-0 h-4 border w-fit ${style}`}>
            {status}
          </Badge>
          <span className="text-[9px] font-bold text-muted-foreground">Tier {tier}</span>
        </div>
      );
    },
  },
  {
    id: 'actions',
    cell: ({ row }) => {
      const user = row.original;
      const userName = `${user.firstName} ${user.lastName}`;
      const status: string = (user as any).status || 'active';
      const isSuspended = status === 'suspended';

      return (
        <div className="flex justify-end">
            <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0 hover:bg-secondary rounded-full">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Account Actions</DropdownMenuLabel>
                <DropdownMenuItem asChild>
                    <Link href={`/admin/management/users/${user.id}/edit`} className="flex items-center gap-2 cursor-pointer">
                        <Edit className="size-4" /> Edit Profile
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link href={`/admin/management/users/${user.id}/wallet`} className="flex items-center gap-2 cursor-pointer">
                        <Wallet className="size-4" /> Edit Wallet
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigator.clipboard.writeText(user.id)} className="gap-2">
                    <UserIcon className="size-4" /> Copy User ID
                </DropdownMenuItem>
                <DropdownMenuItem
                    className="text-blue-600 font-bold gap-2"
                    onSelect={() => resetPassword(user.email)}
                >
                    <KeyRound className="size-4" /> Send Password Reset
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {isSuspended ? (
                    <DropdownMenuItem
                        className="text-green-600 font-bold gap-2"
                        onSelect={() => activateUser(user.id, userName)}
                    >
                        <ShieldCheck className="size-4" /> Activate Account
                    </DropdownMenuItem>
                ) : (
                    <DropdownMenuItem
                        className="text-amber-600 font-bold gap-2"
                        onSelect={() => suspendUser(user.id, userName)}
                    >
                        <ShieldOff className="size-4" /> Suspend Account
                    </DropdownMenuItem>
                )}
                <DropdownMenuItem
                    className="text-destructive font-bold gap-2"
                    onSelect={() => deleteUser(user.id, userName)}
                >
                    <Trash className="size-4" /> Delete Account
                </DropdownMenuItem>
            </DropdownMenuContent>
            </DropdownMenu>
        </div>
      );
    },
  },
];
