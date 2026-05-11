import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Dimensions,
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
import {usePolicies} from '../context/PoliciesContext';
import {useI18n} from '../context/LanguageContext';
import {useTheme} from '../context/ThemeContext';

type Props = {
  type: 'privacy' | 'terms' | 'refund' | 'shipping';
  onBack: () => void;
};

type PolicySection = {
  title: string;
  paragraphs: string[];
};

function decodeHtmlEntities(value: string) {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function stripHtml(value: string) {
  return decodeHtmlEntities(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPlainHeading(line: string) {
  return (
    line.length > 2 &&
    line.length <= 90 &&
    /^[A-Z][A-Za-z0-9\s,&()/'-]+$/.test(line) &&
    !/[.:;]$/.test(line)
  );
}

function extractPolicySections(
  html: string,
  fallbackTitle: string,
): PolicySection[] {
  const headingTokenOpen = '__POLICY_HEADING__';
  const headingTokenClose = '__END_POLICY_HEADING__';

  let normalized = html
    .replace(
      /<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi,
      `\n${headingTokenOpen}$1${headingTokenClose}\n`,
    )
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/section>/gi, '\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/td>/gi, ' ')
    .replace(/<\/th>/gi, ' ');

  normalized = decodeHtmlEntities(normalized)
    .replace(/\r/g, '')
    .replace(/\t/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[ ]{2,}/g, ' ');

  const lines = normalized
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

  const sections: PolicySection[] = [];
  let current: PolicySection | null = null;

  const ensureSection = (title?: string) => {
    if (!current) {
      current = {
        title: title?.trim() || fallbackTitle,
        paragraphs: [],
      };
    }
  };

  const pushCurrent = () => {
    if (!current) {
      return;
    }

    const cleanedParagraphs = current.paragraphs
      .map(paragraph => paragraph.trim())
      .filter(Boolean);

    if (cleanedParagraphs.length) {
      sections.push({
        title: current.title.trim() || fallbackTitle,
        paragraphs: cleanedParagraphs,
      });
    }

    current = null;
  };

  lines.forEach(line => {
    const headingMatch = line.match(
      new RegExp(`^${headingTokenOpen}([\\s\\S]+?)${headingTokenClose}$`),
    );

    if (headingMatch) {
      pushCurrent();
      current = {
        title: stripHtml(headingMatch[1]) || fallbackTitle,
        paragraphs: [],
      };
      return;
    }

    if (isPlainHeading(line)) {
      if (!current) {
        current = {
          title: line,
          paragraphs: [],
        };
        return;
      }

      if (!current.paragraphs.length) {
        current.title = line;
        return;
      }

      pushCurrent();
      current = {
        title: line,
        paragraphs: [],
      };
      return;
    }

    ensureSection();
    current?.paragraphs.push(line);
  });

  pushCurrent();

  if (sections.length) {
    return sections;
  }

  const fallbackParagraphs = normalized
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

  return fallbackParagraphs.length
    ? [{title: fallbackTitle, paragraphs: fallbackParagraphs}]
    : [];
}

export function PolicyScreen({type, onBack}: Props) {
  const {
    privacyPolicy,
    termsOfService,
    refundPolicy,
    shippingPolicy,
    loading,
    error,
  } = usePolicies();
  const {colors} = useTheme();
  const {t} = useI18n();
  const {height: windowHeight} = useWindowDimensions();
  const [expandedIndex, setExpandedIndex] = useState(0);

  const androidTopInset =
    Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
  const androidBottomInset =
    Platform.OS === 'android'
      ? Math.max(
          Dimensions.get('screen').height - windowHeight - androidTopInset,
          0,
        )
      : 0;

  const policy = (() => {
    switch (type) {
      case 'privacy':
        return privacyPolicy;
      case 'terms':
        return termsOfService;
      case 'refund':
        return refundPolicy;
      case 'shipping':
        return shippingPolicy;
    }
  })();

  const getLocalizedFallbackTitle = () => {
    switch (type) {
      case 'privacy':
        return t('privacyPolicy');
      case 'terms':
        return t('termsOfService');
      case 'refund':
        return t('returnPolicy');
      case 'shipping':
        return t('shipping');
      default:
        return t('privacyPolicy');
    }
  };

  // const headerTitle = policy?.title && policy.title.toLowerCase().includes(type)
  //   ? policy.title.trim()
  //   : getLocalizedFallbackTitle();

  // const sections = useMemo(
  //   () => extractPolicySections(policy?.body ?? '', headerTitle),
  //   [headerTitle, policy?.body],
  // );
  const sections = useMemo(
    () =>
      extractPolicySections(policy?.body ?? '', getLocalizedFallbackTitle()),
    [policy?.body],
  );

  useEffect(() => {
    setExpandedIndex(0);
  }, [type, policy?.title, policy?.body]);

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
          <PageHeader title={getLocalizedFallbackTitle()} onBack={onBack} />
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
          {loading ? (
            <ActivityIndicator
              size="large"
              color="#1D7A43"
              style={styles.loader}
            />
          ) : error ? (
            <View style={styles.messageCard}>
              <Text style={styles.messageText}>{error}</Text>
            </View>
          ) : sections.length ? (
            <View style={styles.accordionList}>
              {sections.map((section, index) => {
                const expanded = expandedIndex === index;

                return (
                  <View
                    key={`${section.title}-${index}`}
                    style={[
                      styles.sectionWrap,
                      index > 0 ? styles.sectionBorder : null,
                    ]}>
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={styles.sectionButton}
                      onPress={() =>
                        setExpandedIndex(current =>
                          current === index ? -1 : index,
                        )
                      }>
                      <View style={styles.sectionLeft}>
                        <MaterialCommunityIcons
                          name="check-circle-outline"
                          size={20}
                          color="#1F2A24"
                        />
                        <Text style={styles.sectionTitle}>{section.title}</Text>
                      </View>
                      <MaterialCommunityIcons
                        name={expanded ? 'chevron-up' : 'chevron-down'}
                        size={20}
                        color="#1F2A24"
                      />
                    </TouchableOpacity>

                    {expanded ? (
                      <View style={styles.sectionContent}>
                        {section.paragraphs.map((paragraph, paragraphIndex) => (
                          <Text
                            key={`${section.title}-${paragraphIndex}`}
                            style={styles.paragraph}>
                            {paragraph}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.messageCard}>
              <Text style={styles.messageText}>{t('tryAgain')}</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#F7F8F5'},
  headerWrapper: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 8,
    backgroundColor: '#F7F8F5',
    borderBottomWidth: 1,
    borderBottomColor: '#E8ECE6',
  },
  content: {paddingHorizontal: 20, paddingTop: 8},
  inner: {width: '100%', maxWidth: 680, alignSelf: 'center'},
  titleBlock: {
    alignItems: 'center',
    paddingTop: 18,
    paddingBottom: 28,
  },
  noticeTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#1D2420',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  loader: {
    marginTop: 48,
  },
  accordionList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E8ECE6',
  },
  sectionWrap: {},
  sectionBorder: {
    borderTopWidth: 1,
    borderTopColor: '#E4E7E1',
  },
  sectionButton: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    color: '#2C332F',
  },
  sectionContent: {
    paddingBottom: 18,
    paddingLeft: 32,
    paddingRight: 8,
  },
  paragraph: {
    fontSize: 14,
    lineHeight: 22,
    color: '#434B46',
    marginBottom: 10,
  },
  messageCard: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E8ECE6',
  },
  messageText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#434B46',
  },
});
