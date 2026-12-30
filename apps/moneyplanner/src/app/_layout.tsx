// Root layout: opens the database, provides data to every screen, and sets up
// the stack (tabs + forms). Owned by the lead.
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import { Stack } from "expo-router/stack";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, type ReactNode } from "react";
import { Platform } from "react-native";
import { useFonts } from "expo-font";

import { Button, EmptyState, KeyboardRoot, Opening, OpeningStill, Screen } from "@/components/ui";
import { FontFamily } from "@/constants/theme";
import { ProfileProvider } from "@/data/profiles/ProfileProvider";
import { ProProvider } from "@/lib/pro";
import { AdsProvider, StartAd } from "@/features/ads/AdsProvider";
import { AlertScheduler } from "@/features/alerts/AlertScheduler";
import { NotificationOpener } from "@/features/alerts/NotificationOpener";
import { AutoBackup } from "@/features/backup/AutoBackup";
import { WidgetSync } from "@/features/widgets/WidgetSync";
import { IncomingShareHandler } from "@/features/import/IncomingShareHandler";
import { LockGate } from "@/features/lock/LockGate";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { LookProvider, useLook } from "@/hooks/use-look";
import { useTheme } from "@/hooks/use-theme";

SplashScreen.preventAutoHideAsync();

function HideSplash() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
  return null;
}

/** Only the calm look has a light top, where the clock must be dark. */
function useLightTop(): boolean {
  const scheme = useColorScheme();
  return useLook() === "calm" && scheme === "light";
}

/** Navigation colours follow the Appearance setting and the app colour (read inside the providers). */
function Themed({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const c = useTheme();
  const lightTop = useLightTop();
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      background: c.background,
      card: c.field,
      text: c.text,
      border: c.border,
      primary: c.accent,
    },
  };
  return (
    <ThemeProvider value={theme}>
      <StatusBar style={lightTop ? "dark" : "light"} />
      {children}
    </ThemeProvider>
  );
}

/** Forms come up from the bottom. */
const form = { presentation: "modal", animation: "slide_from_bottom" } as const;

function AppStack() {
  const c = useTheme();
  const lightTop = useLightTop();
  return (
    <Stack
      screenOptions={{
        // On iPhone the screens decide the clock's colour, not <StatusBar>: without this it is black on the green top.
        ...(Platform.OS === "ios" ? { statusBarStyle: lightTop ? ("dark" as const) : ("light" as const) } : {}),
        headerBackTitle: "Back",
        headerShadowVisible: false,
        headerStyle: { backgroundColor: c.field },
        headerTintColor: c.fieldInk,
        headerTitleStyle: { fontFamily: FontFamily.medium },
        // iPhone slides pushed screens over the one below by itself; Android is asked to.
        animation: Platform.OS === "android" ? "ios_from_right" : "default",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="onboarding"
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="recurring/[id]"
        options={{ ...form, title: "Recurring item" }}
      />
      <Stack.Screen
        name="transaction/[id]"
        options={{ ...form, title: "One-time item" }}
      />
      <Stack.Screen name="settings" options={{ title: "", headerBackTitle: "Home" }} />
      <Stack.Screen name="ahead" options={{ title: "Your balance ahead" }} />
      <Stack.Screen name="home-edit" options={{ title: "Edit Home" }} />
      <Stack.Screen
        name="backups"
        options={{ title: "Backups & export" }}
      />
      <Stack.Screen name="search" options={{ title: "", headerBackTitle: "Month" }} />
      <Stack.Screen name="week" options={{ title: "", headerBackTitle: "Home" }} />
      <Stack.Screen name="about" options={{ title: "About" }} />
      <Stack.Screen name="lock-settings" options={{ title: "Lock" }} />
      <Stack.Screen
        name="categories"
        options={{ title: "Categories" }}
      />
      <Stack.Screen name="accounts" options={{ title: "Accounts" }} />
      <Stack.Screen name="goals" options={{ title: "", headerBackTitle: "Budget" }} />
      <Stack.Screen name="budget-groups" options={{ title: "Budget groups" }} />
      <Stack.Screen
        name="budget-setup"
        options={{ ...form, title: "Budget setup" }}
      />
      <Stack.Screen
        name="transfer"
        options={{ ...form, title: "Move money" }}
      />
      <Stack.Screen
        name="pro"
        options={{ ...form, title: "Money Planner Pro" }}
      />
      <Stack.Screen name="profiles" options={{ title: "Profiles" }} />
      <Stack.Screen
        name="debts/index"
        options={{ title: "", headerBackTitle: "Plan" }}
      />
      <Stack.Screen
        name="debts/[id]"
        options={{ ...form, title: "Debt" }}
      />
      <Stack.Screen
        name="cheques/index"
        options={{ title: "", headerBackTitle: "Plan" }}
      />
      <Stack.Screen
        name="cheques/[id]"
        options={{ ...form, title: "Cheque" }}
      />
      <Stack.Screen
        name="import/index"
        options={{ title: "", headerBackTitle: "Back" }}
      />
      <Stack.Screen
        name="import/review"
        options={{ title: "Review", headerBackTitle: "Import" }}
      />
      <Stack.Screen
        name="import/columns"
        options={{ title: "Columns", headerBackTitle: "Import" }}
      />
      <Stack.Screen
        name="reports/index"
        options={{ title: "", headerBackTitle: "Home" }}
      />
      <Stack.Screen
        name="reports/[key]"
        options={{ title: "Report", headerBackTitle: "Reports" }}
      />
    </Stack>
  );
}

// The phones have the typeface built in (expo-font in app.json); the web build loads it.
const WEB_FONTS =
  Platform.OS === "web"
    ? {
        [FontFamily.regular]: require("@/assets/fonts/ReadexPro-Regular.ttf"),
        [FontFamily.medium]: require("@/assets/fonts/ReadexPro-Medium.ttf"),
        [FontFamily.semibold]: require("@/assets/fonts/ReadexPro-SemiBold.ttf"),
      }
    : {};

export default function RootLayout() {
  const [fontsReady, fontsFailed] = useFonts(WEB_FONTS as Record<string, number>);
  if (!fontsReady && !fontsFailed) return null;
  return (
    <KeyboardRoot>
      <ProfileProvider
        renderLoading={() => (
          <Themed>
            <OpeningStill />
          </Themed>
        )}
        renderError={(error, retry) => (
          <Themed>
            <HideSplash />
            <Screen>
              <EmptyState
                title="Your data couldn't be opened"
                message={`Nothing has been deleted. Try again, and if it keeps happening, restore a backup from Settings. (${error})`}
                action={
                  <Button label="Try again" onPress={retry} testID="retry-open" />
                }
              />
            </Screen>
          </Themed>
        )}
      >
        <ProProvider>
          <LookProvider>
          <Themed>
            <HideSplash />
            <AlertScheduler />
            <AutoBackup />
            <WidgetSync />
            <AdsProvider>
            <LockGate>
              <IncomingShareHandler />
              <NotificationOpener />
              <AppStack />
              <StartAd />
              <Opening />
            </LockGate>
            </AdsProvider>
          </Themed>
          </LookProvider>
        </ProProvider>
      </ProfileProvider>
    </KeyboardRoot>
  );
}
