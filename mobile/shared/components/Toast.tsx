import React, { createContext, useContext, useState, useCallback, ReactNode, useRef } from 'react';
import { StyleSheet, View, Text, Animated, Easing, ViewStyle, StyleProp, TouchableOpacity } from 'react-native';
import { useTheme } from '../ThemeContext';

export type ToastType = 'success' | 'error' | 'warning' | 'info' | 'default';

interface Toast {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
  action?: { label: string; onPress: () => void };
}

interface ToastContextValue {
  showToast: (message: string, options?: { type?: ToastType; duration?: number; action?: { label: string; onPress: () => void } }) => void;
  hideToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback(
    (message: string, options?: { type?: ToastType; duration?: number; action?: { label: string; onPress: () => void } }) => {
      const id = Math.random().toString(36).substring(2, 9);
      const newToast: Toast = {
        id,
        message,
        type: options?.type || 'default',
        duration: options?.duration ?? 4000,
        action: options?.action,
      };

      setToasts((prev) => [...prev, newToast]);

      if (newToast.duration && newToast.duration > 0) {
        setTimeout(() => {
          hideToast(id);
        }, newToast.duration);
      }
    },
    []
  );

  const hideToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}
      <ToastContainer toasts={toasts} onHide={hideToast} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

interface ToastContainerProps {
  toasts: Toast[];
  onHide: (id: string) => void;
}

const ToastContainer = ({ toasts, onHide }: ToastContainerProps) => {
  const theme = useTheme();

  if (toasts.length === 0) return null;

  return (
    <View style={styles.container} pointerEvents="box-none">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onHide={onHide} />
      ))}
    </View>
  );
}

interface ToastItemProps {
  toast: Toast;
  onHide: (id: string) => void;
}

const ToastItem = ({ toast, onHide }: ToastItemProps) => {
  const theme = useTheme();
  const fadeAnim = React.useRef(new Animated.Value(0)).current;
  const slideAnim = React.useRef(new Animated.Value(50)).current;

  React.useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, []);

  const typeStyles = {
    success: { bg: '#15803D', text: '#FFFFFF', icon: '✓' },
    error: { bg: '#BA1A1A', text: '#FFFFFF', icon: '✕' },
    warning: { bg: '#B45309', text: '#FFFFFF', icon: '⚠' },
    info: { bg: '#005C55', text: '#FFFFFF', icon: 'ℹ' },
    default: { bg: 'rgba(255,255,255,0.1)', text: '#FFFFFF', icon: 'ℹ' },
  };

  const { bg, text, icon } = typeStyles[toast.type];

  const handleDismiss = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 50, duration: 200, useNativeDriver: true }),
    ]).start(() => {
      onHide(toast.id);
    });
  };

  return (
    <Animated.View
      style={[
        styles.toast,
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
          backgroundColor: bg,
        },
      ]}
    >
      <View style={styles.toastContent}>
        <Text style={styles.toastIcon}>{icon}</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '500', flex: 1, fontFamily: 'System' }}>
          {toast.message}
        </Text>
        {toast.action && (
          <TouchableOpacity
            onPress={() => { toast.action?.onPress(); onHide(toast.id); }}
            style={styles.actionButton}
          >
            <Text style={styles.actionText}>{toast.action.label}</Text>
          </TouchableOpacity>
        )}
      </View>
      <TouchableOpacity onPress={handleDismiss} style={styles.dismissBtn}>
        <Text style={styles.dismissText}>✕</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 60,
    left: 16,
    right: 16,
    zIndex: 9999,
    gap: 10,
  },
  toast: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
    overflow: 'hidden',
  },
  toastContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toastIcon: {
    fontSize: 20,
    fontWeight: '700',
  },
  dismissBtn: {
    padding: 4,
  },
  dismissText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  actionButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 8,
  },
  actionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'System',
  },
});

export { ToastProvider, useToast };