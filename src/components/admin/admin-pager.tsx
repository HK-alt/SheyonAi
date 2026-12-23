import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { useAdminTheme } from '@/hooks/use-admin-theme';

interface AdminPagerProps {
  offset: number;
  pageSize: number;
  totalCount: number;
  itemCount: number;
  onPageChange: (nextOffset: number) => void;
  /** Show page number buttons (default true on web) */
  showPageNumbers?: boolean;
}

export function AdminPager({
  offset,
  pageSize,
  totalCount,
  itemCount,
  onPageChange,
  showPageNumbers,
}: AdminPagerProps) {
  const theme = useAdminTheme();
  const pageStart = totalCount === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + itemCount, totalCount);
  const canPrev = offset > 0;
  const canNext = offset + pageSize < totalCount;
  const currentPage = Math.floor(offset / pageSize) + 1;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const showNums = showPageNumbers ?? Platform.OS === 'web';

  // Build a window of up to 5 page numbers around the current page
  const pageNums: number[] = [];
  if (showNums && totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) pageNums.push(i);
  } else if (showNums) {
    const start = Math.max(1, currentPage - 2);
    const end = Math.min(totalPages, currentPage + 2);
    if (start > 1) pageNums.push(1);
    if (start > 2) pageNums.push(-1); // ellipsis
    for (let i = start; i <= end; i++) pageNums.push(i);
    if (end < totalPages - 1) pageNums.push(-2); // ellipsis
    if (end < totalPages) pageNums.push(totalPages);
  }

  return (
    <View style={styles.pagerRow}>
      {/* Result summary */}
      <ThemedText style={[styles.resultCount, { color: theme.textSecondary }]}>
        {totalCount === 0
          ? 'No results'
          : `${pageStart}–${pageEnd} of ${totalCount.toLocaleString()}`}
      </ThemedText>

      <View style={styles.pagerBtns}>
        {/* Previous */}
        <Pressable
          disabled={!canPrev}
          onPress={() => onPageChange(Math.max(0, offset - pageSize))}
          style={({ pressed }) => [
            styles.pagerBtn,
            {
              borderColor: theme.headerBorder,
              backgroundColor: theme.composerBackground,
              opacity: canPrev ? 1 : 0.38,
            },
            pressed && canPrev && { opacity: 0.65 },
          ]}>
          <SymbolView
            name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' } as any}
            size={13}
            weight="semibold"
            tintColor={theme.textSecondary}
          />
          <ThemedText style={[styles.pagerBtnText, { color: theme.textSecondary }]}>
            Prev
          </ThemedText>
        </Pressable>

        {/* Page number pills */}
        {showNums &&
          pageNums.map((n, i) =>
            n < 0 ? (
              <ThemedText
                key={`ellipsis-${i}`}
                style={[styles.ellipsis, { color: theme.textSecondary }]}>
                …
              </ThemedText>
            ) : (
              <Pressable
                key={n}
                onPress={() => onPageChange((n - 1) * pageSize)}
                style={({ pressed }) => [
                  styles.pageNum,
                  {
                    backgroundColor: n === currentPage ? theme.accent : theme.composerBackground,
                    borderColor: n === currentPage ? theme.accent : theme.headerBorder,
                  },
                  pressed && { opacity: 0.7 },
                ]}>
                <ThemedText
                  style={[
                    styles.pageNumText,
                    { color: n === currentPage ? '#fff' : theme.textSecondary },
                    n === currentPage && { fontWeight: '700' },
                  ]}>
                  {n}
                </ThemedText>
              </Pressable>
            )
          )}

        {/* Next */}
        <Pressable
          disabled={!canNext}
          onPress={() => onPageChange(offset + pageSize)}
          style={({ pressed }) => [
            styles.pagerBtn,
            {
              borderColor: theme.headerBorder,
              backgroundColor: theme.composerBackground,
              opacity: canNext ? 1 : 0.38,
            },
            pressed && canNext && { opacity: 0.65 },
          ]}>
          <ThemedText style={[styles.pagerBtnText, { color: theme.textSecondary }]}>
            Next
          </ThemedText>
          <SymbolView
            name={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } as any}
            size={13}
            weight="semibold"
            tintColor={theme.textSecondary}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pagerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  resultCount: {
    fontSize: 12,
    fontWeight: '500',
  },
  pagerBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pagerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 6,
    ...Platform.select({ web: { cursor: 'pointer' } as any }),
  },
  pagerBtnText: {
    fontSize: 12,
    fontWeight: '500',
  },
  pageNum: {
    width: 30,
    height: 30,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({ web: { cursor: 'pointer' } as any }),
  },
  pageNumText: {
    fontSize: 12,
    fontWeight: '500',
  },
  ellipsis: {
    fontSize: 12,
    paddingHorizontal: 4,
  },
});
