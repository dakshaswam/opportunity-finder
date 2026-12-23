import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { AppProvider, useApp } from './src/state/AppContext';
import { RootStackParamList } from './src/navigation';
import { colors } from './src/theme';
import FeedScreen from './src/screens/FeedScreen';
import CompetitionDetailScreen from './src/screens/CompetitionDetailScreen';
import ProgramsScreen from './src/screens/ProgramsScreen';
import OpportunityDetailScreen from './src/screens/OpportunityDetailScreen';
import ReminderSetup from './src/components/ReminderSetup';
import ReminderToast from './src/components/ReminderToast';
import TeamsScreen from './src/screens/TeamsScreen';
import ProfileScreen from './src/screens/ProfileScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();

/** Competitions and Programs are always there; Teams and Profile need a profile (sign-in step). */
function Tabs() {
  const { profile } = useApp();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: colors.accent,
        headerTitleStyle: { fontWeight: '700' },
        tabBarIcon: ({ color, size, focused }) => {
          const icons = { Feed: 'trophy', Programs: 'rocket', Teams: 'people', Profile: 'person-circle' } as const;
          const base = icons[route.name as keyof typeof icons] ?? 'ellipse';
          return <Ionicons name={focused ? base : `${base}-outline`} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Feed" component={FeedScreen} options={{ title: 'Competitions', headerShown: false }} />
      <Tab.Screen name="Programs" component={ProgramsScreen} options={{ title: 'Programs', headerShown: false }} />
      {profile ? (
        <>
          <Tab.Screen name="Teams" component={TeamsScreen} options={{ title: 'My Teams' }} />
          <Tab.Screen name="Profile" component={ProfileScreen} />
        </>
      ) : null}
    </Tab.Navigator>
  );
}

function Root() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
      <Stack.Screen
        name="Competition"
        component={CompetitionDetailScreen}
        options={{ title: '', headerTintColor: colors.accent }}
      />
      <Stack.Screen
        name="Opportunity"
        component={OpportunityDetailScreen}
        options={{ title: '', headerTintColor: colors.accent }}
      />
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <NavigationContainer>
          <Root />
          <ReminderSetup />
          <ReminderToast />
        </NavigationContainer>
      </AppProvider>
    </SafeAreaProvider>
  );
}
