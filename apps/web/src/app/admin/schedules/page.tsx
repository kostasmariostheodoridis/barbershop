import AdminShell from '../admin-shell';
import ScheduleManager from '../schedule-manager';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Ωράρια | Διαχείριση', robots: { index: false, follow: false } };
export default function Page() { return <AdminShell current="schedules"><ScheduleManager /></AdminShell>; }
