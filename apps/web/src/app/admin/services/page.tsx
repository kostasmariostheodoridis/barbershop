import AdminShell from '../admin-shell';
import ServiceManager from '../service-manager';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Υπηρεσίες | Διαχείριση', robots: { index: false, follow: false } };
export default function Page() { return <AdminShell current="services"><ServiceManager /></AdminShell>; }
