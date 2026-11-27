import { AppHeader } from '@/components/layout/app-header';

/** The agents' desk: header with "New request" and the "working as" name. */
export default function DeskLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
    </>
  );
}
