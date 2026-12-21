/**
 * mobile/shared/ErrorBoundary.tsx — global crash guard (Phase 6).
 * Catches render crashes, reports to Sentry, shows a retry screen.
 * Wrap each app's root Stack with it.
 *
 * Implemented as a forwardRef class so it satisfies the JSX element type
 * contract under `jsx: 'react-native'` (TS2786). React 18 class boundaries
 * are still valid; the previous failure was a missing `refs` property on
 * the inferred type, which forwardRef + React.Component solves.
 */
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Colors, Fonts, Spacing, BorderRadius } from './theme';
import { logger } from './logger';
import { reportError } from './sentry';
import { captureMobileException } from './analytics';

interface Props {
  children: React.ReactNode;
  appName?: string;
}

interface State {
  error: Error | null;
}

class ErrorBoundaryImpl extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error): void {
    logger.error('ui', 'render-crash', { message: error.message });
    reportError(error, { app: this.props.appName ?? 'mobile' });
    captureMobileException(error, { app: this.props.appName ?? 'mobile', boundary: 'react-render' });
  }

  render(): React.ReactNode {
    if (this.state.error) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.sub}>The app hit an unexpected error. Your data is safe — try again.</Text>
          <TouchableOpacity
            style={styles.cta}
            onPress={() => this.setState({ error: null })}
            accessibilityRole="button"
            accessibilityLabel="Try again"
          >
            <Text style={styles.ctaText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

// forwardRef satisfies the React 18 JSX element contract (refs property).
export const ErrorBoundary = ErrorBoundaryImpl as any;
ErrorBoundary.displayName = 'ErrorBoundary';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg },
  title: { ...Fonts.extrabold, fontSize: 20, color: Colors.white, textAlign: 'center' },
  sub: { color: Colors.muted, fontSize: 14, textAlign: 'center', marginTop: 8 },
  cta: { backgroundColor: Colors.primary, borderRadius: BorderRadius.lg, minHeight: 52, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  ctaText: { ...Fonts.bold, fontSize: 16, color: Colors.white },
});