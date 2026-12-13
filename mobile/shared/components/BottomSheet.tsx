import React, { forwardRef, useRef, useEffect } from 'react';
import { StyleSheet, View, Animated, Easing, ViewStyle, BackHandler } from 'react-native';
import { useTheme } from '../ThemeContext';

export type SheetSnapPoints = number[];

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  snapPoints?: number[];
  defaultIndex?: number;
  handleIndicator?: boolean;
  backdropOpacity?: number;
  closeOnOverlayPress?: boolean;
  closeOnBackPress?: boolean;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  onOpen?: () => void;
  onSnap?: (index: number) => void;
}

const BottomSheet = forwardRef<any, BottomSheetProps>(
  (
    {
      visible,
      onClose,
      children,
      snapPoints = [0.3, 0.5, 0.9],
      defaultIndex = 1,
      handleIndicator = true,
      backdropOpacity = 0.5,
      closeOnOverlayPress = true,
      closeOnBackPress = true,
      style,
      contentStyle,
      onOpen,
      onClose: onCloseProp,
      onSnap,
    },
    ref
  ) => {
    const theme = useTheme();
    const translateY = useRef(new Animated.Value(0)).current;
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const isMounted = useRef(false);
    const currentIndex = useRef(defaultIndex);

    useEffect(() => {
      if (visible) {
        isMounted.current = true;
        Animated.parallel([
          Animated.timing(fadeAnim, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(translateY, { toValue: 0, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        ]).start(() => {
          onOpen?.();
        });
      } else if (isMounted.current) {
        Animated.parallel([
          Animated.timing(fadeAnim, { toValue: 0, duration: 200, useNativeDriver: true }),
          Animated.timing(translateY, { toValue: 800, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        ]).start(() => {
          isMounted.current = false;
          onCloseProp?.();
        });
      }
    }, [visible]);

    useEffect(() => {
      if (!visible || !closeOnBackPress) return;

      const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
        close();
        return true;
      });

      return () => backHandler.remove();
    }, [visible, closeOnBackPress]);

    const close = () => {
      onClose();
      onCloseProp?.();
    };

    if (!visible) return null;

    return (
      <Animated.View
        style={[
          styles.overlay,
          { opacity: fadeAnim },
        ]}
        onStartShouldSetResponder={closeOnOverlayPress ? () => true : () => false}
        onResponderRelease={closeOnOverlayPress ? close : undefined}
      >
        <Animated.View
          style={[
            styles.sheet,
            {
              transform: [{ translateY }],
              opacity: fadeAnim,
            },
            style,
          ]}
        >
          {handleIndicator && <View style={styles.handle} />}
          <View style={[styles.content, contentStyle]}>
            {children}
          </View>
        </Animated.View>
      </Animated.View>
    );
  }
);

BottomSheet.displayName = 'BottomSheet';

const bottomSheetStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: '#1C2020',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
    maxHeight: '95%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  content: {
    flex: 1,
    padding: 20,
  },
});

export default BottomSheet;
const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16 },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12, backgroundColor: '#899390' },
  content: { flex: 1 },
});
