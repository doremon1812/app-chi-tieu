import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { impactLight, selection } from '../utils/haptics';

const ICONS: Record<string, [string, string]> = {
  'Tổng quan': ['home', 'home-outline'],
  'Lịch sử': ['time', 'time-outline'],
  'Biểu đồ': ['pie-chart', 'pie-chart-outline'],
  'Cài đặt': ['settings', 'settings-outline'],
};

const HAS_NATIVE_LIQUID_GLASS = isLiquidGlassAvailable();

export default function CuteTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { theme, themeMode, openTxModal } = useApp();
  const insets = useSafeAreaInsets();
  const isDark = themeMode === 'dark';
  const bottomOffset = Math.max(insets.bottom, 10) + 4;
  const glassScheme = isDark ? 'dark' : 'light';

  const renderTab = (routeIndex: number) => {
    const route = state.routes[routeIndex];
    if (!route) return null;
    const isFocused = state.index === routeIndex;
    const { options } = descriptors[route.key];
    const label = typeof options.tabBarLabel === 'string' ? options.tabBarLabel : route.name;
    const iconPair = ICONS[route.name] ?? ['ellipse', 'ellipse-outline'];
    const color = isFocused ? theme.primary : isDark ? 'rgba(248,250,252,0.82)' : theme.textSecondary;

    const onPress = () => {
      const event = navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });
      if (!isFocused && !event.defaultPrevented) {
        selection();
        navigation.navigate(route.name);
      }
    };

    const innerContent = (
      <>
        <Ionicons name={(iconPair[isFocused ? 0 : 1]) as any} size={21} color={color} />
        <Text
          style={{
            fontSize: 10,
            fontWeight: isFocused ? '800' : '600',
            color,
            marginTop: 2,
          }}
          numberOfLines={1}
        >
          {label}
        </Text>
      </>
    );

    return (
      <TouchableOpacity
        key={route.key}
        onPress={onPress}
        activeOpacity={0.75}
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingVertical: 5,
          paddingHorizontal: 2,
        }}
      >
        {isFocused && HAS_NATIVE_LIQUID_GLASS ? (
          <GlassView
            glassEffectStyle="regular"
            tintColor={isDark ? undefined : theme.primary + '14'}
            colorScheme={glassScheme}
            isInteractive
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 24,
              minWidth: 58,
            }}
          >
            {innerContent}
          </GlassView>
        ) : (
          <View
            style={{
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 24,
              minWidth: 58,
              backgroundColor: isFocused
                ? isDark
                  ? 'rgba(255,255,255,0.16)'
                  : theme.primarySoft
                : 'transparent',
              borderWidth: isFocused && !isDark ? 1 : 0,
              borderColor: isFocused && !isDark ? theme.border : 'transparent',
            }}
          >
            {innerContent}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const onPressAdd = () => {
    impactLight();
    openTxModal();
  };

  const centerButton = HAS_NATIVE_LIQUID_GLASS ? (
    <TouchableOpacity onPress={onPressAdd} activeOpacity={0.8} style={{ marginHorizontal: 4 }}>
      <GlassView
        glassEffectStyle="regular"
        tintColor={isDark ? theme.primary : theme.heroBg}
        colorScheme={glassScheme}
        isInteractive
        style={{
          width: 54,
          height: 54,
          borderRadius: 27,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: isDark ? 0 : 1,
          borderColor: theme.heroBorder,
        }}
      >
        <Ionicons name="add" size={30} color={isDark ? '#fff' : theme.heroText} />
      </GlassView>
    </TouchableOpacity>
  ) : (
    <TouchableOpacity
      onPress={onPressAdd}
      activeOpacity={0.82}
      style={{
        width: 54,
        height: 54,
        borderRadius: 27,
        marginHorizontal: 4,
        backgroundColor: isDark ? theme.primary : theme.heroBg,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: isDark ? 'rgba(255,255,255,0.45)' : theme.heroBorder,
        shadowColor: isDark ? theme.primary : theme.shadow,
        shadowOpacity: isDark ? 0.4 : 0.3,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 8,
      }}
    >
      <Ionicons name="add" size={30} color={isDark ? '#fff' : theme.heroText} />
    </TouchableOpacity>
  );

  const tabsRow = (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }}>
      {renderTab(0)}
      {renderTab(1)}
      {centerButton}
      {renderTab(2)}
      {renderTab(3)}
    </View>
  );

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 12,
        right: 12,
        bottom: bottomOffset,
        shadowColor: isDark ? '#000' : theme.shadow,
        shadowOpacity: isDark ? 0.38 : 0.24,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 8 },
        elevation: 12,
      }}
    >
      {HAS_NATIVE_LIQUID_GLASS ? (
        <GlassView
          glassEffectStyle="clear"
          tintColor={isDark ? undefined : 'rgba(254,253,251,0.78)'}
          colorScheme={glassScheme}
          isInteractive
          style={{
            height: 68,
            borderRadius: 34,
          }}
        >
          {tabsRow}
        </GlassView>
      ) : (
        <View
          style={{
            height: 68,
            borderRadius: 34,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: isDark ? 'rgba(255,255,255,0.22)' : theme.border,
          }}
        >
          <BlurView
            intensity={isDark ? 45 : 60}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor: isDark ? 'rgba(26,33,48,0.28)' : 'rgba(254,253,251,0.78)',
              },
            ]}
          />
          {tabsRow}
        </View>
      )}
    </View>
  );
}
