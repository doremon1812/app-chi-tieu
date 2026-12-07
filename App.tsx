import React from 'react';
import { Easing, Platform, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/context/AppContext';
import TransactionModal from './src/components/TransactionModal';
import AccountModal from './src/components/AccountModal';
import KeyboardDoneButton from './src/components/KeyboardDoneButton';
import CuteTabBar from './src/components/CuteTabBar';
import HomeScreen from './src/screens/HomeScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import ChartsScreen from './src/screens/ChartsScreen';
import SettingsScreen from './src/screens/SettingsScreen';

const Tab = createBottomTabNavigator();

function AppShell() {
  const { theme, themeMode } = useApp();
  const { width } = useWindowDimensions();
  const baseNavTheme = themeMode === 'dark' ? DarkTheme : DefaultTheme;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.bg,
        ...(Platform.OS === 'web' ? { height: '100vh' as any, maxHeight: '100vh' as any, overflow: 'hidden' } : null),
      }}
    >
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
          tabBar={(props) => <CuteTabBar {...props} />}
          screenOptions={{
            headerShown: false,
            transitionSpec: {
              animation: 'timing',
              config: {
                duration: 240,
                easing: Easing.out(Easing.cubic),
              },
            },
            sceneStyleInterpolator: ({ current }) => ({
              sceneStyle: {
                transform: [
                  {
                    translateX: current.progress.interpolate({
                      inputRange: [-1, 0, 1],
                      outputRange: [-width, 0, width],
                    }),
                  },
                ],
              },
            }),
          }}
        >
          <Tab.Screen name="Tổng quan" component={HomeScreen} />
          <Tab.Screen name="Lịch sử" component={HistoryScreen} />
          <Tab.Screen name="Biểu đồ" component={ChartsScreen} />
          <Tab.Screen name="Cài đặt" component={SettingsScreen} />
        </Tab.Navigator>
      </NavigationContainer>
      <TransactionModal />
      <AccountModal />
      <KeyboardDoneButton />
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
