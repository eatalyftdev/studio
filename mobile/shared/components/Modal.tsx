import React, { forwardRef, useRef, useEffect } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Animated, Easing, ViewStyle, StyleProp, BackHandler, Modal as RNModal } from 'react-native';
import { useTheme } from '../ThemeContext';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';
export type ModalPosition = 'center' | 'bottom' | 'top';

interface ModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  size?: ModalSize;
  position?: ModalPosition;
  closeOnOverlayPress?: boolean;
  closeOnBackPress?: boolean;
  showCloseButton?: boolean;
  showHandle?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: ViewStyle;
  onShow?: () => void;
  onHide?: () => void;
}

const modalSizeStyles = {
  sm: { width: '85%', maxHeight: '70%' },
  md: { width: '90%', maxHeight: '80%' },
  lg: { width: '95%', maxHeight: '90%' },
  xl: { width: '100%', maxHeight: '95%' },
  full: { width: '100%', maxHeight: '100%' },
};

const Modal = forwardRef<View, ModalProps>(
  (
    {
      visible,
      onClose,
      title,
      subtitle,
      children,
      size = 'md',
      position = 'center',
      closeOnOverlayPress = true,
      closeOnBackPress = true,
      showCloseButton = true,
      showHandle = true,
      style,
      contentStyle,
      onShow,
      onHide,
    },
    ref
  ) => {
    const theme = useTheme();
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(0)).current;
    const isMounted = useRef(false);

    useEffect(() => {
      if (visible) {
        isMounted.current = true;
        Animated.parallel([
          Animated.timing(fadeAnim, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(slideAnim, {
            toValue: position === 'bottom' ? 0 : position === 'top' ? 0 : 0,
            duration: 300,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(() => {
          onShow?.();
        });
      } else if (isMounted.current) {
        Animated.parallel([
          Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
          Animated.timing(slideAnim, {
            toValue: position === 'bottom' ? 50 : position === 'top' ? -50 : 50,
            duration: 200,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(() => {
          isMounted.current = false;
          onHide?.();
        });
      }
    }, [visible, position]);

    // Handle back button on Android
    useEffect(() => {
      if (!visible || !closeOnBackPress) return;

      const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
        onClose();
        return true;
      });

      return () => backHandler.remove();
    }, [visible, closeOnBackPress]);

    if (!visible && !isMounted.current) return null;

    const modalSizes = modalSizeStyles[size];
    const modalWidth = modalSizes.width;
    const modalMaxHeight = modalSizes.maxHeight;

    const getPositionStyles = () => {
      switch (position) {
        case 'bottom':
          return {
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
          };
        case 'top':
          return {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            borderBottomLeftRadius: 24,
            borderBottomRightRadius: 24,
          };
        default:
          return {
            position: 'relative',
            borderRadius: 24,
          };
      }
    };

    return (
      <RNModal
        ref={ref}
        visible={visible}
        transparent={true}
        animationType="none"
        onRequestClose={onClose}
      >
        <Animated.View
          style={[
            styles.overlay,
            {
              opacity: fadeAnim,
              backgroundColor: 'rgba(0,0,0,0.5)',
            },
          ]}
          onStartShouldSetResponder={closeOnOverlayPress ? () => true : () => false}
          onResponderRelease={closeOnOverlayPress ? onClose : undefined}
        >
          <Animated.View
            style={[
              styles.modal,
              {
                opacity: fadeAnim,
                transform: [
                  { translateY: slideAnim },
                  { scale: fadeAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
                ],
                width: modalWidth,
                maxHeight: modalMaxHeight,
                backgroundColor: '#1C2020',
              },
              getPositionStyles(),
              style,
            ]}
          >
            {(showHandle || position === 'bottom') && (
              <View style={styles.handleContainer}>
                <View style={styles.handle} />
              </View>
            )}

            <View style={styles.header}>
              {showCloseButton && (
                <TouchableOpacity
                  onPress={onClose}
                  style={styles.closeButton}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.closeIcon}>✕</Text>
                </TouchableOpacity>
              )}
              {title && (
                <View style={styles.titleContainer}>
                  <Text style={styles.titleText}>{title}</Text>
                  {subtitle && <Text style={styles.subtitleText}>{subtitle}</Text>}
                </View>
              )}
            </View>

            <View style={[styles.content, contentStyle]}>
              {children}
            </View>
          </Animated.View>
        </Animated.View>
      </RNModal>
    );
  }
);

Modal.displayName = 'Modal';

const modalSizeStyles = {
  sm: { width: '85%', maxHeight: '70%' },
  md: { width: '90%', maxHeight: '80%' },
  lg: { width: '95%', maxHeight: '90%' },
  xl: { width: '100%', maxHeight: '95%' },
  full: { width: '100%', maxHeight: '100%' },
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modal: {
    backgroundColor: '#1C2020',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  titleContainer: {
    flex: 1,
  },
  titleText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'System',
  },
  subtitleText: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 13,
    fontWeight: '400',
    fontFamily: 'System',
    marginTop: 2,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeIcon: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  handleContainer: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 8,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  content: {
    padding: 20,
    maxHeight: '80%',
  },
});

export default Modal;