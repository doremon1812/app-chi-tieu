import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';

export default function KeyboardDoneButton({ accentColor }: { accentColor?: string }) {
  const { theme } = useApp();
  const [kbHeight, setKbHeight] = useState(0);

  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEv, (e) => setKbHeight(e.endCoordinates.height));
    const s2 = Keyboard.addListener(hideEv, () => setKbHeight(0));
    const s3 = Keyboard.addListener('keyboardDidShow', (e) => setKbHeight(e.endCoordinates.height));
    const s4 = Keyboard.addListener('keyboardDidHide', () => setKbHeight(0));
    return () => {
      s1.remove();
      s2.remove();
      s3.remove();
      s4.remove();
    };
  }, []);

  if (kbHeight <= 0) return null;

  const bg = accentColor ?? theme.primary;

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        right: 16,
        bottom: kbHeight + 12,
        zIndex: 9999,
      }}
    >
      <TouchableOpacity
        onPress={() => Keyboard.dismiss()}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Hoàn thành nhập"
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: bg,
          shadowOpacity: 0.28,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 3 },
          elevation: 8,
        }}
      >
        <Ionicons name="checkmark" size={26} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}
