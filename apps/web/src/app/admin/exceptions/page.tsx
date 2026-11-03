import AdminShell from '../admin-shell';
import ExceptionManager from '../exception-manager';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Αργίες & άδειες | Διαχείριση', robots: { index: false, follow: false } };
export default function Page() { return <AdminShell current="exceptions"><ExceptionManager /></AdminShell>; }
