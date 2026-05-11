import React from 'react';
import {
  Dimensions,
  FlatList,
  Platform,
  RefreshControl,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View
} from 'react-native';
import {PageHeader} from '../components/PageHeader';
import {useI18n} from '../context/LanguageContext';
import {useNotifications} from '../context/NotificationContext';
import {useTheme} from '../context/ThemeContext';
import {formatDateTime} from '../utils/locale';

type Props = {
  onBack?: () => void;
};

export function NotificationsScreen({onBack}: Props) {
  const {t} = useI18n();
  const {colors} = useTheme();
  const {campaigns, unreadCount, loading, refresh, markRead, markAllRead, isUnread} = useNotifications();
  const {height: windowHeight} = useWindowDimensions();
  const androidTopInset = Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(Dimensions.get('screen').height - windowHeight - androidTopInset, 0)
      : 0;

  return (
    <SafeAreaView
      style={[
        styles.container,
        {backgroundColor: colors.background},
        Platform.OS === 'android'
          ? {paddingTop: androidTopInset, paddingBottom: androidBottomInset}
          : null
      ]}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} translucent={false} />
      {onBack ? (
        <PageHeader title={t('notifications')} onBack={onBack} />
      ) : (
        <View style={styles.header}>
          <Text style={[styles.title, {color: colors.text}]}>{t('notifications')}</Text>
          {unreadCount > 0 ? (
            <TouchableOpacity
              style={[styles.markReadBtn, {borderColor: colors.border, backgroundColor: colors.surface}]}
              onPress={() => markAllRead().catch(() => {})}>
              <Text style={[styles.markReadText, {color: colors.primary}]}>{t('markRead')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}

      <FlatList
        data={campaigns}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.listContent, {paddingBottom: 24 + androidBottomInset}]}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => refresh().catch(() => {})} />}
        showsVerticalScrollIndicator={false}
        renderItem={({item}) => {
          const unread = isUnread(item.id);
          return (
            <TouchableOpacity
              style={[
                styles.card,
                {borderColor: colors.border, backgroundColor: colors.surface},
                unread ? styles.cardUnread : undefined
              ]}
              onPress={() => markRead(item.id).catch(() => {})}>
              <View style={styles.cardTop}>
                <Text style={[styles.cardTitle, {color: colors.text}]} numberOfLines={1}>
                  {item.title}
                </Text>
                {unread ? <View style={styles.dot} /> : null}
              </View>
              <Text style={[styles.cardBody, {color: colors.textMuted}]} numberOfLines={3}>
                {item.body}
              </Text>
              {item.createdAt ? (
                <Text style={[styles.time, {color: colors.textMuted}]}>{formatDateTime(item.createdAt)}</Text>
              ) : null}
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={<Text style={[styles.empty, {color: colors.textMuted}]}>{t('noNotifications')}</Text>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F6F8F3'},
  header: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  title: {fontSize: 24, fontWeight: '800'},
  markReadBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C7DACD',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  markReadText: {fontWeight: '700', fontSize: 12},
  listContent: {paddingHorizontal: 14, paddingBottom: 24},
  card: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D8E5DD',
    backgroundColor: '#FFFFFF',
    padding: 12,
    marginBottom: 10
  },
  cardUnread: {borderColor: '#B7D7C4', backgroundColor: '#ECF8F1'},
  cardTop: {flexDirection: 'row', alignItems: 'center'},
  cardTitle: {flex: 1, fontWeight: '800'},
  dot: {width: 8, height: 8, borderRadius: 4, backgroundColor: '#1D7A43', marginLeft: 8},
  cardBody: {marginTop: 6, lineHeight: 20},
  time: {marginTop: 8, fontSize: 11},
  empty: {textAlign: 'center', marginTop: 28}
});
