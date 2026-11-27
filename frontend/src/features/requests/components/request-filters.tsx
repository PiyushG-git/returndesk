'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/field';
import { useMeta } from '@/features/meta/meta-context';
import { cn } from '@/lib/format';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { ListFilters, RequestStatus, ReturnReason } from '../types';

const SORT_OPTIONS: Array<{ label: string; sort: ListFilters['sort']; order: ListFilters['order'] }> = [
  { label: 'Newest first', sort: 'createdAt', order: 'desc' },
  { label: 'Oldest first', sort: 'createdAt', order: 'asc' },
  { label: 'Recently updated', sort: 'updatedAt', order: 'desc' },
  { label: 'Customer A–Z', sort: 'customerName', order: 'asc' },
  { label: 'Reference', sort: 'reference', order: 'asc' },
  { label: 'Status (lifecycle order)', sort: 'status', order: 'asc' },
];

interface Props {
  filters: ListFilters;
  onChange: (changes: Partial<ListFilters>) => void;
  onReset: () => void;
  isFiltered: boolean;
}

export function RequestFilters({ filters, onChange, onReset, isFiltered }: Props) {
  const { statuses, reasons } = useMeta();
  const sortValue = `${filters.sort}:${filters.order}`;

  const toggleStatus = (status: RequestStatus) =>
    onChange({
      status: filters.status.includes(status)
        ? filters.status.filter((s) => s !== status)
        : [...filters.status, status],
    });

  return (
    <section aria-label="Search and filters" className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-col gap-3 md:flex-row">
        <SearchBox value={filters.q} onSearch={(q) => onChange({ q })} />
        <Select
          aria-label="Reason"
          value={filters.reason}
          onChange={(event) => onChange({ reason: event.target.value as ReturnReason | '' })}
          className="md:w-48"
        >
          <option value="">All reasons</option>
          {reasons.map((reason) => (
            <option key={reason.value} value={reason.value}>
              {reason.label}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Sort"
          value={sortValue}
          onChange={(event) => {
            const [sort, order] = event.target.value.split(':') as [ListFilters['sort'], ListFilters['order']];
            onChange({ sort, order });
          }}
          className="md:w-52"
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.label} value={`${option.sort}:${option.order}`}>
              {option.label}
            </option>
          ))}
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Status</span>
        {statuses.map((status) => {
          const active = filters.status.includes(status.value as RequestStatus);
          return (
            <button
              key={status.value}
              type="button"
              aria-pressed={active}
              onClick={() => toggleStatus(status.value as RequestStatus)}
              className={cn(
                'min-h-8 rounded-full px-3 text-xs font-medium ring-1 ring-inset transition',
                active ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50',
              )}
            >
              {status.label}
            </button>
          );
        })}
        {isFiltered && (
          <Button variant="ghost" onClick={onReset} className="min-h-8 px-2 text-xs">
            Clear filters
          </Button>
        )}
      </div>
    </section>
  );
}

/** Keeps its own text and only searches after typing pauses, never on every keystroke. */
function SearchBox({ value, onSearch }: { value: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [lastValue, setLastValue] = useState(value);
  const debounced = useDebouncedValue(text);

  // The URL changed from outside (e.g. "Clear filters"): show its value.
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== text.trim()) setText(value);
  }

  const search = useEffectEvent((q: string) => {
    if (q !== value) onSearch(q);
  });
  useEffect(() => search(debounced.trim()), [debounced]);

  return (
    <div className="relative flex-1">
      <Input
        type="search"
        aria-label="Search by customer, order or reference"
        placeholder="Search customer, email, order or RD- reference"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={100}
      />
    </div>
  );
}
