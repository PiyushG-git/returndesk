'use client';

import Link from 'next/link';
import { useMeta } from '@/features/meta/meta-context';
import { formatDate } from '@/lib/format';
import type { ReturnRequestSummary } from '../types';
import { StatusBadge } from './status-badge';

/** A table on wider screens and stacked cards on phones (usable down to 375px). */
export function RequestResults({ requests }: { requests: ReturnRequestSummary[] }) {
  const { label } = useMeta();

  return (
    <>
      <ul className="space-y-3 md:hidden">
        {requests.map((request) => (
          <li key={request.reference}>
            <Link
              href={`/requests/${request.reference}`}
              className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm active:bg-slate-50"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-semibold text-indigo-700">{request.reference}</p>
                  <p className="truncate font-medium text-slate-900">{request.customerName}</p>
                </div>
                <StatusBadge status={request.status} />
              </div>
              <p className="mt-2 truncate text-sm text-slate-600">
                {request.itemName} × {request.quantity}
              </p>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>{request.orderNumber}</span>
                <span>{label(request.reason)}</span>
                <span>{formatDate(request.createdAt)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3">Reference</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Customer</th>
              <th scope="col" className="px-4 py-3">Order / item</th>
              <th scope="col" className="px-4 py-3">Reason</th>
              <th scope="col" className="px-4 py-3">Raised</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {requests.map((request) => (
              <tr key={request.reference} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-4 py-3">
                  <Link
                    href={`/requests/${request.reference}`}
                    className="font-mono font-semibold text-indigo-700 hover:underline"
                  >
                    {request.reference}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={request.status} />
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900">{request.customerName}</p>
                  <p className="text-xs text-slate-500">{request.customerEmail}</p>
                </td>
                <td className="px-4 py-3">
                  <p className="text-slate-900">{request.orderNumber}</p>
                  <p className="text-xs text-slate-500">
                    {request.itemName} × {request.quantity}
                  </p>
                </td>
                <td className="px-4 py-3 text-slate-700">{label(request.reason)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(request.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
