import React from 'react';
import {Platform, SafeAreaView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';

export type TabKey = 'home' | 'wishlist' | 'category' | 'cart' | 'profile';

type Props = {
  active: TabKey;
  onChange: (tab: TabKey) => void;
  bottomInset?: number;
};

const tabs: Array<{key: TabKey; activeIcon: string; inactiveIcon: string; label: string}> = [
  {key: 'home', activeIcon: 'home', inactiveIcon: 'home-outline', label: 'home'},
  {key: 'wishlist', activeIcon: 'heart', inactiveIcon: 'heart-outline', label: 'wishlist'},
  {key: 'category', activeIcon: 'view-grid', inactiveIcon: 'view-grid-outline', label: 'category'},
  {
    key: 'profile',
    activeIcon: 'account-circle',
    inactiveIcon: 'account-circle-outline',
    label: 'profile'
  }
];

export function BottomTabs({active, onChange, bottomInset = 0}: Props) {
  const {t} = useI18n();
  const {colors} = useTheme();

  return (
    <SafeAreaView style={[styles.safeArea, {backgroundColor: colors.surface}]}>
      <View
        style={[
          styles.wrap,
          {
            borderTopColor: colors.border,
            backgroundColor: colors.surface,
            paddingTop: Platform.OS === 'ios' ? 8 : 10,
            paddingBottom: Platform.OS === 'ios' ? 0 : 12 + bottomInset
          }
        ]}>
        {tabs.map(tab => (
          <TouchableOpacity key={tab.key} style={styles.item} onPress={() => onChange(tab.key)} activeOpacity={0.85}>
            <View
              style={[
                styles.iconWrap,
                active === tab.key ? {backgroundColor: colors.surfaceSoft} : undefined
              ]}>
              <MaterialCommunityIcons
                name={active === tab.key ? tab.activeIcon : tab.inactiveIcon}
                size={22}
                style={[styles.icon, {color: active === tab.key ? colors.primary : colors.icon}]}
              />
            </View>
            <Text
              style={[styles.label, {color: active === tab.key ? colors.primary : colors.icon}, active === tab.key ? styles.active : undefined]}
              numberOfLines={1}>
              {t(tab.label)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    backgroundColor: '#FFFFFF'
  },
  wrap: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopWidth: 0.5
  },
  item: {alignItems: 'center', flex: 1, minWidth: 0},
  iconWrap: {
    width: 36,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center'
  },
  icon: {},
  label: {
    fontSize: 12,
    marginTop: 2,
    maxWidth: '100%',
    textAlign: 'center',
    flexShrink: 1
  },
  active: {fontWeight: '700'}
});
