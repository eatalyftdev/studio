import React, { ReactNode, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { EataTokens } from '../../theme/tokens';
import { useEataTheme } from '../../theme/provider';

type ThemeColors = typeof EataTokens.colors.light;
type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

function usePalette() {
  const { mode, colors } = useEataTheme();
  return { mode, c: colors as ThemeColors };
}

function AppText({
  children,
  color,
  size = 'bodyMd',
  weight = '400',
  family = 'body',
  style,
  numberOfLines,
}: {
  children: ReactNode;
  color: string;
  size?: keyof typeof EataTokens.typography.fontSize;
  weight?: string;
  family?: 'body' | 'display' | 'mono';
  style?: any;
  numberOfLines?: number;
}) {
  const token = EataTokens.typography.fontSize[size];
  const fontFamily = family === 'display' ? 'Red Hat Display' : family === 'mono' ? 'Red Hat Mono' : 'Radio Canada Big';
  return (
    <Text numberOfLines={numberOfLines} style={[{
      color,
      fontFamily,
      fontSize: token.size,
      lineHeight: token.lineHeight,
      letterSpacing: token.letterSpacing,
      fontWeight: weight as any,
    }, style]}>
      {children}
    </Text>
  );
}

export type ScreenProps = {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  edges?: ('top' | 'right' | 'bottom' | 'left')[];
  testID?: string;
};

export function Screen({
  children,
  scroll = false,
  padded = true,
  style,
  contentStyle,
  edges = ['top', 'right', 'bottom'],
  testID,
}: ScreenProps) {
  const { c } = usePalette();
  return (
    <SafeAreaView testID={testID} edges={edges} style={[styles.screen, { backgroundColor: c.background }, style]}>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[{ flexGrow: 1, padding: padded ? EataTokens.spacing.pageMargin : 0 }, contentStyle]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1, padding: padded ? EataTokens.spacing.pageMargin : 0 }, contentStyle]}>
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

export type BackButtonProps = {
  onPress: () => void;
  label?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
};

export function BackButton({ onPress, label, accessibilityLabel = 'Go back', disabled = false }: BackButtonProps) {
  const { c } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.backButton, {
        backgroundColor: c.surfaceContainerLowest,
        borderColor: c.outlineVariant,
        opacity: disabled ? 0.45 : pressed ? 0.72 : 1,
      }]}
    >
      <MaterialCommunityIcons name="arrow-left" size={20} color={c.onSurface} />
      {label ? <AppText color={c.onSurface} size="labelLg">{label}</AppText> : null}
    </Pressable>
  );
}

export type HeaderProps = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  centered?: boolean;
};

export function Header({ title, subtitle, onBack, right, centered = false }: HeaderProps) {
  const { c } = usePalette();
  return (
    <View style={styles.header}>
      {onBack ? <BackButton onPress={onBack} /> : <View style={styles.headerSide} />}
      <View style={[styles.headerTitle, centered && styles.headerTitleCentered]}>
        <AppText color={c.onSurface} size="headlineMd" family="display" weight="700" numberOfLines={1}>{title}</AppText>
        {subtitle ? <AppText color={c.onSurfaceVariant} size="bodySm" numberOfLines={2}>{subtitle}</AppText> : null}
      </View>
      <View style={styles.headerSide}>{right}</View>
    </View>
  );
}

export type ButtonProps = {
  children: ReactNode;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'outlined' | 'text' | 'tonal';
  size?: 'small' | 'medium' | 'large';
  disabled?: boolean;
  loading?: boolean;
  leadingIcon?: IconName;
  trailingIcon?: IconName;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

export function Button({
  children,
  onPress,
  variant = 'primary',
  size = 'large',
  disabled = false,
  loading = false,
  leadingIcon,
  trailingIcon,
  fullWidth = true,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const { c } = usePalette();
  const appearance = {
    primary: { bg: c.primary, fg: c.onPrimary, border: c.primary },
    secondary: { bg: c.secondary, fg: c.onSecondary, border: c.secondary },
    outlined: { bg: 'transparent', fg: c.primary, border: c.outline },
    text: { bg: 'transparent', fg: c.primary, border: 'transparent' },
    tonal: { bg: c.secondaryContainer, fg: c.onSecondaryContainer, border: c.secondaryContainer },
  }[variant];
  const height = size === 'small' ? 40 : size === 'medium' ? 44 : EataTokens.components.button.height;
  const iconSize = size === 'small' ? 16 : 18;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading || !onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: height,
          paddingHorizontal: size === 'small' ? EataTokens.spacing.md : EataTokens.components.button.paddingHorizontal,
          backgroundColor: appearance.bg,
          borderColor: appearance.border,
          opacity: disabled ? 0.48 : pressed ? 0.82 : 1,
          alignSelf: fullWidth ? 'stretch' : 'auto',
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={appearance.fg} /> : leadingIcon ? <MaterialCommunityIcons name={leadingIcon} size={iconSize} color={appearance.fg} /> : null}
      <AppText color={appearance.fg} size={size === 'small' ? 'bodySm' : 'labelLg'} weight="600">{children}</AppText>
      {!loading && trailingIcon ? <MaterialCommunityIcons name={trailingIcon} size={iconSize} color={appearance.fg} /> : null}
    </Pressable>
  );
}

export type InputProps = Omit<TextInputProps, 'style'> & {
  label?: string;
  helperText?: string;
  errorText?: string;
  leadingIcon?: IconName;
  trailing?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: TextInputProps['style'];
};

export function Input({
  label,
  helperText,
  errorText,
  leadingIcon,
  trailing,
  containerStyle,
  inputStyle,
  ...props
}: InputProps) {
  const { c } = usePalette();
  const hasError = Boolean(errorText);
  return (
    <View style={[styles.inputWrap, containerStyle]}>
      {label ? <AppText color={c.onSurface} size="labelLg">{label}</AppText> : null}
      <View style={[styles.inputShell, {
        backgroundColor: c.surfaceContainerLowest,
        borderColor: hasError ? c.error : c.outlineVariant,
      }]}>
        {leadingIcon ? <MaterialCommunityIcons name={leadingIcon} size={19} color={c.onSurfaceVariant} /> : null}
        <TextInput
          placeholderTextColor={c.outline}
          selectionColor={c.primary}
          {...props}
          style={[styles.input, { color: c.onSurface }, inputStyle]}
        />
        {trailing}
      </View>
      {hasError ? <AppText color={c.error} size="bodySm">{errorText}</AppText> : helperText ? <AppText color={c.onSurfaceVariant} size="bodySm">{helperText}</AppText> : null}
    </View>
  );
}

export type OtpBoxesProps = {
  value: string;
  onChangeText: (value: string) => void;
  length?: number;
  error?: boolean;
  disabled?: boolean;
};

export function OtpBoxes({ value, onChangeText, length = 6, error = false, disabled = false }: OtpBoxesProps) {
  const { c } = usePalette();
  const inputRef = useRef<TextInput>(null);
  const digits = useMemo(() => Array.from({ length }, (_, index) => value[index] ?? ''), [length, value]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Verification code, ${value.length} of ${length} digits entered`}
      disabled={disabled}
      onPress={() => inputRef.current?.focus()}
      style={styles.otpWrap}
    >
      <View style={styles.otpRow}>
        {digits.map((digit, index) => (
          <View key={index} style={[styles.otpCell, {
            backgroundColor: c.surfaceContainerLowest,
            borderColor: error ? c.error : index === value.length ? c.primary : c.outlineVariant,
          }]}>
            <AppText color={c.onSurface} size="headlineMd" family="mono" weight="600">{digit || ' '}</AppText>
          </View>
        ))}
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(text) => onChangeText(text.replace(/[^0-9]/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        maxLength={length}
        editable={!disabled}
        caretHidden
        style={styles.otpHiddenInput}
        accessibilityLabel="Enter verification code"
      />
    </Pressable>
  );
}

export type ChipProps = {
  children: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  leadingIcon?: IconName;
};

export function Chip({ children, selected = false, disabled = false, onPress, leadingIcon }: ChipProps) {
  const { c } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, {
        backgroundColor: selected ? c.secondaryContainer : c.surfaceContainerLowest,
        borderColor: selected ? c.secondaryContainer : c.outlineVariant,
        opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
      }]}
    >
      {leadingIcon ? <MaterialCommunityIcons name={leadingIcon} size={15} color={selected ? c.onSecondaryContainer : c.onSurfaceVariant} /> : null}
      <AppText color={selected ? c.onSecondaryContainer : c.onSurfaceVariant} size="bodySm" weight="600">{children}</AppText>
    </Pressable>
  );
}

export type CardProps = {
  children: ReactNode;
  variant?: 'default' | 'outlined' | 'tonal';
  padding?: keyof typeof EataTokens.spacing;
  style?: StyleProp<ViewStyle>;
};

export function Card({ children, variant = 'default', padding = 'md', style }: CardProps) {
  const { c } = usePalette();
  const bg = variant === 'tonal' ? c.surfaceContainerLow : c.surfaceContainerLowest;
  return (
    <View style={[styles.card, {
      backgroundColor: bg,
      borderColor: variant === 'outlined' ? c.outlineVariant : 'transparent',
      borderWidth: variant === 'outlined' ? 1 : 0,
      padding: EataTokens.spacing[padding],
    }, style]}>
      {children}
    </View>
  );
}

export type ListRowProps = {
  title: string;
  subtitle?: string;
  leadingIcon?: IconName;
  trailing?: ReactNode;
  onPress?: () => void;
  divider?: boolean;
};

export function ListRow({ title, subtitle, leadingIcon, trailing, onPress, divider = false }: ListRowProps) {
  const { c } = usePalette();
  const content = (
    <>
      {leadingIcon ? <View style={[styles.listIcon, { backgroundColor: c.surfaceContainerLow }]}><MaterialCommunityIcons name={leadingIcon} size={20} color={c.primary} /></View> : null}
      <View style={styles.listCopy}>
        <AppText color={c.onSurface} size="labelLg">{title}</AppText>
        {subtitle ? <AppText color={c.onSurfaceVariant} size="bodySm">{subtitle}</AppText> : null}
      </View>
      {trailing ?? (onPress ? <MaterialCommunityIcons name="chevron-right" size={20} color={c.onSurfaceVariant} /> : null)}
    </>
  );
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.listRow, {
        borderBottomColor: c.outlineVariant,
        borderBottomWidth: divider ? StyleSheet.hairlineWidth : 0,
        opacity: pressed ? 0.72 : 1,
      }]}
    >
      {content}
    </Pressable>
  );
}

export type ServiceTileProps = {
  title: string;
  subtitle?: string;
  icon: IconName;
  badge?: string;
  onPress?: () => void;
  tint?: 'primary' | 'secondary' | 'tertiary';
};

export function ServiceTile({ title, subtitle, icon, badge, onPress, tint = 'primary' }: ServiceTileProps) {
  const { c } = usePalette();
  const iconColor = tint === 'secondary' ? c.secondary : tint === 'tertiary' ? c.tertiary : c.primary;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.serviceTile, {
        backgroundColor: c.surfaceContainerLowest,
        borderColor: c.outlineVariant,
        opacity: pressed ? 0.78 : 1,
      }]}
    >
      <View style={[styles.serviceIcon, { backgroundColor: c.surfaceContainerLow }]}>
        <MaterialCommunityIcons name={icon} size={23} color={iconColor} />
      </View>
      <View style={styles.serviceCopy}>
        <AppText color={c.onSurface} size="labelLg">{title}</AppText>
        {subtitle ? <AppText color={c.onSurfaceVariant} size="bodySm" numberOfLines={2}>{subtitle}</AppText> : null}
      </View>
      {badge ? <StatusBadge label={badge} tone="info" /> : null}
    </Pressable>
  );
}

export type BalanceCardProps = {
  label?: string;
  balance: string;
  currency?: string;
  cardholder?: string;
  maskedNumber?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function BalanceCard({
  label = 'Available balance',
  balance,
  currency = 'XAF',
  cardholder,
  maskedNumber,
  actionLabel = 'View wallet',
  onAction,
}: BalanceCardProps) {
  const { c } = usePalette();
  return (
    <View style={[styles.balanceCard, { backgroundColor: c.primary }]}>
      <View style={styles.balanceTop}>
        <View style={styles.balanceLabel}>
          <MaterialCommunityIcons name="wallet-outline" size={17} color={c.onPrimary} />
          <AppText color={c.onPrimary} size="labelSm" weight="600">{label.toUpperCase()}</AppText>
        </View>
        {maskedNumber ? <AppText color={c.onPrimary} size="bodySm" family="mono">{maskedNumber}</AppText> : null}
      </View>
      <View style={styles.balanceAmountRow}>
        <View style={{ flex: 1 }}>
          <AppText color={c.onPrimary} size="bodySm">Balance</AppText>
          <View style={styles.amountLine}>
            <AppText color={c.onPrimary} size="displayLgMobile" family="display" weight="700">{balance}</AppText>
            <AppText color={c.onPrimary} size="labelLg">{currency}</AppText>
          </View>
        </View>
        {cardholder ? <View style={styles.balanceHolder}>
          <AppText color={c.onPrimary} size="bodySm">Name</AppText>
          <AppText color={c.onPrimary} size="labelLg">{cardholder}</AppText>
        </View> : null}
      </View>
      {onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.balanceAction}>
          <AppText color={c.onPrimary} size="labelLg">{actionLabel}</AppText>
          <MaterialCommunityIcons name="arrow-right" size={17} color={c.onPrimary} />
        </Pressable>
      ) : null}
    </View>
  );
}

export type BottomNavItem = 'Home' | 'Wallet' | 'Activity' | 'Profile';
export type BottomNavProps = {
  active: BottomNavItem;
  onChange: (item: BottomNavItem) => void;
};

const navItems: { key: BottomNavItem; icon: IconName }[] = [
  { key: 'Home', icon: 'home-variant-outline' },
  { key: 'Wallet', icon: 'wallet-outline' },
  { key: 'Activity', icon: 'history' },
  { key: 'Profile', icon: 'account-outline' },
];

export function BottomNav({ active, onChange }: BottomNavProps) {
  const { c } = usePalette();
  return (
    <View style={[styles.bottomNav, { backgroundColor: c.surfaceContainerLowest, borderColor: c.outlineVariant }]}>
      {navItems.map((item) => {
        const selected = item.key === active;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(item.key)}
            style={styles.navItem}
          >
            <View style={[styles.navIcon, { backgroundColor: selected ? c.secondaryContainer : 'transparent' }]}>
              <MaterialCommunityIcons name={item.icon} size={22} color={selected ? c.onSecondaryContainer : c.onSurfaceVariant} />
            </View>
            <AppText color={selected ? c.primary : c.onSurfaceVariant} size="labelSm" weight={selected ? '700' : '500'}>{item.key}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export type ToggleProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
};

export function Toggle({ value, onValueChange, label, description, disabled = false }: ToggleProps) {
  const { mode, c } = usePalette();
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleCopy}>
        {label ? <AppText color={c.onSurface} size="labelLg">{label}</AppText> : null}
        {description ? <AppText color={c.onSurfaceVariant} size="bodySm">{description}</AppText> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: c.surfaceContainerHighest, true: c.primary }}
        thumbColor={mode === 'dark' ? c.onSurface : c.surfaceContainerLowest}
        ios_backgroundColor={c.surfaceContainerHighest}
      />
    </View>
  );
}

export type StatusBadgeProps = {
  label: string;
  tone?: 'success' | 'warning' | 'error' | 'info' | 'neutral';
};

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const { c } = usePalette();
  const palette = {
    success: { bg: c.successContainer, fg: c.onSuccessContainer },
    warning: { bg: c.warningContainer, fg: c.onWarningContainer },
    error: { bg: c.errorContainer, fg: c.onErrorContainer },
    info: { bg: c.secondaryContainer, fg: c.onSecondaryContainer },
    neutral: { bg: c.surfaceContainerHigh, fg: c.onSurfaceVariant },
  }[tone];
  return (
    <View style={[styles.statusBadge, { backgroundColor: palette.bg }]}>
      <AppText color={palette.fg} size="labelSm">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  backButton: {
    minWidth: 40, height: 40, borderRadius: EataTokens.radius.full,
    borderWidth: 1, paddingHorizontal: EataTokens.spacing.sm,
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: EataTokens.spacing.xs,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: EataTokens.spacing.sm, minHeight: 48 },
  headerSide: { width: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, gap: EataTokens.spacing.xs },
  headerTitleCentered: { alignItems: 'center' },
  button: {
    borderWidth: 1, borderRadius: EataTokens.components.button.borderRadius,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: EataTokens.spacing.sm,
  },
  inputWrap: { gap: EataTokens.spacing.xs },
  inputShell: {
    minHeight: EataTokens.components.input.height,
    borderWidth: EataTokens.components.input.borderWidth,
    borderRadius: EataTokens.components.input.borderRadius,
    paddingHorizontal: EataTokens.components.input.paddingHorizontal,
    flexDirection: 'row', alignItems: 'center', gap: EataTokens.spacing.sm,
  },
  input: { flex: 1, minHeight: EataTokens.components.input.height - 2, paddingVertical: 0, fontFamily: 'Radio Canada Big', fontSize: EataTokens.components.input.fontSize },
  otpWrap: { position: 'relative' },
  otpRow: { flexDirection: 'row', gap: EataTokens.spacing.sm, justifyContent: 'space-between' },
  otpCell: {
    width: 44, height: 52, borderRadius: EataTokens.radius.md, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  otpHiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  chip: {
    minHeight: 34, borderRadius: EataTokens.radius.full, borderWidth: 1,
    paddingHorizontal: EataTokens.spacing.md, flexDirection: 'row', alignItems: 'center', gap: EataTokens.spacing.xs,
  },
  card: { borderRadius: EataTokens.components.card.borderRadius, gap: EataTokens.spacing.md },
  listRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: EataTokens.spacing.md, paddingVertical: EataTokens.spacing.sm },
  listIcon: { width: 40, height: 40, borderRadius: EataTokens.radius.md, alignItems: 'center', justifyContent: 'center' },
  listCopy: { flex: 1, gap: EataTokens.spacing.xs },
  serviceTile: { minHeight: 76, borderRadius: EataTokens.radius.lg, borderWidth: 1, padding: EataTokens.spacing.md, flexDirection: 'row', alignItems: 'center', gap: EataTokens.spacing.md },
  serviceIcon: { width: 44, height: 44, borderRadius: EataTokens.radius.md, alignItems: 'center', justifyContent: 'center' },
  serviceCopy: { flex: 1, gap: EataTokens.spacing.xs },
  balanceCard: { borderRadius: EataTokens.radius.xl, padding: EataTokens.spacing.lg, gap: EataTokens.spacing.lg },
  balanceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: EataTokens.spacing.sm },
  balanceLabel: { flexDirection: 'row', alignItems: 'center', gap: EataTokens.spacing.xs },
  balanceAmountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: EataTokens.spacing.sm },
  amountLine: { flexDirection: 'row', alignItems: 'baseline', gap: EataTokens.spacing.sm, flexWrap: 'wrap' },
  balanceHolder: { alignItems: 'flex-end', gap: EataTokens.spacing.xs },
  balanceAction: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: EataTokens.spacing.xs, paddingTop: EataTokens.spacing.xs },
  bottomNav: {
    height: EataTokens.components.bottomNav.height, borderRadius: EataTokens.radius.full,
    borderWidth: 1, paddingHorizontal: EataTokens.spacing.sm, paddingVertical: EataTokens.spacing.xs,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around',
  },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  navIcon: { width: 36, height: 36, borderRadius: EataTokens.radius.full, alignItems: 'center', justifyContent: 'center' },
  toggleRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: EataTokens.spacing.md },
  toggleCopy: { flex: 1, gap: EataTokens.spacing.xs },
  statusBadge: { minHeight: 22, paddingHorizontal: EataTokens.spacing.sm, borderRadius: EataTokens.radius.full, alignItems: 'center', justifyContent: 'center' },
});
