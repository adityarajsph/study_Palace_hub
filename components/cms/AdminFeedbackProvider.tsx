"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, LoaderCircle, TriangleAlert, X } from "lucide-react";

type NoticeType = "success" | "error" | "warning" | "info" | "loading";
type Notice = { id: number; type: NoticeType; message: string; duration?: number };
type Confirmation = { title: string; message: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean };
type Feedback = { notify: (type: NoticeType, message: string, duration?: number) => void; confirm: (options: Confirmation) => Promise<boolean> };

const FeedbackContext = createContext<Feedback | null>(null);
const styles: Record<NoticeType, string> = {
  success: "border-emerald-200 bg-white text-emerald-950",
  error: "border-rose-200 bg-white text-rose-950",
  warning: "border-amber-200 bg-white text-amber-950",
  info: "border-sky-200 bg-white text-sky-950",
  loading: "border-slate-200 bg-white text-slate-900",
};
const icons = { success: CheckCircle2, error: AlertCircle, warning: TriangleAlert, info: Info, loading: LoaderCircle };

export function AdminFeedbackProvider({ children }: { children: ReactNode }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const nextId = useRef(0);
  const resolver = useRef<((accepted: boolean) => void) | null>(null);
  const notify = useCallback((type: NoticeType, message: string, duration = type === "success" ? 3600 : type === "error" ? 9000 : 5000) => {
    setNotices((current) => {
      if (current.some((item) => item.type === type && item.message === message)) return current;
      return [...current, { id: ++nextId.current, type, message, duration }].slice(-4);
    });
  }, []);
  const close = useCallback((id: number) => setNotices((current) => current.filter((item) => item.id !== id)), []);
  const finishConfirmation = useCallback((accepted: boolean) => {
    setConfirmation(null);
    resolver.current?.(accepted);
    resolver.current = null;
  }, []);
  const confirm = useCallback((options: Confirmation) => new Promise<boolean>((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setConfirmation(options);
  }), []);

  return <FeedbackContext.Provider value={{ notify, confirm }}>
    {children}
    <div className="pointer-events-none fixed right-3 top-3 z-[100] flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2 sm:right-5 sm:top-5" aria-label="Notifications">
      {notices.map((notice) => {
        const Icon = icons[notice.type];
        return <Toast key={notice.id} notice={notice} Icon={Icon} onClose={() => close(notice.id)} />;
      })}
    </div>
    {confirmation && <div className="fixed inset-0 z-[110] grid place-items-center bg-slate-950/45 p-4" onKeyDown={(event) => { if (event.key === "Escape") finishConfirmation(false); }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="admin-confirm-title" aria-describedby="admin-confirm-message" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
        <h2 id="admin-confirm-title" className="text-base font-bold text-slate-900">{confirmation.title}</h2>
        <p id="admin-confirm-message" className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{confirmation.message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" autoFocus onClick={() => finishConfirmation(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">{confirmation.cancelLabel ?? "Cancel"}</button>
          <button type="button" onClick={() => finishConfirmation(true)} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${confirmation.danger ? "bg-rose-700 hover:bg-rose-800" : "bg-emerald-700 hover:bg-emerald-800"}`}>{confirmation.confirmLabel ?? "Continue"}</button>
        </div>
      </div>
    </div>}
  </FeedbackContext.Provider>;
}

function Toast({ notice, Icon, onClose }: { notice: Notice; Icon: typeof CheckCircle2; onClose: () => void }) {
  useEffect(() => {
    if (notice.duration === 0 || notice.type === "loading") return;
    const timer = window.setTimeout(onClose, notice.duration ?? 5000);
    return () => window.clearTimeout(timer);
  }, [notice, onClose]);
  return <div role={notice.type === "error" ? "alert" : "status"} aria-live={notice.type === "error" ? "assertive" : "polite"} className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg ${styles[notice.type]}`}>
    <Icon size={19} className={`mt-0.5 shrink-0 ${notice.type === "success" ? "text-emerald-600" : notice.type === "error" ? "text-rose-600" : notice.type === "warning" ? "text-amber-600" : notice.type === "loading" ? "animate-spin text-slate-600" : "text-sky-600"}`} aria-hidden />
    <p className="min-w-0 flex-1 break-words text-sm font-medium leading-5">{notice.message}</p>
    <button type="button" onClick={onClose} aria-label="Dismiss notification" className="-mr-1 -mt-1 grid size-7 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"><X size={16} /></button>
  </div>;
}

export function useAdminFeedback() {
  const value = useContext(FeedbackContext);
  if (!value) throw new Error("useAdminFeedback must be used within AdminFeedbackProvider");
  return value;
}
