
'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, ShieldCheck, CheckCircle2, XCircle, Eye, Activity, FileText, ImageIcon, User, Trash2, Clock, Globe, ShieldAlert } from 'lucide-react';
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
import { collection, query, orderBy, doc, getDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { adminApproveAsset, adminRejectAsset, adminDeleteDocument } from '../../admin-actions';
import Image from 'next/image';

type SystemAsset = {
  id: string;
  ownerId: string;
  fileUrl: string;
  objectKey: string;
  mimeType: string;
  folder: string;
  status: 'pending' | 'approved' | 'rejected';
  uploadedAt: any;
  rejectionReason?: string;
};

const OwnerDisplay = ({ userId }: { userId: string }) => {
    const firestore = useFirestore();
    const [name, setName] = React.useState('...');

    React.useEffect(() => {
        if (!firestore || !userId) return;
        getDoc(doc(firestore, 'users', userId)).then(snap => {
            if (snap.exists()) setName(`${snap.data().firstName} ${snap.data().lastName}`);
            else setName('Unknown Entity');
        });
    }, [firestore, userId]);

    return <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground opacity-60">{name}</span>;
};

export default function AssetAuditPage() {
    const firestore = useFirestore();
    const { toast } = useToast();
    const [selectedAsset, setSelectedAsset] = React.useState<SystemAsset | null>(null);
    const [isAuditOpen, setIsAuditOpen] = React.useState(false);

    const assetsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(collection(firestore, 'system_assets'), orderBy('uploadedAt', 'desc'));
    }, [firestore]);

    const { data: assets, isLoading } = useCollection<SystemAsset>(assetsQuery);

    const handleAction = async (id: string, action: 'approve' | 'reject') => {
        let result;
        if (action === 'approve') {
            result = await adminApproveAsset(id);
        } else {
            result = await adminRejectAsset(id, 'Asset failed verification criteria.');
        }

        if (result.success) {
            toast({ title: "Node Synchronized", description: `Asset manifest has been ${action === 'approve' ? 'approved' : 'rejected'}.` });
            setIsAuditOpen(false);
        } else {
            toast({ variant: 'destructive', title: "Protocol Failure", description: (result as { error?: string }).error });
        }
    };

    const handleDelete = async (id: string) => {
        const result = await adminDeleteDocument('system_assets', id);
        if (result.success) {
            toast({ title: "Node Erased", description: "Asset record purged from ecosystem cluster." });
        }
    };

    const columns: ColumnDef<SystemAsset>[] = [
        {
            accessorKey: 'visual',
            header: 'Visual Node',
            cell: ({ row }) => {
                const src = row.original.fileUrl;
                // Optimized Check: Ensure URL is fully formed and not missing bucket prefix
                const isUrlMalformed = !src || src.includes('https://.s3') || !src.startsWith('http');
                
                return (
                    <div className="size-12 rounded-xl bg-secondary/50 border border-border/50 overflow-hidden relative shadow-inner flex items-center justify-center">
                        {isUrlMalformed ? (
                            <ShieldAlert className="size-5 text-destructive opacity-40" />
                        ) : row.original.mimeType.startsWith('image') ? (
                            <Image 
                                src={src} 
                                alt="" 
                                fill 
                                className="object-cover" 
                                sizes="48px"
                                unoptimized={src.startsWith('blob:')}
                            />
                        ) : (
                            <FileText size={20} className="text-muted-foreground" />
                        )}
                    </div>
                );
            }
        },
        {
            accessorKey: 'id',
            header: 'Asset Ref',
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-mono text-[10px] font-black uppercase text-foreground">#{row.original.id.substring(0, 8)}</span>
                    <OwnerDisplay userId={row.original.ownerId} />
                </div>
            )
        },
        {
            accessorKey: 'folder',
            header: 'Vertical',
            cell: ({ row }) => <Badge variant="secondary" className="text-[8px] h-4 uppercase font-black px-1.5">{row.original.folder}</Badge>
        },
        {
            accessorKey: 'uploadedAt',
            header: 'Sync Time',
            cell: ({ row }) => {
                const date = row.original.uploadedAt?.toDate?.() || new Date();
                return <span className="text-[9px] font-bold text-muted-foreground uppercase">{format(date, 'MMM d, p')}</span>;
            }
        },
        {
            accessorKey: 'status',
            header: 'Audit State',
            cell: ({ row }) => {
                const status = row.original.status || 'pending';
                const config = {
                    pending: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
                    approved: 'bg-green-500/10 text-green-500 border-green-500/20',
                    rejected: 'bg-destructive/10 text-destructive border-destructive/20'
                };
                return <Badge variant="outline" className={cn("capitalize h-5 text-[9px] font-black px-2", config[status])}>{status}</Badge>
            }
        },
        {
            id: 'actions',
            cell: ({ row }) => (
                <div className="flex justify-end">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="rounded-xl hover:bg-secondary"><MoreHorizontal size={18} /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56 rounded-xl p-2 shadow-2xl bg-background">
                            <DropdownMenuLabel className="text-[10px] font-black uppercase tracking-widest opacity-60">Audit Command</DropdownMenuLabel>
                            <DropdownMenuItem onSelect={() => { setSelectedAsset(row.original); setIsAuditOpen(true); }} className="gap-3 py-3 rounded-xl cursor-pointer">
                                <Eye size={16} /> Inspect Manifest
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => handleAction(row.original.id, 'approve')} className="text-green-500 font-bold gap-3 py-3 rounded-xl cursor-pointer">
                                <CheckCircle2 size={16} /> Approve Asset
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => handleAction(row.original.id, 'reject')} className="text-destructive font-bold gap-3 py-3 rounded-xl cursor-pointer">
                                <XCircle size={16} /> Reject Asset
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => handleDelete(row.original.id)} className="text-muted-foreground opacity-40 gap-3 py-3 rounded-xl cursor-pointer">
                                <Trash2 size={16} /> Purge Node
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            )
        }
    ];

    const filteredAssets = assets?.filter(a => a.id !== '_init') || [];

    return (
        <div className="w-full space-y-6 lg:space-y-8 animate-in fade-in duration-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="size-14 rounded-[1.5rem] bg-primary/10 flex items-center justify-center text-primary shadow-xl shadow-primary/5 border border-primary/10">
                        <ImageIcon size={28} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-black uppercase tracking-tighter text-foreground">Asset Audit</h2>
                        <p className="text-xs font-bold uppercase tracking-widest mt-1 opacity-60 text-muted-foreground">Global Media & Document Governance</p>
                    </div>
                </div>
                <Badge variant="outline" className="h-10 px-5 rounded-xl font-black text-[10px] uppercase tracking-[0.3em] bg-background/50 border-primary/20 text-primary">
                    <ShieldCheck size={14} className="mr-2" /> Admin SDK Manifest active
                </Badge>
            </div>

            <Card className="border-none shadow-sm bg-card overflow-hidden rounded-[2.5rem]">
                <CardHeader className="bg-secondary/30 border-b border-border/10 pb-6 px-8">
                    <CardTitle className="text-xl font-black uppercase tracking-tight text-foreground">System Manifest Queue</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {isLoading ? <div className="p-20 flex justify-center"><LoadingSpinner /></div> : (
                        <div className="overflow-x-auto no-scrollbar">
                            <DataTable columns={columns} data={filteredAssets} filterColumn="id" />
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={isAuditOpen} onOpenChange={setIsAuditOpen}>
                <DialogContent className="max-w-2xl rounded-[2.5rem] p-0 overflow-hidden border-none shadow-2xl bg-background">
                    <DialogHeader className="p-8 bg-secondary/30 border-b border-border/10">
                        <DialogTitle className="text-2xl font-black uppercase tracking-tighter flex items-center gap-3 text-foreground">
                            <Activity className="text-primary size-6 animate-pulse" /> Manifest Inspection
                        </DialogTitle>
                        <DialogDescription className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">Audit the integrity of the uploaded asset node.</DialogDescription>
                    </DialogHeader>
                    
                    <div className="p-8 space-y-8">
                        <div className="aspect-video relative rounded-[2rem] overflow-hidden bg-secondary border border-border/50 shadow-inner group flex items-center justify-center">
                            {(!selectedAsset?.fileUrl || selectedAsset.fileUrl.includes('https://.s3') || !selectedAsset.fileUrl.startsWith('http')) ? (
                                <div className="flex flex-col items-center gap-4 text-destructive">
                                    <ShieldAlert size={48} />
                                    <p className="text-xs font-black uppercase tracking-widest">Malformed Node Link</p>
                                </div>
                            ) : selectedAsset?.mimeType.startsWith('image') ? (
                                <Image 
                                    src={selectedAsset.fileUrl} 
                                    alt="Inspection" 
                                    fill 
                                    className="object-contain" 
                                    sizes="(max-width: 768px) 100vw, 600px"
                                    unoptimized={selectedAsset.fileUrl.startsWith('blob:')}
                                />
                            ) : (
                                <div className="size-full flex flex-col items-center justify-center gap-4">
                                    <FileText size={64} className="text-muted-foreground opacity-20" />
                                    <p className="text-xs font-black uppercase tracking-widest opacity-40 text-muted-foreground">Non-Visual Manifest Node</p>
                                    <Button variant="outline" className="rounded-xl h-10 font-bold" asChild><a href={selectedAsset?.fileUrl} target="_blank">View Raw Binary</a></Button>
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-6 bg-secondary/30 p-6 rounded-[1.5rem] border border-border/50">
                            <div className="space-y-1">
                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Metadata Vertical</span>
                                <p className="text-sm font-black uppercase tracking-tighter text-foreground">{selectedAsset?.folder} / {selectedAsset?.mimeType}</p>
                            </div>
                            <div className="space-y-1 text-right">
                                <span className="text-[8px] font-black text-muted-foreground uppercase tracking-widest">Sync Time</span>
                                <p className="text-sm font-black uppercase tracking-tighter text-foreground">
                                    {selectedAsset?.uploadedAt ? format(selectedAsset.uploadedAt.toDate(), 'PPP p') : 'N/A'}
                                </p>
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <Button 
                                onClick={() => handleAction(selectedAsset!.id, 'reject')}
                                variant="outline" 
                                className="flex-1 h-14 rounded-2xl border-destructive/20 bg-destructive/5 text-destructive font-black uppercase tracking-widest text-[10px] hover:bg-destructive hover:text-white transition-all shadow-sm"
                            >
                                <XCircle size={16} className="mr-2" /> Reject Node
                            </Button>
                            <Button 
                                onClick={() => handleAction(selectedAsset!.id, 'approve')}
                                className="flex-[2] h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-3 transition-all active:scale-[0.98]"
                            >
                                <CheckCircle2 size={18} /> Synchronize Authorization
                            </Button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
