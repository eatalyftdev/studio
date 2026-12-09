'use client';

import { useCallback,useEffect,useState } from 'react';
import Link from 'next/link';
import { Card,CardContent,CardDescription,CardHeader,CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle } from '@/components/ui/dialog';
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

type AdminUser={id:string;email:string;fullName:string;roles:string[];status:string};

export default function AdminManagementPage(){
  const {toast}=useToast();
  const [admins,setAdmins]=useState<AdminUser[]>([]);
  const [roleOptions,setRoleOptions]=useState<Array<{slug:string;name:string}>>([]);
  const [loading,setLoading]=useState(true);
  const [creating,setCreating]=useState(false);
  const [dialogOpen,setDialogOpen]=useState(false);
  const [fullName,setFullName]=useState('');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [role,setRole]=useState('admin');

  const load=useCallback(async()=>{
    setLoading(true);
    try{
      const response=await fetch('/api/admin/users',{cache:'no-store'});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'USER_LIST_FAILED');
      const rows=(data.users||[]) as AdminUser[];
      setAdmins(rows.filter(user=>user.roles?.some(r=>['admin','super_admin','accountant','dispatcher','support'].includes(r))));
    }catch(error){toast({title:'Could not load administrators',description:(error as Error).message,variant:'destructive'});}
    finally{setLoading(false);}
  },[toast]);

  useEffect(()=>{
    void load();
    fetch('/api/admin/roles',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
      if(Array.isArray(data?.roles))setRoleOptions(data.roles.filter((r:any)=>['admin','super_admin','accountant','dispatcher'].includes(r.slug)).map((r:any)=>({slug:r.slug,name:r.name})));
    }).catch(()=>undefined);
  },[load]);

  const create=async()=>{
    setCreating(true);
    try{
      const response=await fetch('/api/admin/users',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({fullName,email,password,role})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'ADMIN_CREATE_FAILED');
      toast({title:'Administrator created',description:`${fullName} was provisioned with the ${role} role.`});
      setDialogOpen(false);setFullName('');setEmail('');setPassword('');setRole('admin');await load();
    }catch(error){toast({title:'Administrator creation failed',description:(error as Error).message,variant:'destructive'});}
    finally{setCreating(false);}
  };

  const deactivate=async(user:AdminUser)=>{
    if(!window.confirm(`Soft-delete administrator ${user.fullName}?`))return;
    try{
      const response=await fetch('/api/admin/users/'+encodeURIComponent(user.id),{method:'DELETE'});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'ADMIN_DELETE_FAILED');
      toast({title:'Administrator deactivated',description:'MariaDB access and sessions were revoked.'});
      await load();
    }catch(error){toast({title:'Action denied',description:(error as Error).message,variant:'destructive'});}
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-2xl font-black tracking-tight">Administrator Management</h1><p className="mt-1 text-sm text-muted-foreground">Administrator identities and access are managed through Firebase Authentication and MariaDB RBAC.</p></div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link href="/admin/management/roles">Roles & Permissions</Link></Button>
          <Button asChild variant="outline"><Link href="/admin/management/users">All Users</Link></Button>
          <Button onClick={()=>setDialogOpen(true)}>Create administrator</Button>
        </div>
      </div>
      <Card>
        <CardHeader><CardTitle>Administrator directory</CardTitle><CardDescription>System administrator roles, assigned role bundles and account status.</CardDescription></CardHeader>
        <CardContent>
          {loading?<p className="py-8 text-center text-sm text-muted-foreground">Loading administrator directory…</p>:admins.length===0?<p className="py-8 text-center text-sm text-muted-foreground">No administrator accounts found.</p>:(
            <div className="space-y-3">
              {admins.map(user=>(
                <div key={user.id} className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0"><p className="font-semibold">{user.fullName}</p><p className="text-sm text-muted-foreground">{user.email}</p><div className="mt-2 flex flex-wrap gap-1.5">{user.roles.map(r=><Badge key={r} variant="secondary">{r}</Badge>)}<Badge variant={user.status==='active'?'default':'outline'}>{user.status}</Badge></div></div>
                  <Button size="sm" variant="outline" className="text-destructive" onClick={()=>void deactivate(user)}>Deactivate</Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create administrator</DialogTitle><DialogDescription>Creates the Firebase identity and MariaDB profile/role assignment. Only authorized administrators can provision staff.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <Input value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="Full name"/>
            <Input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email address"/>
            <Input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Temporary password"/>
            <Select value={role} onValueChange={setRole}><SelectTrigger><SelectValue placeholder="Select administrator role"/></SelectTrigger><SelectContent>{roleOptions.map(r=><SelectItem key={r.slug} value={r.slug}>{r.name}</SelectItem>)}</SelectContent></Select>
            <Button className="w-full" disabled={creating||fullName.trim().length<2||!email.includes('@')||password.length<8} onClick={()=>void create()}>{creating?'Creating…':'Create administrator'}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
