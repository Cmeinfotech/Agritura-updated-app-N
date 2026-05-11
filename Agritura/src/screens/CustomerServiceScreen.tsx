import React from 'react';
import {
  Alert,
  Dimensions,
  Image,
  Linking,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {PageHeader} from '../components/PageHeader';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';

type Props = {
  onBack: () => void;
};

const supportEmail = 'info@agritura.com';
const supportPhone = '0473490102';
const supportPhoneDisplay = '0473 490102';
const whatsappPhone = '+393357492679';
const whatsappPhoneDisplay = '+39 335 749 2679';

const socialChannels = [
  {key: 'facebook', icon: 'facebook'},
  {key: 'instagram', icon: 'instagram'},
  {key: 'whatsapp', icon: 'whatsapp'},
  {key: 'pinterest', icon: 'pinterest'},
] as const;

const branches = [
  {
    id: 1,
    name: 'Campo Tures',
    address: 'Industriestr. 9, 39032 Campo Tures (BZ)',
    manager: 'Peter Beikircher',
    email: 'peter.beikircher@gruenland.it',
    phone: '+39-0474 376150',
    fax: '0474 37 61 30',
    hours: 'Mon-Fri: 8:00 - 19:00, Sat: 8:00 - 12:00',
  },
  {
    id: 2,
    name: 'Brunico',
    address: 'Via dei Campi della Rienza Steg 2a, 39031 Brunico (BZ)',
    manager: 'Paul Beikircher',
    email: 'paul.beikircher@gruenland.it',
    phone: '+39-0474 376151',
    fax: '0474 37 61 30',
    hours: 'Mon-Fri: 8:00 - 18:30, Sat: 8:00 - 12:00',
  },
  {
    id: 3,
    name: 'Lana',
    address: 'Zona industriale Peter Anich. 9, 39011 Lana (BZ)',
    manager: 'Michael Beikircher',
    email: 'michael.beikircher@gruenland.it',
    phone: '0474 376100',
    fax: '0474 37 61 30',
    hours: 'Mon-Fri: 8:00 - 19:00, Sat: 8:00 - 12:00',
  },
  {
    id: 4,
    name: 'Comano Terme',
    address: 'Via Guglielmo Marconi, 45, 38077 Trento',
    manager: 'Michael Beikircher',
    email: 'michael.beikircher@gruenland.it',
    phone: '+39 335 749 2679',
    fax: '0474 37 61 30',
    hours: 'Mon-Fri: 8:00 - 18:30, Sat: 8:00 - 12:00',
  },
];

export function CustomerServiceScreen({onBack}: Props) {
  const {t} = useI18n();
  const {colors} = useTheme();
  const [expandedId, setExpandedId] = React.useState<number | null>(null);
  const {height: windowHeight} = useWindowDimensions();
  const androidTopInset =
    Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(
          Dimensions.get('screen').height - windowHeight - androidTopInset,
          0,
        )
      : 0;

  const openSocial = async (type: string) => {
    const phone = whatsappPhone.replace(/[^0-9]/g, '');
    const message = encodeURIComponent(t('needhelp'));
    const links = {
      whatsapp: {
        app: `whatsapp://send?phone=${phone}&text=${message}`,
        web: `https://wa.me/${phone}?text=${message}`,
      },
      facebook: {
        app: `fb://facewebmodal/f?href=https://www.facebook.com/beikirchergruenland.it/`,
        web: `https://www.facebook.com/beikirchergruenland.it/`,
      },
      instagram: {
        app: `instagram://user?username=beikircher.gruenland`,
        web: `https://www.instagram.com/beikircher.gruenland/`,
      },
      pinterest: {
        app: `pinterest://user/agritura_it`,
        web: `https://in.pinterest.com/agritura_it/`,
      },
    };

    const selected = links[type as keyof typeof links];

    try {
      await Linking.openURL(selected.app);
    } catch {
      try {
        await Linking.openURL(selected.web);
      } catch {
        Alert.alert(t('customerservice'), t('externalLinkUnavailable'));
      }
    }
  };

  // const openExternal = async (url: string) => {
  //   try {
  //     const supported = await Linking.canOpenURL(url);
  //     if (!supported) {
  //       throw new Error('Unsupported URL');
  //     }
  //     await Linking.openURL(url);
  //   } catch {
  //     Alert.alert(t('customerservice'), t('externalLinkUnavailable'));
  //   }
  // };
  const openExternal = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch (error) {
      Alert.alert(t('customerservice'), t('externalLinkUnavailable'));
    }
  };

  const openInMaps = (address: string) => {
    const encodedAddress = encodeURIComponent(address);
    const url = Platform.select({
      ios: `maps:0,0?q=${encodedAddress}`,
      android: `geo:0,0?q=${encodedAddress}`,
      default: `https://www.google.com/maps/search/?api=1&query=${encodedAddress}`,
    });
    Linking.openURL(url).catch(() => {
      Alert.alert(t('error'), t('externalLinkUnavailable'));
    });
  };

  const toggleBranch = (id: number) => {
    setExpandedId(expandedId === id ? null : id);
  };

  const showBranchDetails = (branch: (typeof branches)[0]) => {
    Alert.alert(
      branch.name,
      `${branch.address}\n\n${t('branchManager')}: ${branch.manager}\n${
        branch.email
      }\n\n${t('branchTel')}: ${branch.phone}\n${t('branchFax')}: ${
        branch.fax
      }\n\n${branch.hours}`,
      [{text: t('ok')}, {text: t('backToSearch'), style: 'cancel'}],
    );
  };

  return (
    <SafeAreaView
      style={[
        styles.container,
        {backgroundColor: colors.background},
        Platform.OS === 'android'
          ? {paddingTop: androidTopInset, paddingBottom: androidBottomInset}
          : null,
      ]}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={colors.background}
        translucent={false}
      />
      <View style={styles.headerWrapper}>
        <View style={styles.inner}>
          <PageHeader title={t('customerservice')} onBack={onBack} />
        </View>
      </View>

      <ScrollView
        style={[styles.container, {backgroundColor: colors.background}]}
        contentContainerStyle={[
          styles.content,
          {paddingBottom: 24 + androidBottomInset},
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          <View style={styles.simpleCard}>
            <View style={styles.infoRow}>
              <View style={styles.iconContainer}>
                <MaterialCommunityIcons
                  name="clock-outline"
                  size={24}
                  color="#1D7A43"
                />
              </View>
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoText}>Mon-Fri: 7am - 7pm</Text>
                <Text style={styles.infoText}>Sat: 8am - 12pm</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.infoRow}
              onPress={() => openExternal(`tel:${supportPhone}`)}>
              <View style={styles.iconContainer}>
                <MaterialCommunityIcons
                  name="phone-outline"
                  size={24}
                  color="#1D7A43"
                />
              </View>
              <Text style={styles.infoTextValue}>
                Tel: {supportPhoneDisplay}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.infoRow}
              onPress={() => openSocial('whatsapp')}>
              <View style={styles.iconContainer}>
                <MaterialCommunityIcons
                  name="whatsapp"
                  size={24}
                  color="#1D7A43"
                />
              </View>
              <Text style={styles.infoTextValue}>
                Whatsapp 24h: {whatsappPhoneDisplay}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.infoRow}
              onPress={() =>
                openExternal(
                  `mailto:${supportEmail}?subject=${encodeURIComponent(t('emailSubject'))}&body=${encodeURIComponent(t('needhelp'))}`
                )
              }>
              <View style={styles.iconContainer}>
                <MaterialCommunityIcons
                  name="email-outline"
                  size={24}
                  color="#1D7A43"
                />
              </View>
              <Text style={styles.infoTextValue}>{supportEmail}</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <View style={styles.socialRow}>
              {socialChannels.map(channel => (
                <TouchableOpacity
                  key={channel.key}
                  style={styles.socialButton}
                  activeOpacity={0.85}
                  onPress={() => openSocial(channel.key)}>
                  <MaterialCommunityIcons
                    name={channel.icon}
                    size={26}
                    color="#1D7A43"
                  />
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.branchCard}>
            <Text style={styles.branchTitle}>{t('ourBranches')}</Text>

            <TouchableOpacity
              style={styles.mapContainer}
              onPress={() => openInMaps('Beikircher Grünland South Tyrol')}
              activeOpacity={0.9}>
              <Image
                source={require('../../assets/map.png')}
                style={{width: '100%', height: '100%'}}
                resizeMode="cover"
              />
            </TouchableOpacity>

            <View style={styles.branchList}>
              {branches.map(branch => {
                const isExpanded = expandedId === branch.id;
                return (
                  <View key={branch.id} style={styles.branchItemContainer}>
                    <TouchableOpacity
                      style={[
                        styles.branchItem,
                        isExpanded && styles.branchItemActive,
                      ]}
                      onPress={() => toggleBranch(branch.id)}
                      activeOpacity={0.7}>
                      <View style={styles.branchIconBadge}>
                        <Text style={styles.branchIconText}>{branch.id}</Text>
                      </View>
                      <View style={styles.branchInfo}>
                        <Text style={styles.branchName}>{branch.name}</Text>
                        <Text style={styles.branchAddress} numberOfLines={1}>
                          {branch.address}
                        </Text>
                      </View>
                      <MaterialCommunityIcons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={24}
                        color={isExpanded ? '#1D7A43' : '#89A497'}
                      />
                    </TouchableOpacity>

                    {isExpanded && (
                      <View style={styles.branchDetails}>
                        <View style={styles.detailRow}>
                          <MaterialCommunityIcons
                            name="account-outline"
                            size={18}
                            color="#5C7568"
                          />
                          <Text style={styles.detailText}>
                            <Text style={styles.detailLabel}>
                              {t('branchManager')}:
                            </Text>{' '}
                            {branch.manager}
                          </Text>
                        </View>

                        <TouchableOpacity
                          style={styles.detailRow}
                          onPress={() =>
                            openExternal(`mailto:${branch.email}`)
                          }>
                          <MaterialCommunityIcons
                            name="email-outline"
                            size={18}
                            color="#5C7568"
                          />
                          <Text style={styles.detailText}>{branch.email}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.detailRow}
                          onPress={() =>
                            openExternal(
                              `tel:${branch.phone.replace(/[^0-9+]/g, '')}`,
                            )
                          }>
                          <MaterialCommunityIcons
                            name="phone-outline"
                            size={18}
                            color="#5C7568"
                          />
                          <Text style={styles.detailText}>
                            <Text style={styles.detailLabel}>
                              {t('branchTel')}:
                            </Text>{' '}
                            {branch.phone}
                          </Text>
                        </TouchableOpacity>

                        <View style={styles.detailRow}>
                          <MaterialCommunityIcons
                            name="fax"
                            size={18}
                            color="#5C7568"
                          />
                          <Text style={styles.detailText}>
                            <Text style={styles.detailLabel}>
                              {t('branchFax')}:
                            </Text>{' '}
                            {branch.fax}
                          </Text>
                        </View>

                        <View style={styles.detailRow}>
                          <MaterialCommunityIcons
                            name="clock-outline"
                            size={18}
                            color="#5C7568"
                          />
                          <Text style={styles.detailText}>{branch.hours}</Text>
                        </View>

                        <TouchableOpacity
                          style={styles.branchActionBtn}
                          onPress={() => openInMaps(branch.address)}>
                          <MaterialCommunityIcons
                            name="map-marker-outline"
                            size={18}
                            color="#FFFFFF"
                          />
                          <Text style={styles.branchActionBtnText}>
                            {t('viewMap')}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.viewMapButton}
              onPress={() => openInMaps('Beikircher Grünland locations')}>
              <MaterialCommunityIcons
                name="map-outline"
                size={20}
                color="#1D7A43"
              />
              <Text style={styles.viewMapButtonText}>{t('viewAllOnMap')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#EFF4F0'},
  headerWrapper: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
    backgroundColor: '#EFF4F0',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE9E1',
  },
  content: {padding: 16, paddingBottom: 24},
  inner: {width: '100%', maxWidth: 640, alignSelf: 'center'},
  simpleCard: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#102B1B',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 6},
    elevation: 3,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EAF6EF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
  },
  infoTextContainer: {
    flex: 1,
  },
  infoText: {
    color: '#163526',
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
  },
  infoTextValue: {
    color: '#163526',
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: '#DCE9E1',
    marginVertical: 16,
  },
  socialRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
  },
  socialButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#DCE9E1',
    backgroundColor: '#FBFDFB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  branchCard: {
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#102B1B',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 6},
    elevation: 3,
    marginBottom: 20,
  },
  branchTitle: {
    color: '#163526',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 16,
  },
  mapContainer: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 16,
  },
  mapPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DCE9E1',
    borderStyle: 'dashed',
    borderRadius: 12,
  },
  mapPlaceholderText: {
    color: '#1D7A43',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 8,
  },
  branchList: {
    gap: 12,
    marginBottom: 16,
  },
  branchItemContainer: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE9E1',
    backgroundColor: '#FBFDFB',
    overflow: 'hidden',
  },
  branchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
  },
  branchItemActive: {
    backgroundColor: '#F0F7F3',
    borderBottomWidth: 1,
    borderBottomColor: '#DCE9E1',
  },
  branchIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1D7A43',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  branchIconText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  branchInfo: {
    flex: 1,
  },
  branchName: {
    color: '#163526',
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 2,
  },
  branchAddress: {
    color: '#5C7568',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  branchDetails: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  detailLabel: {
    fontWeight: '700',
    color: '#163526',
  },
  detailText: {
    color: '#5C7568',
    fontSize: 13,
    flex: 1,
  },
  branchActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1D7A43',
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 8,
    gap: 6,
  },
  branchActionBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  viewMapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DCE9E1',
    backgroundColor: '#FBFDFB',
    gap: 10,
  },
  viewMapButtonText: {
    color: '#1D7A43',
    fontSize: 15,
    fontWeight: '700',
  },
});
