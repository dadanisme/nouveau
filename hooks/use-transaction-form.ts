import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { DEFAULT_HOME_CURRENCY } from '@/constants/currencies';
import { useLanguage } from '@/contexts/language';
import { useWorkspace } from '@/contexts/workspace';
import { useAddTransaction } from '@/hooks/use-add-transaction';
import { showAlertDialog } from '@/lib/alert-dialog';
import { confirmDestructive } from '@/lib/confirm-destructive';
import i18n from '@/lib/i18n';
import { dismissKeyboard } from '@/lib/keyboard';
import { goBackOrHome } from '@/lib/navigation';
import { queueReviewPrompt, recordSavedTransaction } from '@/lib/store-review';
import { k } from '@/locales/keys';
import { useCategories } from '@/hooks/use-categories';
import { useClassifyDescription } from '@/hooks/use-classify-description';
import { useCurrentUserId, useDataSource } from '@/hooks/use-data-source';
import { useDeleteTransaction } from '@/hooks/use-delete-transaction';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { useExchangeRate } from '@/hooks/use-exchange-rate';
import { usePremium } from '@/hooks/use-premium';
import { useRequireAiConsent } from '@/hooks/use-require-ai-consent';
import { useSheetResult } from '@/hooks/use-sheet-result';
import { useSignInPrompt } from '@/hooks/use-sign-in-prompt';
import { useTransaction } from '@/hooks/use-transaction';
import { useUpdateTransaction } from '@/hooks/use-update-transaction';
import type { Tables } from '@/types/supabase';
import type { FormSymbol } from '@/components/native-form-types';
import { getAutoCategorizeDecision, isAiConsentRequiredError } from '@/utils/ai-consent';
import { getCategoryColor } from '@/utils/category-color';
import { FALLBACK_CATEGORY_SYMBOL, getCategorySymbol } from '@/utils/category-icon';
import {
  currencyDecimals,
  getAmountPrefix,
  getAmountSeparators,
  isPositiveAmount,
} from '@/utils/currency';
import { toLocalDateString } from '@/utils/date';

type TransactionType = 'income' | 'expense';

function isTransactionType(value: string): value is TransactionType {
  return value === 'income' || value === 'expense';
}

/** What the form would save, to tell whether it has unsaved changes. */
function formSnapshot(
  type: TransactionType,
  amountString: string,
  description: string,
  categoryId: string | null,
  date: Date,
): string {
  // Compare the amount as a number: the field may regroup its text without changing the value.
  const amount = parseFloat(amountString) || 0;
  return [type, amount, description.trim(), categoryId ?? '', toLocalDateString(date)].join('|');
}

function showError(title: string, error: unknown) {
  showAlertDialog(title, error instanceof Error ? error.message : i18n.t(k.common.unexpectedError));
}

export function useTransactionForm(transactionId?: string, initialDate?: string) {
  const router = useRouter();
  const currentUserId = useCurrentUserId();
  // AI classification is Premium (#79) and account only: a guest or a free account picks the
  // category themselves, with no request made and nothing said.
  const premium = usePremium();
  const canClassify = useDataSource()?.kind === 'remote' && premium.isActive;
  // And it sends the description and category names to OpenRouter only with consent (#122),
  // asked once, the first time it would run.
  const aiConsent = useRequireAiConsent({ inEditor: true });
  const { currentWorkspaceId, currentWorkspace } = useWorkspace();
  const { locale } = useLanguage();

  const { data: categories = [], isLoading: isLoadingCategories } =
    useCategories(currentWorkspaceId);
  const addTransaction = useAddTransaction();
  const updateTransaction = useUpdateTransaction();
  const deleteTransaction = useDeleteTransaction();
  const { mutate: classifyDescription } = useClassifyDescription();
  const {
    data: existingTransaction,
    isLoading: isLoadingTransaction,
    isError: isTransactionError,
  } = useTransaction(transactionId);

  const isEditMode = !!transactionId;

  // New transactions are entered in the workspace's home currency; edits keep
  // the transaction's original currency (amounts are re-converted on save).
  const homeCurrency = existingTransaction?.home_currency ?? currentWorkspace?.home_currency;
  const txCurrency = existingTransaction?.currency ?? homeCurrency;
  const isForeignCurrency = !!txCurrency && !!homeCurrency && txCurrency !== homeCurrency;
  // The currency the amount is typed in, shown with its symbol, decimals and grouping (the column
  // default until the workspace or the transaction has loaded).
  const amountCurrency = txCurrency ?? DEFAULT_HOME_CURRENCY;

  const [type, setType] = useState<TransactionType>('expense');
  const [amountString, setAmountString] = useState('');
  const [description, setDescription] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<Tables<'categories'> | null>(null);
  const [date, setDate] = useState(initialDate ? new Date(initialDate + 'T00:00:00') : new Date());
  const [prefilled, setPrefilled] = useState(false);
  // The amount field owns its (grouped) text natively; bumping this reloads it from the form after
  // the form sets the amount itself (edit prefill, "add more" reset).
  const [fieldsKey, setFieldsKey] = useState(0);
  // The values the form started from (or was last reset to); anything else is unsaved.
  const [baseline, setBaseline] = useState(() =>
    formSnapshot(type, amountString, description, null, date),
  );
  const userPickedCategoryRef = useRef(false);
  const lastClassifiedDescriptionRef = useRef<string | null>(null);
  // The consent prompt opens at most once per editor session (#122).
  const hasAskedConsentRef = useRef(false);

  // The picker lists every category grouped by type, so picking one sets the type to match.
  const categoryRequestId = useSheetResult('category-picker', ({ category }) => {
    userPickedCategoryRef.current = true;
    setSelectedCategory(category);
    if (isTransactionType(category.type)) setType(category.type);
  });

  // Prefetched so the rate is ready by the time a foreign-currency edit is saved
  const { data: exchangeRate } = useExchangeRate(
    isForeignCurrency ? txCurrency : undefined,
    isForeignCurrency ? homeCurrency : undefined,
    toLocalDateString(date),
  );

  // Pre-fill form when editing an existing transaction
  useEffect(() => {
    if (!existingTransaction || !categories.length || prefilled) return;

    setType(existingTransaction.type as TransactionType);
    setAmountString(String(existingTransaction.amount));
    setDescription(existingTransaction.description ?? '');
    setDate(new Date(existingTransaction.date.split('T')[0] + 'T00:00:00'));

    const matchedCategory = categories.find((c) => c.id === existingTransaction.category_id);
    if (matchedCategory) setSelectedCategory(matchedCategory);
    setBaseline(
      formSnapshot(
        existingTransaction.type as TransactionType,
        String(existingTransaction.amount),
        existingTransaction.description ?? '',
        matchedCategory?.id ?? null,
        new Date(existingTransaction.date.split('T')[0] + 'T00:00:00'),
      ),
    );

    setPrefilled(true);
    setFieldsKey((key) => key + 1);
  }, [existingTransaction, categories, prefilled]);

  /** Suggests a category for `text`, unless the person has picked one meanwhile. */
  const classify = useEffectEvent((text: string) => {
    lastClassifiedDescriptionRef.current = text;
    classifyDescription(text, {
      onSuccess: (result) => {
        if (userPickedCategoryRef.current) return;
        const matched = categories.find((c) => c.id === result.category_id);
        if (!matched) return;
        setSelectedCategory(matched);
        if (isTransactionType(matched.type)) setType(matched.type);
      },
      // Consent was turned off on another device: asked again only if it's now unanswered (and
      // not asked in this editor yet); declined stays silent. Other failures say nothing, as before.
      onError: (error) => {
        if (!isAiConsentRequiredError(error)) return;
        void aiConsent
          .recheck('autoCategorize', () => classify(text), {
            hasAsked: hasAskedConsentRef.current,
          })
          .then((asked) => {
            if (asked) hasAskedConsentRef.current = true;
          });
      },
    });
  });

  /**
   * Never answered: the prompt, once per editor. Allow stores the consent, then classifies this
   * description; Not Now stores the decline and sends nothing.
   */
  const askConsent = useEffectEvent((text: string) => {
    lastClassifiedDescriptionRef.current = text;
    hasAskedConsentRef.current = true;
    void aiConsent.ask('autoCategorize', () => classify(text));
  });

  const { consent, isKnown: isConsentKnown } = aiConsent;
  useEffect(() => {
    if (!canClassify) return;
    if (isEditMode) return;
    if (userPickedCategoryRef.current) return;
    // Not loaded yet (it decides once it is), declined, or already asked: nothing is sent.
    const decision = getAutoCategorizeDecision({
      consent,
      isKnown: isConsentKnown,
      hasAsked: hasAskedConsentRef.current,
    });
    if (decision === 'wait' || decision === 'skip') return;

    const trimmed = description.trim();
    if (!trimmed) return;
    if (trimmed === lastClassifiedDescriptionRef.current) return;
    if (!categories.length) return;

    const timer = setTimeout(() => {
      if (decision === 'classify') classify(trimmed);
      else askConsent(trimmed);
    }, 1000);

    return () => clearTimeout(timer);
  }, [description, categories, isEditMode, canClassify, consent, isConsentKnown]);

  function handleTypeChange(newType: TransactionType) {
    setType(newType);
    setSelectedCategory((prev) => (prev && prev.type !== newType ? null : prev));
  }

  function resetForm() {
    setAmountString('');
    setDescription('');
    setSelectedCategory(null);
    setBaseline(formSnapshot(type, '', '', null, date));
    setFieldsKey((key) => key + 1);
  }

  const isDirty =
    formSnapshot(type, amountString, description, selectedCategory?.id ?? null, date) !== baseline;
  // Swipe-down, Cancel and Back confirm before dropping unsaved changes.
  const leave = useDiscardGuard(isDirty);

  async function handleSubmit(mode: 'save' | 'add-more' = 'save') {
    const amount = parseFloat(amountString);
    if (!amount || amount <= 0) {
      showAlertDialog(
        i18n.t(k.addTransaction.invalidAmount),
        i18n.t(k.addTransaction.invalidAmountMessage),
      );
      return;
    }
    if (!selectedCategory) {
      showAlertDialog(
        i18n.t(k.addTransaction.noCategory),
        i18n.t(k.addTransaction.noCategoryMessage),
      );
      return;
    }

    const userId = currentUserId;
    if (!currentWorkspaceId || !userId) return;

    // Foreign-currency edits keep the original currency and re-convert the
    // home amount: prefer a stored exchange rate for the selected date, fall
    // back to the rate implied by the existing conversion.
    let homeAmount = amount;
    if (isEditMode && isForeignCurrency && existingTransaction) {
      const impliedRate =
        existingTransaction.amount > 0
          ? existingTransaction.home_amount / existingTransaction.amount
          : null;
      const rate = exchangeRate ?? impliedRate;
      if (!rate) {
        showAlertDialog(
          i18n.t(k.addTransaction.rateUnavailable),
          i18n.t(k.addTransaction.rateUnavailableMessage),
        );
        return;
      }
      homeAmount = amount * rate;
    }

    if (isEditMode) {
      updateTransaction.mutate(
        {
          id: transactionId,
          amount,
          home_amount: homeAmount,
          category_id: selectedCategory.id,
          date: toLocalDateString(date),
          description: description.trim() || null,
          type,
        },
        {
          onSuccess: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            leave(() => goBackOrHome());
          },
          onError: (error) => {
            showError(i18n.t(k.addTransaction.failedToUpdate), error);
          },
        },
      );
    } else {
      addTransaction.mutate(
        {
          amount,
          home_amount: amount,
          ...(homeCurrency ? { currency: homeCurrency, home_currency: homeCurrency } : {}),
          category_id: selectedCategory.id,
          date: toLocalDateString(date),
          description: description.trim() || null,
          type,
          user_id: userId,
          workspace_id: currentWorkspaceId,
        },
        {
          onSuccess: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            // Every new transaction counts toward the rating prompt; only a plain Save asks, once
            // the sheet has closed (never on edit, delete or Save & Add More).
            recordSavedTransaction();
            if (mode === 'add-more') {
              resetForm();
            } else {
              leave(() => goBackOrHome());
              queueReviewPrompt();
            }
          },
          onError: (error) => {
            showError(i18n.t(k.addTransaction.failedToSave), error);
          },
        },
      );
    }
  }

  function handleDelete() {
    if (!transactionId) return;

    deleteTransaction.mutate(transactionId, {
      onSuccess: () => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        leave(() => goBackOrHome());
      },
      onError: (error) => {
        showError(i18n.t(k.addTransaction.failedToDelete), error);
      },
    });
  }

  function confirmDelete() {
    void dismissKeyboard();
    confirmDestructive({
      dialogTitle: i18n.t(k.addTransaction.deleteTransactionPrompt),
      message: i18n.t(k.addTransaction.deleteTransactionMessage),
      confirmLabel: i18n.t(k.addTransaction.deleteTransaction),
      onConfirm: handleDelete,
    });
  }

  // Proofs are account only (#100): a guest's View Proofs opens the sign-in prompt, and its Sign In
  // leaves the editor (unsaved changes are confirmed first) for Login.
  const signInPrompt = useSignInPrompt({
    inEditor: true,
    onSignIn: () => {
      goBackOrHome();
      leave(
        () => {
          goBackOrHome();
          router.push('/login');
        },
        { confirm: true },
      );
    },
  });

  // iOS pushes what the sheet opens inside the sheet's own Stack (one sheet at a time, HIG);
  // Android keeps the modal and picker sheet over its full-screen modal.
  function openProofs() {
    if (!transactionId) return;
    signInPrompt.requireAccount('proofs', () =>
      router.push({
        pathname: Platform.OS === 'ios' ? '/add-transaction/proofs' : '/proof-viewer',
        params: { transactionId },
      }),
    );
  }

  function openCategoryPicker() {
    void dismissKeyboard();
    router.push({
      pathname: Platform.OS === 'ios' ? '/add-transaction/category-picker' : '/category-picker',
      params: {
        currentType: type,
        selectedId: selectedCategory?.id ?? '',
        requestId: categoryRequestId,
      },
    });
  }

  const isPending = addTransaction.isPending || updateTransaction.isPending;
  const isDeleting = deleteTransaction.isPending;
  const isValid = isPositiveAmount(amountString) && !!selectedCategory;

  // Edit mode for a transaction that can't be read (gone, or a stale id): a not-found state, not
  // an empty form. A disabled query (no data source yet) isn't an error, so loading never shows it.
  const isNotFound = isEditMode && isTransactionError && !existingTransaction;

  // Edit mode shows a placeholder until the transaction is seeded into the form.
  const isLoadingForm =
    isEditMode &&
    !prefilled &&
    !isNotFound &&
    (isLoadingTransaction ||
      isLoadingCategories ||
      (!!existingTransaction && categories.length > 0));

  // The category row always has a glyph (a placeholder until one is picked): a Compose list row
  // doesn't pick up a leading slot added after it first rendered.
  const categorySymbol: FormSymbol = selectedCategory
    ? {
        ...getCategorySymbol(selectedCategory.icon),
        color: getCategoryColor(selectedCategory.color),
      }
    : FALLBACK_CATEGORY_SYMBOL;

  return {
    type,
    amountString,
    description,
    selectedCategory,
    categorySymbol,
    date,
    /** Minor units the amount accepts (0 for e.g. IDR). */
    amountDecimals: currencyDecimals(amountCurrency),
    /** Shown before the amount: the currency's symbol ("Rp", "$"). */
    amountPrefix: getAmountPrefix(amountCurrency, locale),
    /** How the amount is grouped as it's typed: like the app shows that currency. */
    amountSeparators: getAmountSeparators(amountCurrency, !isForeignCurrency, locale),
    fieldsKey,
    isPending,
    isSubmitDisabled: isPending || isDeleting || !isValid,
    isEditMode,
    isDeleting,
    isLoadingForm,
    /** Editing, but the transaction doesn't exist (or couldn't be loaded). */
    isNotFound,
    handleTypeChange,
    setAmountString,
    setDate,
    handleSubmit,
    handleDelete,
    setDescription,
    confirmDelete,
    /** Cancel: leaves the form; unsaved changes are confirmed first. */
    cancel: () => leave(goBackOrHome, { confirm: true }),
    openProofs,
    openCategoryPicker,
  };
}
