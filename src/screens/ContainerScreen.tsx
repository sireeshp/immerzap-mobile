import { useCallback } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useContainer } from '@/api/client';
import { FeaturedHero } from '@/components/FeaturedHero';
import { ModuleRow } from '@/components/ModuleRow';
import {
  ContainerSkeleton,
  EmptyState,
  ErrorState,
} from '@/components/States';
import { colors, sizes, spacing, typography } from '@/theme/tokens';

interface ContainerScreenProps {
  containerId: string;
  title: string;
}

export function ContainerScreen({ containerId, title }: ContainerScreenProps) {
  const { data, isLoading, isError, error, refetch, isRefetching } =
    useContainer(containerId);

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />

      <View style={styles.header}>
        <Text style={styles.eyebrow}>IMMERZAP</Text>
        <Text style={styles.title}>{title}</Text>
      </View>

      {isLoading ? (
        <ContainerSkeleton />
      ) : isError ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={onRefresh}
              tintColor={colors.brand}
            />
          }
        >
          {data?.featured && <FeaturedHero item={data.featured} />}

          {(!data?.modules || data.modules.length === 0) && (
            <EmptyState
              title={data?.emptyMessage ?? 'Nothing here yet'}
              body="Pull down to refresh, or try another tab."
            />
          )}

          {data?.modules?.map((mod, i) => (
            <ModuleRow key={`${mod.moduleId}-${i}`} module={mod} />
          ))}

          <View style={{ height: spacing.xxxl }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.void,
  },
  header: {
    paddingHorizontal: spacing.l,
    paddingTop: spacing.s,
    paddingBottom: spacing.m,
    gap: 2,
  },
  eyebrow: {
    color: colors.brand,
    fontSize: sizes.xs,
    ...typography.eyebrow,
  },
  title: {
    color: colors.text,
    fontSize: sizes.display,
    ...typography.display,
  },
  scroll: {
    paddingBottom: spacing.xl,
  },
});
