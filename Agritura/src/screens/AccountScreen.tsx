import React, {useEffect, useMemo, useState} from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import CountryPicker, {
  CountryCode,
  Country,
} from 'react-native-country-picker-modal';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useAuth} from '../context/AuthContext';
import {useI18n} from '../context/LanguageContext';
import {useNotifications} from '../context/NotificationContext';
import {useTheme} from '../context/ThemeContext';
import {useKeyboardAwareScroll} from '../hooks/useKeyboardAwareScroll';
import type {Lang} from '../i18n/translations';

type Props = {
  onGoLogin: () => void;
  onGoSignup: () => void;
  onOpenAddresses: () => void;
  onOpenOrders: () => void;
  onOpenNotifications: () => void;
  onOpenCustomerService: () => void;
  onOpenPolicy: (type: 'privacy' | 'terms' | 'refund' | 'shipping') => void;
};
type ProfileErrors = {
  firstName?: string;
  lastName?: string;
  phone?: string;
};

const langs: Array<{code: Lang; label: string; flag: string}> = [
  {code: 'it', label: 'italian', flag: '🇮🇹'},
  {code: 'de', label: 'german', flag: '🇩🇪'},
  {code: 'en', label: 'english', flag: '🇬🇧'},
];

export function AccountScreen({
  onGoLogin,
  onGoSignup,
  onOpenAddresses,
  onOpenOrders,
  onOpenNotifications,
  onOpenCustomerService,
  onOpenPolicy,
}: Props) {
  const {customer, logout, refreshCustomer, updateProfile} = useAuth();
  const {lang, setLang, t} = useI18n();
  const {colors} = useTheme();
  const {unreadCount} = useNotifications();
  const {scrollRef} = useKeyboardAwareScroll(Platform.OS === 'ios' ? 72 : 48);
  const {scrollRef: modalScrollRef, scrollToFocusedInput} =
    useKeyboardAwareScroll(Platform.OS === 'ios' ? 72 : 48);
  const [savingProfile, setSavingProfile] = useState(false);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [profileFirstName, setProfileFirstName] = useState('');
  const [profileLastName, setProfileLastName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [countryCode, setCountryCode] = useState<CountryCode>('FR');
  const [callingCode, setCallingCode] = useState<string>('33');
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [selectedAuth, setSelectedAuth] = useState<'login' | 'signup'>('login');

  useEffect(() => {
    setProfileFirstName(customer?.firstName ?? '');
    setProfileLastName(customer?.lastName ?? '');
    setProfilePhone(customer?.phone ?? '');
  }, [customer?.firstName, customer?.lastName, customer?.phone]);

  const fullName =
    `${customer?.firstName ?? ''} ${customer?.lastName ?? ''}`.trim() ||
    t('profile');
  const initials = (
    `${customer?.firstName?.[0] ?? ''}${customer?.lastName?.[0] ?? ''}` || 'A'
  ).toUpperCase();

  const isProfileDirty = useMemo(
    () =>
      (customer?.firstName ?? '') !== profileFirstName ||
      (customer?.lastName ?? '') !== profileLastName ||
      (customer?.phone ?? '') !== profilePhone,
    [
      customer?.firstName,
      customer?.lastName,
      customer?.phone,
      profileFirstName,
      profileLastName,
      profilePhone,
    ],
  );
  const PHONE_REGEX = /^[0-9+\-\s]{7,15}$/;

  const onSaveProfile = async () => {
    let trimmedPhone = profilePhone.trim();
    if (trimmedPhone.length > 0 && !trimmedPhone.startsWith('+')) {
      trimmedPhone = `+${callingCode}${trimmedPhone}`;
    }

    const newErrors: ProfileErrors = {
      firstName: profileFirstName.trim() ? '' : t('firstNameRequired'),
      lastName: profileLastName.trim() ? '' : t('lastNameRequired'),
      phone: !trimmedPhone
        ? t('phoneRequired')
        : !PHONE_REGEX.test(trimmedPhone)
        ? t('invalidPhone')
        : '',
    };

    setErrors(newErrors);

    if (newErrors.firstName || newErrors.lastName || newErrors.phone) {
      return;
    }

    try {
      setSavingProfile(true);
      await updateProfile({
        firstName: profileFirstName.trim(),
        lastName: profileLastName.trim(),
        phone: trimmedPhone,
      });
      setIsEditProfileOpen(false);
      Alert.alert(t('profile'), t('profileUpdated'));
    } catch (error: any) {
      // catch (error: any) {
      //   Alert.alert(t('profileUpdateFailed'), error?.message ?? t('tryAgain'));
      // }
      const message = error?.message?.toLowerCase?.() || '';

      let phoneError = '';

      if (message.includes('phone')) {
        phoneError = t('invalidPhone');
      }

      if (phoneError) {
        setErrors(prev => ({
          ...prev,
          phone: phoneError,
        }));
        return;
      }

      Alert.alert(t('profileUpdateFailed'), error?.message ?? t('tryAgain'));
    } finally {
      setSavingProfile(false);
    }
  };
  const policyItems: Array<{
    type: 'privacy' | 'terms' | 'refund' | 'shipping';
    titleKey: string;
    subKey: string;
    icon: string;
  }> = [
    {
      type: 'refund',
      titleKey: 'returnPolicy',
      subKey: 'returnPolicySub',
      icon: 'refresh',
    },
    {
      type: 'privacy',
      titleKey: 'privacyPolicy',
      subKey: 'privacyPolicySub',
      icon: 'lock-outline',
    },
    {
      type: 'terms',
      titleKey: 'termsOfService',
      subKey: 'termsSub',
      icon: 'file-document-outline',
    },
    {
      type: 'shipping',
      titleKey: 'shipping',
      subKey: 'shippingSub',
      icon: 'truck-delivery-outline',
    },
  ];

  return (
    <ScrollView
      ref={scrollRef}
      style={[styles.container, {backgroundColor: colors.background}]}
      contentContainerStyle={styles.content}
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      keyboardShouldPersistTaps="handled">
      <View style={styles.inner}>
        <View style={styles.heroWrap}>
          <View style={styles.heroGlowA} />
          <View style={styles.heroGlowB} />
          <View style={styles.heroTop}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <View style={{flex: 1}}>
              <Text style={styles.heroName} numberOfLines={1}>
                {customer ? fullName : t('profile')}
              </Text>
              <Text style={styles.heroEmail} numberOfLines={1}>
                {customer?.email ?? t('account')}
              </Text>
            </View>
            {customer ? (
              <View style={styles.heroActions}>
                <TouchableOpacity
                  style={styles.heroIconBtn}
                  onPress={refreshCustomer}>
                  <MaterialCommunityIcons
                    name="refresh"
                    size={18}
                    color="#17492F"
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.heroIconBtn}
                  onPress={() => {
                    setProfileFirstName(customer.firstName ?? '');
                    setProfileLastName(customer.lastName ?? '');
                    setProfilePhone(customer.phone ?? '');
                    setErrors({});
                    setIsEditProfileOpen(true);
                  }}>
                  <MaterialCommunityIcons
                    name="pencil-outline"
                    size={18}
                    color="#17492F"
                  />
                </TouchableOpacity>
              </View>
            ) : null}
          </View>

          <View style={styles.langHead}>
            <Text style={styles.langTitle}>{t('language')}</Text>
            <View style={styles.langRow}>
              {langs.map(item => (
                <TouchableOpacity
                  key={item.code}
                  style={[
                    styles.langBtn,
                    lang === item.code ? styles.langBtnActive : undefined,
                  ]}
                  onPress={() => setLang(item.code)}>
                  <View style={styles.langPillRow}>
                    <Text style={styles.langFlag}>{item.flag}</Text>
                    <Text
                      style={[
                        styles.langText,
                        lang === item.code ? styles.langTextActive : undefined,
                      ]}>
                      {t(item.label)}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {!customer ? (
          <View style={styles.sectionCard}>
            <Text style={styles.subtitle}>{t('account')}</Text>

            <View style={styles.authList}>
              {/* Login Card */}
              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.authItemCard,
                  selectedAuth === 'login'
                    ? styles.authItemActive
                    : styles.authItemInactive,
                ]}
                onPress={() => {
                  setSelectedAuth('login');
                  setTimeout(onGoLogin, 150); // Slight delay to show the selection color change
                }}>
                <View
                  style={[
                    styles.authItemIconWrap,
                    selectedAuth === 'login'
                      ? styles.authItemIconWrapActive
                      : styles.authItemIconWrapInactive,
                  ]}>
                  <MaterialCommunityIcons
                    name="account-outline"
                    size={20}
                    color={selectedAuth === 'login' ? '#1D7A43' : '#1D7A43'}
                  />
                </View>
                <View style={styles.authItemContent}>
                  <Text
                    style={[
                      styles.authItemTitle,
                      {color: selectedAuth === 'login' ? '#FFFFFF' : '#1D7A43'},
                    ]}>
                    {t('login')}
                  </Text>
                  <Text
                    style={[
                      styles.authItemSub,
                      {color: selectedAuth === 'login' ? '#E4F1E9' : '#6B7F73'},
                    ]}>
                    {t('loginSub')}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={20}
                  color={selectedAuth === 'login' ? '#FFFFFF' : '#1D7A43'}
                />
              </TouchableOpacity>

              {/* Signup Card */}
              <TouchableOpacity
                activeOpacity={0.8}
                style={[
                  styles.authItemCard,
                  selectedAuth === 'signup'
                    ? styles.authItemActive
                    : styles.authItemInactive,
                ]}
                onPress={() => {
                  setSelectedAuth('signup');
                  setTimeout(onGoSignup, 150);
                }}>
                <View
                  style={[
                    styles.authItemIconWrap,
                    selectedAuth === 'signup'
                      ? styles.authItemIconWrapActive
                      : styles.authItemIconWrapInactive,
                  ]}>
                  <MaterialCommunityIcons
                    name="account-plus-outline"
                    size={20}
                    color={selectedAuth === 'signup' ? '#1D7A43' : '#1D7A43'}
                  />
                </View>
                <View style={styles.authItemContent}>
                  <Text
                    style={[
                      styles.authItemTitle,
                      {
                        color:
                          selectedAuth === 'signup' ? '#FFFFFF' : '#1D7A43',
                      },
                    ]}>
                    {t('signup')}
                  </Text>
                  <Text
                    style={[
                      styles.authItemSub,
                      {
                        color:
                          selectedAuth === 'signup' ? '#E4F1E9' : '#6B7F73',
                      },
                    ]}>
                    {t('signupSub')}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={20}
                  color={selectedAuth === 'signup' ? '#FFFFFF' : '#1D7A43'}
                />
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{t('profileInfo')}</Text>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t('firstName')}</Text>
                <Text style={styles.infoValue} numberOfLines={1}>
                  {customer.firstName || '-'}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t('lastName')}</Text>
                <Text style={styles.infoValue} numberOfLines={1}>
                  {customer.lastName || '-'}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t('email')}</Text>
                <Text style={styles.infoValue} numberOfLines={1}>
                  {customer.email || '-'}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t('phone')}</Text>
                <Text style={styles.infoValue} numberOfLines={1}>
                  {customer.phone || '-'}
                </Text>
              </View>
            </View>

            <View
              style={[styles.sectionCard, {backgroundColor: colors.surface}]}>
              <Text style={[styles.sectionTitle, {color: colors.text}]}>
                {t('accountActions')}
              </Text>
              <TouchableOpacity
                style={styles.navCard}
                onPress={onOpenAddresses}>
                <View style={styles.navCardLeft}>
                  <MaterialCommunityIcons
                    name="map-marker-outline"
                    size={20}
                    color="#1D7A43"
                  />
                  <View style={styles.navTextWrap}>
                    <Text style={styles.navTitle} numberOfLines={1}>
                      {t('savedAddresses')}
                    </Text>
                    <Text style={styles.navSub} numberOfLines={2}>
                      {t('manageAddresses')}
                    </Text>
                  </View>
                </View>
                <MaterialCommunityIcons
                  style={styles.navArrow}
                  name="chevron-right"
                  size={20}
                  color="#4A6457"
                />
              </TouchableOpacity>
              <TouchableOpacity style={styles.navCard} onPress={onOpenOrders}>
                <View style={styles.navCardLeft}>
                  <MaterialCommunityIcons
                    name="file-document-outline"
                    size={20}
                    color="#1D7A43"
                  />
                  <View style={styles.navTextWrap}>
                    <Text style={styles.navTitle} numberOfLines={1}>
                      {t('myOrders')}
                    </Text>
                    <Text style={styles.navSub} numberOfLines={2}>
                      {t('viewOrdersAndReorder')}
                    </Text>
                  </View>
                </View>
                <MaterialCommunityIcons
                  style={styles.navArrow}
                  name="chevron-right"
                  size={20}
                  color="#4A6457"
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.navCard}
                onPress={onOpenNotifications}>
                <View style={styles.navCardLeft}>
                  <View style={styles.notificationIconWrap}>
                    <MaterialCommunityIcons
                      name={
                        unreadCount > 0 ? 'bell-ring-outline' : 'bell-outline'
                      }
                      size={20}
                      color={unreadCount > 0 ? '#1D7A43' : '#8AA094'}
                    />
                    {unreadCount > 0 ? (
                      <View style={styles.notificationBadge}>
                        <Text style={styles.notificationBadgeText}>
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.navTextWrap}>
                    <Text style={styles.navTitle} numberOfLines={1}>
                      {t('notifications')}
                    </Text>
                    <Text style={styles.navSub} numberOfLines={2}>
                      {t('manageNotifications')}
                    </Text>
                  </View>
                </View>
                <MaterialCommunityIcons
                  style={styles.navArrow}
                  name="chevron-right"
                  size={20}
                  color="#4A6457"
                />
              </TouchableOpacity>
            </View>
            <View style={styles.policyCard}>
              {policyItems.map(item => (
                <TouchableOpacity
                  key={item.type}
                  style={styles.policyItem}
                  onPress={() => onOpenPolicy(item.type)}>
                  <View style={styles.policyIconContainer}>
                    <MaterialCommunityIcons
                      name={item.icon}
                      size={22}
                      color="#1A7A43"
                    />
                  </View>
                  <View style={styles.policyTextContainer}>
                    <Text style={styles.policyTitle}>{t(item.titleKey)}</Text>
                    <Text style={styles.policySubTitle}>{t(item.subKey)}</Text>
                  </View>
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={20}
                    color="#8AA094"
                  />
                </TouchableOpacity>
              ))}

              <TouchableOpacity
                style={styles.policyItem}
                onPress={onOpenCustomerService}>
                <View style={styles.policyIconContainer}>
                  <MaterialCommunityIcons
                    name="phone-outline"
                    size={22}
                    color="#1A7A43"
                  />
                </View>
                <View style={styles.policyTextContainer}>
                  <Text style={styles.policyTitle}>{t('customerservice')}</Text>
                  <Text style={styles.policySubTitle}>
                    {t('contactInfoSub')}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={20}
                  color="#8AA094"
                />
              </TouchableOpacity>

              {/* <TouchableOpacity
                style={[styles.policyItem, styles.policyItemLast]}
                onPress={() => onOpenPolicy('terms')}>
                <View style={styles.policyIconContainer}>
                  <MaterialCommunityIcons
                    name="briefcase-outline"
                    size={22}
                    color="#1A7A43"
                  />
                </View>
                <View style={styles.policyTextContainer}>
                  <Text style={styles.policyTitle}>{t('legalNotice')}</Text>
                  <Text style={styles.policySubTitle}>{t('legalNoticeSub')}</Text>
                </View>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={20}
                  color="#8AA094"
                />
              </TouchableOpacity> */}
            </View>

            <TouchableOpacity style={styles.secondaryButton} onPress={logout}>
              <Text style={styles.secondaryText}>{t('logout')}</Text>
            </TouchableOpacity>
          </>
        )}

        {customer ? (
          <Modal
            visible={isEditProfileOpen}
            transparent
            animationType="slide"
            onRequestClose={() => setIsEditProfileOpen(false)}>
            <KeyboardAvoidingView
              style={styles.modalBackdrop}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              keyboardVerticalOffset={Platform.OS === 'ios' ? 24 : 0}>
              <ScrollView
                ref={modalScrollRef}
                contentContainerStyle={styles.modalScrollContent}
                keyboardDismissMode={
                  Platform.OS === 'ios' ? 'interactive' : 'on-drag'
                }
                keyboardShouldPersistTaps="handled">
                <View style={styles.modalCard}>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>{t('editProfile')}</Text>
                    <TouchableOpacity
                      onPress={() => setIsEditProfileOpen(false)}
                      style={styles.modalCloseBtn}>
                      <MaterialCommunityIcons
                        name="close"
                        size={18}
                        color="#274B38"
                      />
                    </TouchableOpacity>
                  </View>
                  {/* <TextInput
                    style={styles.input}
                    value={profileFirstName}
                    onChangeText={setProfileFirstName}
                    onFocus={scrollToFocusedInput}
                    placeholder={t('firstName')}
                    placeholderTextColor="#7A8F84"
                  />
                  <TextInput
                    style={styles.input}
                    value={profileLastName}
                    onChangeText={setProfileLastName}
                    onFocus={scrollToFocusedInput}
                    placeholder={t('lastName')}
                    placeholderTextColor="#7A8F84"
                  />
                  <TextInput
                    style={styles.input}
                    value={customer.email}
                    editable={false}
                    onFocus={scrollToFocusedInput}
                    placeholder={t('email')}
                    placeholderTextColor="#7A8F84"
                  />
                  <TextInput
                    style={styles.input}
                    value={profilePhone}
                    onChangeText={setProfilePhone}
                    onFocus={scrollToFocusedInput}
                    placeholder={t('phone')}
                    placeholderTextColor="#7A8F84"
                    keyboardType="phone-pad"
                  /> */}
                  <TextInput
                    style={styles.input}
                    value={profileFirstName}
                    onChangeText={text => {
                      setProfileFirstName(text);
                      setErrors(prev => ({...prev, firstName: ''}));
                    }}
                    onFocus={scrollToFocusedInput}
                    placeholder={t('firstName')}
                    placeholderTextColor="#7A8F84"
                  />

                  {errors.firstName ? (
                    <Text style={styles.errorText}>{errors.firstName}</Text>
                  ) : null}

                  <TextInput
                    style={styles.input}
                    value={profileLastName}
                    onChangeText={text => {
                      setProfileLastName(text);
                      setErrors(prev => ({...prev, lastName: ''}));
                    }}
                    onFocus={scrollToFocusedInput}
                    placeholder={t('lastName')}
                    placeholderTextColor="#7A8F84"
                  />
                  {errors.lastName ? (
                    <Text style={styles.errorText}>{errors.lastName}</Text>
                  ) : null}

                  <TextInput
                    style={styles.input}
                    value={customer.email}
                    editable={false}
                    onFocus={scrollToFocusedInput}
                    placeholder={t('email')}
                    placeholderTextColor="#7A8F84"
                  />

                  <View style={styles.phoneInputWrap}>
                    <View style={styles.countryPickerBox}>
                      <Text style={styles.countryPickerLabel}>
                        Country code
                      </Text>
                      <CountryPicker
                        withFilter
                        withFlag
                        withCallingCode
                        withCallingCodeButton
                        withAlphaFilter
                        countryCode={countryCode}
                        onSelect={(country: Country) => {
                          setCountryCode(country.cca2 as CountryCode);
                          setCallingCode(country.callingCode[0] ?? '');
                        }}
                        containerButtonStyle={styles.countryPickerBtn}
                      />
                    </View>
                    <TextInput
                      style={[styles.input, styles.phoneInputFlex]}
                      value={profilePhone}
                      onChangeText={text => {
                        setProfilePhone(text);
                        setErrors(prev => ({...prev, phone: ''}));
                      }}
                      onFocus={scrollToFocusedInput}
                      placeholder={t('phone')}
                      placeholderTextColor="#7A8F84"
                      keyboardType="phone-pad"
                    />
                  </View>

                  {errors.phone ? (
                    <Text style={styles.errorText}>{errors.phone}</Text>
                  ) : null}

                  <TouchableOpacity
                    style={[
                      styles.primaryButton,
                      (!isProfileDirty || savingProfile) &&
                        styles.buttonDisabled,
                    ]}
                    disabled={!isProfileDirty || savingProfile}
                    onPress={onSaveProfile}>
                    <Text style={styles.primaryText}>
                      {savingProfile ? t('savingProfile') : t('saveProfile')}
                    </Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          </Modal>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#EFF4F0'},
  content: {padding: 16, paddingBottom: 24},
  inner: {width: '100%', maxWidth: 640, alignSelf: 'center'},
  heroWrap: {
    position: 'relative',
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#D3E3D9',
    backgroundColor: '#113522',
    padding: 14,
  },
  heroGlowA: {
    position: 'absolute',
    top: -18,
    right: -26,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#2A7A50',
  },
  heroGlowB: {
    position: 'absolute',
    bottom: -24,
    left: -18,
    width: 94,
    height: 94,
    borderRadius: 47,
    backgroundColor: '#1C5A3A',
  },
  heroTop: {flexDirection: 'row', alignItems: 'center'},
  heroActions: {flexDirection: 'row', marginLeft: 8},
  heroIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E4F3EA',
    marginLeft: 8,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DBF1E3',
    marginRight: 12,
  },
  avatarText: {fontSize: 20, fontWeight: '800', color: '#16472D'},
  heroName: {fontSize: 22, fontWeight: '800', color: '#FFFFFF', flexShrink: 1},
  heroEmail: {marginTop: 2, color: '#CFE7D9', fontSize: 13, flexShrink: 1},
  langHead: {marginTop: 14},
  langTitle: {fontWeight: '700', color: '#D4E9DD'},
  sectionTitle: {color: '#274B38', fontWeight: '700', fontSize: 16},
  sectionCard: {
    marginTop: 12,
    borderWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    shadowColor: '#102B1B',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 6},
    elevation: 3,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  navCard: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#DCE9E1',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 11,
    backgroundColor: '#FBFDFB',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  navCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  navTextWrap: {marginLeft: 10, flex: 1, minWidth: 0, paddingRight: 6},
  navTitle: {fontWeight: '700', color: '#163526'},
  navSub: {marginTop: 2, fontSize: 12, color: '#5D7669', flexShrink: 1},
  navArrow: {marginLeft: 8},
  notificationIconWrap: {
    position: 'relative',
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationBadge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D61F3A',
  },
  notificationBadgeText: {fontSize: 9, fontWeight: '800', color: '#FFFFFF'},
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
    rowGap: 6,
    columnGap: 6,
  },
  langPillRow: {flexDirection: 'row', alignItems: 'center'},
  langFlag: {fontSize: 15, marginRight: 6},
  langBtn: {
    borderWidth: 1,
    borderColor: '#5A9878',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginRight: 0,
    marginBottom: 0,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  langBtnActive: {backgroundColor: '#FFFFFF', borderColor: '#FFFFFF'},
  langText: {
    fontWeight: '700',
    color: '#E8F6EE',
    textTransform: 'uppercase',
    fontSize: 12,
  },
  langTextActive: {color: '#18472D'},
  subtitle: {marginTop: 6, color: '#495A50'},
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF4F0',
  },
  infoLabel: {
    color: '#5A7264',
    fontWeight: '600',
    flexShrink: 0,
    marginRight: 10,
  },
  infoValue: {
    color: '#193828',
    fontWeight: '700',
    flexShrink: 1,
    flex: 1,
    textAlign: 'right',
  },
  input: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#C8D8CE',
    borderRadius: 12,
    backgroundColor: '#F9FCFA',
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#183225',
  },
  phoneInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 4,
  },
  countryPickerBox: {
    borderWidth: 1,
    borderColor: '#C8D8CE',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    height: 48,
    justifyContent: 'center',
  },
  countryPickerLabel: {
    fontSize: 10,
    color: '#1D7A43',
    marginBottom: 0,
    fontWeight: '600',
  },
  countryPickerBtn: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  phoneInputFlex: {
    flex: 1,
    marginTop: 0,
    height: 48,
  },
  primaryButton: {
    marginTop: 14,
    backgroundColor: '#1A7A43',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryText: {color: '#FFFFFF', fontWeight: '800'},
  secondaryButton: {
    marginTop: 10,
    borderColor: '#1D7A43',
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  secondaryText: {color: '#1D7A43', fontWeight: '800'},
  authList: {marginTop: 16, gap: 12},
  authItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  authItemActive: {
    backgroundColor: '#1D7A43',
    borderColor: '#1D7A43',
  },
  authItemInactive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E1E9E4',
  },
  authItemIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authItemIconWrapActive: {
    backgroundColor: '#FFFFFF',
  },
  authItemIconWrapInactive: {
    backgroundColor: '#E4F1E9',
  },
  authItemContent: {
    flex: 1,
    marginLeft: 14,
  },
  authItemTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  authItemSub: {
    fontSize: 12,
    marginTop: 1,
    fontWeight: '500',
  },
  buttonDisabled: {opacity: 0.6},
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 22, 14, 0.45)',
    justifyContent: 'flex-end',
    padding: 14,
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#D7E3DB',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {fontSize: 18, fontWeight: '800', color: '#1C3B2A'},
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF5F0',
  },
  linkItem: {paddingVertical: 10},

  linkText: {color: '#6B7F73', fontSize: 13, fontWeight: '600'},
  policyCard: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    shadowColor: '#102B1B',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 6},
    elevation: 3,
  },
  policyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F4F1',
  },
  policyItemLast: {
    borderBottomWidth: 0,
  },
  policyIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F7F3',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  policyTextContainer: {
    flex: 1,
  },
  policyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#163526',
  },
  policySubTitle: {
    fontSize: 12,
    color: '#6B7F73',
    marginTop: 2,
  },
  errorText: {
    marginBottom: 10,
    color: '#B33942',
    fontSize: 12,
    lineHeight: 16,
  },
});
