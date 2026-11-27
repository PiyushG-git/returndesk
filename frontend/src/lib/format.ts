const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const dateOnly = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatDate = (iso: string) => dateOnly.format(new Date(iso));

/** The API sends money as a decimal string ("1499.00"). */
export const formatMoney = (amount: string) => rupees.format(Number(amount));

/** Fallback label for an enum code if /api/meta is unavailable: IN_REVIEW -> In Review. */
export function humanise(code: string): string {
  return code
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
