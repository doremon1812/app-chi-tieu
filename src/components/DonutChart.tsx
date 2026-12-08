import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, G } from 'react-native-svg';
import { CategoryStat } from '../types';
import { useApp } from '../context/AppContext';
import { formatVND } from '../utils/format';

export default function DonutChart({
  data,
  label,
  onPressItem,
}: {
  data: CategoryStat[];
  label: string;
  onPressItem?: (item: CategoryStat) => void;
}) {
  const { theme } = useApp();
  const size = 184;
  const stroke = 26;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = data.reduce((s, d) => s + d.total, 0);
  let offset = 0;

  if (total <= 0) {
    return (
      <View style={{ alignItems: 'center', paddingVertical: 24 }}>
        <Text style={{ color: theme.textSecondary }}>Chưa có dữ liệu trong tháng này</Text>
      </View>
    );
  }

  return (
    <View>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size}>
          <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.border} strokeWidth={stroke} fill="none" />
            {data.map((d, i) => {
              const len = (d.total / total) * c;
              const el = (
                <Circle
                  key={i}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={d.color}
                  strokeWidth={stroke}
                  fill="none"
                  strokeDasharray={`${len} ${c - len}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += len;
              return el;
            })}
          </G>
        </Svg>
        <View style={{ position: 'absolute', alignItems: 'center' }}>
          <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '600' }}>{label}</Text>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginTop: 2, fontVariant: ['tabular-nums'] }}>{formatVND(total)}</Text>
        </View>
      </View>
      <View style={{ marginTop: 16 }}>
        {data.map((d, i) => (
          <TouchableOpacity
            key={i}
            activeOpacity={onPressItem ? 0.65 : 1}
            disabled={!onPressItem}
            onPress={() => onPressItem?.(d)}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}
          >
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: d.color, marginRight: 10 }} />
            <Text style={{ flex: 1, color: theme.text, fontWeight: '600' }} numberOfLines={1}>{d.name}</Text>
            <Text style={{ color: theme.textSecondary, width: 48, textAlign: 'right', fontSize: 13, fontVariant: ['tabular-nums'] }}>{d.percent.toFixed(1)}%</Text>
            <Text style={{ color: theme.text, fontWeight: '700', width: 106, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{formatVND(d.total)}</Text>
            {onPressItem && (
              <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} style={{ marginLeft: 4 }} />
            )}
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}
