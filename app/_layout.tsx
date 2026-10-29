import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View, Text } from 'react-native';
import { useMqttConnection } from '@/hooks/useMqttConnection';
import { useTheme } from '@/hooks/useTheme';
import '../global.css';

/**
 * MqttProvider — Renders once at the root to bootstrap the MQTT connection.
 * This is the single location that calls useMqttConnection(); all children
 * benefit from the live connection.
 */
function MqttProvider({ children }: { children: React.ReactNode }) {
  useMqttConnection();
  return <>{children}</>;
}

export default function RootLayout() {
  const { isDark, colors } = useTheme();

  return (
    <MqttProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: colors.tabBar,
            borderTopColor: colors.tabBarBorder,
            borderTopWidth: 1,
            paddingBottom: 8,
            paddingTop: 8,
            height: 64,
          },
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.tabBarInactive,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600',
            marginTop: 2,
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Dashboard',
            tabBarIcon: ({ color }) => (
              <View style={{ alignItems: 'center' }}>
                <Text style={{ fontSize: 20, color }}>🏠</Text>
              </View>
            ),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Settings',
            tabBarIcon: ({ color }) => (
              <View style={{ alignItems: 'center' }}>
                <Text style={{ fontSize: 20, color }}>⚙️</Text>
              </View>
            ),
          }}
        />
      </Tabs>
    </MqttProvider>
  );
}
