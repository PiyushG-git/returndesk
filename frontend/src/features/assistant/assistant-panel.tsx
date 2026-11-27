'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type FormEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { useMeta } from '@/features/meta/meta-context';
import { apiFetch, toApiError } from '@/lib/api-client';
import { cn } from '@/lib/format';

interface Proposal {
  action: 'transition' | 'add_note';
  reference: string;
  payload: Record<string, unknown>;
  summary: string;
}

interface AssistantReply {
  reply: string;
  proposal?: Proposal;
  results?: Array<{ reference: string; status: string; customerName: string; itemName: string }>;
  reference?: string;
}

interface Message extends AssistantReply {
  id: number;
  from: 'agent' | 'assistant';
  /** For proposals: waiting, confirmed or cancelled. */
  state?: 'pending' | 'done' | 'cancelled';
}

/** Fired after the assistant changes a request, so an open detail page reloads. */
export const REQUEST_CHANGED_EVENT = 'returndesk:request-changed';

let nextId = 1;

/**
 * Chat with the AI helper. It understands a message and proposes one action;
 * nothing changes until the agent presses Confirm, and the server re-checks
 * every rule when it runs.
 */
export function AssistantPanel() {
  const { aiEnabled, label } = useMeta();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const list = useRef<HTMLOListElement>(null);

  if (!aiEnabled) return null;

  const currentReference = pathname.match(/^\/requests\/(RD-\d{6,})/i)?.[1]?.toUpperCase() ?? null;

  const push = (message: Omit<Message, 'id'>) => {
    setMessages((current) => [...current, { ...message, id: nextId++ }]);
    requestAnimationFrame(() => list.current?.lastElementChild?.scrollIntoView({ block: 'end' }));
  };

  const setState = (id: number, state: Message['state']) =>
    setMessages((current) => current.map((message) => (message.id === id ? { ...message, state } : message)));

  async function send(event: FormEvent) {
    event.preventDefault();
    const message = text.trim();
    if (!message) return;
    setText('');
    push({ from: 'agent', reply: message });
    setBusy(true);
    try {
      const { data } = await apiFetch<{ data: AssistantReply }>('/api/assistant/plan', {
        method: 'POST',
        body: { message, currentReference },
      });
      push({ from: 'assistant', ...data, state: data.proposal ? 'pending' : undefined });
    } catch (caught) {
      push({ from: 'assistant', reply: toApiError(caught).message });
    } finally {
      setBusy(false);
    }
  }

  async function confirm(message: Message) {
    const proposal = message.proposal!;
    setBusy(true);
    try {
      const { data } = await apiFetch<{ data: AssistantReply }>('/api/assistant/execute', {
        method: 'POST',
        body: { action: proposal.action, reference: proposal.reference, payload: proposal.payload },
      });
      setState(message.id, 'done');
      push({ from: 'assistant', ...data });
      window.dispatchEvent(new CustomEvent(REQUEST_CHANGED_EVENT, { detail: proposal.reference }));
    } catch (caught) {
      setState(message.id, 'cancelled');
      push({ from: 'assistant', reply: `The server refused: ${toApiError(caught).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-4 right-4 z-40 rounded-full bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-lg hover:bg-indigo-700"
        >
          Ask the assistant
        </button>
      )}

      {open && (
        <section
          aria-label="Assistant"
          className="fixed inset-x-0 bottom-0 z-40 flex max-h-[80vh] flex-col border-t border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-96 sm:rounded-xl sm:border"
        >
          <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Assistant</p>
              <p className="text-xs text-slate-500">
                {currentReference ? `Talking about ${currentReference}` : 'Proposes actions; you confirm.'}
              </p>
            </div>
            <Button variant="ghost" className="min-h-8 px-2" onClick={() => setOpen(false)} aria-label="Close assistant">
              ✕
            </Button>
          </header>

          <ol ref={list} className="flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-live="polite">
            {messages.length === 0 && (
              <li className="text-sm text-slate-500">
                Try: “find open damaged requests from Priya”, “start review” or “approve it with a 1499 refund”.
              </li>
            )}
            {messages.map((message) => (
              <li key={message.id} className={cn('flex', message.from === 'agent' && 'justify-end')}>
                <div
                  className={cn(
                    'max-w-[85%] space-y-2 rounded-lg px-3 py-2 text-sm',
                    message.from === 'agent' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-800',
                  )}
                >
                  <p>{message.reply}</p>
                  {message.results && message.results.length > 0 && (
                    <ul className="space-y-1">
                      {message.results.map((result) => (
                        <li key={result.reference}>
                          <Link href={`/requests/${result.reference}`} className="font-mono text-indigo-700 hover:underline">
                            {result.reference}
                          </Link>{' '}
                          · {label(result.status)} · {result.customerName}
                        </li>
                      ))}
                    </ul>
                  )}
                  {message.proposal && (
                    <div className="space-y-2 rounded-md bg-white p-2 ring-1 ring-slate-200">
                      <p className="text-slate-800">{message.proposal.summary}</p>
                      {message.state === 'pending' ? (
                        <div className="flex gap-2">
                          <Button className="min-h-8 px-3" busy={busy} onClick={() => confirm(message)}>
                            Confirm
                          </Button>
                          <Button variant="secondary" className="min-h-8 px-3" disabled={busy} onClick={() => setState(message.id, 'cancelled')}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">{message.state === 'done' ? 'Confirmed' : 'Cancelled'}</p>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>

          <form onSubmit={send} className="flex gap-2 border-t border-slate-100 p-3">
            <Input
              aria-label="Message the assistant"
              placeholder="Ask or instruct…"
              value={text}
              maxLength={1000}
              onChange={(e) => setText(e.target.value)}
            />
            <Button type="submit" busy={busy} disabled={!text.trim()}>
              Send
            </Button>
          </form>
        </section>
      )}
    </>
  );
}
