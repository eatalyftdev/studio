import { useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { collection, query, where, getDocs, orderBy, doc, updateDoc, limit } from 'firebase/firestore';
import { db } from '../../shared/firebase';
import { useAuthStore, useNotificationStore } from '../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../shared/theme';
import { timeAgo } from '../../shared/utils';
import { Notification } from '../../shared/types';

const TYPE_META: Record<string, { icon: string; color: string }> = {
  delivery_assigned: { icon: '📦', color: Colors.info },
  parcel_assigned:   { icon: '📦', color: Colors.info },
  order_assigned:    { icon: '🍔', color: Colors.warning },
  delivery_complete: { icon: '✅', color: Colors.success },
  parcel:            { icon: '📦', color: Colors.info },
  order:             { icon: '🍔', color: Colors.warning },
  payment:           { icon: '💰', color: Colors.success },
  system:            { icon: '📢', color: Colors.textMuted },
};

function getMeta(type: string) {
  return TYPE_META[type] || { icon: '🔔', color: Colors.textMuted };
}

export default function NotificationsScreen() {
  const { user } = useAuthStore();
  const { notifications, unreadCount, setNotifications, markRead, markAllRead } = useNotificationStore();
  const router = useRouter();

  const loadNotifications = useCallback(async () => {
    if (!user?.uid) return;
    try {
      const snap = await getDocs(query(
        collection(db, 'notifications'),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(60)
      ));
      const items: Notification[] = snap.docs.map(d => ({ id: d.id, ...d.data() } as Notification));
      setNotifications(items);
    } catch (e) {
      console.warn('[Notifications] load error:', e);
    }
  }, [user?.uid]);

  useEffect(() => { loadNotifications(); }, []);

  const handleMarkRead = async (n: Notification) => {
    if (n.read) return;
    markRead(n.id);
    try {
      await updateDoc(doc(db, 'notifications', n.id), { read: true });
    } catch {}
  };

  const handleMarkAllRead = async () => {
    markAllRead();
    if (!user?.uid) return;
    try {
      const snap = await getDocs(query(
        collection(db, 'notifications'),
        where('userId', '==', user.uid),
        where('read', '==', false)
      ));
      await Promise.all(snap.docs.map(d => updateDoc(d.ref, { read: true })));
    } catch {}
  };

  const renderItem = ({ item }: { item: Notification }) => {
    const meta = getMeta(item.type);
    return (
      <TouchableOpacity
        style={[styles.notifCard, !item.read && styles.notifCardUnread]}
        onPress={() => handleMarkRead(item)}
        activeOpacity={0.85}
      >
        <View style={[styles.iconWrap, { backgroundColor: meta.color + '22' }]}>
          <Text style={styles.notifIcon}>{meta.icon}</Text>
        </View>
        <View style={styles.notifContent}>
          <View style={styles.notifTop}>
            <Text style={[styles.notifTitle, !item.read && styles.notifTitleUnread]} numberOfLines={1}>
              {item.title}
            </Text>
            {!item.read && <View style={styles.unreadDot} />}
          </View>
          <Text style={styles.notifBody} numberOfLines={2}>{item.body}</Text>
          <Text style={styles.notifTime}>{timeAgo(item.createdAt)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Notifications</Text>
          {unreadCount > 0 && (
            <TouchableOpacity onPress={handleMarkAllRead} style={styles.markAllBtn}>
              <Text style={styles.markAllText}>Mark all read</Text>
            </TouchableOpacity>
          )}
        </View>
        {unreadCount > 0 && (
          <View style={styles.unreadBanner}>
            <Text style={styles.unreadBannerText}>🔔 {unreadCount} unread notification{unreadCount > 1 ? 's' : ''}</Text>
          </View>
        )}
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(n) => n.id}
        renderItem={renderItem}
        contentContainerStyle={
          notifications.length === 0
            ? styles.centered
            : { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, paddingBottom: 60, gap: 8 }
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🔔</Text>
            <Text style={styles.emptyTitle}>All quiet</Text>
            <Text style={styles.emptyText}>No notifications yet. Delivery assignments and status updates will appear here.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    paddingTop: 60, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 6,
  },
  backBtn: { marginBottom: 2 },
  backText: { ...Fonts.medium, color: Colors.primary, fontSize: 15 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Fonts.extrabold, fontSize: 26, color: Colors.white },
  markAllBtn: {
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1, borderColor: Colors.border,
  },
  markAllText: { ...Fonts.semibold, color: Colors.primary, fontSize: 12 },
  unreadBanner: {
    backgroundColor: Colors.info + '18', borderRadius: BorderRadius.md,
    paddingHorizontal: 12, paddingVertical: 6, alignSelf: 'flex-start',
    borderWidth: 1, borderColor: Colors.info + '33',
  },
  unreadBannerText: { ...Fonts.semibold, fontSize: 12, color: Colors.info },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notifCard: {
    flexDirection: 'row', gap: 12, alignItems: 'flex-start',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1, borderColor: Colors.border,
  },
  notifCardUnread: { borderColor: Colors.primary + '44', backgroundColor: Colors.primary + '08' },
  iconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  notifIcon: { fontSize: 22 },
  notifContent: { flex: 1, gap: 3 },
  notifTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notifTitle: { ...Fonts.semibold, fontSize: 14, color: Colors.textSecondary, flex: 1 },
  notifTitleUnread: { color: Colors.white },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  notifBody: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted, lineHeight: 18 },
  notifTime: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  emptyState: { alignItems: 'center', marginTop: 80, gap: 10, paddingHorizontal: 32 },
  emptyIcon: { fontSize: 48 },
  emptyTitle: { ...Fonts.bold, fontSize: 20, color: Colors.white },
  emptyText: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22 },
});
