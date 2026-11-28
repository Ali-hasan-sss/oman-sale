'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowRight } from 'lucide-react';

import { useI18n } from '@/lib/i18n';

type ViewAllButtonProps = {
  href: string;
  label: string;
  className?: string;
};

export function ViewAllButton({ href, label, className = '' }: ViewAllButtonProps) {
  const { dir } = useI18n();
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <div className={`mt-8 flex justify-center ${className}`}>
      <Link
        href={href}
        className="inline-flex min-h-12 w-full max-w-md items-center justify-center gap-2 rounded-2xl border-2 border-brand-600 bg-brand-50 px-6 py-3 text-base font-black text-brand-800 transition hover:bg-brand-100 hover:border-brand-700"
      >
        <span>{label}</span>
        <Arrow size={18} strokeWidth={2.5} />
      </Link>
    </div>
  );
}
