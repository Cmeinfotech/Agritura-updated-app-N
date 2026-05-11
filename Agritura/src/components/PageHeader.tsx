import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';

type Props = {
  title: string;
  onBack: () => void;
  subtitle?: string;
  rightSlot?: React.ReactNode;
};

export function PageHeader({title, onBack, subtitle, rightSlot}: Props) {
  const {t} = useI18n();
  const {colors} = useTheme();

  return (
    <View style={styles.wrap}>
      <TouchableOpacity style={[styles.backBtn, {backgroundColor: colors.surfaceSoft}]} onPress={onBack}>
        <MaterialCommunityIcons name="chevron-left" size={18} color={colors.primary} />
        <Text style={[styles.backText, {color: colors.primary}]}>{t('back')}</Text>
      </TouchableOpacity>

      <View style={styles.center}>
        <Text style={[styles.title, {color: colors.text}]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, {color: colors.textMuted}]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.right}>{rightSlot ?? <View style={styles.spacer} />}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44
  },
  backBtn: {
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EAF4EE'
  },
  backText: {fontWeight: '700', marginLeft: 2, flexShrink: 1},
  center: {flex: 1, alignItems: 'center', paddingHorizontal: 10, minWidth: 0},
  title: {fontSize: 20, fontWeight: '800', maxWidth: '100%'},
  subtitle: {marginTop: 1, fontSize: 12, maxWidth: '100%'},
  right: {minWidth: 70, alignItems: 'flex-end'},
  spacer: {width: 70}
});
