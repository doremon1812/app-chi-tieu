import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { formatMonthLabel, shiftMonthKey } from '../utils/format';

export default function MonthSelector({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const { theme } = useApp();

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginVertical: 10,
        backgroundColor: theme.card,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: theme.border,
        paddingHorizontal: 8,
        paddingVertical: 6,
      }}
    >
      <TouchableOpacity
        onPress={() => onChange(shiftMonthKey(month, -1))}
        hitSlop={10}
        style={{
          width: 34,
          height: 34,
          borderRadius: 17,
          backgroundColor: theme.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="chevron-back" size={18} color={theme.primary} />
      </TouchableOpacity>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Ionicons name="calendar-outline" size={16} color={theme.primary} style={{ marginRight: 6 }} />
        <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
          {formatMonthLabel(month)}
        </Text>
      </View>
      <TouchableOpacity
        onPress={() => onChange(shiftMonthKey(month, 1))}
        hitSlop={10}
        style={{
          width: 34,
          height: 34,
          borderRadius: 17,
          backgroundColor: theme.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="chevron-forward" size={18} color={theme.primary} />
      </TouchableOpacity>
    </View>
  );
}
