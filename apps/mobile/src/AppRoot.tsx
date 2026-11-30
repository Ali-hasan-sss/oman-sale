import * as SplashScreen from 'expo-splash-screen';
import { PropsWithChildren, useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppStartupLoader } from './components/AppStartupLoader';
import { KeyboardInsetsProvider } from './components/KeyboardInsets';
import { useAppFonts } from './fonts';
import { I18nProvider } from './i18n';
import { MainShell } from './navigation/MainShell';
import { bootstrapMobileMediaConfig } from './services/media.service';
import { bindAuthStoreToApi, useAuthStore } from './stores';

function FontReadyGate({ children }: PropsWithChildren) {
  const [loaded, error] = useAppFonts();
  const hydrate = useAuthStore((state) => state.hydrate);
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const [loaderVisible, setLoaderVisible] = useState(true);

  const ready = Boolean((loaded || error) && isHydrated);

  useEffect(() => {
    bindAuthStoreToApi();
    hydrate().catch(() => undefined);
    bootstrapMobileMediaConfig().catch(() => undefined);
  }, [hydrate]);

  useEffect(() => {
    // Hand off to our branded loader as soon as the JS tree paints.
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  const handleLoaderFinished = useCallback(() => {
    setLoaderVisible(false);
  }, []);

  return (
    <View style={styles.root}>
      {ready ? children : <View style={styles.root} />}
      {loaderVisible ? <AppStartupLoader ready={ready} onFinished={handleLoaderFinished} /> : null}
    </View>
  );
}

export function AppRoot() {
  return (
    <SafeAreaProvider>
      <KeyboardInsetsProvider>
        <I18nProvider>
          <FontReadyGate>
            <MainShell />
          </FontReadyGate>
        </I18nProvider>
      </KeyboardInsetsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  }
});
