import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, G, LinearGradient, Rect, Stop } from 'react-native-svg';
import { CategoryStat } from '../types';
import { useApp } from '../context/AppContext';
import { formatVND } from '../utils/format';
import { selection } from '../utils/haptics';

const MAX_COLLAPSED_ITEMS = 4;
// Chiều cao cố định vùng danh sách 4 mục (~4*35) + vùng bóng mờ nút "Hiển thị đầy đủ" (46) = 186
const COLLAPSED_LEGEND_MIN_HEIGHT = 186;
// Tổng chiều cao cố định của cả DonutChart khi thu gọn (vòng tròn 184 + marginTop 16 + legend 186 = 386)
const COLLAPSED_DONUT_MIN_HEIGHT = 386;

export default function DonutChart({
  data,
  label,
  onPressItem,
  resetKey,
  isActive = true,
}: {
  data: CategoryStat[];
  label: string;
  onPressItem?: (item: CategoryStat) => void;
  resetKey?: string;
  isActive?: boolean;
}) {
  const { theme } = useApp();
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(false);
  }, [resetKey]);

  useEffect(() => {
    if (!isActive) setExpanded(false);
  }, [isActive]);

  const sorted = useMemo(
    () => [...data].sort((a, b) => b.total - a.total),
    [data],
  );

  const size = 184;
  const stroke = 26;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = sorted.reduce((s, d) => s + d.total, 0);
  let offset = 0;

  if (total <= 0) {
    return (
      <View style={{ minHeight: COLLAPSED_DONUT_MIN_HEIGHT, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: theme.textSecondary }}>Chưa có dữ liệu trong tháng này</Text>
      </View>
    );
  }

  const hasMore = sorted.length > MAX_COLLAPSED_ITEMS;
  const hiddenCount = Math.max(0, sorted.length - MAX_COLLAPSED_ITEMS);
  const visibleItems = expanded || !hasMore ? sorted : sorted.slice(0, MAX_COLLAPSED_ITEMS);
  const peekItem = !expanded && hasMore ? sorted[MAX_COLLAPSED_ITEMS] : null;
  const gradId = `donutFade-${(resetKey || label).replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const renderRow = (d: CategoryStat, key: React.Key, interactive: boolean) => (
    <TouchableOpacity
      key={key}
      activeOpacity={interactive && onPressItem ? 0.65 : 1}
      disabled={!interactive || !onPressItem}
      onPress={() => interactive && onPressItem?.(d)}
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
  );

  return (
    <View>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size}>
          <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={theme.border} strokeWidth={stroke} fill="none" />
            {sorted.map((d, i) => {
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
      <View style={{ marginTop: 16, minHeight: expanded ? undefined : COLLAPSED_LEGEND_MIN_HEIGHT }}>
        {visibleItems.map((d, i) => renderRow(d, `${d.name}-${i}`, true))}

        {peekItem && (
          <View style={styles.peekWrap}>
            <View pointerEvents="none" style={styles.peekItemFade}>
              {renderRow(peekItem, 'peek', false)}
            </View>
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Svg width="100%" height="100%" preserveAspectRatio="none">
                <Defs>
                  <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={theme.card} stopOpacity="0.18" />
                    <Stop offset="0.55" stopColor={theme.card} stopOpacity="0.82" />
                    <Stop offset="1" stopColor={theme.card} stopOpacity="1" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradId})`} />
              </Svg>
            </View>
            <View style={styles.expandOverlay}>
              <Pressable
                onPress={() => {
                  selection();
                  setExpanded(true);
                }}
                style={({ pressed }) => [
                  styles.expandPill,
                  {
                    backgroundColor: theme.card,
                    borderColor: theme.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text style={[styles.expandPillText, { color: theme.primary }]}>
                  Hiển thị đầy đủ (+{hiddenCount})
                </Text>
                <Ionicons name="chevron-down" size={14} color={theme.primary} />
              </Pressable>
            </View>
          </View>
        )}

        {expanded && hasMore && (
          <Pressable
            onPress={() => {
              selection();
              setExpanded(false);
            }}
            style={({ pressed }) => [
              styles.collapseBtn,
              { borderTopColor: theme.border, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.expandPillText, { color: theme.textSecondary }]}>Thu gọn</Text>
            <Ionicons name="chevron-up" size={14} color={theme.textSecondary} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  peekWrap: {
    height: 46,
    overflow: 'hidden',
    position: 'relative',
  },
  peekItemFade: {
    opacity: 0.45,
  },
  expandOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 2,
  },
  expandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  expandPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  collapseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 10,
    paddingBottom: 2,
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
