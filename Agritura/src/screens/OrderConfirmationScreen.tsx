import React from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useI18n} from '../context/LanguageContext';

type Props = {
  onContinue: () => void;
};

export function OrderConfirmationScreen({onContinue}: Props) {
  const {t} = useI18n();
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('orderConfirmed')}</Text>
      <Text style={styles.subtitle}>{t('thankYouPlaced')}</Text>
      <TouchableOpacity style={styles.button} onPress={onContinue}>
        <Text style={styles.buttonText}>{t('continueShopping')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F6F8F3',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20
  },
  title: {fontSize: 28, fontWeight: '800', color: '#12271A'},
  subtitle: {marginTop: 10, color: '#4B6154', textAlign: 'center'},
  button: {
    marginTop: 20,
    borderRadius: 10,
    backgroundColor: '#1D7A43',
    paddingHorizontal: 18,
    paddingVertical: 12
  },
  buttonText: {color: '#FFFFFF', fontWeight: '800'}
});
