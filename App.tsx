import React from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppProvider, useApp } from './src/context/AppContext';
import TransactionModal from './src/components/TransactionModal';
import HomeScreen from './src/screens/HomeScreen';
import WalletsScreen from './src/screens/WalletsScreen';
import ChartsScreen from './src/screens/ChartsScreen';
import SettingsScreen from './src/screens/SettingsScreen';

const Tab = createBottomTabNavigator();

const ICONS: Record<string, [string, string]> = {
  'Tổng quan': ['home', 'home-outline'],
  'Ví': ['wallet', 'wallet-outline'],
  'Biểu đồ': ['pie-chart', 'pie-chart-outline'],
  'Cài đặt': ['settings', 'settings-outline'],
};

function AppShell() {
  const { theme, themeMode } = useApp();
  const insets = useSafeAreaInsets();
  const baseNavTheme = themeMode === 'dark' ? DarkTheme : DefaultTheme;
  const bottomPad = Math.max(insets.bottom, 10);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NavigationContainer
        theme={{
          ...baseNavTheme,
          colors: {
            ...baseNavTheme.colors,
            background: theme.bg,
            card: theme.tabBg,
            text: theme.text,
            border: theme.border,
            primary: theme.primary,
          },
        }}
      >
        <Tab.Navigator
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarActiveTintColor: theme.primary,
            tabBarInactiveTintColor: theme.textSecondary,
            tabBarLabelStyle: { fontSize: 11, fontWeight: '700', marginTop: 4 },
            tabBarIconStyle: { width: 52, height: 32 },
            tabBarStyle: {
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: theme.tabBg,
              borderTopColor: theme.border,
              borderTopWidth: 1,
              height: 62 + bottomPad,
              paddingTop: 8,
              paddingBottom: bottomPad,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              shadowColor: theme.shadow,
              shadowOpacity: themeMode === 'dark' ? 0.3 : 0.12,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: -3 },
              elevation: 8,
            },
            tabBarIcon: ({ focused, color }) => (
              <View
                style={{
                  width: 48,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: focused ? theme.primarySoft : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={(ICONS[route.name][focused ? 0 : 1]) as any} size={22} color={color} />
              </View>
            ),
          })}
        >
          <Tab.Screen name="Tổng quan" component={HomeScreen} />
          <Tab.Screen name="Ví" component={WalletsScreen} />
          <Tab.Screen name="Biểu đồ" component={ChartsScreen} />
          <Tab.Screen name="Cài đặt" component={SettingsScreen} />
        </Tab.Navigator>
      </NavigationContainer>
      <TransactionModal />
      <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </SafeAreaProvider>
  );
}
