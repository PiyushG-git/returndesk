'use client';

import { type FormEvent, type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Select } from '@/components/ui/field';
import { useMeta } from '@/features/meta/meta-context';
import { type ApiError, toApiError } from '@/lib/api-client';
import type { RequestDetailsInput, ReturnReason } from '../types';

const EMPTY: RequestDetailsInput = {
  customerName: '',
  customerEmail: '',
  customerPhone: null,
  orderNumber: '',
  itemSku: '',
  itemName: '',
  quantity: 1,
  reason: 'DAMAGED',
};

interface Props {
  initial?: RequestDetailsInput;
  submitLabel: string;
  onSubmit: (values: RequestDetailsInput) => Promise<void>;
  onCancel?: () => void;
  /** Extra sections shown before the buttons (e.g. photo picking when raising a request). */
  children?: ReactNode;
}

/**
 * Used to raise a request and to correct one. The browser only checks that
 * fields are filled in; the server is the authority, and its message for
 * each field is shown next to that field.
 */
export function RequestForm({ initial = EMPTY, submitLabel, onSubmit, onCancel, children }: Props) {
  const { reasons } = useMeta();
  const [values, setValues] = useState<RequestDetailsInput>(initial);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const fieldErrors = error?.fields ?? {};

  const set = <K extends keyof RequestDetailsInput>(key: K, value: RequestDetailsInput[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ ...values, customerPhone: values.customerPhone?.trim() || null });
    } catch (caught) {
      setError(toApiError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {error && (
        <Alert title={error.code === 'VALIDATION_FAILED' ? 'Please fix the highlighted fields' : 'Could not save'}>
          {error.message}
        </Alert>
      )}

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-slate-900 sm:col-span-2">Customer</legend>
        <Field id="customerName" label="Name" error={fieldErrors.customerName}>
          <Input id="customerName" required value={values.customerName} error={fieldErrors.customerName}
            onChange={(e) => set('customerName', e.target.value)} autoComplete="off" />
        </Field>
        <Field id="customerEmail" label="Email" error={fieldErrors.customerEmail}>
          <Input id="customerEmail" type="email" required value={values.customerEmail} error={fieldErrors.customerEmail}
            onChange={(e) => set('customerEmail', e.target.value)} autoComplete="off" />
        </Field>
        <Field id="customerPhone" label="Phone (optional)" error={fieldErrors.customerPhone}>
          <Input id="customerPhone" type="tel" value={values.customerPhone ?? ''} error={fieldErrors.customerPhone}
            onChange={(e) => set('customerPhone', e.target.value)} autoComplete="off" />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold text-slate-900 sm:col-span-2">Order and item</legend>
        <Field id="orderNumber" label="Order number" error={fieldErrors.orderNumber} hint="e.g. ORD-10245">
          <Input id="orderNumber" required value={values.orderNumber} error={fieldErrors.orderNumber}
            onChange={(e) => set('orderNumber', e.target.value)} autoComplete="off" />
        </Field>
        <Field id="itemSku" label="Item SKU" error={fieldErrors.itemSku}>
          <Input id="itemSku" required value={values.itemSku} error={fieldErrors.itemSku}
            onChange={(e) => set('itemSku', e.target.value)} autoComplete="off" />
        </Field>
        <Field id="itemName" label="Item name" error={fieldErrors.itemName}>
          <Input id="itemName" required value={values.itemName} error={fieldErrors.itemName}
            onChange={(e) => set('itemName', e.target.value)} autoComplete="off" />
        </Field>
        <Field id="quantity" label="Units returned" error={fieldErrors.quantity}>
          <Input id="quantity" type="number" inputMode="numeric" min={1} required value={values.quantity}
            error={fieldErrors.quantity} onChange={(e) => set('quantity', Number(e.target.value))} />
        </Field>
        <Field id="reason" label="Reason" error={fieldErrors.reason}>
          <Select id="reason" value={values.reason} error={fieldErrors.reason}
            onChange={(e) => set('reason', e.target.value as ReturnReason)}>
            {reasons.map((reason) => (
              <option key={reason.value} value={reason.value}>{reason.label}</option>
            ))}
          </Select>
        </Field>
      </fieldset>

      {children}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
        <Button type="submit" busy={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
