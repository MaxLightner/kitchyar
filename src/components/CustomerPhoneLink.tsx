import { Phone } from 'lucide-react';
import { normalizeCustomerPhone } from '../cad/projectStorage';

export function CustomerPhoneLink({ phone }: { phone?: string }) {
  const number = normalizeCustomerPhone(phone);
  if (!number) return null;

  return (
    <a href={`tel:${number}`} aria-label={`تماس با مشتری ${number}`}
      className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 font-bold text-indigo-700 hover:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-indigo-500">
      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
      <bdi dir="ltr">{number}</bdi>
    </a>
  );
}
