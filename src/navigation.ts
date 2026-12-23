import { NativeStackNavigationProp } from '@react-navigation/native-stack';

export type RootStackParamList = {
  Onboarding: undefined;
  Tabs: undefined;
  Competition: { id: string };
  Opportunity: { id: string };
};

export type RootNav = NativeStackNavigationProp<RootStackParamList>;
