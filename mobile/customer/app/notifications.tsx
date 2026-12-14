import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useNotificationStore } from '@shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '@shared/theme';
import { timeAgo } from '@shared/utils';
import { Notification } from '@shared/types';

const TYPE_ICONS: Record<string, string> = {
  ride: '🚗',
  order: '🍔',
  payment: '💳',
  promo: '🎁',
  system: '🔔',
};

const AnyFlatList = FlatList as any;

export default function NotificationsScreen() {
  const router = useRouter();
  const { notifications, markRead, markAllRead } = useNotificationStore();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Notifications</Text>
          {notifications.some((n) => !n.read) && (
            <TouchableOpacity onPress={markAllRead}>
              <Text style={styles.markAllText}>Mark all read</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <AnyFlatList
        data={notifications}
        keyExtractor={(item: any) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🔔</Text>
            <Text style={styles.emptyText}>No notifications yet</Text>
            <Text style={styles.emptySubtext}>You'll be notified about rides, orders and offers</Text>
          </View>
        }
        renderItem={({ item: n }: { item: Notification }) => (
          <TouchableOpacity
            style={[styles.notifCard, !n.read && styles.notifCardUnread]}
            onPress={() => markRead(n.id)}
            activeOpacity={0.8}
          >
            <View style={styles.notifIcon}>
              <Text style={styles.notifIconText}>{TYPE_ICONS[n.type] || '🔔'}</Text>
              {!n.read && <View style={styles.unreadDot} />}
            </View>
            <View style={styles.notifContent}>
              <Text style={styles.notifTitle}>{n.title}</Text>
              <Text style={styles.notifBody} numberOfLines={2}>{n.body}</Text>
              <Text style={styles.notifTime}>{timeAgo(n.createdAt)}</Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: 56, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md, gap: 8 },
  backBtn: { marginBottom: 4 },
  backText: { ...Fonts.medium, fontSize: 15, color: Colors.textSecondary },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Fonts.extrabold, fontSize: 26, color: Colors.white },
  markAllText: { ...Fonts.medium, fontSize: 13, color: Colors.primary },
  list: { paddingHorizontal: Spacing.lg, gap: 8, paddingBottom: 60 },
  notifCard: {
    flexDirection: 'row', gap: 12, alignItems: 'flex-start',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.md,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
  },
  notifCardUnread: { borderColor: Colors.primary + '44', backgroundColor: Colors.primary + '08' },
  notifIcon: { position: 'relative' },
  notifIconText: { fontSize: 28 },
  unreadDot: {
    position: 'absolute', top: 0, right: -2,
    width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary,
  },
  notifContent: { flex: 1, gap: 4 },
  notifTitle: { ...Fonts.bold, fontSize: 14, color: Colors.white },
  notifBody: { ...Fonts.regular, fontSize: 13, color: Colors.textSecondary, lineHeight: 18 },
  notifTime: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  empty: { alignItems: 'center', paddingTop: 80, gap: 10 },
  emptyIcon: { fontSize: 56 },
  emptyText: { ...Fonts.semibold, fontSize: 16, color: Colors.textSecondary },
  emptySubtext: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted, textAlign: 'center', lineHeight: 18 },
});
