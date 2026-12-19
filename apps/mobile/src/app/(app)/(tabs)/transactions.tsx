import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import type {
  CategoryResponse,
  TransactionCreate,
  TransactionKind,
  TransactionListQuery,
  TransactionResponse,
} from '@nemo/shared';
import { NemoMascot } from '../../../components/mascot/NemoMascot';
import {
  AppCard,
  AppHeader,
  AppModal,
  AppScreen,
  AmountInput,
  DateField,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PrimaryButton,
  SecondaryButton,
  TextInput,
  TransactionItem,
} from '../../../components/ui';
import { useAuth } from '../../../contexts/AuthContext';
import { useTheme } from '../../../theme/ThemeContext';
import { radii, spacing } from '../../../theme/tokens';
import { useVoiceTranscription } from '../../../hooks/useVoiceTranscription';
import { parseVoiceTransactionTranscript } from '../../../utils/voice-transaction';
import {
  triggerSelectionHaptic,
  triggerSuccessHaptic,
} from '../../../utils/haptic-feedback';
import {
  apiErrorMessage,
  authErrorMessage,
  createTransaction,
  deleteTransaction,
  fetchBudgets,
  fetchCategories,
  fetchNotificationPreferences,
  fetchTransactions,
  updateTransaction,
} from '../../../services/api';
import { notifyBudgetCrossing } from '../../../services/local-notifications';
import {
  displayCalendarDate,
  formatCalendarDate,
  transactionDateToIso,
  transactionIsoToLocalDate,
} from '../../../utils/calendar-date';
import { currentCalendarMonth } from '../../../utils/calendar-month';
import {
  formatPaiseAmount,
  paiseToRupees,
  rupeesToPaise,
} from '../../../utils/financial-amount';

const pageSize = 50;

interface FilterValues {
  kind: TransactionKind | 'all';
  categoryId: string | null;
  from: Date | null;
  to: Date | null;
}

interface TransactionFormValues {
  kind: TransactionKind;
  categoryId: string;
  amount: string;
  description: string;
  date: Date;
}

interface FilterChipProps {
  label: string;
  selected: boolean;
  onPress(): void;
}

function FilterChip({ label, selected, onPress }: FilterChipProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.primary : colors.card,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}
    >
      <Text
        style={[
          styles.chipLabel,
          { color: selected ? colors.onPrimary : colors.text },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function emptyForm(kind: TransactionKind, categories: CategoryResponse[]): TransactionFormValues {
  return {
    kind,
    categoryId: categories.find((category) => category.kind === kind)?.id ?? '',
    amount: '',
    description: '',
    date: new Date(),
  };
}

export default function TransactionsScreen() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const accessToken = session?.access_token ?? null;
  const userId = session?.user.id ?? null;
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [categoriesUserId, setCategoriesUserId] = useState<string | null>(null);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [categoryReload, setCategoryReload] = useState(0);
  const [transactions, setTransactions] = useState<TransactionResponse[]>([]);
  const [transactionsUserId, setTransactionsUserId] = useState<string | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<FilterValues>({
    kind: 'all',
    categoryId: null,
    from: null,
    to: null,
  });
  const [filterDraft, setFilterDraft] = useState<FilterValues>(filters);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [filtersVisible, setFiltersVisible] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [formValues, setFormValues] = useState<TransactionFormValues>(
    emptyForm('expense', []),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [notificationNotice, setNotificationNotice] = useState<string | null>(
    null,
  );
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [editingTransaction, setEditingTransaction] =
    useState<TransactionResponse | null>(null);
  const [selectedTransaction, setSelectedTransaction] =
    useState<TransactionResponse | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const listRequest = useRef(0);
  const activeUserId = useRef(userId);
  activeUserId.current = userId;
  const visibleCategories = useMemo(
    () => (categoriesUserId === userId ? categories : []),
    [categories, categoriesUserId, userId],
  );
  const visibleTransactions = useMemo(
    () => (transactionsUserId === userId ? transactions : []),
    [transactions, transactionsUserId, userId],
  );
  const visibleTotal = transactionsUserId === userId ? total : 0;
  const visiblePage = transactionsUserId === userId ? page : 1;
  const applyVoiceTransactionDraft = useCallback(
    (transcript: string) => {
      const parsed = parseVoiceTransactionTranscript(transcript);
      if (!parsed.ok) {
        setFormError(
          parsed.reason === 'kind'
            ? 'Say “spent” or “paid” for an expense, or “received” or “earned” for income.'
            : 'Include a rupee amount with no more than two decimal places.',
        );
        return;
      }
      setFormValues((current) => ({
        ...current,
        kind: parsed.kind,
        categoryId:
          visibleCategories.find((category) => category.kind === parsed.kind)
            ?.id ?? '',
        amount: paiseToRupees(parsed.amountPaise),
        description: parsed.description,
        date: new Date(),
      }));
      setFormError(null);
      setFormVisible(true);
    },
    [visibleCategories],
  );
  const {
    isListening,
    voiceError,
    startListening,
    stopListening,
  } = useVoiceTranscription(applyVoiceTransactionDraft);

  useEffect(() => {
    if (!accessToken) {
      setCategories([]);
      setCategoriesError('Sign in again to load your transaction categories.');
      setCategoriesLoading(false);
      return;
    }

    let active = true;
    setCategoriesLoading(true);
    setCategoriesError(null);
    void fetchCategories(accessToken)
      .then((result) => {
        if (active) {
          setCategories(result);
          setCategoriesUserId(userId);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setCategoriesError(authErrorMessage(error));
        }
      })
      .finally(() => {
        if (active) {
          setCategoriesLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [accessToken, categoryReload, userId]);

  useEffect(() => {
    if (!accessToken) {
      setListError('Sign in again to load your transactions.');
      setIsLoading(false);
      return;
    }

    const requestId = ++listRequest.current;
    const query: TransactionListQuery = {
      page: 1,
      limit: pageSize,
      q: search.trim() || undefined,
      kind: filters.kind === 'all' ? undefined : filters.kind,
      categoryId: filters.categoryId ?? undefined,
      from: filters.from ? formatCalendarDate(filters.from) : undefined,
      to: filters.to ? formatCalendarDate(filters.to) : undefined,
    };
    setIsLoading(true);
    setListError(null);
    setLoadMoreError(null);

    const timer = setTimeout(() => {
      void fetchTransactions(accessToken, query)
        .then((result) => {
          if (requestId === listRequest.current) {
            setTransactions(result.transactions);
            setTransactionsUserId(userId);
            setTotal(result.total);
            setPage(result.page);
          }
        })
        .catch((error: unknown) => {
          if (requestId === listRequest.current) {
            setListError(authErrorMessage(error));
          }
        })
        .finally(() => {
          if (requestId === listRequest.current) {
            setIsLoading(false);
          }
        });
    }, search.trim() ? 250 : 0);

    return () => {
      clearTimeout(timer);
      listRequest.current += 1;
    };
  }, [accessToken, filters, refreshKey, search, userId]);

  const categoryById = useMemo(
    () =>
      new Map(visibleCategories.map((category) => [category.id, category])),
    [visibleCategories],
  );

  const activeFilterCount =
    Number(filters.kind !== 'all') +
    Number(filters.categoryId !== null) +
    Number(filters.from !== null || filters.to !== null);

  const loadMore = useCallback(async () => {
    if (
      !accessToken ||
      isLoading ||
      isLoadingMore ||
      visibleTransactions.length >= visibleTotal
    ) {
      return;
    }
    const nextPage = visiblePage + 1;
    const query: TransactionListQuery = {
      page: nextPage,
      limit: pageSize,
      q: search.trim() || undefined,
      kind: filters.kind === 'all' ? undefined : filters.kind,
      categoryId: filters.categoryId ?? undefined,
      from: filters.from ? formatCalendarDate(filters.from) : undefined,
      to: filters.to ? formatCalendarDate(filters.to) : undefined,
    };
    setIsLoadingMore(true);
    setLoadMoreError(null);
    try {
      const result = await fetchTransactions(accessToken, query);
      if (activeUserId.current !== userId) {
        return;
      }
      setTransactions((current) => [...current, ...result.transactions]);
      setTransactionsUserId(userId);
      setTotal(result.total);
      setPage(result.page);
    } catch (error) {
      if (activeUserId.current === userId) {
        setLoadMoreError(authErrorMessage(error));
      }
    } finally {
      setIsLoadingMore(false);
    }
  }, [
    accessToken,
    filters,
    isLoading,
    isLoadingMore,
    search,
    userId,
    visiblePage,
    visibleTotal,
    visibleTransactions.length,
  ]);

  const openAddForm = () => {
    setEditingTransaction(null);
    setFormValues(emptyForm('expense', visibleCategories));
    setFormError(null);
    setActionSuccess(null);
    setFormVisible(true);
  };

  const openVoiceForm = () => {
    openAddForm();
    void startListening();
  };

  const openEditForm = () => {
    if (!selectedTransaction) {
      return;
    }
    const transaction = selectedTransaction;
    setEditingTransaction(transaction);
    setFormValues({
      kind: transaction.kind,
      categoryId: visibleCategories.some(
        (category) => category.id === transaction.categoryId,
      )
        ? transaction.categoryId
        : '',
      amount: paiseToRupees(transaction.amountPaise),
      description: transaction.description,
      date:
        transactionIsoToLocalDate(transaction.transactionDate) ?? new Date(),
    });
    setSelectedTransaction(null);
    setFormError(null);
    setActionSuccess(null);
    setFormVisible(true);
  };

  const formCategories = visibleCategories.filter(
    (category) => category.kind === formValues.kind,
  );

  const submitForm = async () => {
    if (!accessToken) {
      setFormError('Sign in again before saving this transaction.');
      return;
    }
    if (!formValues.categoryId) {
      setFormError('Choose a category for this transaction.');
      return;
    }

    let amountPaise: number;
    try {
      amountPaise = rupeesToPaise(formValues.amount) ?? 0;
    } catch (error) {
      setFormError(apiErrorMessage(error));
      return;
    }
    if (amountPaise < 1) {
      setFormError('Enter an amount greater than ₹0.00.');
      return;
    }

    const input: TransactionCreate = {
      kind: formValues.kind,
      categoryId: formValues.categoryId,
      amountPaise,
      transactionDate: transactionDateToIso(formValues.date),
      description: formValues.description.trim(),
    };
    setIsSaving(true);
    setFormError(null);

    let budgetsBefore: Awaited<ReturnType<typeof fetchBudgets>> | null = null;
    let budgetCheckFailure: string | null = null;
    const transactionMonth = formatCalendarDate(formValues.date).slice(0, 7);
    if (
      formValues.kind === 'expense' &&
      transactionMonth === currentCalendarMonth()
    ) {
      try {
        budgetsBefore = await fetchBudgets(accessToken, currentCalendarMonth());
      } catch (error) {
        budgetCheckFailure = apiErrorMessage(error);
      }
    }

    try {
      if (editingTransaction) {
        await updateTransaction(accessToken, editingTransaction.id, input);
      } else {
        await createTransaction(accessToken, input);
      }
      setFormVisible(false);
      setEditingTransaction(null);
      setRefreshKey((current) => current + 1);
      setActionSuccess(editingTransaction ? 'Transaction updated.' : 'Transaction saved.');
      setNotificationNotice(
        budgetCheckFailure
          ? `Transaction saved, but Nemo could not check for a budget alert: ${budgetCheckFailure}`
          : null,
      );
      triggerSuccessHaptic();
      if (budgetsBefore) {
        try {
          const [preferences, budgetsAfter] = await Promise.all([
            fetchNotificationPreferences(accessToken),
            fetchBudgets(accessToken, transactionMonth),
          ]);
          const previousBudget = budgetsBefore.budgets.find(
            (budget) => budget.categoryId === input.categoryId,
          );
          const updatedBudget = budgetsAfter.budgets.find(
            (budget) => budget.categoryId === input.categoryId,
          );
          if (
            preferences.localNotificationsEnabled &&
            preferences.spendingAlerts &&
            previousBudget &&
            updatedBudget &&
            previousBudget.spentPaise < previousBudget.limitPaise &&
            updatedBudget.spentPaise >= updatedBudget.limitPaise
          ) {
            const notified = await notifyBudgetCrossing(
              updatedBudget.categoryName,
              updatedBudget.limitPaise,
            );
            if (!notified) {
              setNotificationNotice(
                'The transaction was saved, but this device cannot show the budget alert because local notification permission is unavailable.',
              );
            }
          }
        } catch (error) {
          setNotificationNotice(
            `Transaction saved, but the budget alert could not be checked: ${apiErrorMessage(error)}`,
          );
        }
      }
    } catch (error) {
      setFormError(authErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!accessToken || !selectedTransaction) {
      setDeleteError('Sign in again before deleting this transaction.');
      return;
    }
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteTransaction(accessToken, selectedTransaction.id);
      setSelectedTransaction(null);
      setIsConfirmingDelete(false);
      setRefreshKey((current) => current + 1);
      setActionSuccess('Transaction deleted.');
      triggerSuccessHaptic();
    } catch (error) {
      setDeleteError(authErrorMessage(error));
    } finally {
      setIsDeleting(false);
    }
  };

  const openFilters = () => {
    setFilterDraft(filters);
    setFilterError(null);
    setFiltersVisible(true);
  };

  const applyFilters = () => {
    if (
      filterDraft.from &&
      filterDraft.to &&
      formatCalendarDate(filterDraft.from) > formatCalendarDate(filterDraft.to)
    ) {
      setFilterError('The start date must be on or before the end date.');
      return;
    }
    setFilters(filterDraft);
    setFiltersVisible(false);
  };

  const clearFilters = () => {
    setFilterDraft({ kind: 'all', categoryId: null, from: null, to: null });
    setFilterError(null);
  };

  const filterCategories = visibleCategories.filter(
    (category) =>
      filterDraft.kind === 'all' || category.kind === filterDraft.kind,
  );
  const selectedTransactionDate = selectedTransaction
    ? transactionIsoToLocalDate(selectedTransaction.transactionDate)
    : null;

  return (
    <AppScreen>
      <AppHeader
        eyebrow="YOUR ACTIVITY"
        title="Transactions"
        subtitle="A clear record of money coming in and going out."
        rightAdornment={
          <View style={styles.headerAction}>
            <PrimaryButton label="Add" onPress={openAddForm} />
          </View>
        }
      />

      <SecondaryButton
        label="Import bank statement PDF"
        onPress={() =>
          router.push('/(app)/statement-import' as import('expo-router').Href)
        }
      />
      <View style={styles.featureLinks}>
        <SecondaryButton
          label="Add by voice · draft only"
          onPress={openVoiceForm}
        />
        <SecondaryButton
          label="Possible recurring expenses"
          onPress={() =>
            router.push('/(app)/recurring-transactions' as import('expo-router').Href)
          }
        />
        <SecondaryButton
          label="Purchase simulator"
          onPress={() =>
            router.push(
              '/(app)/purchase-simulator' as import('expo-router').Href,
            )
          }
        />
      </View>
      {voiceError ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.helperText, { color: colors.danger }]}
        >
          {voiceError}
        </Text>
      ) : null}
      {notificationNotice ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.helperText, { color: colors.secondaryText }]}
        >
          {notificationNotice}
        </Text>
      ) : null}
      {actionSuccess ? (
        <View style={styles.successNotice}>
          <NemoMascot expression="happy" size={40} />
          <Text style={[styles.helperText, { color: colors.accent }]}>
            {actionSuccess}
          </Text>
        </View>
      ) : null}

      {categoriesError ? (
        <ErrorState
          title="Categories unavailable"
          message={categoriesError}
          onRetry={() => setCategoryReload((current) => current + 1)}
          retrying={categoriesLoading}
        />
      ) : null}

      <TextInput
        label="Search transactions"
        value={search}
        onChangeText={(value) => setSearch(value.slice(0, 100))}
        placeholder="Search descriptions"
        accessibilityLabel="Search transactions by description"
      />

      <View style={styles.filterRow}>
        <FilterChip
          label="All"
          selected={filters.kind === 'all'}
          onPress={() => setFilters((current) => ({ ...current, kind: 'all' }))}
        />
        <FilterChip
          label="Income"
          selected={filters.kind === 'income'}
          onPress={() =>
            setFilters((current) => ({
              ...current,
              kind: 'income',
              categoryId:
                current.categoryId &&
                categoryById.get(current.categoryId)?.kind !== 'income'
                  ? null
                  : current.categoryId,
            }))
          }
        />
        <FilterChip
          label="Expenses"
          selected={filters.kind === 'expense'}
          onPress={() =>
            setFilters((current) => ({
              ...current,
              kind: 'expense',
              categoryId:
                current.categoryId &&
                categoryById.get(current.categoryId)?.kind !== 'expense'
                  ? null
                  : current.categoryId,
            }))
          }
        />
        <SecondaryButton
          label={activeFilterCount ? `Filters · ${activeFilterCount}` : 'Filters'}
          onPress={openFilters}
        />
      </View>

      {isLoading && visibleTransactions.length === 0 ? (
        <AppCard>
          <View style={styles.skeletonList}>
            <LoadingSkeleton height={56} />
            <LoadingSkeleton height={56} />
            <LoadingSkeleton height={56} />
          </View>
        </AppCard>
      ) : listError ? (
        <ErrorState
          message={listError}
          onRetry={() => setRefreshKey((current) => current + 1)}
          retrying={isLoading}
        />
      ) : visibleTransactions.length === 0 ? (
        <AppCard layout="centered">
          <EmptyState
            description={
              search || activeFilterCount
                ? 'Try another search or clear the filters to see more transactions.'
                : 'Add your first income or expense to start keeping track.'
            }
            illustration={<NemoMascot expression="thinking" size={96} />}
            title={search || activeFilterCount ? 'No matches found' : 'Nothing here yet'}
            action={
              search || activeFilterCount ? (
                <SecondaryButton
                  label="Clear search and filters"
                  onPress={() => {
                    setSearch('');
                    setFilters({
                      kind: 'all',
                      categoryId: null,
                      from: null,
                      to: null,
                    });
                  }}
                />
              ) : (
                <PrimaryButton label="Add transaction" onPress={openAddForm} />
              )
            }
          />
        </AppCard>
      ) : (
        <AppCard>
          <View style={styles.listHeader}>
            <Text style={[styles.resultCount, { color: colors.secondaryText }]}>
              {visibleTotal} {visibleTotal === 1 ? 'transaction' : 'transactions'}
            </Text>
            {isLoading ? (
              <ActivityIndicator color={colors.primary} size="small" />
            ) : null}
          </View>
          <View style={styles.transactionList}>
            {visibleTransactions.map((transaction) => {
              const date = transactionIsoToLocalDate(transaction.transactionDate);
              const subtitle = [
                transaction.categoryName,
                date ? displayCalendarDate(date) : '',
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <Pressable
                  key={transaction.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${transaction.categoryName}, ${transaction.kind}, ${formatPaiseAmount(transaction.amountPaise)}`}
                  onPress={() => {
                    setSelectedTransaction(transaction);
                    setIsConfirmingDelete(false);
                    setDeleteError(null);
                  }}
                  style={styles.transactionPressable}
                >
                  <TransactionItem
                    title={transaction.description || transaction.categoryName}
                    subtitle={subtitle}
                    kind={transaction.kind}
                    amountLabel={`${transaction.kind === 'income' ? '+' : '−'}${formatPaiseAmount(transaction.amountPaise)}`}
                  />
                </Pressable>
              );
            })}
          </View>
          {loadMoreError ? (
            <ErrorState
              message={loadMoreError}
              onRetry={loadMore}
              retrying={isLoadingMore}
            />
          ) : !isLoading && visibleTransactions.length < visibleTotal ? (
            <SecondaryButton
              label="Load more"
              loading={isLoadingMore}
              onPress={loadMore}
            />
          ) : null}
        </AppCard>
      )}

      <AppModal
        visible={filtersVisible}
        title="Filter transactions"
        onClose={() => setFiltersVisible(false)}
      >
        <Text style={[styles.fieldLabel, { color: colors.text }]}>Type</Text>
        <View style={styles.voiceDraft}>
          <SecondaryButton
            label={isListening ? 'Stop listening' : 'Speak transaction details'}
            onPress={() =>
              isListening ? stopListening() : void startListening()
            }
          />
          {isListening ? (
            <View style={styles.listeningRow}>
              <NemoMascot expression="listening" size={40} />
              <Text
                accessibilityLiveRegion="polite"
                style={[styles.helperText, { color: colors.primary }]}
              >
                Listening. Check and edit every detail before saving.
              </Text>
            </View>
          ) : null}
          <Text style={[styles.helperText, { color: colors.secondaryText }]}>
            Your device’s speech service transcribes audio and may process it
            according to its privacy policy. Nemo never saves the transcript
            until you tap Save transaction.
          </Text>
        </View>
        <View style={styles.filterRow}>
          <FilterChip
            label="All"
            selected={filterDraft.kind === 'all'}
            onPress={() =>
              setFilterDraft((current) => ({
                ...current,
                kind: 'all',
              }))
            }
          />
          <FilterChip
            label="Income"
            selected={filterDraft.kind === 'income'}
            onPress={() =>
              setFilterDraft((current) => ({
                ...current,
                kind: 'income',
                categoryId:
                  current.categoryId &&
                  categoryById.get(current.categoryId)?.kind !== 'income'
                    ? null
                    : current.categoryId,
              }))
            }
          />
          <FilterChip
            label="Expenses"
            selected={filterDraft.kind === 'expense'}
            onPress={() =>
              setFilterDraft((current) => ({
                ...current,
                kind: 'expense',
                categoryId:
                  current.categoryId &&
                  categoryById.get(current.categoryId)?.kind !== 'expense'
                    ? null
                    : current.categoryId,
              }))
            }
          />
        </View>
        <Text style={[styles.fieldLabel, { color: colors.text }]}>Category</Text>
        <View style={styles.filterRow}>
          <FilterChip
            label="All categories"
            selected={filterDraft.categoryId === null}
            onPress={() =>
              setFilterDraft((current) => ({ ...current, categoryId: null }))
            }
          />
          {filterCategories.map((category) => (
            <FilterChip
              key={category.id}
              label={category.name}
              selected={filterDraft.categoryId === category.id}
              onPress={() =>
                setFilterDraft((current) => ({
                  ...current,
                  categoryId: category.id,
                }))
              }
            />
          ))}
        </View>
        <DateField
          label="From"
          value={filterDraft.from}
          onChange={(from) => setFilterDraft((current) => ({ ...current, from }))}
          allowClear
        />
        <DateField
          label="To"
          value={filterDraft.to}
          onChange={(to) => setFilterDraft((current) => ({ ...current, to }))}
          allowClear
        />
        {filterError ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>
            {filterError}
          </Text>
        ) : null}
        <View style={styles.modalActions}>
          <SecondaryButton label="Clear filters" onPress={clearFilters} />
          <PrimaryButton label="Apply filters" onPress={applyFilters} />
        </View>
      </AppModal>

      <AppModal
        visible={formVisible}
        title={editingTransaction ? 'Edit transaction' : 'Add transaction'}
        onClose={() => {
          setFormVisible(false);
          setEditingTransaction(null);
        }}
      >
        <Text style={[styles.fieldLabel, { color: colors.text }]}>Type</Text>
        <View style={styles.filterRow}>
          <FilterChip
            label="Expense"
            selected={formValues.kind === 'expense'}
            onPress={() =>
              setFormValues((current) => ({
                ...current,
                kind: 'expense',
                categoryId:
                  visibleCategories.find((category) => category.kind === 'expense')
                    ?.id ?? '',
              }))
            }
          />
          <FilterChip
            label="Income"
            selected={formValues.kind === 'income'}
            onPress={() =>
              setFormValues((current) => ({
                ...current,
                kind: 'income',
                categoryId:
                  visibleCategories.find((category) => category.kind === 'income')
                    ?.id ?? '',
              }))
            }
          />
        </View>
        <AmountInput
          label="Amount"
          value={formValues.amount}
          onChangeText={(amount) =>
            setFormValues((current) => ({ ...current, amount }))
          }
          placeholder="0.00"
          helperText="Enter rupees with up to two decimal places."
        />
        <Text style={[styles.fieldLabel, { color: colors.text }]}>Category</Text>
        {categoriesLoading ? (
          <LoadingSkeleton height={52} />
        ) : formCategories.length ? (
          <View style={styles.filterRow}>
            {formCategories.map((category) => (
              <FilterChip
                key={category.id}
                label={category.name}
                selected={formValues.categoryId === category.id}
                onPress={() =>
                  setFormValues((current) => ({
                    ...current,
                    categoryId: category.id,
                  }))
                }
              />
            ))}
          </View>
        ) : (
          <Text style={[styles.helperText, { color: colors.secondaryText }]}>
            No categories are available for this transaction type.
          </Text>
        )}
        {categoriesError ? (
          <ErrorState
            message={categoriesError}
            onRetry={() => setCategoryReload((current) => current + 1)}
            retrying={categoriesLoading}
          />
        ) : null}
        <TextInput
          label="Description"
          value={formValues.description}
          onChangeText={(description) =>
            setFormValues((current) => ({
              ...current,
              description: description.slice(0, 500),
            }))
          }
          placeholder="Optional note"
          helperText={`${formValues.description.length}/500`}
          autoCapitalize="sentences"
        />
        <DateField
          label="Transaction date"
          value={formValues.date}
          onChange={(date) => {
            if (date) {
              setFormValues((current) => ({ ...current, date }));
            }
          }}
        />
        {formError ? (
          <Text style={[styles.errorText, { color: colors.danger }]}>
            {formError}
          </Text>
        ) : null}
        <PrimaryButton
          label={editingTransaction ? 'Save changes' : 'Save transaction'}
          loading={isSaving}
          disabled={categoriesLoading || formCategories.length === 0}
          onPress={submitForm}
        />
      </AppModal>

      <AppModal
        visible={selectedTransaction !== null}
        title="Transaction details"
        onClose={() => {
          setSelectedTransaction(null);
          setIsConfirmingDelete(false);
        }}
      >
        {selectedTransaction ? (
          <>
            <Text style={[styles.detailAmount, { color: colors.text }]}>
              {selectedTransaction.kind === 'income' ? '+' : '−'}
              {formatPaiseAmount(selectedTransaction.amountPaise)}
            </Text>
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: colors.secondaryText }]}>
                Type
              </Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>
                {selectedTransaction.kind === 'income' ? 'Income' : 'Expense'}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: colors.secondaryText }]}>
                Category
              </Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>
                {selectedTransaction.categoryName}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: colors.secondaryText }]}>
                Date
              </Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>
                {selectedTransactionDate
                  ? displayCalendarDate(selectedTransactionDate)
                  : selectedTransaction.transactionDate}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={[styles.detailLabel, { color: colors.secondaryText }]}>
                Description
              </Text>
              <Text style={[styles.detailValue, { color: colors.text }]}>
                {selectedTransaction.description || 'No description'}
              </Text>
            </View>
            {deleteError ? (
              <Text style={[styles.errorText, { color: colors.danger }]}>
                {deleteError}
              </Text>
            ) : null}
            {isConfirmingDelete ? (
              <>
                <Text style={[styles.helperText, { color: colors.secondaryText }]}>
                  Delete this transaction? This cannot be undone.
                </Text>
                <View style={styles.modalActions}>
                  <SecondaryButton
                    label="Keep transaction"
                    disabled={isDeleting}
                    onPress={() => setIsConfirmingDelete(false)}
                  />
                  <PrimaryButton
                    label="Confirm delete"
                    loading={isDeleting}
                    onPress={confirmDelete}
                  />
                </View>
              </>
            ) : (
              <View style={styles.modalActions}>
                <SecondaryButton label="Edit" onPress={openEditForm} />
                <SecondaryButton
                  label="Delete"
                  onPress={() => {
                    setIsConfirmingDelete(true);
                    setDeleteError(null);
                  }}
                />
              </View>
            )}
          </>
        ) : null}
      </AppModal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  headerAction: {
    minWidth: 76,
  },
  featureLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  successNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  voiceDraft: {
    gap: spacing.sm,
  },
  listeningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  chip: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radii.pill,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  skeletonList: {
    gap: spacing.md,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  resultCount: {
    fontSize: 13,
    fontWeight: '600',
  },
  transactionList: {
    gap: spacing.md,
  },
  transactionPressable: {
    minHeight: 58,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  modalActions: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
  },
  helperText: {
    fontSize: 13,
    lineHeight: 19,
  },
  detailAmount: {
    marginBottom: spacing.md,
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
  },
  detailRow: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#66708040',
  },
  detailLabel: {
    fontSize: 13,
  },
  detailValue: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
  },
});
