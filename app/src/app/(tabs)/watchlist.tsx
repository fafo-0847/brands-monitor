import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KIND_LABELS } from '@/components/change-row';
import { Chip } from '@/components/chip';
import { FilterButton, PanelSection, SidePanel } from '@/components/side-panel';
import { ErrorMessage, Loading, Message } from '@/components/states';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, MinTouch, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  listAlerts,
  listWatches,
  markAlertRead,
  markAlertsRead,
  removeWatch,
  type Alert,
  type ChangeKind,
  type WatchedProduct,
} from '@/lib/api';
import { formatAgo, formatPrice, percentChange } from '@/lib/format';
import { sizedImage } from '@/lib/images';
import {
  showAlerts,
  showWatch,
  sortWatches,
  WATCH_SHOWS,
  WATCH_SORTS,
  watchedBrands,
  type AlertSort,
  type WatchShow,
  type WatchSort,
} from '@/lib/watchlist';

type Segment = 'watching' | 'alerts';
type WatchView = { sort: WatchSort; show: WatchShow; brands: string[] };
type AlertView = { sort: AlertSort; unreadOnly: boolean; kinds: string[] };

const WATCH_DEFAULT: WatchView = { sort: 'added_new', show: 'all', brands: [] };
const ALERT_DEFAULT: AlertView = { sort: 'new', unreadOnly: false, kinds: [] };

function toggle<T>(list: T[], key: T): T[] {
  return list.includes(key) ? list.filter((item) => item !== key) : [...list, key];
}

function clearIf(active: boolean, clear: () => void): (() => void) | undefined {
  return active ? clear : undefined;
}

const kindLabel = (kind: string) => KIND_LABELS[kind as ChangeKind] ?? kind.replace(/_/g, ' ');

export default function WatchlistScreen() {
  const [segment, setSegment] = useState<Segment>('watching');
  const [watchView, setWatchView] = useState<WatchView>(WATCH_DEFAULT);
  const [alertView, setAlertView] = useState<AlertView>(ALERT_DEFAULT);
  const [panelOpen, setPanelOpen] = useState(false);
  const queryClient = useQueryClient();
  const watches = useQuery({ queryKey: ['watches'], queryFn: listWatches });
  const alerts = useQuery({ queryKey: ['alerts'], queryFn: listAlerts });
  const unread = alerts.data?.filter((alert) => !alert.read_at).length ?? 0;

  // Coming back to the tab refreshes both lists (a watch may have been added on an article page).
  useFocusEffect(
    useCallback(() => {
      queryClient.invalidateQueries({ queryKey: ['watches'] });
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    }, [queryClient]),
  );

  // Alerts stay new until each one is opened, or until "Mark all read".
  const markAllRead = useMutation({
    mutationFn: markAlertsRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });

  const watchFilters = (watchView.sort !== 'added_new' ? 1 : 0) + (watchView.show !== 'all' ? 1 : 0) + watchView.brands.length;
  const alertFilters = (alertView.sort !== 'new' ? 1 : 0) + (alertView.unreadOnly ? 1 : 0) + alertView.kinds.length;

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.header}>
          <ThemedText style={styles.heading} accessibilityRole="header">Watchlist</ThemedText>
          <View style={styles.segments}>
            <Chip label={`Watching · ${watches.data?.length ?? 0}`} selected={segment === 'watching'} onPress={() => setSegment('watching')} />
            <Chip label={unread > 0 ? `Alerts · ${unread} new` : 'Alerts'} selected={segment === 'alerts'} onPress={() => setSegment('alerts')} />
            <View style={styles.spacer} />
            <FilterButton count={segment === 'watching' ? watchFilters : alertFilters} onPress={() => setPanelOpen(true)} />
          </View>
          {segment === 'alerts' && unread > 0 ? (
            <View style={styles.segments}>
              <Chip label="✓ Mark all read" onPress={() => markAllRead.mutate()} accessibilityLabel={`Mark all ${unread} alerts read`} />
            </View>
          ) : null}
        </View>
        {segment === 'watching'
          ? <Watching query={watches} view={watchView} />
          : <Alerts query={alerts} view={alertView} />}
        {panelOpen && segment === 'watching' ? (
          <WatchPanel watches={watches.data ?? []} value={watchView} onApply={setWatchView} onClose={() => setPanelOpen(false)} />
        ) : null}
        {panelOpen && segment === 'alerts' ? (
          <AlertPanel alerts={alerts.data ?? []} value={alertView} onApply={setAlertView} onClose={() => setPanelOpen(false)} />
        ) : null}
      </SafeAreaView>
    </ThemedView>
  );
}

function Watching({ query, view }: { query: UseQueryResult<WatchedProduct[]>; view: WatchView }) {
  const queryClient = useQueryClient();
  const all = query.data;
  const shown = useMemo(
    () => sortWatches((all ?? []).filter((watch) => showWatch(watch, view.show, view.brands)), view.sort),
    [all, view],
  );
  const remove = useMutation({
    mutationFn: (productId: number) => removeWatch(productId),
    onSuccess: (_, productId) => {
      queryClient.invalidateQueries({ queryKey: ['watches'] });
      queryClient.invalidateQueries({ queryKey: ['watch', productId] });
    },
  });
  return (
    <FlatList
      data={shown}
      keyExtractor={(item) => String(item.id)}
      renderItem={({ item }) => <WatchRow watch={item} onRemove={() => remove.mutate(item.product.id)} />}
      contentContainerStyle={styles.content}
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
      ListEmptyComponent={
        query.isPending ? <Loading />
        : query.isError ? <ErrorMessage error={query.error} onRetry={() => query.refetch()} />
        : (all?.length ?? 0) > 0 ? <Message title="Nothing matches" detail="Open Filters and clear one to see more." />
        : (
          <Message
            title="Nothing watched yet"
            detail="Open any article and tap ☆ Watch. You get a notification when its price, stock or sale changes."
          />
        )
      }
    />
  );
}

function WatchRow({ watch, onRemove }: { watch: WatchedProduct; onRemove: () => void }) {
  const theme = useTheme();
  const { product } = watch;
  const change = percentChange(watch.price_at_watch, product.price_min);
  const removed = product.removed_at !== null;
  const stock = removed ? '✕ No longer listed' : product.available ? '● In stock' : '○ Sold out';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/product/[id]', params: { id: String(product.id) } })}
      accessibilityRole="link"
      accessibilityLabel={`${product.brand.name}, ${product.title}, ${formatPrice(product.price_min)}, ${stock}`}
      style={({ pressed }) => [styles.row, { borderBottomColor: theme.border, opacity: pressed ? 0.6 : 1 }]}>
      <View style={[styles.thumb, { backgroundColor: theme.backgroundElement }]}>
        {product.images[0] ? (
          <Image
            source={{ uri: sizedImage(product.images[0], 200) ?? undefined }}
            style={styles.image}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={String(product.id)}
          />
        ) : null}
      </View>
      <View style={styles.text}>
        <ThemedText style={styles.brand} themeColor="textSecondary" numberOfLines={1}>{product.brand.name}</ThemedText>
        <ThemedText style={styles.title} numberOfLines={2}>{product.title}</ThemedText>
        <View style={styles.priceLine}>
          <ThemedText style={styles.price}>{formatPrice(product.price_min)}</ThemedText>
          {change ? (
            <ThemedText style={[styles.change, { color: change < 0 ? theme.positive : theme.negative }]}>
              {change < 0 ? '▼' : '▲'} {Math.abs(change)}% since watched
            </ThemedText>
          ) : null}
        </View>
        <ThemedText style={[styles.meta, { color: removed || !product.available ? theme.negative : theme.positive }]}>
          {stock}
          <ThemedText style={styles.meta} themeColor="textSecondary">{`  ·  watched ${formatAgo(watch.created_at)}`}</ThemedText>
        </ThemedText>
      </View>
      <Pressable
        onPress={onRemove}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Stop watching ${product.title}`}
        style={({ pressed }) => [styles.remove, { borderColor: theme.border, opacity: pressed ? 0.5 : 1 }]}>
        <ThemedText type="smallBold" themeColor="textSecondary">Remove</ThemedText>
      </Pressable>
    </Pressable>
  );
}

function Alerts({ query, view }: { query: UseQueryResult<Alert[]>; view: AlertView }) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const all = query.data;
  const shown = useMemo(() => showAlerts(all ?? [], view.kinds, view.unreadOnly, view.sort), [all, view]);
  const markRead = useMutation({
    mutationFn: markAlertRead,
    // Shown as read straight away; the next refresh confirms it.
    onMutate: (id: number) => queryClient.setQueryData<Alert[]>(['alerts'], (current) =>
      current?.map((alert) => (alert.id === id ? { ...alert, read_at: new Date().toISOString() } : alert))),
    onError: () => queryClient.invalidateQueries({ queryKey: ['alerts'] }),
  });
  return (
    <FlatList
      data={shown}
      keyExtractor={(item) => String(item.id)}
      renderItem={({ item }) => (
        <Pressable
          onPress={() => {
            if (!item.read_at) markRead.mutate(item.id);
            const link = item.deep_link;
            if (link && /^\/product\/\d+$/.test(link)) {
              router.push({ pathname: '/product/[id]', params: { id: link.split('/')[2] } });
            }
          }}
          accessibilityRole="link"
          accessibilityLabel={`${item.read_at ? '' : 'New. '}${item.title}`}
          style={({ pressed }) => [
            styles.alert,
            { borderBottomColor: theme.border, opacity: pressed ? 0.6 : 1 },
            item.read_at ? null : { backgroundColor: theme.backgroundElement },
          ]}>
          <View style={[styles.dot, { backgroundColor: item.read_at ? 'transparent' : theme.text }]} />
          <View style={styles.text}>
            <ThemedText style={[styles.title, item.read_at ? null : styles.unreadTitle]} numberOfLines={2}>
              {item.title}
            </ThemedText>
            {item.body ? <ThemedText style={styles.alertBody}>{item.body}</ThemedText> : null}
            <ThemedText style={styles.meta} themeColor="textSecondary">
              {item.read_at ? '' : 'New · '}{kindLabel(item.kind)} · {formatAgo(item.created_at)}
            </ThemedText>
          </View>
        </Pressable>
      )}
      contentContainerStyle={styles.content}
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
      ListEmptyComponent={
        query.isPending ? <Loading />
        : query.isError ? <ErrorMessage error={query.error} onRetry={() => query.refetch()} />
        : (all?.length ?? 0) > 0 ? <Message title="Nothing matches" detail="Open Filters and clear one to see more." />
        : <Message title="No alerts yet" detail="Changes to watched articles appear here after each price and stock check." />
      }
    />
  );
}

function WatchPanel({ watches, value, onApply, onClose }: {
  watches: WatchedProduct[];
  value: WatchView;
  onApply: (next: WatchView) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<WatchView>(value);
  const set = (patch: Partial<WatchView>) => setDraft((current) => ({ ...current, ...patch }));
  const brands = useMemo(() => watchedBrands(watches), [watches]);
  const count = watches.filter((watch) => showWatch(watch, draft.show, draft.brands)).length;
  return (
    <SidePanel
      visible
      title="Filters & sort"
      onClose={onClose}
      onClear={() => setDraft(WATCH_DEFAULT)}
      onApply={() => {
        onApply(draft);
        onClose();
      }}
      applyLabel={`Show ${count} ${count === 1 ? 'article' : 'articles'}`}>
      <PanelSection title="Sort by" onClear={clearIf(draft.sort !== 'added_new', () => set({ sort: 'added_new' }))}>
        {WATCH_SORTS.map((item) => (
          <Chip key={item.key} label={item.label} selected={draft.sort === item.key} onPress={() => set({ sort: item.key })} />
        ))}
      </PanelSection>
      <PanelSection title="Show" onClear={clearIf(draft.show !== 'all', () => set({ show: 'all' }))}>
        {WATCH_SHOWS.map((item) => (
          <Chip key={item.key} label={item.label} selected={draft.show === item.key} onPress={() => set({ show: item.key })} />
        ))}
      </PanelSection>
      {brands.length > 1 ? (
        <PanelSection title="Brand" hint="None selected means every brand." onClear={clearIf(draft.brands.length > 0, () => set({ brands: [] }))}>
          {brands.map((brand) => (
            <Chip
              key={brand.slug}
              label={`${brand.name} · ${brand.count}`}
              selected={draft.brands.includes(brand.slug)}
              onPress={() => set({ brands: toggle(draft.brands, brand.slug) })}
            />
          ))}
        </PanelSection>
      ) : null}
    </SidePanel>
  );
}

function AlertPanel({ alerts, value, onApply, onClose }: {
  alerts: Alert[];
  value: AlertView;
  onApply: (next: AlertView) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<AlertView>(value);
  const set = (patch: Partial<AlertView>) => setDraft((current) => ({ ...current, ...patch }));
  const kinds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const alert of alerts) counts.set(alert.kind, (counts.get(alert.kind) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [alerts]);
  const count = showAlerts(alerts, draft.kinds, draft.unreadOnly, draft.sort).length;
  return (
    <SidePanel
      visible
      title="Filters & sort"
      onClose={onClose}
      onClear={() => setDraft(ALERT_DEFAULT)}
      onApply={() => {
        onApply(draft);
        onClose();
      }}
      applyLabel={`Show ${count} ${count === 1 ? 'alert' : 'alerts'}`}>
      <PanelSection title="Sort by" onClear={clearIf(draft.sort !== 'new', () => set({ sort: 'new' }))}>
        <Chip label="Newest first" selected={draft.sort === 'new'} onPress={() => set({ sort: 'new' })} />
        <Chip label="Oldest first" selected={draft.sort === 'old'} onPress={() => set({ sort: 'old' })} />
      </PanelSection>
      <PanelSection title="Show" onClear={clearIf(draft.unreadOnly, () => set({ unreadOnly: false }))}>
        <Chip label="All" selected={!draft.unreadOnly} onPress={() => set({ unreadOnly: false })} />
        <Chip label="New only" selected={draft.unreadOnly} onPress={() => set({ unreadOnly: true })} />
      </PanelSection>
      {kinds.length > 1 ? (
        <PanelSection
          title="Kind of change"
          hint="None selected means every kind."
          onClear={clearIf(draft.kinds.length > 0, () => set({ kinds: [] }))}>
          {kinds.map(([kind, n]) => (
            <Chip
              key={kind}
              label={`${kindLabel(kind)} · ${n}`}
              selected={draft.kinds.includes(kind)}
              onPress={() => set({ kinds: toggle(draft.kinds, kind) })}
            />
          ))}
        </PanelSection>
      ) : null}
    </SidePanel>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    gap: Spacing.two,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  heading: { fontSize: 26, lineHeight: 32, fontWeight: 700 },
  segments: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.two },
  spacer: { flex: 1 },
  content: {
    paddingHorizontal: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.five,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three, borderBottomWidth: StyleSheet.hairlineWidth },
  thumb: { width: 64, height: 80, borderRadius: Radius.small, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  text: { flex: 1, gap: Spacing.half },
  brand: { fontSize: 11, lineHeight: 14, fontWeight: 600, textTransform: 'uppercase' },
  title: { fontSize: 14, lineHeight: 19, fontWeight: 500 },
  unreadTitle: { fontWeight: 700 },
  priceLine: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: Spacing.two },
  price: { fontSize: 14, lineHeight: 19, fontWeight: 700, fontVariant: ['tabular-nums'] },
  change: { fontSize: 12, lineHeight: 16, fontWeight: 700, fontVariant: ['tabular-nums'] },
  meta: { fontSize: 12, lineHeight: 16 },
  remove: {
    minHeight: MinTouch - 8,
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.small,
    borderWidth: StyleSheet.hairlineWidth,
  },
  alert: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.small,
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  alertBody: { fontSize: 13, lineHeight: 18, fontWeight: 600, fontVariant: ['tabular-nums'] },
});
