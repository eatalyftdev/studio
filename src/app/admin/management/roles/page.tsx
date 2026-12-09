'use client';

import { useCallback,useEffect,useState } from 'react';
import { Card,CardContent,CardDescription,CardHeader,CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';

type Permission={slug:string;description:string|null};
type Role={id:number;slug:string;name:string;description:string;isSystem:boolean;permissions:string[]};

export default function RolesManagementPage(){
  const {toast}=useToast();
  const [roles,setRoles]=useState<Role[]>([]);
  const [permissions,setPermissions]=useState<Permission[]>([]);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [editing,setEditing]=useState<Role|null>(null);
  const [name,setName]=useState('');
  const [slug,setSlug]=useState('');
  const [description,setDescription]=useState('');
  const [selected,setSelected]=useState<string[]>([]);

  const load=useCallback(async()=>{
    setLoading(true);
    try{
      const response=await fetch('/api/admin/roles',{cache:'no-store'});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'ROLE_LIST_FAILED');
      setRoles(data.roles||[]);setPermissions(data.permissions||[]);
    }catch(error){toast({title:'Could not load roles',description:(error as Error).message,variant:'destructive'});}
    finally{setLoading(false);}
  },[toast]);
  useEffect(()=>{void load();},[load]);

  const reset=()=>{setEditing(null);setName('');setSlug('');setDescription('');setSelected([]);};
  const startEdit=(role:Role)=>{setEditing(role);setName(role.name);setSlug(role.slug);setDescription(role.description||'');setSelected(role.permissions||[]);};
  const toggle=(value:string,checked:boolean)=>setSelected(current=>checked?[...new Set([...current,value])]:current.filter(x=>x!==value));

  const save=async()=>{
    setSaving(true);
    try{
      const body=editing?{name,description,permissions:selected}:{name,slug:slug.toLowerCase().replace(/\s+/g,'_'),description,permissions:selected};
      const response=await fetch(editing?'/api/admin/roles/'+editing.id:'/api/admin/roles',{
        method:editing?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'ROLE_SAVE_FAILED');
      toast({title:editing?'Role updated':'Role created',description:'MariaDB role permissions have been saved.'});
      reset();await load();
    }catch(error){toast({title:'Role save failed',description:(error as Error).message,variant:'destructive'});}
    finally{setSaving(false);}
  };

  const remove=async(role:Role)=>{
    if(!window.confirm(`Delete custom role "${role.name}"?`))return;
    try{
      const response=await fetch('/api/admin/roles/'+role.id,{method:'DELETE'});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'ROLE_DELETE_FAILED');
      toast({title:'Role deleted'});await load();if(editing?.id===role.id)reset();
    }catch(error){toast({title:'Role not deleted',description:(error as Error).message,variant:'destructive'});}
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-8">
      <div>
        <h1 className="text-2xl font-black tracking-tight">Roles & Permissions</h1>
        <p className="mt-1 text-sm text-muted-foreground">MariaDB is authoritative for role assignments and permission checks. System roles are protected; custom roles can be edited.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader><CardTitle>{editing?'Edit custom role':'Create custom role'}</CardTitle><CardDescription>Assign granular permissions to a reusable role.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2"><label className="text-sm font-medium">Role name</label><Input value={name} onChange={e=>setName(e.target.value)} placeholder="Operations Manager"/></div>
            {!editing&&<div className="space-y-2"><label className="text-sm font-medium">Role slug</label><Input value={slug} onChange={e=>setSlug(e.target.value)} placeholder="operations_manager"/></div>}
            <div className="space-y-2"><label className="text-sm font-medium">Description</label><Input value={description} onChange={e=>setDescription(e.target.value)} placeholder="Describe the role's responsibilities."/></div>
            <div className="space-y-2">
              <div className="flex items-center justify-between"><label className="text-sm font-semibold">Permissions</label><Badge variant="secondary">{selected.length} selected</Badge></div>
              <div className="max-h-72 space-y-3 overflow-y-auto rounded-xl border p-3">
                {permissions.map(permission=>(
                  <label key={permission.slug} className="flex cursor-pointer items-start gap-3">
                    <Checkbox checked={selected.includes(permission.slug)} onCheckedChange={v=>toggle(permission.slug,Boolean(v))}/>
                    <span className="min-w-0"><span className="block text-sm font-medium">{permission.slug}</span><span className="block text-xs text-muted-foreground">{permission.description}</span></span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex gap-2"><Button className="flex-1" disabled={saving||name.trim().length<2||(!editing&&!slug.trim())} onClick={()=>void save()}>{saving?'Saving…':editing?'Save changes':'Create role'}</Button>{editing&&<Button variant="outline" onClick={reset}>Cancel</Button>}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Available roles</CardTitle><CardDescription>System roles are migration-managed. Custom roles can be assigned from User Management.</CardDescription></CardHeader>
          <CardContent>
            {loading?<p className="py-8 text-center text-sm text-muted-foreground">Loading roles…</p>:(
              <div className="space-y-3">
                {roles.map(role=>(
                  <div key={role.id} className="rounded-xl border p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{role.name}</h3><Badge variant={role.isSystem?'secondary':'outline'}>{role.isSystem?'System':'Custom'}</Badge></div>
                        <p className="mt-1 text-xs text-muted-foreground">{role.slug} · {role.permissions.length} permissions</p>
                        {role.description&&<p className="mt-2 text-sm text-muted-foreground">{role.description}</p>}
                      </div>
                      {!role.isSystem&&<div className="flex shrink-0 gap-2"><Button size="sm" variant="outline" onClick={()=>startEdit(role)}>Edit</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={()=>void remove(role)}>Delete</Button></div>}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">{role.permissions.map(permission=><Badge key={permission} variant="outline" className="font-normal">{permission}</Badge>)}</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
