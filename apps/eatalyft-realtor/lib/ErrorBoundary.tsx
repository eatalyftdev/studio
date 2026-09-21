/** Realtor app — crash guard + optional Sentry (mirrors mobile/shared/sentry). */
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

let ready = false;

export function initSentry(dsn?: string): boolean {
  if (!dsn || ready) return ready;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const Sentry = require('@sentry/react-native') as { init: (o: Record<string, unknown>) => void };
    Sentry.init({ dsn, tracesSampleRate: 0.2 });
    ready = true;
  } catch {
    ready = false;
  }
  return ready;
}

interface Props {
  children: React.ReactNode;
}

export class ErrorBoundary extends React.Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  componentDidCatch(error: Error): void {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
      const Sentry = require('@sentry/react-native') as { captureException: (e: unknown) => void };
      Sentry.captureException(error);
    } catch {
      // sink
    }
  }

  render(): React.ReactNode {
    if (this.state.error) {
      return (
        <View style={{ flex: 1, backgroundColor: '#0F0F0F', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Text style={{ color: '#FFF', fontSize: 20, fontWeight: '800', textAlign: 'center' }}>Something went wrong</Text>
          <Text style={{ color: '#A1A1AA', marginTop: 8, textAlign: 'center' }}>Try again — your data is safe.</Text>
          <TouchableOpacity
            style={{ backgroundColor: '#DC2626', borderRadius: 12, minHeight: 52, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center', marginTop: 20 }}
            onPress={() => this.setState({ error: null })}
            accessibilityRole="button"
            accessibilityLabel="Try again"
          >
            <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 16 }}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}
