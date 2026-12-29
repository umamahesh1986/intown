import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, Dimensions } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuthStore } from '../store/authStore';
import { useNotificationStore } from '../store/notificationStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LoginRequiredModal } from './LoginRequiredModal';

const INTOWN_ORANGE = '#FF8A00'; 

// Step 1: Define the shape of a single Tab
interface TabItem {
  name: string;
  icon: string;
  link: string;
}

// Step 2: Define the props for the component
interface CommonBottomTabsProps {
  tabs: TabItem[];
}

// Define dashboard routes for each user type
const HOME_ROUTES: Record<string, string> = {
  user: '/user-dashboard',
  member: '/member-dashboard',
  merchant: '/merchant-dashboard',
  dual: '/dual-dashboard',
};

// All dashboard paths for checking if Home is active
const DASHBOARD_PATHS = [
  '/user-dashboard',
  '/member-dashboard',
  '/merchant-dashboard',
  '/dual-dashboard',
];

const LAST_DASHBOARD_KEY = 'last_visited_dashboard';

export default function CommonBottomTabs({ tabs }: CommonBottomTabsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isAuthenticated, isGuest } = useAuthStore();
  const notifItems = useNotificationStore((s) => s.items);
  const unreadFor = (link: string) => notifItems.filter((n) => !n.read && n.targetRoute === link).length;
  const [lastDashboard, setLastDashboard] = useState<string | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const insets = useSafeAreaInsets();

  // Load last visited dashboard on mount
  useEffect(() => {
    const loadLastDashboard = async () => {
      try {
        const saved = await AsyncStorage.getItem(LAST_DASHBOARD_KEY);
        if (saved) {
          setLastDashboard(saved);
        }
      } catch (error) {
        console.error('Error loading last dashboard:', error);
      }
    };
    loadLastDashboard();
  }, []);

  // Save current dashboard when on a dashboard page
  useEffect(() => {
    if (DASHBOARD_PATHS.includes(pathname)) {
      const saveDashboard = async () => {
        try {
          await AsyncStorage.setItem(LAST_DASHBOARD_KEY, pathname);
          setLastDashboard(pathname);
        } catch (error) {
          console.error('Error saving dashboard:', error);
        }
      };
      saveDashboard();
    }
  }, [pathname]);

  // Get the appropriate home route based on user type or last visited dashboard
  const getHomeRoute = (): string => {
    // First check if we have a last visited dashboard
    if (lastDashboard && DASHBOARD_PATHS.includes(lastDashboard)) {
      return lastDashboard;
    }

    // Check user type from auth store
    const userType = user?.userType?.toLowerCase();
    
    // Handle different user type variations
    if (userType === 'dual' || userType === 'in_dual' || userType === 'dual_user') {
      return '/dual-dashboard';
    }
    if (userType === 'merchant' || userType === 'in_merchant') {
      return '/merchant-dashboard';
    }
    if (userType === 'member' || userType === 'in_member' || userType === 'customer' || userType === 'in_customer') {
      return '/member-dashboard';
    }
    
    // Default to user-dashboard
    return '/user-dashboard';
  };

  // Check if current path is any dashboard (for Home tab active state)
  const isOnDashboard = DASHBOARD_PATHS.includes(pathname);
  const referralOnlyTab = tabs.length === 1 && tabs[0]?.name === 'Referral Rewards';

  const handleTabPress = (tab: TabItem) => {
    if (tab.name === 'Profile' && (isGuest || !isAuthenticated)) {
      setShowLoginModal(true);
      return;
    }
    if (tab.name === 'Home') {
      // For Home tab, route based on user type
      const homeRoute = getHomeRoute();
      router.push(homeRoute as any);
    } else {
      // For other tabs, use the defined link
      router.push(tab.link as any);
    }
  };

  const isTabActive = (tab: TabItem): boolean => {
    if (tab.name === 'Home') {
      // Home is active if we're on any dashboard
      return isOnDashboard;
    }
    return pathname === tab.link;
  };

  const bottomPadding = Platform.OS === 'ios' ? Math.max(insets.bottom, 20) : Math.max(insets.bottom, 12);

  return (
    <View style={[styles.footerContainer, referralOnlyTab && styles.referralFooterContainer, { paddingBottom: bottomPadding, height: 56 + bottomPadding }]}>
      {referralOnlyTab && <LinearGradient pointerEvents="none" colors={['#FF7300', '#F59E0B', '#D95700']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFillObject} />}
      <LoginRequiredModal
        isVisible={showLoginModal}
        onDismiss={() => setShowLoginModal(false)}
        message="Please log in to view your profile"
      />
      {tabs.map((tab: TabItem) => {
        const isActive = isTabActive(tab);
        
        // Fix: Explicitly cast the icon name to any for Ionicons compatibility
        const iconName = (isActive ? tab.icon : `${tab.icon}-outline`) as any;
        const unread = unreadFor(tab.link);

        return (
          <TouchableOpacity 
            key={tab.name} 
            style={[styles.tabItem, isActive && styles.tabItemActive]}
            onPress={() => handleTabPress(tab)}
            testID={`bottom-tab-${tab.name.toLowerCase()}`}
          >
            <View style={styles.iconWrap}>
              <Ionicons 
                name={iconName} 
                size={24} 
                color={referralOnlyTab ? '#FFFFFF' : isActive ? INTOWN_ORANGE : '#666'} 
              />
              {unread > 0 && (
                <View style={styles.tabBadge} testID={`bottom-tab-badge-${tab.name.toLowerCase()}`}>
                  <Text style={styles.tabBadgeText}>{unread > 9 ? '9+' : unread}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.tabLabel, { color: referralOnlyTab ? '#FFFFFF' : isActive ? INTOWN_ORANGE : '#666' }]}>
              {tab.name}
            </Text>
            {isActive && <View style={[styles.activeIndicator, referralOnlyTab && styles.referralActiveIndicator]} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  footerContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 253, 248, 0.98)',
    borderWidth: 1.5,
    borderColor: '#F2C28D',
    borderRadius: 30,
    justifyContent: 'space-around',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 8,
    elevation: 12,
    shadowColor: '#A84D16',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
  },
  referralFooterContainer: {
    backgroundColor: 'transparent',
    borderColor: '#FFD36B',
    borderWidth: 2,
    overflow: 'hidden',
    shadowColor: '#B14E00',
  },
  tabItem: { alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: 48 },
  tabItemActive: { transform: [{ translateY: -1 }] },
  activeIndicator: { width: 42, height: 4, borderRadius: 2, backgroundColor: INTOWN_ORANGE, marginTop: 3 },
  referralActiveIndicator: { backgroundColor: '#FFE38A' },
  iconWrap: { position: 'relative' },
  tabBadge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: '#D32F2F',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', lineHeight: 12 },
  tabLabel: { fontSize: 11, marginTop: 4, fontWeight: '800' }
});
