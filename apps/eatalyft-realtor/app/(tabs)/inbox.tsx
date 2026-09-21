import React, { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList, Clipboard } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { S } from '../../lib/ui';
import { api } from '../../lib/api';

interface Thread {
  listingId: string;
  listingTitle: string;
  count: number;
  lastMessage: string;
  lastAt: string;
}

interface MineItem {
  id: string;
  title: string;
}

export default function InboxScreen() {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, Array<{ id: string; user_uid: string; message: string; created_at: string }>>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const mine = await api.get<{ items: MineItem[] }>('/api/listings?mine=1&limit=50');
      const out: Thread[] = [];
      for (const l of mine.items) {
        try {
          const t = await api.get<{ items: Array<{ id: string; user_uid: string; message: string; created_at: string }> }>(`/api/listings/${l.id}/inquiries`);
          if (t.items.length > 0) {
            const last = t.items[t.items.length - 1];
            out.push({ listingId: l.id, listingTitle: l.title, count: t.items.length, lastMessage: last.message, lastAt: last.created_at });
            setMessages((m) => ({ ...m, [l.id]: t.items }));
          }
        } catch {
          // per-listing failure tolerated
        }
      }
      out.sort((a, b) => new Date(b.lastAt).getTime() - new Date(a.lastAt).getTime());
      setThreads(out);
    } catch {
      // offline
    } finally {
      setLoading(false);
    }
  }, []);

  const sendReply = useCallback(async (listingId: string) => {
    const thread = (messages[listingId] ?? [])[0];
    if (!thread || !reply.trim() || sending) return;
    setSending(true);
    try {
      await api.post(`/api/listings/${listingId}/inquiries/${thread.id}/reply`, { message: reply.trim() });
      setReply('');
      await load();
    } catch {
      // offline — stays in the box
    } finally {
      setSending(false);
    }
  }, [messages, reply, sending, load]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

  const QUICK = ['Available for a visit this weekend?', 'Price is slightly negotiable.', 'Documents available on request.'];

  return (
    <View style={[S.container, { justifyContent: 'flex-start', paddingTop: 64 }]}>
      <Text style={S.title}>Inquiries</Text>
      {loading ? (
        <Text style={[S.sub, { marginTop: 16 }]}>Loading…</Text>
      ) : (
        <FlatList
          style={{ marginTop: 12 }}
          data={threads}
          keyExtractor={(t) => t.listingId}
          ListEmptyComponent={<Text style={S.sub}>No inquiries yet. Publish listings to get leads.</Text>}
          renderItem={({ item }) => {
            const open = openId === item.listingId;
            return (
              <View style={{ backgroundColor: '#1A1A1A', borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#27272A' }}>
                <TouchableOpacity
                  onPress={() => setOpenId(open ? null : item.listingId)}
                  accessibilityRole="button"
                  accessibilityLabel={item.listingTitle}
                >
                  <Text style={{ color: '#FFF', fontWeight: '800' }}>{item.listingTitle}</Text>
                  <Text style={{ color: '#A1A1AA', marginTop: 2 }} numberOfLines={1}>
                    {item.count} message{item.count > 1 ? 's' : ''} · {item.lastMessage}
                  </Text>
                </TouchableOpacity>
                {open && (
                  <View style={{ marginTop: 8 }}>
                    {(messages[item.listingId] ?? []).map((m) => (
                      <View key={m.id} style={{ backgroundColor: '#0F0F0F', borderRadius: 8, padding: 10, marginBottom: 6 }}>
                        <Text style={{ color: '#A1A1AA', fontSize: 11 }}>{m.user_uid.slice(0, 8)}… · {m.created_at.slice(0, 16).replace('T', ' ')}</Text>
                        <Text style={{ color: '#FFF', marginTop: 2 }}>{m.message}</Text>
                      </View>
                    ))}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                      {QUICK.map((q) => (
                        <TouchableOpacity
                          key={q}
                          onPress={() => {
                            Clipboard.setString(q);
                            setCopied(q);
                            setTimeout(() => setCopied(null), 1500);
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Copy quick reply ${q}`}
                          style={{ borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: copied === q ? '#15803D' : '#DC2626' }}
                        >
                          <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>{copied === q ? 'Copied ✓' : q}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                      <TextInput value={reply} onChangeText={setReply} placeholder="Reply to inquirer…" placeholderTextColor="#71717A" maxLength={2000} multiline
                        accessibilityLabel="Reply message"
                        style={{ flex: 1, backgroundColor: '#0F0F0F', color: '#FFF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 }} />
                      <TouchableOpacity onPress={() => sendReply(item.listingId)} disabled={sending || !reply.trim()}
                        accessibilityRole="button" accessibilityLabel="Send reply"
                        style={{ borderRadius: 8, backgroundColor: '#DC2626', paddingHorizontal: 14, justifyContent: 'center', opacity: sending || !reply.trim() ? 0.5 : 1 }}>
                        <Text style={{ color: '#FFF', fontWeight: '800' }}>Send</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={{ color: '#71717A', fontSize: 11, marginTop: 6 }}>Replies notify the inquirer instantly. Call/WhatsApp details are in the thread above.</Text>
                  </View>
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}
