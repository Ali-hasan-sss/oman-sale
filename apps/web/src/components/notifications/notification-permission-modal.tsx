'use client';

import { Bell, Check } from 'lucide-react';

import { useI18n } from '@/lib/i18n';

type NotificationPermissionModalProps = {
  open: boolean;
  onAllow: () => void;
  onLater: () => void;
};

export function NotificationPermissionModal({ open, onAllow, onLater }: NotificationPermissionModalProps) {
  const { dir, m } = useI18n();
  const text = m.notificationsPermission;

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="notification-permission-title"
        className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl"
        dir={dir}
      >
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] bg-brand-50 text-brand-800">
          <Bell size={28} strokeWidth={2.2} />
        </div>
        <h2 id="notification-permission-title" className="mb-2 text-center text-2xl font-black text-slate-900">
          {text.title}
        </h2>
        <p className="mb-5 text-center text-[15px] leading-7 text-slate-500">{text.body}</p>

        <ul className="mb-6 space-y-3">
          {[text.benefitOffers, text.benefitChat, text.benefitUpdates].map((item) => (
            <li key={item} className="flex items-center gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-800">
                <Check size={14} strokeWidth={3} />
              </span>
              <span className="text-sm font-bold text-slate-800">{item}</span>
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={onAllow}
          className="mb-2.5 flex min-h-12 w-full items-center justify-center rounded-xl bg-brand-600 px-4 text-base font-black text-white transition hover:bg-brand-700"
        >
          {text.allow}
        </button>
        <button
          type="button"
          onClick={onLater}
          className="flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-extrabold text-slate-500 transition hover:text-slate-700"
        >
          {text.later}
        </button>
      </div>
    </div>
  );
}
