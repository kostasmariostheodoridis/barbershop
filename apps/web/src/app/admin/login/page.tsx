import type { Metadata } from 'next';
import LoginForm from './login-form';
export const metadata: Metadata = { title: 'Είσοδος διαχείρισης | Κουρείο', robots: { index: false, follow: false } };
export default function LoginPage() {
  return <main className="auth-page"><p className="eyebrow">ΓΙΑ ΤΗΝ ΟΜΑΔΑ ΤΟΥ ΚΟΥΡΕΙΟΥ</p><h1>Καλώς ήρθες.</h1><p className="intro">Συνδέσου στον χώρο διαχείρισης.</p><LoginForm /></main>;
}
