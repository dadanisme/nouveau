import { Stack, useLocalSearchParams } from 'expo-router';

import { AmountFieldRow } from '@/components/amount-field-row';
import { DateFieldRow } from '@/components/date-field-row';
import {
  FormButtonRow,
  FormEmptyRow,
  FormListRow,
  FormLoadingRow,
  FormNavRow,
  FormSection,
  FormSegmentedSection,
  FormTextFieldRow,
  NativeForm,
} from '@/components/native-form';
import { SheetCancelToolbar } from '@/components/sheet-toolbar';
import { TransactionFormToolbar } from '@/components/transaction-form-toolbar';
import { useLanguage } from '@/contexts/language';
import { useTransactionForm } from '@/hooks/use-transaction-form';
import { k } from '@/locales/keys';

const NOT_FOUND_SYMBOL = { sf: 'doc.questionmark', material: 'search_off' } as const;

const NOTE_MAX_LENGTH = 100;

/**
 * Add / edit transaction (`?id=` edits, `?date=` presets the date), presented as a form sheet on
 * iOS and a full-screen modal on Android (see the root layout), with its own Stack. A native form:
 * a large amount field with the decimal keyboard, the type (in the header on iOS), the category (pushes Select Category
 * on iOS, a picker sheet on Android), the date, a note, and View Proofs and Delete Transaction
 * (edit) or Save and Add Another (add). Cancel and Save sit in the header; Cancel, swipe-down and
 * Back confirm before dropping unsaved changes.
 */
export default function AddTransactionScreen() {
  const { id, date: dateParam } = useLocalSearchParams<{ id?: string; date?: string }>();
  const { t } = useLanguage();
  const form = useTransactionForm(id, dateParam);

  const typeOptions = [
    { value: 'expense', label: t(k.addTransaction.expense) },
    { value: 'income', label: t(k.addTransaction.income) },
  ] as const;

  // The layout's title; the type control replaces it in the iOS header, so it names that control.
  const screenTitle = form.isEditMode
    ? t(k.addTransaction.editTransaction)
    : t(k.addTransaction.addTransaction);

  return (
    <>
      <SheetCancelToolbar onPress={form.cancel} />
      {/* The layout titles an `id` route "Edit Transaction"; there is nothing to edit here. */}
      {form.isNotFound ? <Stack.Screen options={{ title: '' }} /> : null}
      <TransactionFormToolbar
        isSaving={form.isPending}
        isSaveDisabled={form.isSubmitDisabled}
        onSave={() => form.handleSubmit('save')}
      />

      {/* The form must be the screen's root view: the native header tracks its scroll. */}
      {/* The decimal pad has no return key: dragging the form dismisses it. */}
      <NativeForm dismissesKeyboardOnScroll>
        {form.isNotFound ? (
          <FormSection>
            <FormEmptyRow
              title={t(k.addTransaction.transactionNotFound)}
              description={t(k.addTransaction.transactionNotFoundMessage)}
              symbol={NOT_FOUND_SYMBOL}
              action={{ title: t(k.common.close), onPress: form.cancel }}
            />
          </FormSection>
        ) : form.isLoadingForm ? (
          <FormSection>
            <FormLoadingRow />
          </FormSection>
        ) : (
          <>
            <FormSection>
              {/* The amount field owns its grouped text; `fieldsKey` reloads it when the form
                  sets the amount (Save and Add Another). */}
              <AmountFieldRow
                resetKey={form.fieldsKey}
                label={t(k.addTransaction.amount)}
                prefix={form.amountPrefix}
                defaultAmount={form.amountString}
                decimals={form.amountDecimals}
                separators={form.amountSeparators}
                autoFocus={!form.isEditMode}
                onChangeAmount={form.setAmountString}
              />
            </FormSection>

            {/* iOS: in the sheet header in place of the title (Calendar's New Event). */}
            <FormSegmentedSection
              placement="navigationBar"
              screenTitle={screenTitle}
              label={t(k.transactions.type)}
              options={typeOptions}
              selection={form.type}
              onSelectionChange={form.handleTypeChange}
            />

            <FormSection title={t(k.addTransaction.category)}>
              <FormListRow
                title={form.selectedCategory?.name ?? t(k.categoryPicker.title)}
                symbol={form.categorySymbol}
                onPress={form.openCategoryPicker}
              />
            </FormSection>

            <FormSection>
              <DateFieldRow
                title={t(k.addTransaction.date)}
                value={form.date}
                onChange={form.setDate}
              />
              <FormTextFieldRow
                placeholder={t(k.addTransaction.addNote)}
                value={form.description}
                onChangeText={form.setDescription}
                maxLength={NOTE_MAX_LENGTH}
              />
            </FormSection>

            {form.isEditMode ? (
              <>
                <FormSection>
                  <FormNavRow title={t(k.addTransaction.viewProofs)} onPress={form.openProofs} />
                </FormSection>
                <FormSection>
                  <FormButtonRow
                    title={t(k.addTransaction.deleteTransaction)}
                    role="destructive"
                    pending={form.isDeleting}
                    disabled={form.isPending}
                    onPress={form.confirmDelete}
                  />
                </FormSection>
              </>
            ) : (
              <FormSection>
                <FormButtonRow
                  title={t(k.addTransaction.addMore)}
                  emphasis="tonal"
                  disabled={form.isSubmitDisabled}
                  onPress={() => form.handleSubmit('add-more')}
                />
              </FormSection>
            )}
          </>
        )}
      </NativeForm>
    </>
  );
}
