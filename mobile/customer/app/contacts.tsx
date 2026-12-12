/**
 * EataLyft Customer App — Contact List Screen (Fintech UI Kit Design)
 * Based on Contact List.png from Fintech App UI Kit (Community)
 * Contacts with alphabetical sections, search, and quick actions
 */

import { useRef,  useState, useEffect, useMemo, useCallback  } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  TextInput,
  Modal,
  Alert,
  Keyboard,
  Platform,
  KeyboardAvoidingView,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { collection, query, where, orderBy, onSnapshot, addDoc, serverTimestamp, doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@shared/firebase';
import { useAuthStore } from '@shared/store';
import { EataTokens } from '@theme/tokens';
import { formatCurrency } from '@shared/utils';
import { Contact } from '@shared/types';
import { FintechInput, ErrorBanner, triggerErrorFeedback, triggerTapFeedback } from '@components/ui/FintechFeedback';
import { Skeleton } from '@shared/components/Skeleton';
import { HapticButton } from '@shared/components/HapticButton';
import { EmptyState } from '@shared/components/EmptyState';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export default function ContactListScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLetter, setSelectedLetter] = useState<string | null>(null);
  const [addModal, setAddModal] = useState(false);
  const [editContact, setEditContact] = useState<Contact | null>(null);
  const [formData, setFormData] = useState({ name: '', phone: '', email: '' });
  const [formErrors, setFormErrors] = useState<Record<string, string | undefined>>({});
  const [submitting, setSubmitting] = useState(false);
  const searchInputRef = useRef<any>(null);

  const loadContacts = useCallback(() => {
    if (!user?.uid) return;
    setLoading(true);
    const q = query(
      collection(db, 'contacts'),
      where('userId', '==', user.uid),
      orderBy('name', 'asc')
    );
    const unsub = onSnapshot(q, (snap) => {
      setContacts(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Contact)));
      setLoading(false);
    });
    return unsub;
  }, [user?.uid]);

  useEffect(() => loadContacts(), [loadContacts, user?.uid]);

  const filteredContacts = useMemo(() => {
    let result = contacts;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(c =>
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').includes(q) ||
        c.email?.toLowerCase().includes(q)
      );
    }
    if (selectedLetter) {
      result = result.filter(c => c.name[0].toUpperCase() === selectedLetter);
    }
    return result;
  }, [contacts, searchQuery, selectedLetter]);

  const groupedContacts = useMemo(() => {
    const groups: Record<string, Contact[]> = {};
    filteredContacts.forEach((c) => {
      const letter = c.name[0].toUpperCase();
      if (!groups[letter]) groups[letter] = [];
      groups[letter].push(c);
    });
    return groups;
  }, [filteredContacts]);

  const sectionTitles = useMemo(() => Object.keys(groupedContacts).sort(), [groupedContacts]);

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!formData.name.trim()) errors.name = 'Name is required';
    if (!formData.phone.trim()) errors.phone = 'Phone is required';
    else if (!/^\+?237\s?[0-9]{9}$/.test(formData.phone.replace(/\s/g, ''))) errors.phone = 'Invalid Cameroon phone format';
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) errors.email = 'Invalid email format';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) { triggerErrorFeedback(); return; }
    triggerTapFeedback();
    setSubmitting(true);
    try {
      const data = {
        userId: user!.uid,
        name: formData.name.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim() || null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (editContact) {
        await updateDoc(doc(db, 'contacts', editContact.id), { ...data, updatedAt: serverTimestamp() });
        Alert.alert('Updated', 'Contact has been updated');
      } else {
        await addDoc(collection(db, 'contacts'), data);
        Alert.alert('Added', 'Contact has been added');
      }
      setAddModal(false);
      setEditContact(null);
      setFormData({ name: '', phone: '', email: '' });
      setFormErrors({});
    } catch (e: any) {
      triggerErrorFeedback();
      Alert.alert('Error', e.message || 'Failed to save contact');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (contact: Contact) => {
    Alert.alert(
      'Delete Contact',
      `Are you sure you want to delete ${contact.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            await deleteDoc(doc(db, 'contacts', contact.id));
            Alert.alert('Deleted', 'Contact has been removed');
          } catch (e: any) {
            Alert.alert('Error', e.message || 'Failed to delete contact');
          }
        }},
      ]
    );
  };

  const openAddModal = () => {
    triggerTapFeedback();
    setEditContact(null);
    setFormData({ name: '', phone: '', email: '' });
    setFormErrors({});
    setAddModal(true);
  };

  const openEditModal = (contact: Contact) => {
    triggerTapFeedback();
    setEditContact(contact);
    setFormData({ name: contact.name, phone: contact.phone || '', email: contact.email || '' });
    setFormErrors({});
    setAddModal(true);
  };

  const renderContact = ({ item: contact }: { item: Contact }) => (
    <TouchableOpacity
      style={styles.contactRow}
      onPress={() => router.push(`/wallet/send?contact=${contact.id}` as never)}
      activeOpacity={0.85}
      onLongPress={() => {
        Haptics.selectionAsync();
        Alert.alert(
          contact.name,
          contact.phone,
          [
            { text: 'Send Money', onPress: () => router.push(`/wallet/send?contact=${contact.id}` as never) },
            { text: 'Edit', onPress: () => openEditModal(contact) },
            { text: 'Delete', style: 'destructive', onPress: () => handleDelete(contact) },
            { text: 'Cancel', style: 'cancel' },
          ]
        );
      }}
    >
      <View style={[
        styles.avatar,
        { backgroundColor: contact.color || EataTokens.colors.primarySoft },
      ]}>
        <Text style={styles.avatarText}>{contact.name[0].toUpperCase()}</Text>
      </View>
      <View style={styles.contactInfo}>
        <Text style={styles.contactName}>{contact.name}</Text>
        <Text style={styles.contactPhone}>{contact.phone}</Text>
      </View>
      <TouchableOpacity
        style={styles.sendBtn}
        onPress={(e) => { e.stopPropagation(); router.push(`/wallet/send?contact=${contact.id}` as never); }}
      >
        <Text style={styles.sendBtnText}>Send</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );

  const renderSectionHeader = ({ section: { title } }: { section: { title: string } }) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <LinearGradient
          colors={[EataTokens.colors.primary, EataTokens.colors.primaryDark]}
          style={styles.headerGradient}
        >
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle}>Contacts</Text>
            <Text style={styles.headerSubtitle}>{contacts.length} saved contacts</Text>
          </View>
          <HapticButton
            haptic="heavy"
            style={styles.addBtn}
            onPress={openAddModal}
          >
            <View style={styles.addBtnIcon}>
              <Text style={{ fontSize: 20 }}>+</Text>
            </View>
          </HapticButton>
        </LinearGradient>
      </View>

      {/* ── Search Bar ── */}
      <View style={styles.searchWrap}>
        <TouchableOpacity
          style={styles.searchBar}
          onPress={() => searchInputRef.current?.focus()}
        >
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            ref={searchInputRef}
            style={styles.searchInput}
            placeholder="Search contacts..."
            placeholderTextColor={EataTokens.colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={Keyboard.dismiss}
          />
          {searchQuery && (
            <TouchableOpacity onPress={() => { setSearchQuery(''); Keyboard.dismiss(); }} style={styles.clearBtn}>
              <Text style={{ fontSize: 16 }}>✕</Text>
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      </View>

      {/* ── Alphabet Sidebar ── */}
      <View style={styles.sidebar}>
        <ScrollView
          style={styles.sidebarScroll} contentContainerStyle={styles.sidebarScrollContent}
          showsVerticalScrollIndicator={false}
        >
          {ALPHABET.map((letter) => (
            <TouchableOpacity
              key={letter}
              style={[
                styles.sidebarLetter,
                selectedLetter === letter && styles.sidebarLetterActive,
              ]}
              onPress={() => {
                Haptics.selectionAsync();
                setSelectedLetter(letter === selectedLetter ? null : letter);
              }}
            >
              <Text style={[
                styles.sidebarLetterText,
                selectedLetter === letter && styles.sidebarLetterTextActive,
              ]}>
                {letter}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* ── Contact List ── */}
      <FlatList
        data={sectionTitles}
        keyExtractor={(item) => item}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item: letter }) => (
          <FlatList
            data={groupedContacts[letter]}
            keyExtractor={(item) => item.id}
            renderItem={renderContact}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
          />
        )}
        ListEmptyComponent={
          filteredContacts.length === 0 ? (
            loading ? (
              <View style={styles.loadingPlaceholder}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} width="100%" height={68} radius={EataTokens.radius.md} style={styles.skeletonRow} />
                ))}
              </View>
            ) : (
              <EmptyState
                icon="👥"
                title={searchQuery || selectedLetter ? 'No contacts found' : 'No contacts yet'}
                subtitle={searchQuery || selectedLetter
                  ? 'Try adjusting your search or filter'
                  : 'Add your first contact to send money easily'}
              />
            )
          ) : undefined}
      />

      {/* ── Add/Edit Modal ── */}
      <Modal
        visible={addModal}
        animationType="slide"
        transparent
        onRequestClose={() => { setAddModal(false); setEditContact(null); setFormData({ name: '', phone: '', email: '' }); setFormErrors({}); }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity onPress={() => { setAddModal(false); setEditContact(null); setFormData({ name: '', phone: '', email: '' }); setFormErrors({}); }} style={{ flex: 1 }} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>{editContact ? 'Edit Contact' : 'Add Contact'}</Text>
            <Text style={styles.modalSubtitle}>{editContact ? 'Update contact details' : 'Add a new contact for quick transfers'}</Text>

            <FintechInput
              label="Full Name"
              value={formData.name}
              onChangeText={(val: string) => { setFormData(prev => ({ ...prev, name: val })); if (formErrors.name) setFormErrors(prev => ({ ...prev, name: undefined })); }}
              hasError={!!formErrors.name}
              errorMessage={formErrors.name}
              placeholder="John Doe"
              autoCapitalize="words"
            />

            <FintechInput
              label="Phone Number"
              value={formData.phone}
              onChangeText={(val: string) => { setFormData(prev => ({ ...prev, phone: val })); if (formErrors.phone) setFormErrors(prev => ({ ...prev, phone: undefined })); }}
              hasError={!!formErrors.phone}
              errorMessage={formErrors.phone}
              placeholder="+237 6XX XXX XXX"
              keyboardType="phone-pad"
              autoComplete="tel"
            />

            <FintechInput
              label="Email (Optional)"
              value={formData.email}
              onChangeText={(val: string) => { setFormData(prev => ({ ...prev, email: val })); if (formErrors.email) setFormErrors(prev => ({ ...prev, email: undefined })); }}
              hasError={!!formErrors.email}
              errorMessage={formErrors.email}
              placeholder="john@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <HapticButton
              haptic="heavy"
              style={[styles.saveBtn, submitting && styles.saveBtnDisabled]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              {submitting ? <ActivityIndicator color={EataTokens.colors.white} size="small" /> : <Text style={styles.saveBtnText}>{editContact ? 'Save Changes' : 'Add Contact'}</Text>}
            </HapticButton>

            <HapticButton
              haptic="light"
              style={styles.cancelBtn}
              onPress={() => { triggerTapFeedback(); setAddModal(false); setEditContact(null); setFormData({ name: '', phone: '', email: '' }); setFormErrors({}); }}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </HapticButton>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EataTokens.colors.bg },
  header: { marginBottom: EataTokens.spacing.md },
  headerGradient: { paddingBottom: EataTokens.spacing.lg, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  headerContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: EataTokens.spacing.lg, paddingTop: EataTokens.spacing.lg, paddingBottom: EataTokens.spacing.md },
  headerTitle: { color: EataTokens.colors.white, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  headerSubtitle: { color: 'rgba(255,255,255,0.6)', fontSize: 13, fontWeight: '500', marginTop: 2 },
  addBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  addBtnIcon: {},
  searchWrap: { paddingHorizontal: EataTokens.spacing.lg, marginTop: -EataTokens.spacing.md, marginBottom: EataTokens.spacing.sm },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EataTokens.colors.surfaceElevated,
    borderRadius: EataTokens.radius.md,
    paddingHorizontal: EataTokens.spacing.md,
    paddingVertical: EataTokens.spacing.sm,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
    gap: EataTokens.spacing.sm,
  },
  searchIcon: { fontSize: 18, opacity: 0.5 },
  searchInput: { flex: 1, color: EataTokens.colors.white, fontSize: 15, paddingVertical: 0 },
  clearBtn: { padding: 4 },
  sidebar: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 30, zIndex: 10 },
  sidebarScroll: { flex: 1 },
  sidebarScrollContent: { alignItems: 'center', paddingVertical: EataTokens.spacing.lg, gap: 2 },
  sidebarLetter: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  sidebarLetterActive: { backgroundColor: EataTokens.colors.primary, borderRadius: 12 },
  sidebarLetterText: { color: EataTokens.colors.textMuted, fontSize: 9, fontWeight: '700' },
  sidebarLetterTextActive: { color: EataTokens.colors.white },
  list: { flex: 1 },
  listContent: { paddingHorizontal: EataTokens.spacing.lg, paddingBottom: EataTokens.spacing.xl, gap: EataTokens.spacing.md },
  sectionHeader: { paddingVertical: EataTokens.spacing.xs },
  sectionTitle: { color: EataTokens.colors.textSecondary, fontSize: 12, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase' },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: EataTokens.spacing.md,
    backgroundColor: EataTokens.colors.surface,
    borderRadius: EataTokens.radius.lg,
    padding: EataTokens.spacing.md,
    borderWidth: 1,
    borderColor: EataTokens.colors.border,
  },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: EataTokens.colors.primary, fontSize: 18, fontWeight: '800' },
  contactInfo: { flex: 1, gap: 2 },
  contactName: { color: EataTokens.colors.white, fontSize: 15, fontWeight: '600' },
  contactPhone: { color: EataTokens.colors.textMuted, fontSize: 12, fontWeight: '500' },
  sendBtn: { paddingHorizontal: 12, paddingVertical: 6, backgroundColor: EataTokens.colors.primarySoft, borderRadius: EataTokens.radius.pill },
  sendBtnText: { color: EataTokens.colors.primary, fontSize: 11, fontWeight: '800', letterSpacing: 0.3, textTransform: 'uppercase' },
  separator: { height: EataTokens.spacing.xs },
  loadingPlaceholder: { paddingHorizontal: EataTokens.spacing.lg, gap: EataTokens.spacing.sm },
  skeletonRow: { marginBottom: EataTokens.spacing.sm },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: EataTokens.colors.surface,
    borderTopLeftRadius: EataTokens.radius.xl,
    borderTopRightRadius: EataTokens.radius.xl,
    padding: EataTokens.spacing.lg,
    gap: EataTokens.spacing.md,
    paddingBottom: 40,
    maxHeight: '85%',
  },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: EataTokens.colors.border, alignSelf: 'center', marginBottom: EataTokens.spacing.sm },
  modalTitle: { color: EataTokens.colors.white, fontSize: 22, fontWeight: '800', textAlign: 'center' },
  modalSubtitle: { color: EataTokens.colors.textSecondary, fontSize: 14, textAlign: 'center', marginTop: -6 },
  saveBtn: { backgroundColor: EataTokens.colors.primary, borderRadius: EataTokens.radius.xl, paddingVertical: 16, alignItems: 'center', marginTop: EataTokens.spacing.sm },
  saveBtnDisabled: { opacity: 0.7 },
  saveBtnText: { color: EataTokens.colors.white, fontSize: 15, fontWeight: '800' },
  cancelBtn: { alignItems: 'center', paddingVertical: EataTokens.spacing.sm },
  cancelText: { color: EataTokens.colors.textSecondary, fontSize: 15, fontWeight: '700' },
});