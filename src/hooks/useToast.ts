// Centralized toast pub/sub store — Deduplicated & Bounded Deck
export type ToastLevel = 'info' | 'success' | 'warning' | 'error';

export interface Toast {
  id: string;
  message: string;
  level: ToastLevel;
}

const MAX_TOAST_STACK = 3;
const subscribers: Array<(toasts: Toast[]) => void> = [];
let _toasts: Toast[] = [];
let _id = 0;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function notifySubscribers() {
  subscribers.forEach((s) => s(_toasts));
}

export function showToast(
  message: string,
  level: ToastLevel = 'info',
  duration = 2400
) {
  // Replace duplicate active message cleanly instead of stacking identical banners
  const existing = _toasts.find((t) => t.message === message && t.level === level);
  if (existing) {
    const oldTimer = timers.get(existing.id);
    if (oldTimer) clearTimeout(oldTimer);
    _toasts = [..._toasts.filter((t) => t.id !== existing.id), existing];
    notifySubscribers();
    timers.set(
      existing.id,
      setTimeout(() => dismissToast(existing.id), duration)
    );
    return;
  }

  const id = `t-${++_id}`;
  _toasts = [..._toasts, { id, message, level }].slice(-MAX_TOAST_STACK);
  notifySubscribers();

  timers.set(
    id,
    setTimeout(() => dismissToast(id), duration)
  );
}

export function dismissToast(id: string) {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  _toasts = _toasts.filter((t) => t.id !== id);
  notifySubscribers();
}

export function subscribeToasts(cb: (toasts: Toast[]) => void): () => void {
  subscribers.push(cb);
  cb(_toasts);
  return () => {
    const i = subscribers.indexOf(cb);
    if (i >= 0) subscribers.splice(i, 1);
  };
}
