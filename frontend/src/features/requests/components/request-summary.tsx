'use client';

import type { ReactNode } from 'react';
import { useMeta } from '@/features/meta/meta-context';
import { formatDateTime, formatMoney } from '@/lib/format';
import type { ReturnRequestDetail } from '../types';

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-900">{children}</dd>
    </div>
  );
}

/** Everything recorded about the request itself. */
export function RequestSummary({ request }: { request: ReturnRequestDetail }) {
  const { label } = useMeta();

  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Item label="Customer">{request.customerName}</Item>
      <Item label="Email">{request.customerEmail}</Item>
      <Item label="Phone">{request.customerPhone ?? '—'}</Item>
      <Item label="Order">{request.orderNumber}</Item>
      <Item label="Item">
        {request.itemName} <span className="text-slate-500">({request.itemSku})</span>
      </Item>
      <Item label="Units">{request.quantity}</Item>
      <Item label="Reason">{label(request.reason)}</Item>
      <Item label="Resolution">
        {request.resolution
          ? `${label(request.resolution)}${request.refundAmount ? ` · ${formatMoney(request.refundAmount)}` : ''}`
          : 'Not decided yet'}
      </Item>
      <Item label="Raised">{formatDateTime(request.createdAt)}</Item>
      {request.decisionReason && (
        <div className="sm:col-span-2 lg:col-span-3">
          <Item label="Reason given to the customer">{request.decisionReason}</Item>
        </div>
      )}
    </dl>
  );
}
