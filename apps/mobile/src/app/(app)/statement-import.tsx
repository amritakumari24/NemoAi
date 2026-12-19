import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile } from 'expo-file-system';
import type {
  CategoryResponse,
  StatementDetailResponse,
  StatementExtractedTransaction,
  StatementSummary,
  TransactionKind,
} from '@nemo/shared';
import { AppCard, AppHeader, AppScreen, DateField, EmptyState, PrimaryButton, SecondaryButton, TextInput } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import {
  apiErrorMessage,
  fetchCategories,
  fetchBudgets,
  fetchNotificationPreferences,
  fetchStatement,
  fetchStatements,
  importStatement,
  reviewStatementTransaction,
  uploadStatement,
} from '../../services/api';
import { notifyBudgetCrossing } from '../../services/local-notifications';
import { useTheme } from '../../theme/ThemeContext';
import { radii, spacing } from '../../theme/tokens';
import { currentCalendarMonth } from '../../utils/calendar-month';
import { transactionDateToIso, transactionIsoToLocalDate } from '../../utils/calendar-date';
import { formatPaiseAmount, paiseToRupees, rupeesToPaise } from '../../utils/financial-amount';

const maximumFileBytes = 10 * 1024 * 1024;

interface SelectedDocument {
  name: string;
  uri: string;
  size: number;
  webFile?: Blob;
}

interface TransactionDraft {
  transactionDate: Date;
  amount: string;
  description: string;
  kind: TransactionKind;
  categoryId: string;
}

function formatFileSize(size: number): string {
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function draftFor(transaction: StatementExtractedTransaction): TransactionDraft {
  return {
    transactionDate:
      transactionIsoToLocalDate(transaction.transactionDate) ?? new Date(),
    amount: paiseToRupees(transaction.amountPaise),
    description: transaction.description,
    kind: transaction.kind,
    categoryId: transaction.categoryId ?? '',
  };
}

function draftHasChanges(
  transaction: StatementExtractedTransaction,
  draft: TransactionDraft,
): boolean {
  let amountPaise: number | undefined;
  try {
    amountPaise = rupeesToPaise(draft.amount);
  } catch {
    return true;
  }
  return (
    transactionDateToIso(draft.transactionDate) !== transaction.transactionDate ||
    amountPaise !== transaction.amountPaise ||
    draft.description !== transaction.description ||
    draft.kind !== transaction.kind ||
    draft.categoryId !== (transaction.categoryId ?? '')
  );
}

function draftsFor(detail: StatementDetailResponse): Record<string, TransactionDraft> {
  return Object.fromEntries(
    detail.transactions.map((transaction) => [
      transaction.id,
      draftFor(transaction),
    ]),
  );
}

function statusLabel(status: StatementSummary['status']): string {
  return {
    uploaded: 'Uploaded',
    processing: 'Processing',
    review_required: 'Review required',
    completed: 'Completed',
    failed: 'Failed',
  }[status];
}

function StatementChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress(): void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.primary : colors.card,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}
    >
      <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function StatementImportScreen() {
  const { session } = useAuth();
  const { colors } = useTheme();
  const accessToken = session?.access_token ?? null;
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [statements, setStatements] = useState<StatementSummary[]>([]);
  const [detail, setDetail] = useState<StatementDetailResponse | null>(null);
  const [drafts, setDrafts] = useState<Record<string, TransactionDraft>>({});
  const [selectedDocument, setSelectedDocument] = useState<SelectedDocument | null>(null);
  const [uploadPhase, setUploadPhase] = useState<'idle' | 'uploading' | 'processing'>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [busyTransactionId, setBusyTransactionId] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [notificationNotice, setNotificationNotice] = useState<string | null>(null);

  const applyDetail = useCallback((nextDetail: StatementDetailResponse) => {
    setDetail(nextDetail);
    setDrafts(draftsFor(nextDetail));
    setStatements((current) => [
      nextDetail.statement,
      ...current.filter((item) => item.id !== nextDetail.statement.id),
    ]);
  }, []);

  const reload = useCallback(async () => {
    if (!accessToken) {
      setError('Sign in again to manage statements.');
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const [categoryResult, statementResult] = await Promise.all([
        fetchCategories(accessToken),
        fetchStatements(accessToken),
      ]);
      setCategories(categoryResult);
      setStatements(statementResult.statements);
      const resumable = statementResult.statements.find(
        (statement) => statement.status === 'review_required',
      );
      if (resumable) {
        applyDetail(await fetchStatement(accessToken, resumable.id));
      }
    } catch (requestError) {
      setError(apiErrorMessage(requestError));
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, applyDetail]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const categoryChoices = categories;
  const pendingCount = detail?.transactions.filter((transaction) => transaction.status === 'pending').length ?? 0;
  const confirmedCount = detail?.transactions.filter((transaction) => transaction.status === 'confirmed').length ?? 0;
  const dirtyReviewedCount =
    detail?.transactions.filter(
      (transaction) =>
        transaction.status !== 'pending' &&
        transaction.status !== 'imported' &&
        draftHasChanges(
          transaction,
          drafts[transaction.id] ?? draftFor(transaction),
        ),
    ).length ?? 0;

  const chooseDocument = async () => {
    setError(null);
    setSuccess(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) {
        return;
      }
      const asset = result.assets[0];
      if (!asset || !asset.name.toLowerCase().endsWith('.pdf')) {
        setError('Choose a PDF statement file.');
        return;
      }
      const file = asset.file ?? new ExpoFile(asset.uri);
      const size = asset.size ?? file.size;
      if (size > maximumFileBytes) {
        setError('PDF statements must be 10 MB or smaller.');
        return;
      }
      setSelectedDocument({
        name: asset.name,
        uri: asset.uri,
        size,
        ...(asset.file ? { webFile: asset.file } : {}),
      });
      setDetail(null);
    } catch (pickerError) {
      setError(apiErrorMessage(pickerError));
    }
  };

  const previewDocument = async () => {
    if (!selectedDocument) {
      return;
    }
    try {
      if (selectedDocument.webFile) {
        await Linking.openURL(URL.createObjectURL(selectedDocument.webFile));
        return;
      }
      const file = new ExpoFile(selectedDocument.uri);
      if (!(await file.canPreview({ mimeType: 'application/pdf' }))) {
        setError('This device cannot preview the selected PDF.');
        return;
      }
      await file.preview({ mimeType: 'application/pdf' });
    } catch (previewError) {
      setError(apiErrorMessage(previewError));
    }
  };

  const startUpload = async () => {
    if (!accessToken || !selectedDocument) {
      setError('Choose a PDF and sign in before uploading.');
      return;
    }
    setError(null);
    setSuccess(null);
    setUploadProgress(0);
    setUploadPhase('uploading');
    try {
      const sourceFile =
        selectedDocument.webFile ?? new ExpoFile(selectedDocument.uri);
      const file = sourceFile.slice(0, sourceFile.size, 'application/pdf');
      const result = await uploadStatement(
        accessToken,
        file,
        selectedDocument.name,
        (progress) => {
          setUploadProgress(progress);
          if (progress >= 100) {
            setUploadPhase('processing');
          }
        },
      );
      applyDetail(result);
      setStatements((current) => [
        result.statement,
        ...current.filter((item) => item.id !== result.statement.id),
      ]);
      setSelectedDocument(null);
      setSuccess('Statement processed. Review every extracted row before importing.');
    } catch (uploadError) {
      const uploadMessage = apiErrorMessage(uploadError);
      setError(uploadMessage);
      try {
        setStatements((await fetchStatements(accessToken)).statements);
      } catch (refreshError) {
        setError(`${uploadMessage} ${apiErrorMessage(refreshError)}`);
      }
    } finally {
      setUploadPhase('idle');
    }
  };

  const openStatement = async (statementId: string) => {
    if (!accessToken) {
      return;
    }
    setIsLoadingDetail(true);
    setError(null);
    setSuccess(null);
    try {
      applyDetail(await fetchStatement(accessToken, statementId));
      setSelectedDocument(null);
    } catch (requestError) {
      setError(apiErrorMessage(requestError));
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const updateDraft = (
    transactionId: string,
    update: Partial<TransactionDraft>,
  ) => {
    setDrafts((current) => ({
      ...current,
      [transactionId]: { ...current[transactionId]!, ...update },
    }));
  };

  const confirmTransaction = async (transaction: StatementExtractedTransaction) => {
    if (!accessToken || !detail) {
      return;
    }
    const draft = drafts[transaction.id];
    if (!draft?.categoryId) {
      setError('Choose a category before confirming this transaction.');
      return;
    }
    try {
      const amountPaise = rupeesToPaise(draft.amount);
      if (!amountPaise || amountPaise <= 0) {
        setError('Enter an amount greater than ₹0.00.');
        return;
      }
      setBusyTransactionId(transaction.id);
      setError(null);
      applyDetail(
        await reviewStatementTransaction(
          accessToken,
          detail.statement.id,
          transaction.id,
          {
            transactionDate: transactionDateToIso(draft.transactionDate),
            amountPaise,
            description: draft.description.trim(),
            kind: draft.kind,
            categoryId: draft.categoryId,
            status: 'confirmed',
          },
        ),
      );
    } catch (reviewError) {
      setError(apiErrorMessage(reviewError));
    } finally {
      setBusyTransactionId(null);
    }
  };

  const rejectTransaction = async (transaction: StatementExtractedTransaction) => {
    if (!accessToken || !detail) {
      return;
    }
    setBusyTransactionId(transaction.id);
    setError(null);
    try {
      applyDetail(
        await reviewStatementTransaction(
          accessToken,
          detail.statement.id,
          transaction.id,
          { status: 'rejected' },
        ),
      );
    } catch (reviewError) {
      setError(apiErrorMessage(reviewError));
    } finally {
      setBusyTransactionId(null);
    }
  };

  const finishImport = async () => {
    if (!accessToken || !detail) {
      return;
    }
    setIsImporting(true);
    setError(null);
    setSuccess(null);
    setNotificationNotice(null);
    const month = currentCalendarMonth();
    const hasConfirmedCurrentMonthExpenses = detail.transactions.some(
      (transaction) =>
        transaction.status === 'confirmed' &&
        transaction.kind === 'expense' &&
        transaction.transactionDate.slice(0, 7) === month,
    );
    let budgetsBefore: Awaited<ReturnType<typeof fetchBudgets>> | null = null;
    let budgetCheckFailure: string | null = null;
    if (hasConfirmedCurrentMonthExpenses) {
      try {
        budgetsBefore = await fetchBudgets(accessToken, month);
      } catch (budgetError) {
        budgetCheckFailure = apiErrorMessage(budgetError);
      }
    }
    try {
      const result = await importStatement(accessToken, detail.statement.id);
      const updated = await fetchStatement(accessToken, detail.statement.id);
      applyDetail(updated);
      setSuccess(
        result.transactionsImported
          ? `${result.transactionsImported} reviewed transaction${result.transactionsImported === 1 ? '' : 's'} imported.`
          : 'Review complete. No transactions were imported.',
      );
      if (budgetCheckFailure) {
        setNotificationNotice(
          `Import completed, but Nemo could not check for a budget alert: ${budgetCheckFailure}`,
        );
      }
      if (budgetsBefore && result.transactionsImported > 0) {
        try {
          const [preferences, budgetsAfter] = await Promise.all([
            fetchNotificationPreferences(accessToken),
            fetchBudgets(accessToken, month),
          ]);
          if (preferences.localNotificationsEnabled && preferences.spendingAlerts) {
            const budgetsByCategory = new Map(
              budgetsAfter.budgets.map((budget) => [budget.categoryId, budget]),
            );
            const newlyReachedBudgets = budgetsBefore.budgets.filter(
              (budgetBefore) => {
                const budgetAfter = budgetsByCategory.get(budgetBefore.categoryId);
                return (
                  budgetBefore.spentPaise < budgetBefore.limitPaise &&
                  budgetAfter !== undefined &&
                  budgetAfter.spentPaise >= budgetAfter.limitPaise
                );
              },
            );
            for (const budgetBefore of newlyReachedBudgets) {
              const budgetAfter = budgetsByCategory.get(budgetBefore.categoryId);
              if (!budgetAfter) {
                continue;
              }
              const notified = await notifyBudgetCrossing(
                budgetAfter.categoryName,
                budgetAfter.limitPaise,
              );
              if (!notified) {
                setNotificationNotice(
                  'Import completed, but this device cannot show the budget alert because local notification permission is unavailable.',
                );
                break;
              }
            }
          }
        } catch (notificationError) {
          setNotificationNotice(
            `Import completed, but the budget alert could not be checked: ${apiErrorMessage(notificationError)}`,
          );
        }
      }
      await reload();
    } catch (importError) {
      setError(apiErrorMessage(importError));
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <AppScreen>
      <AppHeader
        eyebrow="SAFE IMPORT"
        title="Bank statements"
        subtitle="Review and correct every extracted transaction. Nothing is imported automatically."
        showBack
      />

      {error ? (
        <AppCard>
          <Text style={{ color: colors.danger, lineHeight: 20 }}>{error}</Text>
        </AppCard>
      ) : null}
      {success ? (
        <AppCard>
          <Text style={{ color: colors.success, lineHeight: 20 }}>{success}</Text>
        </AppCard>
      ) : null}
      {notificationNotice ? (
        <AppCard>
          <Text style={{ color: colors.secondaryText, lineHeight: 20 }}>
            {notificationNotice}
          </Text>
        </AppCard>
      ) : null}

      <AppCard>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Upload a PDF</Text>
        <Text style={[styles.description, { color: colors.secondaryText }]}>
          Private upload, maximum 10 MB. Unsupported layouts fail safely without importing data.
        </Text>
        {selectedDocument ? (
          <View style={[styles.filePreview, { borderColor: colors.border }]}>
            <View style={styles.fileCopy}>
              <Text numberOfLines={1} style={{ color: colors.text, fontWeight: '700' }}>
                {selectedDocument.name}
              </Text>
              <Text style={{ color: colors.secondaryText }}>
                PDF · {formatFileSize(selectedDocument.size)}
              </Text>
            </View>
            <SecondaryButton label="Preview" onPress={() => void previewDocument()} />
          </View>
        ) : null}
        <View style={styles.actions}>
          <SecondaryButton
            label={selectedDocument ? 'Choose another PDF' : 'Choose PDF'}
            disabled={uploadPhase !== 'idle'}
            onPress={() => void chooseDocument()}
          />
          {selectedDocument ? (
            <PrimaryButton
              label="Upload and process"
              loading={uploadPhase !== 'idle'}
              onPress={() => void startUpload()}
            />
          ) : null}
        </View>
        {uploadPhase !== 'idle' ? (
          <View accessibilityLiveRegion="polite" style={styles.progress}>
            <ActivityIndicator color={colors.primary} />
            <View style={styles.fileCopy}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>
                {uploadPhase === 'uploading'
                  ? `Uploading · ${uploadProgress}%`
                  : 'Upload complete · Processing statement'}
              </Text>
              {uploadPhase === 'uploading' ? (
                <View style={[styles.progressTrack, { backgroundColor: colors.subtle }]}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${uploadProgress}%`, backgroundColor: colors.primary },
                    ]}
                  />
                </View>
              ) : null}
            </View>
          </View>
        ) : null}
      </AppCard>

      <AppCard>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Your uploads</Text>
        {isLoading ? (
          <ActivityIndicator color={colors.primary} />
        ) : statements.length ? (
          <View style={styles.statementList}>
            {statements.map((statement) => (
              <Pressable
                accessibilityRole="button"
                key={statement.id}
                onPress={() => void openStatement(statement.id)}
                style={[styles.statementRow, { borderColor: colors.border }]}
              >
                <View style={styles.fileCopy}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontWeight: '600' }}>
                    {statement.originalFileName}
                  </Text>
                  <Text style={{ color: colors.secondaryText }}>
                    {statusLabel(statement.status)}
                  </Text>
                </View>
                <Text style={{ color: colors.primary, fontSize: 20 }}>›</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <EmptyState
            title="No statements yet"
            description="Choose a PDF above to extract transactions for your review."
          />
        )}
      </AppCard>

      {isLoadingDetail ? (
        <AppCard>
          <ActivityIndicator color={colors.primary} />
        </AppCard>
      ) : null}

      {detail ? (
        <>
          <AppCard>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {detail.statement.originalFileName}
            </Text>
            <Text style={[styles.description, { color: colors.secondaryText }]}>
              {statusLabel(detail.statement.status)} · {detail.transactions.length} extracted rows
            </Text>
            {detail.statement.errorMessage ? (
              <Text style={{ color: colors.danger, lineHeight: 20 }}>
                {detail.statement.errorMessage}
              </Text>
            ) : null}
            {detail.statement.status === 'review_required' ? (
              <Text style={{ color: colors.secondaryText, lineHeight: 20 }}>
                {pendingCount} left to review · {confirmedCount} confirmed. Possible duplicates are flagged for you to check.
              </Text>
            ) : null}
            {dirtyReviewedCount > 0 ? (
              <Text style={{ color: colors.danger, lineHeight: 20 }}>
                Save and confirm your {dirtyReviewedCount} edited row{dirtyReviewedCount === 1 ? '' : 's'} before importing.
              </Text>
            ) : null}
          </AppCard>

          {detail.transactions.map((transaction) => {
            const draft = drafts[transaction.id] ?? draftFor(transaction);
            const busy = busyTransactionId === transaction.id;
            const editable = transaction.status !== 'imported';
            const matchingCategories = categoryChoices.filter(
              (category) => category.kind === draft.kind,
            );
            return (
              <AppCard key={transaction.id}>
                <View style={styles.rowHeading}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    {formatPaiseAmount(transaction.amountPaise)}
                  </Text>
                  <Text
                    style={{
                      color:
                        transaction.status === 'confirmed'
                          ? colors.success
                          : transaction.status === 'rejected'
                            ? colors.danger
                            : colors.secondaryText,
                      fontWeight: '700',
                    }}
                  >
                    {transaction.status}
                  </Text>
                </View>
                {transaction.possibleDuplicate ? (
                  <Text style={{ color: colors.danger, lineHeight: 20 }}>
                    Possible duplicate — check your transaction history before confirming.
                  </Text>
                ) : null}
                <DateField
                  label="Transaction date"
                  value={draft.transactionDate}
                  onChange={(date) => {
                    if (date && editable) {
                      updateDraft(transaction.id, { transactionDate: date });
                    }
                  }}
                />
                <TextInput
                  label="Amount (₹)"
                  value={draft.amount}
                  onChangeText={(amount) => updateDraft(transaction.id, { amount })}
                  keyboardType="decimal-pad"
                  editable={editable}
                  helperText="Up to two decimal places."
                />
                <TextInput
                  label="Description"
                  value={draft.description}
                  onChangeText={(description) =>
                    updateDraft(transaction.id, { description: description.slice(0, 500) })
                  }
                  autoCapitalize="sentences"
                  editable={editable}
                />
                <Text style={[styles.label, { color: colors.text }]}>Type</Text>
                <View style={styles.chipRow}>
                  {(['expense', 'income'] as const).map((kind) => (
                    <StatementChip
                      key={kind}
                      label={kind === 'expense' ? 'Expense' : 'Income'}
                      selected={draft.kind === kind}
                      onPress={() => updateDraft(transaction.id, { kind, categoryId: '' })}
                    />
                  ))}
                </View>
                <Text style={[styles.label, { color: colors.text }]}>Category</Text>
                <View style={styles.chipRow}>
                  {matchingCategories.map((category) => (
                    <StatementChip
                      key={category.id}
                      label={category.name}
                      selected={draft.categoryId === category.id}
                      onPress={() => updateDraft(transaction.id, { categoryId: category.id })}
                    />
                  ))}
                  {!matchingCategories.length ? (
                    <Text style={{ color: colors.secondaryText }}>
                      No categories are available for this type.
                    </Text>
                  ) : null}
                </View>
                {editable ? (
                  <View style={styles.actions}>
                    <PrimaryButton
                      label={transaction.status === 'confirmed' ? 'Save and confirm' : 'Confirm row'}
                      loading={busy}
                      onPress={() => void confirmTransaction(transaction)}
                    />
                    <SecondaryButton
                      label="Reject row"
                      disabled={busy}
                      onPress={() => void rejectTransaction(transaction)}
                    />
                  </View>
                ) : null}
              </AppCard>
            );
          })}

          {detail.statement.status === 'review_required' ? (
            <PrimaryButton
              label={
                isImporting
                  ? 'Importing reviewed rows…'
                  : confirmedCount
                    ? `Import ${confirmedCount} confirmed`
                    : 'Finish review'
              }
              loading={isImporting}
              disabled={pendingCount > 0 || dirtyReviewedCount > 0}
              onPress={() => void finishImport()}
            />
          ) : null}
        </>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  description: {
    fontSize: 13,
    lineHeight: 20,
  },
  filePreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radii.md,
  },
  fileCopy: {
    flex: 1,
    gap: spacing.xs,
  },
  actions: {
    gap: spacing.sm,
  },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  progressTrack: {
    height: 6,
    overflow: 'hidden',
    borderRadius: radii.pill,
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.pill,
  },
  statementList: {
    gap: spacing.sm,
  },
  statementRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radii.pill,
  },
});
