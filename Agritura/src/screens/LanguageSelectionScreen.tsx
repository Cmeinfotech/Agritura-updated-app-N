import React, {useState} from 'react';
import {
  Dimensions,
  Image,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View
} from 'react-native';
import {useI18n} from '../context/LanguageContext';
import type {Lang} from '../i18n/translations';

type Props = {
  onDone: () => void;
};

const options: Array<{code: Lang; labelKey: string; flag: string}> = [
  {code: 'it', labelKey: 'italian', flag: '🇮🇹'},
  {code: 'de', labelKey: 'german', flag: '🇩🇪'},
  {code: 'en', labelKey: 'english', flag: '🇬🇧'}
];

export function LanguageSelectionScreen({onDone}: Props) {
  const {lang, setLang, t} = useI18n();
  const {height: windowHeight} = useWindowDimensions();
  const [selected, setSelected] = useState<Lang>(lang);
  const androidTopInset = Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(Dimensions.get('screen').height - windowHeight - androidTopInset, 0)
      : 0;

  const confirm = async () => {
    await setLang(selected);
    onDone();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#EEF4EF" translucent={false} />
      <ScrollView
        contentContainerStyle={[
          styles.container,
          Platform.OS === 'android'
            ? {
                paddingTop: 20 + androidTopInset,
                paddingBottom: 20 + androidBottomInset
              }
            : null
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.bgBlobA} />
        <View style={styles.bgBlobB} />
        <View style={styles.inner}>
          <View style={styles.heroCard}>
            <Image source={require('../../assets/agritura_logo.png')} style={styles.logo} resizeMode="contain" />
            <Text style={styles.title}>{t('chooseLanguage')}</Text>
            <Text style={styles.subtitle}>{t('chooseLanguageSubtitle')}</Text>

            <View style={styles.optionsWrap}>
              {options.map(option => (
                <TouchableOpacity
                  key={option.code}
                  style={[styles.option, selected === option.code ? styles.optionActive : undefined]}
                  onPress={() => setSelected(option.code)}>
                  <View style={styles.optionRow}>
                    <View style={styles.optionLeft}>
                      <Text style={styles.flag}>{option.flag}</Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.optionText, selected === option.code ? styles.optionTextActive : undefined]}>
                        {t(option.labelKey)}
                      </Text>
                    </View>
                    {selected === option.code ? <Text style={styles.check}>✓</Text> : <View style={styles.dot} />}
                  </View>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity style={styles.button} onPress={confirm}>
              <Text style={styles.buttonText}>{t('continue')}</Text>
            </TouchableOpacity>
            <Text style={styles.helper}>IT | DE | EN</Text>
          </View>

          <View style={styles.footerNote}>
            <Text style={styles.footerNoteText}>{t('language')}</Text>
            <Text style={styles.footerNoteTextMuted}> {t('profile')}</Text>
            <Text style={styles.footerNoteText}> {t('continueShopping')}</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#EEF4EF'
  },
  container: {
    flexGrow: 1,
    backgroundColor: '#EEF4EF',
    paddingHorizontal: 20,
    paddingVertical: 24,
    justifyContent: 'center'
  },
  bgBlobA: {
    position: 'absolute',
    top: -50,
    right: -20,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: '#D9F0E3'
  },
  bgBlobB: {
    position: 'absolute',
    bottom: 20,
    left: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#CFE9D9'
  },
  inner: {width: '100%', maxWidth: 560, alignSelf: 'center', gap: 14},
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
    elevation: 4
  },
  logo: {
    height: 80,
    aspectRatio: 345 / 129,
    alignSelf: 'center',
    marginBottom: 14
  },
  title: {fontSize: 28, fontWeight: '800', color: '#102115', textAlign: 'center'},
  subtitle: {marginTop: 8, color: '#4B6154', textAlign: 'center', fontSize: 14, lineHeight: 20},
  optionsWrap: {marginTop: 18},
  option: {
    borderWidth: 1,
    borderColor: '#C7D7CC',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 12
  },
  optionActive: {borderColor: '#1D7A43', backgroundColor: '#EAF7F0'},
  optionRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  optionLeft: {flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0},
  flag: {fontSize: 20, marginRight: 10},
  optionText: {color: '#1E3A2B', fontWeight: '700', fontSize: 16},
  optionTextActive: {color: '#145A31'},
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#A9C1B3'
  },
  check: {fontSize: 16, fontWeight: '900', color: '#1D7A43'},
  button: {
    marginTop: 10,
    backgroundColor: '#1D7A43',
    borderRadius: 12,
    alignItems: 'center',
    paddingVertical: 14
  },
  buttonText: {color: '#FFFFFF', fontWeight: '800', fontSize: 15},
  helper: {
    marginTop: 12,
    fontSize: 12,
    color: '#658072',
    textAlign: 'center',
    letterSpacing: 0.3
  },
  footerNote: {alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center'},
  footerNoteText: {fontSize: 12, color: '#4E6558', fontWeight: '600'},
  footerNoteTextMuted: {fontSize: 12, color: '#7B9486', fontWeight: '600'}
});
