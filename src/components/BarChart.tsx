import React from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { useApp } from '../context/AppContext';
import { formatShortVND } from '../utils/format';

export interface BarGroup {
  label: string;
  values: number[]; // 1 hoặc 2 giá trị mỗi nhóm
}

interface Props {
  groups: BarGroup[];
  seriesColors: string[];
  height?: number;
  showEvery?: number; // hiện nhãn mỗi n cột
  legend?: string[];
}

export default function BarChart({ groups, seriesColors, height = 180, showEvery = 1, legend }: Props) {
  const { theme } = useApp();
  const { width: sw } = useWindowDimensions();
  const width = sw - 64;
  const padL = 40;
  const padB = 22;
  const padT = 8;
  const chartH = height - padB - padT;
  const chartW = width - padL;
  const max = Math.max(1, ...groups.flatMap((g) => g.values));
  const slot = chartW / Math.max(1, groups.length);
  const series = seriesColors.length;
  const barW = Math.max(2, Math.min(24, (slot * 0.7) / series));

  const hasData = groups.some((g) => g.values.some((v) => v > 0));
  if (!hasData) {
    return (
      <View style={{ alignItems: 'center', paddingVertical: 24 }}>
        <Text style={{ color: theme.textSecondary }}>Chưa có dữ liệu ✨</Text>
      </View>
    );
  }

  return (
    <View>
      {legend && (
        <View style={{ flexDirection: 'row', marginBottom: 8 }}>
          {legend.map((l, i) => (
            <View
              key={l}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                marginRight: 12,
                backgroundColor: theme.cardSoft,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 12,
              }}
            >
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: seriesColors[i], marginRight: 6 }} />
              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '600' }}>{l}</Text>
            </View>
          ))}
        </View>
      )}
      <Svg width={width} height={height}>
        {[0, 0.5, 1].map((f) => {
          const y = padT + chartH * (1 - f);
          return (
            <React.Fragment key={f}>
              <Line x1={padL} x2={width} y1={y} y2={y} stroke={theme.border} strokeWidth={1} />
              <SvgText x={padL - 4} y={y + 3} fontSize={9} fill={theme.textSecondary} textAnchor="end">
                {formatShortVND(max * f)}
              </SvgText>
            </React.Fragment>
          );
        })}
        {groups.map((g, gi) => {
          const groupW = barW * series;
          const x0 = padL + gi * slot + (slot - groupW) / 2;
          return (
            <React.Fragment key={gi}>
              {g.values.map((v, si) => {
                const h = (v / max) * chartH;
                return (
                  <Rect
                    key={si}
                    x={x0 + si * barW}
                    y={padT + chartH - h}
                    width={barW - (series > 1 ? 1 : 0)}
                    height={h}
                    rx={Math.min(5, barW / 2)}
                    fill={seriesColors[si]}
                  />
                );
              })}
              {gi % showEvery === 0 && (
                <SvgText x={padL + gi * slot + slot / 2} y={height - 6} fontSize={9} fill={theme.textSecondary} textAnchor="middle">
                  {g.label}
                </SvgText>
              )}
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}
