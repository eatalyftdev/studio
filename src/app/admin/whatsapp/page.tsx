'use client';

/**
 * @fileOverview /admin/whatsapp — Page de gestion WhatsApp
 *
 * Sections:
 *   A — Statut de la session WAHA (temps réel via Socket.IO)
 *   B — Appairage QR (auto-refresh toutes les 15s)
 *   C — Vérificateur de numéro
 *   D — Journal des notifications (filtrable)
 *   E — Envoi manuel (message libre ou template)
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';
import { apiClient } from '@/lib/api-client';
import { useAdmin } from '@/hooks/use-admin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  RefreshCw,
  Wifi,
  WifiOff,
  QrCode,
  Phone,
  Send,
  CheckCircle2,
  XCircle,
  Loader2,
  RotateCcw,
  MessageSquare,
  Activity,
  ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/* ── Types ─────────────────────────────────────────────────────────────────── */

type SessionStatus = 'WORKING' | 'SCAN_QR_CODE' | 'STOPPED' | 'RESTARTING' | 'UNKNOWN';

interface GatewayStatus {
  status?: SessionStatus;
  session?: string;
  [k: string]: unknown;
}

interface WahaStatusResponse {
  ok: boolean;
  gateway?: GatewayStatus;
  firestore?: { status?: string; updatedAt?: { _seconds?: number } };
}

interface LogEntry {
  id: string;
  userId: string;
  event: string;
  channel: 'whatsapp' | 'fcm' | 'email';
  status: 'sent' | 'failed';
  provider: string;
  messageId: string | null;
  error: string | null;
  params: Record<string, unknown>;
  createdAt: string | null;
}

const TEMPLATES = [
  { value: 'orderConfirmed',      label: 'Commande confirmée',       fields: ['orderId', 'total', 'eta'] },
  { value: 'orderDelivered',      label: 'Commande livrée',           fields: ['orderId'] },
  { value: 'orderCancelled',      label: 'Commande annulée',          fields: ['orderId', 'reason'] },
  { value: 'rideAccepted',        label: 'Course acceptée',           fields: ['driverName', 'plate', 'eta'] },
  { value: 'rideCompleted',       label: 'Course terminée',           fields: ['tripId', 'amount'] },
  { value: 'rideCancelled',       label: 'Course annulée',            fields: ['tripId', 'reason'] },
  { value: 'busTicketBooked',     label: 'Billet de bus réservé',     fields: ['route', 'departure', 'seat', 'ref'] },
  { value: 'busTicketCancelled',  label: 'Billet de bus annulé',      fields: ['ref', 'reason'] },
  { value: 'otpCode',             label: 'Code OTP',                  fields: ['code', 'minutes'] },
  { value: 'driverJobAlert',      label: 'Alerte mission chauffeur',  fields: ['pickupAddress', 'distance', 'reward'] },
  { value: 'tripStatusUpdate',    label: 'Mise à jour du voyage',     fields: ['status', 'detail'] },
  { value: 'walletCredited',      label: 'Portefeuille crédité',      fields: ['amount', 'newBalance', 'ref'] },
  { value: 'walletDebited',       label: 'Débit portefeuille',        fields: ['amount', 'newBalance', 'ref'] },
] as const;

/* ── Status badge helper ────────────────────────────────────────────────────── */

function StatusBadge({ status }: { status: SessionStatus | string }) {
  const map: Record<string, { label: string; className: string }> = {
    WORKING:      { label: 'Connecté',      className: 'bg-emerald-500/20 text-emerald-700 border-emerald-300' },
    SCAN_QR_CODE: { label: 'Scanner QR',    className: 'bg-amber-500/20  text-amber-700  border-amber-300'  },
    STOPPED:      { label: 'Arrêté',        className: 'bg-red-500/20    text-red-700    border-red-300'    },
    RESTARTING:   { label: 'Redémarrage…',  className: 'bg-blue-500/20   text-blue-700   border-blue-300'   },
    UNKNOWN:      { label: 'Inconnu',       className: 'bg-slate-500/20  text-slate-600  border-slate-300'  },
  };
  const m = map[status] ?? map.UNKNOWN;
  return <Badge className={cn('border font-medium', m.className)}>{m.label}</Badge>;
}

/* ══════════════════════════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════════════════════════ */

export default function WhatsAppAdminPage() {
  const { toast } = useToast();
  const { isAdmin, isLoading: adminLoading } = useAdmin();

  /* ── Section A: session status ─────────────────────────────────────────── */
  const [statusData, setStatusData]         = useState<WahaStatusResponse | null>(null);
  const [statusLoading, setStatusLoading]   = useState(false);
  const [restarting, setRestarting]         = useState(false);

  const sessionStatus: SessionStatus =
    (statusData?.gateway?.status as SessionStatus) ??
    (statusData?.firestore?.status as SessionStatus) ??
    'UNKNOWN';

  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await apiClient('/api/admin/waha/status');
      const data: WahaStatusResponse = await res.json();
      setStatusData(data);
    } catch {
      toast({ title: 'Erreur', description: 'Impossible de récupérer le statut.', variant: 'destructive' });
    } finally {
      setStatusLoading(false);
    }
  }, [toast]);

  const handleRestart = async () => {
    setRestarting(true);
    try {
      const res = await apiClient('/api/admin/waha/restart', { method: 'POST' });
      if (res.ok) {
        toast({ title: 'Redémarrage lancé', description: 'La session WAHA redémarre.' });
        setTimeout(fetchStatus, 5000);
      } else {
        toast({ title: 'Échec', description: 'Le redémarrage a échoué.', variant: 'destructive' });
      }
    } finally {
      setRestarting(false);
    }
  };

  /* ── Section B: QR code ────────────────────────────────────────────────── */
  const [qrData, setQrData]     = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const qrTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchQr = useCallback(async () => {
    setQrLoading(true);
    try {
      const res = await apiClient('/api/admin/waha/qr');
      const data: { success: boolean; qr?: string } = await res.json();
      if (data.success && data.qr) setQrData(data.qr);
    } catch { /* non-fatal */ } finally {
      setQrLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionStatus === 'SCAN_QR_CODE') {
      fetchQr();
      qrTimerRef.current = setInterval(fetchQr, 15000);
    } else {
      setQrData(null);
      if (qrTimerRef.current) clearInterval(qrTimerRef.current);
    }
    return () => { if (qrTimerRef.current) clearInterval(qrTimerRef.current); };
  }, [sessionStatus, fetchQr]);

  /* ── Section C: number checker ─────────────────────────────────────────── */
  const [checkPhone, setCheckPhone]           = useState('');
  const [checkLoading, setCheckLoading]       = useState(false);
  const [checkResult, setCheckResult]         = useState<{ hasWhatsApp: boolean; phone: string; cached?: boolean } | null>(null);

  const handleCheck = async () => {
    if (!/^237[2-9]\d{8}$/.test(checkPhone)) {
      toast({ title: 'Format invalide', description: 'Utilisez 237XXXXXXXXX', variant: 'destructive' });
      return;
    }
    setCheckLoading(true);
    setCheckResult(null);
    try {
      const res = await apiClient(`/api/admin/waha/check?phone=${encodeURIComponent(checkPhone)}`);
      const data = await res.json();
      if (data.success) {
        setCheckResult(data);
      } else {
        toast({ title: 'Erreur', description: data.error || 'Vérification échouée', variant: 'destructive' });
      }
    } finally {
      setCheckLoading(false);
    }
  };

  /* ── Section D: notification logs ─────────────────────────────────────── */
  const [logs, setLogs]               = useState<LogEntry[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [filterChannel, setFilterChannel] = useState<string>('all');
  const [filterStatus, setFilterStatus]   = useState<string>('all');
  const [filterEvent, setFilterEvent]     = useState('');
  const [resendingId, setResendingId]     = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterChannel !== 'all') params.set('channel', filterChannel);
      if (filterStatus !== 'all')  params.set('status',  filterStatus);
      if (filterEvent.trim())      params.set('event',   filterEvent.trim().toUpperCase());
      params.set('limit', '100');
      const res = await apiClient(`/api/admin/waha/logs?${params}`);
      const data: { success: boolean; logs?: LogEntry[] } = await res.json();
      if (data.success && data.logs) setLogs(data.logs);
    } catch {
      toast({ title: 'Erreur', description: 'Impossible de charger les logs.', variant: 'destructive' });
    } finally {
      setLogsLoading(false);
    }
  }, [filterChannel, filterStatus, filterEvent, toast]);

  const handleResend = async (logId: string) => {
    setResendingId(logId);
    try {
      const res = await apiClient('/api/admin/waha/resend', {
        method: 'POST',
        body: JSON.stringify({ logId }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: 'Renvoyé', description: `Notification renvoyée avec succès.` });
        fetchLogs();
      } else {
        toast({ title: 'Erreur', description: data.error || 'Renvoi échoué', variant: 'destructive' });
      }
    } finally {
      setResendingId(null);
    }
  };

  /* ── Section E: manual send ────────────────────────────────────────────── */
  const [sendPhone, setSendPhone]         = useState('');
  const [sendMode, setSendMode]           = useState<'free' | 'template'>('free');
  const [sendMessage, setSendMessage]     = useState('');
  const [sendTemplate, setSendTemplate]   = useState('');
  const [templateParams, setTemplateParams] = useState<Record<string, string>>({});
  const [sending, setSending]             = useState(false);
  const [sendResult, setSendResult]       = useState<{ provider?: string; messageId?: string } | null>(null);

  const selectedTemplate = TEMPLATES.find(t => t.value === sendTemplate);

  const handleSend = async () => {
    if (!/^237[2-9]\d{8}$/.test(sendPhone)) {
      toast({ title: 'Numéro invalide', description: 'Format: 237XXXXXXXXX', variant: 'destructive' });
      return;
    }
    const body = sendMode === 'free' ? sendMessage : '';
    if (sendMode === 'free' && !body.trim()) {
      toast({ title: 'Message vide', variant: 'destructive' });
      return;
    }
    if (sendMode === 'template' && !sendTemplate) {
      toast({ title: 'Sélectionnez un template', variant: 'destructive' });
      return;
    }

    setSending(true);
    setSendResult(null);

    try {
      const payload: Record<string, unknown> = { to: sendPhone };
      if (sendMode === 'free') {
        payload.body = sendMessage;
      } else {
        payload.body = '';
        payload.template = sendTemplate;
        payload.params = templateParams;
      }

      const res = await apiClient('/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setSendResult({ provider: data.provider, messageId: data.messageId ?? data.sid });
        toast({ title: 'Message envoyé ✅', description: `Via ${data.provider}` });
      } else {
        toast({ title: 'Échec d\'envoi', description: data.message ?? 'Erreur inconnue', variant: 'destructive' });
      }
    } finally {
      setSending(false);
    }
  };

  /* ── Socket.IO — real-time waha:status (Deliverable 4) ─────────────────── */
  useEffect(() => {
    let socket: import('socket.io-client').Socket | null = null;

    (async () => {
      try {
        const { getSocket } = await import('@/lib/socket');
        socket = getSocket();
        if (!socket) return;

        socket.on('waha:status', (payload: { status?: string; session?: string }) => {
          setStatusData(prev => ({
            ...prev,
            ok: payload.status === 'WORKING',
            gateway: { ...prev?.gateway, status: (payload.status ?? 'UNKNOWN') as SessionStatus, session: payload.session },
          }));
        });
      } catch { /* Socket.IO optional */ }
    })();

    return () => {
      socket?.off('waha:status');
    };
  }, []);

  /* ── Mount: load status + logs ──────────────────────────────────────────── */
  useEffect(() => {
    fetchStatus();
    fetchLogs();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Auth guard ─────────────────────────────────────────────────────────── */
  if (adminLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }
  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        Accès refusé — compte administrateur requis.
      </div>
    );
  }

  /* ══════════════════════════════════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════════════════════════════════ */
  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">

      {/* ── Page header ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <div className="p-2 rounded-xl bg-green-500/10 border border-green-200">
          <MessageSquare className="w-6 h-6 text-green-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Gestion WhatsApp</h1>
          <p className="text-muted-foreground text-sm">WAHA Gateway · Notifications · Session</p>
        </div>
      </div>

      {/* ══ SECTION A — Session Status ══════════════════════════════════════ */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Statut de la Session
            </CardTitle>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={fetchStatus} disabled={statusLoading}>
                {statusLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                <span className="ml-1">Actualiser</span>
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={handleRestart}
                disabled={restarting}
              >
                {restarting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                <span className="ml-1">Redémarrer</span>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground uppercase tracking-wide">Statut</span>
              <StatusBadge status={sessionStatus} />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground uppercase tracking-wide">Session</span>
              <span className="font-mono text-sm">{statusData?.gateway?.session ?? '—'}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground uppercase tracking-wide">Dernière mise à jour</span>
              <span className="text-sm text-muted-foreground">
                {statusData?.firestore?.updatedAt?._seconds
                  ? new Date(statusData.firestore.updatedAt._seconds * 1000).toLocaleString('fr-FR')
                  : '—'}
              </span>
            </div>
          </div>

          {/* Connectivity indicator */}
          <div className={cn(
            'mt-4 p-3 rounded-lg flex items-center gap-3 text-sm',
            sessionStatus === 'WORKING'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border border-amber-200 text-amber-800'
          )}>
            {sessionStatus === 'WORKING'
              ? <><Wifi className="w-4 h-4 shrink-0" /> WhatsApp connecté — messages opérationnels</>
              : <><WifiOff className="w-4 h-4 shrink-0" /> Session inactive — les messages WhatsApp seront ignorés</>
            }
          </div>
        </CardContent>
      </Card>

      {/* ══ SECTION B — QR Pairing ══════════════════════════════════════════ */}
      {sessionStatus === 'SCAN_QR_CODE' && (
        <Card className="border-amber-200 bg-amber-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-800">
              <QrCode className="w-5 h-5" />
              Appairage WhatsApp
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4">
            <p className="text-sm text-amber-700 text-center max-w-md">
              Ouvrez WhatsApp sur votre téléphone &rarr; Appareils connectés &rarr; Associer un appareil,
              puis scannez ce QR code. Il se rafraîchit toutes les 15 secondes.
            </p>
            {qrLoading && !qrData && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="w-5 h-5 animate-spin" /> Chargement du QR…
              </div>
            )}
            {qrData && (
              <div className="p-4 bg-white rounded-xl border shadow-sm">
                <img
                  src={`data:image/png;base64,${qrData}`}
                  alt="WhatsApp QR Code"
                  className="w-64 h-64 object-contain"
                />
              </div>
            )}
            <Button variant="outline" size="sm" onClick={fetchQr} disabled={qrLoading}>
              {qrLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span className="ml-1">Rafraîchir le QR</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {sessionStatus === 'WORKING' && (
        <Card className="border-emerald-200 bg-emerald-50/30">
          <CardContent className="pt-6 flex items-center gap-3 text-emerald-800">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span className="text-sm font-medium">
              Numéro apparié&nbsp;: <span className="font-mono">{String(statusData?.gateway?.phone ?? statusData?.gateway?.session ?? '—')}</span>
            </span>
          </CardContent>
        </Card>
      )}

      {/* ══ SECTION C — Number Checker ══════════════════════════════════════ */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Phone className="w-5 h-5 text-primary" />
            Vérificateur de Numéro
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <Label className="text-xs text-muted-foreground mb-1 block">Numéro WhatsApp (237XXXXXXXXX)</Label>
              <Input
                placeholder="237670000000"
                value={checkPhone}
                onChange={e => setCheckPhone(e.target.value)}
                className="font-mono"
              />
            </div>
            <Button onClick={handleCheck} disabled={checkLoading || !checkPhone}>
              {checkLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronRight className="w-4 h-4" />}
              Vérifier
            </Button>
          </div>

          {checkResult && (
            <div className={cn(
              'mt-4 p-4 rounded-lg flex items-center gap-3 text-sm border',
              checkResult.hasWhatsApp
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            )}>
              {checkResult.hasWhatsApp
                ? <CheckCircle2 className="w-4 h-4 shrink-0" />
                : <XCircle className="w-4 h-4 shrink-0" />
              }
              <span>
                <span className="font-mono font-bold">{checkResult.phone}</span>
                {checkResult.hasWhatsApp ? ' — a WhatsApp ✅' : ' — n\'a pas WhatsApp ❌'}
                {checkResult.cached && <span className="ml-2 text-xs opacity-70">(résultat en cache)</span>}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ══ SECTION D — Notification Logs ═══════════════════════════════════ */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              Journal des Notifications
            </CardTitle>
            <Button variant="outline" size="sm" onClick={fetchLogs} disabled={logsLoading}>
              {logsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span className="ml-1">Actualiser</span>
            </Button>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-3 mt-3">
            <Select value={filterChannel} onValueChange={v => setFilterChannel(v)}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Canal" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les canaux</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="fcm">FCM</SelectItem>
                <SelectItem value="email">Email</SelectItem>
              </SelectContent>
            </Select>

            <Select value={filterStatus} onValueChange={v => setFilterStatus(v)}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Statut" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="sent">Envoyés</SelectItem>
                <SelectItem value="failed">Échoués</SelectItem>
              </SelectContent>
            </Select>

            <Input
              placeholder="Filtrer par événement…"
              value={filterEvent}
              onChange={e => setFilterEvent(e.target.value)}
              className="w-52"
            />

            <Button size="sm" onClick={fetchLogs}>Appliquer</Button>
          </div>
        </CardHeader>

        <CardContent className="overflow-x-auto">
          {logsLoading ? (
            <div className="flex items-center justify-center h-32 gap-2 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" /> Chargement…
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center text-muted-foreground py-12 text-sm">
              Aucune entrée de log trouvée.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Utilisateur</TableHead>
                  <TableHead>Événement</TableHead>
                  <TableHead>Canal</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>ID Message</TableHead>
                  <TableHead className="w-24">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map(log => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {log.createdAt
                        ? new Date(log.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
                        : '—'}
                    </TableCell>
                    <TableCell className="font-mono text-xs max-w-24 truncate">{log.userId}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs font-mono">{log.event}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-xs">{log.channel}</Badge>
                    </TableCell>
                    <TableCell>
                      {log.status === 'sent'
                        ? <Badge className="bg-emerald-500/10 text-emerald-700 border border-emerald-300 text-xs">Envoyé</Badge>
                        : <Badge className="bg-red-500/10 text-red-700 border border-red-300 text-xs" title={log.error ?? ''}>Échoué</Badge>
                      }
                    </TableCell>
                    <TableCell className="text-xs">{log.provider}</TableCell>
                    <TableCell className="font-mono text-xs max-w-28 truncate">{log.messageId ?? '—'}</TableCell>
                    <TableCell>
                      {log.status === 'failed' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          onClick={() => handleResend(log.id)}
                          disabled={resendingId === log.id}
                        >
                          {resendingId === log.id
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : <RefreshCw className="w-3 h-3" />
                          }
                          <span className="ml-1">Renvoyer</span>
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* ══ SECTION E — Manual Send ═════════════════════════════════════════ */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Send className="w-5 h-5 text-primary" />
            Envoi Manuel
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">

          {/* Phone number */}
          <div>
            <Label className="text-sm mb-1.5 block">Numéro destinataire (237XXXXXXXXX)</Label>
            <Input
              placeholder="237670000000"
              value={sendPhone}
              onChange={e => setSendPhone(e.target.value)}
              className="font-mono max-w-xs"
            />
          </div>

          {/* Mode toggle */}
          <div className="flex gap-2">
            <Button
              variant={sendMode === 'free' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSendMode('free')}
            >
              Message libre
            </Button>
            <Button
              variant={sendMode === 'template' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSendMode('template')}
            >
              Template
            </Button>
          </div>

          {/* Free text */}
          {sendMode === 'free' && (
            <div>
              <Label className="text-sm mb-1.5 block">Message</Label>
              <Textarea
                placeholder="Entrez votre message ici…"
                value={sendMessage}
                onChange={e => setSendMessage(e.target.value)}
                rows={4}
                className="resize-none"
              />
            </div>
          )}

          {/* Template mode */}
          {sendMode === 'template' && (
            <div className="space-y-3">
              <div>
                <Label className="text-sm mb-1.5 block">Template</Label>
                <Select value={sendTemplate} onValueChange={v => { setSendTemplate(v); setTemplateParams({}); }}>
                  <SelectTrigger className="max-w-sm">
                    <SelectValue placeholder="Choisir un template…" />
                  </SelectTrigger>
                  <SelectContent>
                    {TEMPLATES.map(t => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedTemplate && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedTemplate.fields.map(field => (
                    <div key={field}>
                      <Label className="text-xs text-muted-foreground mb-1 block capitalize">{field}</Label>
                      <Input
                        placeholder={field}
                        value={templateParams[field] ?? ''}
                        onChange={e => setTemplateParams(prev => ({ ...prev, [field]: e.target.value }))}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <Button onClick={handleSend} disabled={sending} className="w-full sm:w-auto">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span className="ml-2">Envoyer le message</span>
          </Button>

          {sendResult && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Envoyé via <span className="font-mono font-bold">{sendResult.provider}</span>
              {sendResult.messageId && <> · ID: <span className="font-mono text-xs">{sendResult.messageId}</span></>}
            </div>
          )}
        </CardContent>
      </Card>

    </div>
  );
}
