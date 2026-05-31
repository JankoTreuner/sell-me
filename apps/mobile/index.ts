import 'react-native-gesture-handler';
import { registerRootComponent } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import {
  Component,
  createElement,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ErrorInfo,
  type ReactNode,
} from 'react';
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

console.log('sell-me mobile startup: evaluating index.ts');

SplashScreen.setOptions({
  fade: true,
  duration: 250,
});

void SplashScreen.preventAutoHideAsync().then(
  () => {
    console.log('sell-me mobile startup: native splash auto-hide prevented');
  },
  (error: unknown) => {
    console.error('sell-me mobile startup: failed to prevent splash auto-hide', error);
  },
);

let hasHiddenSplashScreen = false;

async function hideNativeSplashScreen(trigger: string) {
  if (hasHiddenSplashScreen) {
    return;
  }

  hasHiddenSplashScreen = true;

  try {
    await SplashScreen.hideAsync();
    console.log(`sell-me mobile startup: native splash hidden (${trigger})`);
  } catch (error) {
    hasHiddenSplashScreen = false;
    console.error(`sell-me mobile startup: failed to hide native splash (${trigger})`, error);
  }
}

class RootErrorBoundary extends Component<{ children: ReactNode }, RootErrorBoundaryState> {
  state: RootErrorBoundaryState = {
    error: null,
    isFatal: false,
    source: null,
  };

  private restoreGlobalHandler?: () => void;

  componentDidMount() {
    console.log('sell-me mobile startup: RootErrorBoundary mounted');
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

type BootState =
  | { state: 'loading'; hasTimedOut: boolean }
  | { state: 'loaded'; AppComponent: ComponentType }
  | { state: 'error'; error: Error };

function getBootMessage(hasTimedOut: boolean) {
  if (!hasTimedOut) {
    return 'Loading the app module…';
  }

  return 'The app module is still loading. This usually means startup is getting stuck before the main UI renders.';
}

function BootScreen({ hasTimedOut }: { hasTimedOut: boolean }) {
  return createElement(
    View,
    { style: styles.screen },
    createElement(
      ScrollView,
      { contentContainerStyle: styles.content },
      createElement(Text, { style: styles.title }, 'Starting sell-me…'),
      createElement(Text, { style: styles.meta }, getBootMessage(hasTimedOut)),
      createElement(
        Text,
        { style: styles.hint },
        hasTimedOut
          ? 'If this stays on screen in TestFlight, the problem is inside App.tsx module startup or one of its imports.'
          : 'This screen is rendered directly from index.ts before the main app module loads.',
      ),
    ),
  );
}

function AppRoot() {
  const [bootState, setBootState] = useState<BootState>({
    state: 'loading',
    hasTimedOut: false,
  });

  console.log('sell-me mobile startup: rendering AppRoot');

  useEffect(() => {
    console.log('sell-me mobile startup: AppRoot mounted');
    let isMounted = true;
    const splashHideFrame = requestAnimationFrame(() => {
      void hideNativeSplashScreen('boot-screen-first-frame');
    });

    const timeoutId = setTimeout(() => {
      if (!isMounted) {
        return;
      }

      console.error('sell-me mobile startup: loading App.tsx timed out');
      setBootState((current) => (current.state === 'loading' ? { state: 'loading', hasTimedOut: true } : current));
    }, 4000);

    Promise.resolve()
      .then(() => {
        console.log('sell-me mobile startup: requiring App.tsx');
        return require('./App').default as ComponentType;
      })
      .then((AppComponent) => {
        if (!isMounted) {
          return;
        }

        console.log('sell-me mobile startup: App.tsx loaded');
        setBootState({ state: 'loaded', AppComponent });
      })
      .catch((error: unknown) => {
        const resolvedError = error instanceof Error ? error : new Error(String(error));
        console.error('sell-me mobile startup: failed to load App.tsx', resolvedError);

        if (!isMounted) {
          return;
        }

        setBootState({ state: 'error', error: resolvedError });
      });

    return () => {
      isMounted = false;
      cancelAnimationFrame(splashHideFrame);
      clearTimeout(timeoutId);
    };
  }, []);

  const content = useMemo(() => {
    if (bootState.state === 'loading') {
      return createElement(BootScreen, { hasTimedOut: bootState.hasTimedOut });
    }

    if (bootState.state === 'error') {
      return createElement(
        View,
        { style: styles.screen },
        createElement(
          ScrollView,
          { contentContainerStyle: styles.content },
          createElement(Text, { style: styles.title }, 'The app module failed during startup.'),
          createElement(Text, { style: styles.message }, bootState.error.message || 'Unknown error'),
          bootState.error.stack ? createElement(Text, { style: styles.stack }, bootState.error.stack) : null,
          createElement(
            Text,
            { style: styles.hint },
            'Capture this screen and device logs from Console.app or Xcode Devices and Simulators to debug the release build.',
          ),
        ),
      );
    }

    return createElement(bootState.AppComponent);
  }, [bootState]);

  return createElement(RootErrorBoundary, null, content);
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

try {
  registerRootComponent(AppRoot);
  console.log('sell-me mobile startup: registerRootComponent succeeded');
} catch (error) {
  console.error('sell-me mobile startup: registerRootComponent failed', error);
  throw error;
}
