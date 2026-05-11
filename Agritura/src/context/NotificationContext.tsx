import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {createContext, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {AppState} from 'react-native';
import {fetchPushCampaigns} from '../api/appControlClient';
import type {AppPushCampaign} from '../types/appControl';

const READ_IDS_KEY = 'app_push_read_ids';
const LAST_BANNER_ID_KEY = 'app_push_last_banner_id';

type NotificationContextValue = {
  campaigns: AppPushCampaign[];
  unreadCount: number;
  loading: boolean;
  refresh: () => Promise<void>;
  markRead: (campaignId: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  isUnread: (campaignId: string) => boolean;
  latestIncoming: AppPushCampaign | null;
  dismissIncoming: () => Promise<void>;
};

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

export function NotificationProvider({children}: {children: React.ReactNode}) {
  const [campaigns, setCampaigns] = useState<AppPushCampaign[]>([]);
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});
  const [latestIncoming, setLatestIncoming] = useState<AppPushCampaign | null>(null);
  const [loading, setLoading] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const appStateRef = useRef(AppState.currentState);
  const campaignIdsRef = useRef<Set<string>>(new Set());
  const lastBannerIdRef = useRef<string | null>(null);
  const hasFirstSyncRef = useRef(false);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(READ_IDS_KEY), AsyncStorage.getItem(LAST_BANNER_ID_KEY)])
      .then(([storedReadIds, lastBannerId]) => {
        if (storedReadIds) {
          const parsed = JSON.parse(storedReadIds) as string[];
          const next: Record<string, boolean> = {};
          parsed.forEach(id => {
            next[id] = true;
          });
          setReadIds(next);
        }
        if (lastBannerId) {
          lastBannerIdRef.current = lastBannerId;
        }
      })
      .catch(() => {});
    setInitialized(true);
  }, []);

  const refresh = async () => {
    if (!initialized) {
      return;
    }
    try {
      setLoading(true);
      const nextRaw = await fetchPushCampaigns();
      const dedupMap = new Map<string, AppPushCampaign>();
      nextRaw.forEach(item => {
        if (item?.id) {
          dedupMap.set(item.id, item);
        }
      });
      const next = Array.from(dedupMap.values()).sort(
        (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()
      );

      const previousIds = campaignIdsRef.current;
      const nextIds = new Set(next.map(item => item.id));
      const newlyArrived = next.find(item => !previousIds.has(item.id));

      setCampaigns(next);
      campaignIdsRef.current = nextIds;

      if (
        hasFirstSyncRef.current &&
        newlyArrived &&
        appStateRef.current === 'active' &&
        newlyArrived.id !== lastBannerIdRef.current
      ) {
        setLatestIncoming(newlyArrived);
      }
      hasFirstSyncRef.current = true;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!initialized) {
      return;
    }
    refresh().catch(() => {});
    timerRef.current = setInterval(() => {
      if (appStateRef.current === 'active') {
        refresh().catch(() => {});
      }
    }, 30000);

    const subscription = AppState.addEventListener('change', nextState => {
      const wasInactive = appStateRef.current !== 'active';
      appStateRef.current = nextState;
      if (nextState === 'active' && wasInactive) {
        refresh().catch(() => {});
      }
    });

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      subscription.remove();
    };
  }, [initialized]);

  const unreadCount = useMemo(() => {
    return campaigns.filter(item => !readIds[item.id]).length;
  }, [campaigns, readIds]);

  const persistReadIds = async (nextMap: Record<string, boolean>) => {
    const ids = Object.keys(nextMap);
    await AsyncStorage.setItem(READ_IDS_KEY, JSON.stringify(ids));
  };

  const markRead = async (campaignId: string) => {
    if (!campaignId || readIds[campaignId]) {
      return;
    }
    const nextMap = {...readIds, [campaignId]: true};
    setReadIds(nextMap);
    await persistReadIds(nextMap);
  };

  const markAllRead = async () => {
    if (!campaigns.length) {
      return;
    }
    const nextMap = {...readIds};
    campaigns.forEach(item => {
      nextMap[item.id] = true;
    });
    setReadIds(nextMap);
    await persistReadIds(nextMap);
  };

  const dismissIncoming = async () => {
    if (!latestIncoming) {
      return;
    }
    lastBannerIdRef.current = latestIncoming.id;
    await AsyncStorage.setItem(LAST_BANNER_ID_KEY, latestIncoming.id);
    setLatestIncoming(null);
  };

  const value = useMemo<NotificationContextValue>(
    () => ({
      campaigns,
      unreadCount,
      loading,
      refresh,
      markRead,
      markAllRead,
      isUnread: (campaignId: string) => !readIds[campaignId],
      latestIncoming,
      dismissIncoming
    }),
    [campaigns, dismissIncoming, latestIncoming, loading, readIds, unreadCount]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider');
  }
  return ctx;
}
