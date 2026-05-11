import React, {useEffect, useState} from 'react';
import {
  Alert,
  Dimensions,
  Image,
  KeyboardAvoidingView,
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
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {useAuth} from '../context/AuthContext';
import {useI18n} from '../context/LanguageContext';
import {useKeyboardAwareScroll} from '../hooks/useKeyboardAwareScroll';

type Props = {
  onGoAccount: () => void;
  onGoLogin: () => void;
  onReturnToShop: () => void;
};

type SignupErrors = {
  firstName?: string;
  lastName?: string;
  email?: string;
  password: string[];
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NAME_REGEX = /^\p{L}+(?:[ '-]\p{L}+)*$/u;

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function isEmailAlreadyInUseError(message: string) {
  const normalized = normalizeText(message);
  if (!normalized.includes('email')) {
    return false;
  }

  const knownPhrases = [
    'already in use',
    'already been taken',
    'gia in uso',
    'gia utilizzata',
    'bereits verwendet',
    'bereits registriert',
  ];

  return knownPhrases.some(phrase => normalized.includes(phrase));
}

export function SignupScreen({onGoAccount, onGoLogin, onReturnToShop}: Props) {
  const {signup, customer} = useAuth();
  const {t} = useI18n();
  const {height: windowHeight} = useWindowDimensions();
  const {scrollRef, scrollToFocusedInput} = useKeyboardAwareScroll(
    Platform.OS === 'ios' ? 88 : 56,
  );
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<SignupErrors>({password: []});
  const [loading, setLoading] = useState(false);
  const androidTopInset =
    Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(
          Dimensions.get('screen').height - windowHeight - androidTopInset,
          0,
        )
      : 0;

  useEffect(() => {
    if (customer) {
      onGoAccount();
    }
  }, [customer, onGoAccount]);

  const validateForm = () => {
    const cleanFirstName = firstName.trim();
    const cleanLastName = lastName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const nextErrors: SignupErrors = {password: []};

    if (!cleanFirstName) {
      nextErrors.firstName = t('signupFirstNameRequired');
    } else if (!NAME_REGEX.test(cleanFirstName)) {
      nextErrors.firstName = t('signupFirstNameInvalid');
    }

    if (!cleanLastName) {
      nextErrors.lastName = t('signupLastNameRequired');
    } else if (!NAME_REGEX.test(cleanLastName)) {
      nextErrors.lastName = t('signupLastNameInvalid');
    }

    if (!cleanEmail) {
      nextErrors.email = t('signupEmailRequired');
    } else if (!EMAIL_REGEX.test(cleanEmail)) {
      nextErrors.email = t('signupEmailInvalid');
    }

    if (!password || password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      nextErrors.password = ['invalid'];
    }

    return {
      cleanFirstName,
      cleanLastName,
      cleanEmail,
      errors: nextErrors,
      isValid:
        !nextErrors.firstName &&
        !nextErrors.lastName &&
        !nextErrors.email &&
        nextErrors.password.length === 0,
    };
  };

  const submit = async () => {
    const {
      cleanFirstName,
      cleanLastName,
      cleanEmail,
      errors: nextErrors,
      isValid,
    } = validateForm();
    setErrors(nextErrors);

    if (!isValid) {
      return;
    }

    try {
      setLoading(true);
      await signup({
        firstName: cleanFirstName,
        lastName: cleanLastName,
        email: cleanEmail,
        password,
      });
      onGoAccount();
    } catch (e: any) {
      const message = e?.message ?? t('unableSignup');
      if (isEmailAlreadyInUseError(message)) {
        Alert.alert(t('signupEmailInUseTitle'), t('signupEmailInUseMessage'), [
          {text: t('useAnotherEmail'), style: 'cancel'},
          {text: t('login'), onPress: onGoLogin},
        ]);
        return;
      }
      Alert.alert(t('signupFailed'), message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#EEF4EF"
        translucent={false}
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.container,
            Platform.OS === 'android'
              ? {
                  paddingTop: 20 + androidTopInset,
                  paddingBottom: 20 + androidBottomInset,
                }
              : null,
          ]}
          keyboardDismissMode={
            Platform.OS === 'ios' ? 'interactive' : 'on-drag'
          }
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={styles.bgBlobA} />
          <View style={styles.bgBlobB} />
          <View style={styles.inner}>
            <View style={styles.heroCard}>
              <Image
                source={require('../../assets/agritura_logo.png')}
                style={styles.logo}
                resizeMode="contain"
              />
              <Text style={styles.title}>{t('signup')}</Text>
              <Text style={styles.subtitle}>{t('heroSubtitle')}</Text>

              <View style={styles.formWrap}>
                <TextInput
                  value={firstName}
                  onChangeText={value => {
                    setFirstName(value);
                    setErrors(prev => ({...prev, firstName: undefined}));
                  }}
                  onFocus={scrollToFocusedInput}
                  placeholder={t('firstName')}
                  style={[
                    styles.input,
                    errors.firstName ? styles.inputError : undefined,
                  ]}
                  autoCapitalize="words"
                  autoCorrect={false}
                  placeholderTextColor="#7B9486"
                />
                {errors.firstName ? (
                  <Text style={styles.errorText}>{errors.firstName}</Text>
                ) : null}

                <TextInput
                  value={lastName}
                  onChangeText={value => {
                    setLastName(value);
                    setErrors(prev => ({...prev, lastName: undefined}));
                  }}
                  onFocus={scrollToFocusedInput}
                  placeholder={t('lastName')}
                  style={[
                    styles.input,
                    errors.lastName ? styles.inputError : undefined,
                  ]}
                  autoCapitalize="words"
                  autoCorrect={false}
                  placeholderTextColor="#7B9486"
                />
                {errors.lastName ? (
                  <Text style={styles.errorText}>{errors.lastName}</Text>
                ) : null}

                <TextInput
                  value={email}
                  onChangeText={value => {
                    setEmail(value);
                    setErrors(prev => ({...prev, email: undefined}));
                  }}
                  onFocus={scrollToFocusedInput}
                  placeholder={t('email')}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    errors.email ? styles.inputError : undefined,
                  ]}
                  placeholderTextColor="#7B9486"
                />
                {errors.email ? (
                  <Text style={styles.errorText}>{errors.email}</Text>
                ) : null}

                <View style={styles.passwordInputWrap}>
                  <TextInput
                    value={password}
                    onChangeText={value => {
                      setPassword(value);
                      setErrors(prev => ({...prev, password: []}));
                    }}
                    onFocus={scrollToFocusedInput}
                    placeholder={t('password')}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[
                      styles.input,
                      styles.passwordInput,
                      errors.password.length ? styles.inputError : undefined,
                    ]}
                    placeholderTextColor="#7B9486"
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => setShowPassword(prev => !prev)}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword ? 'Hide password' : 'Show password'
                    }>
                    <MaterialCommunityIcons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color="#5E776A"
                    />
                  </TouchableOpacity>
                </View>
                <Text
                  style={[
                    styles.passwordHint,
                    errors.password.length > 0 ? styles.passwordHintError : undefined,
                  ]}>
                  {t('signupPasswordHint')}
                </Text>
              </View>

              <TouchableOpacity
                style={[
                  styles.button,
                  loading ? styles.buttonDisabled : undefined,
                ]}
                onPress={submit}
                disabled={loading}>
                <Text style={styles.buttonText}>
                  {loading ? t('creatingAccount') : t('signup')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.returnButton}
                onPress={onReturnToShop}>
                <Text style={styles.returnText}>{t('returnToShop')}</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={onGoLogin}>
                <Text style={styles.link}>{t('haveAccount')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#EEF4EF',
  },
  flex: {flex: 1},
  container: {
    flexGrow: 1,
    backgroundColor: '#EEF4EF',
    paddingHorizontal: 20,
    paddingVertical: 24,
    justifyContent: 'center',
  },
  bgBlobA: {
    position: 'absolute',
    top: -50,
    right: -20,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: '#D9F0E3',
  },
  bgBlobB: {
    position: 'absolute',
    bottom: 20,
    left: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#CFE9D9',
  },
  inner: {width: '100%', maxWidth: 560, alignSelf: 'center'},
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D6E5DC',
    paddingHorizontal: 18,
    paddingVertical: 22,
    shadowColor: '#0F2D1C',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: {width: 0, height: 8},
    elevation: 4,
  },
  logo: {
    height: 80,
    aspectRatio: 345 / 129,
    alignSelf: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#102115',
    textAlign: 'center',
  },
  //subtitle: {marginTop: 8, color: '#4B6154', textAlign: 'center', fontSize: 14, lineHeight: 20},
  subtitle: {
    marginTop: 8,
    color: '#2F3E36',
    textAlign: 'center',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
  },
  formWrap: {marginTop: 18},
  input: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C7D7CC',
    color: '#1E3A2B',
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 12,
  },
  passwordInputWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  passwordInput: {
    paddingRight: 44,
  },
  inputError: {
    borderColor: '#D7535C',
    marginBottom: 6,
  },
  eyeButton: {
    position: 'absolute',
    right: 12,
    top: 0,
    bottom: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    marginBottom: 10,
    color: '#B33942',
    fontSize: 12,
    lineHeight: 16,
  },
  passwordHint: {
    marginTop: -2,
    marginBottom: 8,
    color: '#658072',
    fontSize: 12,
    lineHeight: 17,
  },
  passwordHintError: {
    color: '#B33942',
  },
  button: {
    backgroundColor: '#1D7A43',
    borderRadius: 12,
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 10,
  },
  buttonDisabled: {opacity: 0.7},
  buttonText: {color: '#FFFFFF', fontWeight: '800', fontSize: 15},
  returnButton: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#C7D7CC',
    backgroundColor: '#F4F9F6',
    alignItems: 'center',
    paddingVertical: 13,
    marginTop: 12,
  },
  returnText: {fontWeight: '800', color: '#145A31', fontSize: 14},
  link: {
    marginTop: 18,
    color: '#1D7A43',
    fontWeight: '700',
    textAlign: 'center',
  },
});
