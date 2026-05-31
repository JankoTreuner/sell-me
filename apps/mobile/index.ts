import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';
import { Component, createElement, type ErrorInfo, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

type ErrorUtilsLike = {
  getGlobalHandler?: () => ((error: Error, isFatal?: boolean) => void) | undefined;
  setGlobalHandler?: (handler: (error: Error, isFatal?: boolean) => void) => void;
};

type RootErrorBoundaryState = {
  error: Error | null;
  isFatal: boolean;
  source: 'render' | 'global' | null;
};

function MobileAppLoader() {
  const LoadedApp = require('./App').default as () => ReactNode;
  return createElement(LoadedApp);
}

class RootErrorBoundary extends Component<{ children: ReactNode }, RootErrorBoundaryState> {
  state: RootErrorBoundaryState = {
    error: null,
    isFatal: false,
    source: null,
  };

  private restoreGlobalHandler?: () => void;

  componentDidMount() {
    const errorUtils = (globalThis as typeof globalThis & { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
    const previousHandler = errorUtils?.getGlobalHandler?.();

    if (errorUtils?.setGlobalHandler) {
      errorUtils.setGlobalHandler((error, isFatal) => {
        this.setState({
          error,
          isFatal: isFatal ?? true,
          source: 'global',
        });

        if (__DEV__ && previousHandler) {
          previousHandler(error, isFatal ?? true);
        }
      });

      this.restoreGlobalHandler = () => {
        if (previousHandler) {
          errorUtils.setGlobalHandler?.(previousHandler);
        }
      };
    }
  }

  componentWillUnmount() {
    this.restoreGlobalHandler?.();
  }

  componentDidCatch(error: Error, _errorInfo: ErrorInfo) {
    this.setState({
      error,
      isFatal: true,
      source: 'render',
    });
  }

  render() {
    if (this.state.error) {
      return createElement(
        View,
        { style: styles.screen },
        createElement(
          ScrollView,
          { contentContainerStyle: styles.content },
          createElement(Text, { style: styles.title }, 'The app crashed during startup.'),
          createElement(
            Text,
            { style: styles.meta },
            `Source: ${this.state.source ?? 'unknown'}\nFatal: ${this.state.isFatal ? 'yes' : 'no'}\nPlatform: ${
              Platform.OS
            }`,
          ),
          createElement(Text, { style: styles.message }, this.state.error.message || 'Unknown error'),
          this.state.error.stack
            ? createElement(Text, { style: styles.stack }, this.state.error.stack)
            : null,
          createElement(
            Text,
            { style: styles.hint },
            'Capture this screen and device logs from Console.app or Xcode Devices and Simulators to debug the release build.',
          ),
        ),
      );
    }

    return this.props.children;
  }
}

function AppRoot() {
  return createElement(RootErrorBoundary, null, createElement(MobileAppLoader));
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#111827',
  },
  content: {
    paddingHorizontal: 20,
    paddingVertical: 48,
    gap: 16,
  },
  title: {
    color: '#f9fafb',
    fontSize: 24,
    fontWeight: '700',
  },
  meta: {
    color: '#cbd5e1',
    fontSize: 14,
    lineHeight: 20,
  },
  message: {
    color: '#fca5a5',
    fontSize: 16,
    fontWeight: '600',
  },
  stack: {
    color: '#e5e7eb',
    fontFamily: 'monospace',
    fontSize: 12,
    lineHeight: 18,
  },
  hint: {
    color: '#93c5fd',
    fontSize: 14,
    lineHeight: 20,
  },
});

registerRootComponent(AppRoot);
