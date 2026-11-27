/** Customer-facing pages: no agent header, just the store name. */
export default function CustomerLayout({ children }: LayoutProps<'/'>) {
  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <p className="mx-auto max-w-2xl px-4 py-3 text-lg font-bold tracking-tight">
          Return<span className="text-indigo-600">Desk</span>
          <span className="ml-2 text-sm font-normal text-slate-500">Return tracking</span>
        </p>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6">{children}</main>
    </>
  );
}
