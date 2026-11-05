import AccountForm from './account-form';
import AdminShell from '../admin-shell';
import EmployeeManager from '../employee-manager';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Εργαζόμενοι | Διαχείριση', robots: { index: false, follow: false } };
export default function Page() { return <AdminShell current="employees"><EmployeeManager /><AccountForm /></AdminShell>; }
