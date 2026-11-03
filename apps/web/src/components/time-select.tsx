"use client";
import { timeChoices } from '@barbershop/contracts';
export default function TimeSelect({ id, label, value, onChange, disabled, minimum, maximum, windows }: {
  id?: string; label: string; value: string; onChange: (value: string) => void; disabled?: boolean;
  minimum?: number; maximum?: number; windows?: { start: number; end: number }[];
}) {
  const options = timeChoices({ minimum, maximum, current: value, windows });
  return <select id={id} aria-label={label} value={value} onChange={event => onChange(event.target.value)} disabled={disabled} required>
    {!options.includes(value) && <option value={value} disabled>{value || 'Επίλεξε ώρα'}{value && ' — έλεγξε τις ώρες'}</option>}
    {options.map(option => <option key={option} value={option}>{option}</option>)}
  </select>;
}
