import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  AccessibilityActionEvent,
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TransactionWithDetails } from '../types';
import { useApp } from '../context/AppContext';
import { getTypeColor } from '../constants/theme';
import { formatVND } from '../utils/format';
import { selection } from '../utils/haptics';

export interface TransactionItemProps {
  tx: TransactionWithDetails;
  onPress?: () => void;
  onDuplicate?: (tx: TransactionWithDetails) => void;
  onDelete?: (tx: TransactionWithDetails) => void;
  onSwipeStart?: () => void;
  onSwipeEnd?: () => void;
}

const ACTION_WIDTH = 88;
const OPEN_THRESHOLD = 44;
const FULL_DUP_THRESHOLD = 130;
const FULL_DUP_VELOCITY = 0.85;
const FULL_DUP_MIN_DX = 40;
const MAX_RIGHT_DX = 145;
const MIN_LEFT_DX = -110;

interface OpenRowHandle {
  close: () => void;
}

let activeOpenRow: OpenRowHandle | null = null;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

const TransactionRowContent = memo(function TransactionRowContent({
  tx,
  onPress,
  backgroundColor,
}: {
  tx: TransactionWithDetails;
  onPress?: () => void;
  backgroundColor?: string;
}) {
  const { theme } = useApp();
  const typeColor = getTypeColor(theme);
  const isTransfer = tx.type === 'transfer';
  const color = tx.category_color ?? typeColor[tx.type];
  const icon = (tx.category_icon ?? (isTransfer ? 'swap-horizontal' : 'ellipsis-horizontal')) as any;
  const catName = tx.category_name ?? (isTransfer ? 'Chuyển tiền' : 'Chưa phân loại');
  const trimmedNote = tx.note?.trim() ?? '';

  const title = trimmedNote || catName;
  const baseSub = isTransfer
    ? `${tx.wallet_name} → ${tx.to_wallet_name ?? '?'}`
    : trimmedNote
      ? catName
      : tx.wallet_name;
  const subParts = [baseSub, tx.time].filter(Boolean);

  const amountColor = typeColor[tx.type];
  const sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '';
  const formattedAmount = sign ? `${sign} ${formatVND(tx.amount)}` : formatVND(tx.amount);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        backgroundColor ? { backgroundColor } : undefined,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: color + '1E' }]}>
        <Ionicons name={icon} size={21} color={color} />
      </View>
      <View style={styles.content}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
          {subParts.join('  •  ')}
        </Text>
      </View>
      <View style={styles.right}>
        <Text style={[styles.amount, { color: amountColor }]}>
          {formattedAmount}
        </Text>
        {isTransfer && tx.fee > 0 && (
          <View style={[styles.feeBadge, { backgroundColor: theme.warning + '22' }]}>
            <Text style={[styles.feeText, { color: theme.warning }]}>Phí {formatVND(tx.fee)}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
});

const SwipeableTransactionItem = memo(function SwipeableTransactionItem({
  tx,
  onPress,
  onDuplicate,
  onDelete,
  onSwipeStart,
  onSwipeEnd,
}: TransactionItemProps) {
  const { theme } = useApp();
  const translateX = useRef(new Animated.Value(0)).current;
  const openOffsetRef = useRef(0);
  const startOffsetRef = useRef(0);
  const hapticFiredRef = useRef(false);
  const dupGuardRef = useRef(false);
  const delGuardRef = useRef(false);
  const dupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const delTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep latest props in refs so PanResponder never reads stale closures
  const txRef = useRef(tx);
  txRef.current = tx;
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;
  const onDuplicateRef = useRef(onDuplicate);
  onDuplicateRef.current = onDuplicate;
  const onDeleteRef = useRef(onDelete);
  onDeleteRef.current = onDelete;
  const onSwipeStartRef = useRef(onSwipeStart);
  onSwipeStartRef.current = onSwipeStart;
  const onSwipeEndRef = useRef(onSwipeEnd);
  onSwipeEndRef.current = onSwipeEnd;

  const rowHandleRef = useRef<OpenRowHandle | null>(null);

  const animateClose = useCallback(
    (quick = false) => {
      if (activeOpenRow === rowHandleRef.current) {
        activeOpenRow = null;
      }
      openOffsetRef.current = 0;
      if (quick) {
        Animated.timing(translateX, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }).start();
      } else {
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 4,
          speed: 20,
        }).start();
      }
    },
    [translateX],
  );

  if (!rowHandleRef.current) {
    rowHandleRef.current = {
      close: () => animateClose(false),
    };
  } else {
    rowHandleRef.current.close = () => animateClose(false);
  }

  const animateOpen = useCallback(
    (target: number) => {
      if (activeOpenRow && activeOpenRow !== rowHandleRef.current) {
        activeOpenRow.close();
      }
      activeOpenRow = rowHandleRef.current;
      openOffsetRef.current = target;
      Animated.spring(translateX, {
        toValue: target,
        useNativeDriver: true,
        bounciness: 4,
        speed: 18,
      }).start();
    },
    [translateX],
  );

  const triggerDuplicate = useCallback(() => {
    const fn = onDuplicateRef.current;
    if (!fn || dupGuardRef.current) return;
    dupGuardRef.current = true;
    animateClose(false);
    fn(txRef.current);
    if (dupTimerRef.current) clearTimeout(dupTimerRef.current);
    dupTimerRef.current = setTimeout(() => {
      dupGuardRef.current = false;
      dupTimerRef.current = null;
    }, 400);
  }, [animateClose]);

  const triggerDelete = useCallback(() => {
    const fn = onDeleteRef.current;
    if (!fn || delGuardRef.current) return;
    delGuardRef.current = true;
    animateClose(true);
    fn(txRef.current);
    if (delTimerRef.current) clearTimeout(delTimerRef.current);
    delTimerRef.current = setTimeout(() => {
      delGuardRef.current = false;
      delTimerRef.current = null;
    }, 400);
  }, [animateClose]);

  const swipingRef = useRef(false);
  const justSwipedRef = useRef(false);
  const justSwipedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleClearJustSwiped = useCallback(() => {
    justSwipedRef.current = true;
    if (justSwipedTimerRef.current) clearTimeout(justSwipedTimerRef.current);
    justSwipedTimerRef.current = setTimeout(() => {
      justSwipedRef.current = false;
      justSwipedTimerRef.current = null;
    }, 180);
  }, []);

  useEffect(() => {
    return () => {
      if (swipingRef.current) {
        swipingRef.current = false;
        onSwipeEndRef.current?.();
      }
      if (activeOpenRow === rowHandleRef.current) {
        activeOpenRow = null;
      }
      if (dupTimerRef.current) clearTimeout(dupTimerRef.current);
      if (delTimerRef.current) clearTimeout(delTimerRef.current);
      if (justSwipedTimerRef.current) clearTimeout(justSwipedTimerRef.current);
    };
  }, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_evt, gs) => {
        const absDx = Math.abs(gs.dx);
        const absDy = Math.abs(gs.dy);
        if (!(absDx > 10 && absDx > 2 * absDy)) return false;

        // If closed, only capture if the drag direction has an available action
        if (openOffsetRef.current === 0) {
          if (gs.dx > 0 && !onDuplicateRef.current) return false;
          if (gs.dx < 0 && !onDeleteRef.current) return false;
        }
        return true;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        swipingRef.current = true;
        justSwipedRef.current = true;
        if (justSwipedTimerRef.current) {
          clearTimeout(justSwipedTimerRef.current);
          justSwipedTimerRef.current = null;
        }
        onSwipeStartRef.current?.();
        if (activeOpenRow && activeOpenRow !== rowHandleRef.current) {
          activeOpenRow.close();
        }
        translateX.stopAnimation();
        startOffsetRef.current = openOffsetRef.current;
        hapticFiredRef.current = false;
      },
      onPanResponderMove: (_evt, gs) => {
        const minLeft = onDeleteRef.current ? MIN_LEFT_DX : 0;
        const maxRight = onDuplicateRef.current ? MAX_RIGHT_DX : 0;
        const next = clamp(startOffsetRef.current + gs.dx, minLeft, maxRight);
        translateX.setValue(next);

        if (onDuplicateRef.current) {
          if (next >= FULL_DUP_THRESHOLD && !hapticFiredRef.current) {
            hapticFiredRef.current = true;
            selection();
          } else if (next < FULL_DUP_THRESHOLD - 12 && hapticFiredRef.current) {
            hapticFiredRef.current = false;
          }
        }
      },
      onPanResponderRelease: (_evt, gs) => {
        swipingRef.current = false;
        scheduleClearJustSwiped();
        onSwipeEndRef.current?.();
        const minLeft = onDeleteRef.current ? MIN_LEFT_DX : 0;
        const maxRight = onDuplicateRef.current ? MAX_RIGHT_DX : 0;
        const finalX = clamp(startOffsetRef.current + gs.dx, minLeft, maxRight);

        if (
          onDuplicateRef.current &&
          (finalX >= FULL_DUP_THRESHOLD ||
            (startOffsetRef.current >= 0 &&
              gs.vx > FULL_DUP_VELOCITY &&
              gs.dx > FULL_DUP_MIN_DX))
        ) {
          if (!hapticFiredRef.current) {
            selection();
          }
          triggerDuplicate();
          return;
        }

        if (onDuplicateRef.current && finalX > OPEN_THRESHOLD) {
          animateOpen(ACTION_WIDTH);
          return;
        }

        if (onDeleteRef.current && finalX < -OPEN_THRESHOLD) {
          animateOpen(-ACTION_WIDTH);
          return;
        }

        animateClose(false);
      },
      onPanResponderTerminate: (_evt, gs) => {
        swipingRef.current = false;
        scheduleClearJustSwiped();
        onSwipeEndRef.current?.();
        const minLeft = onDeleteRef.current ? MIN_LEFT_DX : 0;
        const maxRight = onDuplicateRef.current ? MAX_RIGHT_DX : 0;
        const finalX = clamp(startOffsetRef.current + gs.dx, minLeft, maxRight);

        if (onDuplicateRef.current && finalX > OPEN_THRESHOLD) {
          animateOpen(ACTION_WIDTH);
        } else if (onDeleteRef.current && finalX < -OPEN_THRESHOLD) {
          animateOpen(-ACTION_WIDTH);
        } else {
          animateClose(false);
        }
      },
    }),
  ).current;

  const handleRowPress = useCallback(() => {
    if (justSwipedRef.current) return;
    if (openOffsetRef.current !== 0) {
      animateClose(false);
      return;
    }
    if (activeOpenRow && activeOpenRow !== rowHandleRef.current) {
      activeOpenRow.close();
    }
    onPressRef.current?.();
  }, [animateClose]);

  const accessibilityActions = useMemo(() => {
    const actions: { name: string; label: string }[] = [];
    if (onDuplicate) actions.push({ name: 'duplicate', label: 'Nhân đôi' });
    if (onDelete) actions.push({ name: 'delete', label: 'Xóa' });
    return actions;
  }, [onDuplicate, onDelete]);

  const handleAccessibilityAction = useCallback(
    (event: AccessibilityActionEvent) => {
      if (event.nativeEvent.actionName === 'duplicate') {
        triggerDuplicate();
      } else if (event.nativeEvent.actionName === 'delete') {
        triggerDelete();
      }
    },
    [triggerDuplicate, triggerDelete],
  );

  return (
    <View
      style={styles.swipeContainer}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={handleAccessibilityAction}
    >
      {onDuplicate && (
        <View style={[styles.leftBackdrop, { backgroundColor: theme.primary }]}>
          <Pressable
            onPress={triggerDuplicate}
            accessibilityRole="button"
            accessibilityLabel="Nhân đôi giao dịch"
            style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed]}
          >
            <Ionicons name="copy-outline" size={20} color="#fff" />
            <Text style={styles.actionText}>Nhân đôi</Text>
          </Pressable>
        </View>
      )}

      {onDelete && (
        <View style={[styles.rightBackdrop, { backgroundColor: theme.expense }]}>
          <Pressable
            onPress={triggerDelete}
            accessibilityRole="button"
            accessibilityLabel="Xóa giao dịch"
            style={({ pressed }) => [styles.actionButton, pressed && styles.actionPressed]}
          >
            <Ionicons name="trash-outline" size={20} color="#fff" />
            <Text style={styles.actionText}>Xóa</Text>
          </Pressable>
        </View>
      )}

      <Animated.View
        style={[
          styles.foreground,
          { backgroundColor: theme.card, transform: [{ translateX }] },
        ]}
        {...panResponder.panHandlers}
      >
        <TransactionRowContent
          tx={tx}
          onPress={handleRowPress}
          backgroundColor={theme.card}
        />
      </Animated.View>
    </View>
  );
});

const TransactionItem = memo(function TransactionItem(props: TransactionItemProps) {
  if (!props.onDuplicate && !props.onDelete) {
    return <TransactionRowContent tx={props.tx} onPress={props.onPress} />;
  }
  return <SwipeableTransactionItem {...props} />;
});

const styles = StyleSheet.create({
  swipeContainer: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 12,
  },
  leftBackdrop: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: MAX_RIGHT_DX + 8,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  rightBackdrop: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: Math.abs(MIN_LEFT_DX) + 8,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  actionButton: {
    width: ACTION_WIDTH,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  actionPressed: {
    opacity: 0.78,
  },
  actionText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 11,
  },
  foreground: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
  },
  pressed: {
    opacity: 0.65,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  content: {
    flex: 1,
    marginRight: 10,
  },
  title: {
    fontWeight: '700',
    fontSize: 15,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 3,
  },
  right: {
    alignItems: 'flex-end',
  },
  amount: {
    fontWeight: '700',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  feeBadge: {
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 3,
  },
  feeText: {
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});

export default TransactionItem;
