import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { useNotificationStore } from '../../shared/store';
import { Colors, Fonts, Spacing, BorderRadius } from '../../shared/theme';
import { formatDate } from '../../shared/utils';
import { Notification } from '../../shared/types';

export default function NotificationsScreen() {
  const router = useRouter();
  const { notifications, markRead, markAllRead, unreadCount } = useNotificationStore();

  const getTypeIcon = (type: string) => {
    const map: Record<string, string> = {
      ride: '🚗', order: '🍔', parcel: '📦', payment: '💰',
      approval: '✅', dispute: '⚖️', system: '📢',
    };
    return map[type] || '🔔';
  };

  const renderItem = ({ item }: { item: Notification }) => (
    <TouchableOpacity
      style={[styles.notifCard, !item.read && styles.notifCardUnread]}
      onPress={() => markRead(item.id)}
      activeOpacity={0.85}
    >
      <Text style={styles.notifIcon}>{getTypeIcon(item.type)}</Text>
      <View style={styles.notifContent}>
        <View style={styles.notifTop}>
          <Text style={[styles.notifTitle, !item.read && styles.notifTitleUnread]} numberOfLines={1}>
            {item.title}
          </Text>
          {!item.read && <View style={styles.unreadDot} />}
        </View>
        <Text style={styles.notifBody} numberOfLines={2}>{item.body}</Text>
        <Text style={styles.notifTime}>{formatDate(item.createdAt)}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerRow}>
          <Text style={styles.title}>Notifications</Text>
          {unreadCount > 0 && (
            <TouchableOpacity onPress={markAllRead} style={styles.markAllBtn}>
              <Text style={styles.markAllText}>Mark all read</Text>
            </TouchableOpacity>
          )}
        </View>
        {unreadCount > 0 && (
          <Text style={styles.unreadCount}>{unreadCount} unread</Text>
        )}
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(n) => n.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🔔</Text>
            <Text style={styles.emptyTitle}>All quiet</Text>
            <Text style={styles.emptyText}>No notifications yet.</Text>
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
    borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 4,
  },
  backBtn: { marginBottom: 4 },
  backText: { ...Fonts.medium, color: Colors.primary, fontSize: 15 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Fonts.extrabold, fontSize: 26, color: Colors.white },
  markAllBtn: { padding: 6 },
  markAllText: { ...Fonts.semibold, color: Colors.primary, fontSize: 13 },
  unreadCount: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted },
  list: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, paddingBottom: 60 },
  notifCard: {
    flexDirection: 'row', gap: 12, alignItems: 'flex-start',
    backgroundColor: Colors.surface, borderRadius: BorderRadius.lg,
    padding: Spacing.md, marginBottom: 8,
    borderWidth: 1, borderColor: Colors.border,
  },
  notifCardUnread: { borderColor: Colors.primary + '44', backgroundColor: Colors.primary + '08' },
  notifIcon: { fontSize: 24, marginTop: 2 },
  notifContent: { flex: 1, gap: 3 },
  notifTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notifTitle: { ...Fonts.semibold, fontSize: 14, color: Colors.textSecondary, flex: 1 },
  notifTitleUnread: { color: Colors.white },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary },
  notifBody: { ...Fonts.regular, fontSize: 13, color: Colors.textMuted, lineHeight: 18 },
  notifTime: { ...Fonts.regular, fontSize: 11, color: Colors.textMuted },
  emptyState: { alignItems: 'center', marginTop: 80, gap: 10 },
  emptyIcon: { fontSize: 48 },
  emptyTitle: { ...Fonts.bold, fontSize: 20, color: Colors.white },
  emptyText: { ...Fonts.regular, fontSize: 14, color: Colors.textSecondary },
});
