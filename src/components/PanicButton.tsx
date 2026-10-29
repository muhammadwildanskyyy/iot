/**
 * PanicButton — Hold-to-activate buzzer button
 *
 * Dumb component: fires onPressIn / onPressOut callbacks.
 * Uses React Native's Pressable for accurate gesture tracking.
 */

import React, { useRef } from 'react';
import { View, Text, Pressable, Animated } from 'react-native';

interface PanicButtonProps {
  onPressIn:  () => void;
  onPressOut: () => void;
}

export const PanicButton: React.FC<PanicButtonProps> = ({ onPressIn, onPressOut }) => {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scale, { toValue: 0.94, useNativeDriver: true }).start();
    onPressIn();
  };

  const handlePressOut = () => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true }).start();
    onPressOut();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        className="rounded-2xl overflow-hidden"
        style={({ pressed }) => ({
          opacity: pressed ? 0.9 : 1,
        })}
      >
        <View
          className="items-center justify-center py-5 rounded-2xl"
          style={{
            backgroundColor: '#7f1d1d',
            borderWidth: 2,
            borderColor: '#dc2626',
            shadowColor: '#dc2626',
            shadowOpacity: 0.5,
            shadowRadius: 16,
            elevation: 12,
          }}
        >
          {/* Glow ring */}
          <View
            className="absolute inset-0 rounded-2xl opacity-20"
            style={{ backgroundColor: '#ef4444' }}
          />

          <Text className="text-4xl mb-1">🚨</Text>
          <Text className="text-white text-lg font-black tracking-widest uppercase">
            PANIC / ALARM
          </Text>
          <Text className="text-red-400 text-xs mt-1 font-medium">
            Hold to activate buzzer
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
};
