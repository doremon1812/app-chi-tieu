import React, { useRef } from 'react';
import { Animated, PanResponder, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { formatMonthLabel, shiftMonthKey } from '../utils/format';

export default function MonthSelector({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const { theme } = useApp();
  const translateX = useRef(new Animated.Value(0)).current;
  const monthRef = useRef(month);
  const onChangeRef = useRef(onChange);
  monthRef.current = month;
  onChangeRef.current = onChange;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => {
        const clamped = Math.max(-44, Math.min(44, g.dx * 0.55));
        translateX.setValue(clamped);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dx > 35) {
          onChangeRef.current(shiftMonthKey(monthRef.current, -1));
        } else if (g.dx < -35) {
          onChangeRef.current(shiftMonthKey(monthRef.current, 1));
        }
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 6,
          speed: 18,
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 6,
          speed: 18,
        }).start();
      },
    }),
  ).current;

  return (
    <View
      {...panResponder.panHandlers}
      style={{
        marginVertical: 10,
        backgroundColor: theme.card,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: theme.border,
        paddingHorizontal: 14,
        paddingVertical: 10,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primarySoft,
          borderWidth: 1,
          borderColor: theme.primary + '24',
          paddingHorizontal: 16,
          paddingVertical: 5,
          borderRadius: 14,
          transform: [{ translateX }],
        }}
      >
        <Ionicons name="calendar-outline" size={15} color={theme.primary} style={{ marginRight: 6 }} />
        <Text style={{ fontSize: 14, fontWeight: '800', color: theme.primary }}>
          {formatMonthLabel(month)}
        </Text>
      </Animated.View>
    </View>
  );
}
