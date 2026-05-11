import React, {useState, useEffect, useRef} from 'react';
import {
  Alert,
  Dimensions,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
  Modal,
  ActivityIndicator,
} from 'react-native';
import {PageHeader} from '../components/PageHeader';
import {useAuth} from '../context/AuthContext';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';
import type {CustomerAddress} from '../types/shopify';

type Props = {
  onBack: () => void;
};

const emptyAddress: Omit<CustomerAddress, 'id'> = {
  firstName: '',
  lastName: '',
  phone: '',
  address1: '',
  address2: '',
  city: '',
  province: '',
  country: '',
  zip: '',
};

export function AddressesScreen({onBack}: Props) {
  const {
    customer,
    createAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
  } = useAuth();
  const {t} = useI18n();
  const {colors} = useTheme();
  const {height: windowHeight} = useWindowDimensions();
  const [savingAddress, setSavingAddress] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressForm, setAddressForm] =
    useState<Omit<CustomerAddress, 'id'>>(emptyAddress);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [isZipLoading, setIsZipLoading] = useState(false);
  const [zipError, setZipError] = useState('');
  const userTypedZip = useRef(false);

  useEffect(() => {
    if (!userTypedZip.current) return;
    const zip = addressForm.zip?.trim() || '';
    if (zip.length < 3) {
      setZipError('');
      return;
    }

    const fetchAddressFromZip = async () => {
      setIsZipLoading(true);
      setZipError('');

      try {
        // 1. Try Indian postal API if it looks like an Indian PIN code (6 digits)
        if (/^\d{6}$/.test(zip)) {
          try {
            const inRes = await fetch(
              `https://api.postalpincode.in/pincode/${zip}`,
            );
            const inData = await inRes.json();
            if (
              inData &&
              inData[0] &&
              inData[0].Status === 'Success' &&
              inData[0].PostOffice &&
              inData[0].PostOffice.length > 0
            ) {
              const po = inData[0].PostOffice[0];
              setAddressForm(prev => ({
                ...prev,
                city: po.District || po.Region || prev.city,
                province: po.State || prev.province,
                country: 'India',
              }));
              setErrors(prev => ({
                ...prev,
                zip: '',
                city: '',
                province: '',
                country: '',
              }));
              setIsZipLoading(false);
              return;
            }
          } catch (err) {
            // Fallback to Google API
          }
        }

        // 2. Fallback to free Nominatim (OpenStreetMap) API for global zip codes
        const osmRes = await fetch(
          `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(
            zip,
          )}&format=json&addressdetails=1`,
          {
            headers: {
              'User-Agent': 'AgrituraApp/1.0', // Required by Nominatim policy
            },
          },
        );
        const osmData = await osmRes.json();

        if (osmData && osmData.length > 0) {
          const result = osmData[0].address; // best match

          // Nominatim can return city, town, village, or municipality
          const city =
            result.city ||
            result.town ||
            result.village ||
            result.municipality ||
            result.county ||
            '';
          const state = result.state || result.region || '';
          const country = result.country || '';

          if (city || state || country) {
            setAddressForm(prev => ({
              ...prev,
              city: city || prev.city,
              province: state || prev.province,
              country: country || prev.country,
            }));
            setErrors(prev => ({
              ...prev,
              zip: '',
              city: '',
              province: '',
              country: '',
            }));
          } else {
            setZipError('Enter valid zip code');
            setAddressForm(prev => ({
              ...prev,
              city: '',
              province: '',
              country: '',
            }));
          }
        } else {
          setZipError('Enter valid zip code');
          setAddressForm(prev => ({
            ...prev,
            city: '',
            province: '',
            country: '',
          }));
        }
      } catch (error) {
        setZipError('Network error. Please try again.');
        setAddressForm(prev => ({
          ...prev,
          city: '',
          province: '',
          country: '',
        }));
      } finally {
        setIsZipLoading(false);
      }
    };

    const timeoutId = setTimeout(() => {
      fetchAddressFromZip();
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [addressForm.zip]);

  const addresses = customer?.addresses ?? [];
  const defaultAddressId = customer?.defaultAddress?.id;
  const androidTopInset =
    Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(
          Dimensions.get('screen').height - windowHeight - androidTopInset,
          0,
        )
      : 0;

  const onStartEditAddress = (address: CustomerAddress) => {
    setEditingAddressId(address.id);
    userTypedZip.current = false;
    setZipError('');
    setAddressForm({
      firstName: address.firstName ?? '',
      lastName: address.lastName ?? '',
      phone: address.phone ?? '',
      address1: address.address1 ?? '',
      address2: address.address2 ?? '',
      city: address.city ?? '',
      province: address.province ?? '',
      country: address.country ?? '',
      zip: address.zip ?? '',
    });
  };

  const onCancelAddressEdit = () => {
    setEditingAddressId(null);
    userTypedZip.current = false;
    setZipError('');
    setAddressForm(emptyAddress);
    setErrors({});
  };
  const validateAddress = () => {
    const newErrors: Record<string, string> = {};

    if (!addressForm.firstName?.trim()) {
      newErrors.firstName = 'firstNameRequired';
    }

    if (!addressForm.lastName?.trim()) {
      newErrors.lastName = 'lastNameRequired';
    }

    if (!addressForm.phone?.trim()) {
      newErrors.phone = 'phoneRequired';
    } else if (addressForm.phone.trim().length < 10) {
      newErrors.phone = 'invalidPhone';
    }

    if (!addressForm.address1?.trim()) {
      newErrors.address1 = 'address1Required';
    }

    if (!addressForm.city?.trim()) {
      newErrors.city = 'cityRequired';
    }

    if (!addressForm.country?.trim()) {
      newErrors.country = 'countryRequired';
    }

    if (!addressForm.province?.trim()) {
      newErrors.province = 'provinceRequired';
    }

    if (!addressForm.zip?.trim()) {
      newErrors.zip = 'zipRequired';
    } else if (zipError) {
      newErrors.zip = zipError;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // const onSaveAddress = async () => {
  //   if (
  //     !addressForm.address1?.trim() ||
  //     !addressForm.city?.trim() ||
  //     !addressForm.country?.trim()
  //   ) {
  //     Alert.alert(t('missingFields'), t('addressRequiredFields'));
  //     return;
  //   }

  const onSaveAddress = async () => {
    if (!validateAddress()) return;
    try {
      setSavingAddress(true);
      const payload = {
        ...addressForm,
        firstName: addressForm.firstName?.trim(),
        lastName: addressForm.lastName?.trim(),
        phone: addressForm.phone?.trim(),
        address1: addressForm.address1?.trim(),
        address2: addressForm.address2?.trim(),
        city: addressForm.city?.trim(),
        province: addressForm.province?.trim(),
        country: addressForm.country?.trim(),
        zip: addressForm.zip?.trim(),
      };
      if (editingAddressId) {
        await updateAddress(editingAddressId, payload);
        Alert.alert(t('profile'), t('addressUpdated'));
      } else {
        await createAddress(payload);
        Alert.alert(t('profile'), t('addressAdded'));
      }
      onCancelAddressEdit();
      setShowAddressModal(false);
    } catch (error: any) {
      // catch (error: any) {
      //   Alert.alert(t('addressSaveFailed'), error?.message ?? t('tryAgain'));
      // }
      const message = error?.message?.toLowerCase?.() || '';
      let countryError = '';
      if (
        message.includes('country') ||
        message.includes('non è valido') ||
        message.includes('invalid')
      ) {
        countryError = t('countryInvalid');
      }
      if (countryError) {
        setErrors(prev => ({
          ...prev,
          country: countryError,
        }));
        return;
      }

      Alert.alert(t('addressSaveFailed'), t('tryAgain'));
    } finally {
      setSavingAddress(false);
    }
  };

  const onDeleteAddress = (id: string) => {
    Alert.alert(t('deleteAddress'), t('deleteAddressConfirm'), [
      {text: t('back'), style: 'cancel'},
      {
        text: t('deleteAddress'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAddress(id);
          } catch (error: any) {
            Alert.alert(
              t('addressDeleteFailed'),
              error?.message ?? t('tryAgain'),
            );
          }
        },
      },
    ]);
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
      {/* Header Savied Address */}
      <PageHeader title={t('savedAddresses')} onBack={onBack} />
      <ScrollView
        style={[styles.container, {backgroundColor: colors.background}]}
        contentContainerStyle={[
          styles.content,
          {paddingBottom: 24 + androidBottomInset},
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          <View style={{marginTop: 10, alignItems: 'flex-end'}}>
            <TouchableOpacity
              activeOpacity={0.6}
              style={styles.addButtonSmall}
              onPress={() => {
                setEditingAddressId(null);
                setAddressForm(emptyAddress);
                setErrors({});
                setShowAddressModal(true);
              }}>
              <Text style={styles.addButtonSmallText}>+ {t('addAddress')}</Text>
            </TouchableOpacity>
          </View>
          {/* ADDRESS LIST */}
          <View style={styles.sectionCard}>
            {addresses.length ? (
              addresses.map(address => (
                <View key={address.id} style={styles.addressCard}>
                  <View style={styles.sectionRow}>
                    <Text style={styles.addressTitle}>
                      {address.firstName} {address.lastName}
                    </Text>

                    {defaultAddressId === address.id ? (
                      <Text style={styles.defaultPill}>
                        {t('defaultAddress')}
                      </Text>
                    ) : (
                      <TouchableOpacity
                        onPress={() => setDefaultAddress(address.id)}>
                        <Text style={styles.linkAction}>
                          {t('makeDefault')}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <Text style={styles.addressLine}>{address.address1}</Text>

                  <Text style={styles.addressLine}>
                    {address.city} {address.province} {address.zip}
                  </Text>

                  <Text style={styles.addressLine}>{address.country}</Text>

                  <View style={styles.addressActions}>
                    <TouchableOpacity
                      style={styles.smallButton}
                      onPress={() => {
                        onStartEditAddress(address);
                        setShowAddressModal(true);
                      }}>
                      <Text style={styles.smallButtonText}>
                        {t('editAddress')}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.smallButton, styles.smallDanger]}
                      onPress={() => onDeleteAddress(address.id)}>
                      <Text
                        style={[
                          styles.smallButtonText,
                          styles.smallDangerText,
                        ]}>
                        {t('deleteAddress')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            ) : (
              <Text style={styles.emptyText}>{t('noAddresses')}</Text>
            )}
          </View>
        </View>
      </ScrollView>

      <Modal visible={showAddressModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {/* HEADER */}
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>
                {editingAddressId ? t('editAddress') : t('addAddress')}
              </Text>
              {editingAddressId ? (
                <TouchableOpacity onPress={onCancelAddressEdit}>
                  <Text style={styles.linkAction}>{t('cancelEdit')}</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={() => {
                  setShowAddressModal(false);
                  onCancelAddressEdit();
                  setErrors({});
                }}>
                <Text style={styles.linkAction}>{t('Close')}</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* FIRST + LAST NAME */}
              <View style={styles.rowTwo}>
                <View style={{flex: 1}}>
                  <TextInput
                    style={styles.input}
                    value={addressForm.firstName ?? ''}
                    onChangeText={value => {
                      setAddressForm(prev => ({...prev, firstName: value}));
                      setErrors(prev => ({...prev, firstName: ''}));
                    }}
                    placeholder={t('firstName')}
                    placeholderTextColor="#7A8F84"
                  />
                  {errors.firstName ? (
                    <Text style={styles.errorText}>{t(errors.firstName)}</Text>
                  ) : null}
                </View>

                <View style={{flex: 1}}>
                  <TextInput
                    style={styles.input}
                    value={addressForm.lastName ?? ''}
                    onChangeText={value => {
                      setAddressForm(prev => ({...prev, lastName: value}));
                      setErrors(prev => ({...prev, lastName: ''}));
                    }}
                    placeholder={t('lastName')}
                    placeholderTextColor="#7A8F84"
                  />
                  {errors.lastName ? (
                    <Text style={styles.errorText}>{t(errors.lastName)}</Text>
                  ) : null}
                </View>
              </View>
              {/* <TextInput
                style={styles.input}
                value={addressForm.phone ?? ''}
                onChangeText={value => {
                  setAddressForm(prev => ({...prev, phone: value}));
                  setErrors(prev => ({...prev, phone: ''}));
                }}
                placeholder={t('phone')}
                placeholderTextColor="#7A8F84"
                keyboardType="phone-pad"
              />
              {errors.phone ? (
                <Text style={styles.errorText}>{t(errors.phone)}</Text>
              ) : null} */}
              <TextInput
                style={styles.input}
                value={addressForm.phone ?? ''}
                onChangeText={value => {
                  // allow only numbers
                  const numericValue = value.replace(/[^0-9]/g, '');
                  //  limit to 10 digits
                  const trimmedValue = numericValue.slice(0, 10);

                  setAddressForm(prev => ({...prev, phone: trimmedValue}));
                  setErrors(prev => ({...prev, phone: ''}));
                }}
                placeholder={t('phone')}
                placeholderTextColor="#7A8F84"
                keyboardType="number-pad"
                maxLength={10}
              />
              {errors.phone ? (
                <Text style={styles.errorText}>{t(errors.phone)}</Text>
              ) : null}
              <TextInput
                style={styles.input}
                value={addressForm.address1 ?? ''}
                onChangeText={value => {
                  setAddressForm(prev => ({...prev, address1: value}));
                  setErrors(prev => ({...prev, address1: ''}));
                }}
                placeholder={t('addressLine1')}
                placeholderTextColor="#7A8F84"
              />
              {errors.address1 ? (
                <Text style={styles.errorText}>{t(errors.address1)}</Text>
              ) : null}
              <TextInput
                style={styles.input}
                value={addressForm.address2 ?? ''}
                onChangeText={value => {
                  setAddressForm(prev => ({...prev, address2: value}));
                  setErrors(prev => ({...prev, address2: ''}));
                }}
                placeholder={t('addressLine2')}
                placeholderTextColor="#7A8F84"
              />
              {errors.address2 ? (
                <Text style={styles.errorText}>{t(errors.addressLine2)}</Text>
              ) : null}
              <View style={styles.rowTwo}>
                <View style={{flex: 1}}>
                  <TextInput
                    style={[
                      styles.input,
                      {backgroundColor: '#EBEFEF', color: '#6A8275'},
                    ]}
                    value={addressForm.city ?? ''}
                    editable={false}
                    onChangeText={value => {
                      setAddressForm(prev => ({...prev, city: value}));
                      setErrors(prev => ({...prev, city: ''}));
                    }}
                    placeholder={t('city')}
                    placeholderTextColor="#7A8F84"
                  />
                  {errors.city ? (
                    <Text style={styles.errorText}>{t(errors.city)}</Text>
                  ) : null}
                </View>

                <View style={{flex: 1}}>
                  <TextInput
                    style={[
                      styles.input,
                      {backgroundColor: '#EBEFEF', color: '#6A8275'},
                    ]}
                    value={addressForm.province ?? ''}
                    editable={false}
                    onChangeText={value => {
                      setAddressForm(prev => ({...prev, province: value}));
                      setErrors(prev => ({...prev, province: ''}));
                    }}
                    placeholder={t('province')}
                    placeholderTextColor="#7A8F84"
                  />
                  {errors.province ? (
                    <Text style={styles.errorText}>{t(errors.province)}</Text>
                  ) : null}
                </View>
              </View>
              <View style={styles.rowTwo}>
                <View style={{flex: 1}}>
                  <TextInput
                    style={[
                      styles.input,
                      {backgroundColor: '#EBEFEF', color: '#6A8275'},
                    ]}
                    value={addressForm.country ?? ''}
                    editable={false}
                    onChangeText={value => {
                      setAddressForm(prev => ({...prev, country: value}));
                      setErrors(prev => ({...prev, country: ''}));
                    }}
                    placeholder={t('country')}
                    placeholderTextColor="#7A8F84"
                  />
                  {errors.country ? (
                    <Text style={styles.errorText}>{t(errors.country)}</Text>
                  ) : null}
                </View>

                <View style={{flex: 1}}>
                  <View style={{flexDirection: 'row', alignItems: 'center'}}>
                    <TextInput
                      style={[styles.input, {flex: 1}]}
                      value={addressForm.zip ?? ''}
                      onChangeText={value => {
                        userTypedZip.current = true;
                        setAddressForm(prev => ({...prev, zip: value}));
                        setErrors(prev => ({...prev, zip: ''}));
                        setZipError('');
                      }}
                      placeholder={t('zip')}
                      placeholderTextColor="#7A8F84"
                    />
                    {isZipLoading && (
                      <ActivityIndicator
                        style={{position: 'absolute', right: 12, top: 22}}
                        size="small"
                        color="#1D7A43"
                      />
                    )}
                  </View>
                  {errors.zip || zipError ? (
                    <Text style={styles.errorText}>
                      {errors.zip ? t(errors.zip) : zipError}
                    </Text>
                  ) : null}
                </View>
              </View>

              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  savingAddress && styles.buttonDisabled,
                ]}
                onPress={onSaveAddress}
                disabled={savingAddress}>
                <Text style={styles.primaryText}>
                  {savingAddress
                    ? t('savingAddress')
                    : editingAddressId
                    ? t('updateAddress')
                    : t('addAddress')}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#EFF4F0'},
  content: {padding: 16, paddingBottom: 24},
  inner: {width: '100%', maxWidth: 640, alignSelf: 'center'},
  sectionCard: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    shadowColor: '#102B1B',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: {width: 0, height: 6},
    elevation: 3,
  },
  sectionTitle: {color: '#274B38', fontWeight: '700', fontSize: 16},
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  linkAction: {color: '#1D7A43', fontWeight: '800', fontSize: 12},
  input: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#C8D8CE',
    borderRadius: 12,
    backgroundColor: '#F9FCFA',
    paddingHorizontal: 12,
    paddingVertical: 10,
    //height: 48,
    color: '#183225',
  },
  rowTwo: {flexDirection: 'row', gap: 10},
  half: {flex: 1},
  primaryButton: {
    marginTop: 14,
    backgroundColor: '#1A7A43',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryText: {color: '#FFFFFF', fontWeight: '800'},
  buttonDisabled: {opacity: 0.6},
  addressCard: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#E4ECE7',
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#FBFDFB',
  },
  addressTitle: {fontWeight: '700', color: '#1E3E2C'},
  addressLine: {marginTop: 2, color: '#4C6658'},
  defaultPill: {
    fontSize: 11,
    color: '#1D7A43',
    backgroundColor: '#E9F5EE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  addressActions: {flexDirection: 'row', gap: 8, marginTop: 10},
  smallButton: {
    borderWidth: 1,
    borderColor: '#1D7A43',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  smallButtonText: {color: '#1D7A43', fontWeight: '700', fontSize: 12},
  smallDanger: {borderColor: '#D7535C'},
  smallDangerText: {color: '#B33942'},
  emptyText: {color: '#6B8174'},
  errorText: {
    color: '#A83434',
    fontSize: 12,
    marginTop: 4,
    marginBottom: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 16,
  },

  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    maxHeight: '85%',
  },
  addButtonSmall: {
    backgroundColor: '#E9F5EE',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1D7A43',
  },

  addButtonSmallText: {
    color: '#1D7A43',
    fontWeight: '700',
    fontSize: 12,
  },
});
