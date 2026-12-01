// Centralized toast pub/sub store
export type ToastLevel = 'info' | 'success' | 'warning' | 'error';

export interface Toast {
  id: string;
  message: string;
  level: ToastLevel;
}

const subscribers: Array<(toasts: Toast[]) => void> = [];
let _toasts: Toast[] = [];
let _id = 0;

export function showToast(message: string, level: ToastLevel = 'info', duration = 3500) {
  const id = `t-${++_id}`;
  _toasts = [..._toasts, { id, message, level }];
  subscribers.forEach((s) => s(_toasts));
  setTimeout(() => {
    _toasts = _toasts.filter((t) => t.id !== id);
    subscribers.forEach((s) => s(_toasts));
  }, duration);
}

export function dismissToast(id: string) {
  _toasts = _toasts.filter((t) => t.id !== id);
  subscribers.forEach((s) => s(_toasts));
}

export function subscribeToasts(cb: (toasts: Toast[]) => void): () => void {
  subscribers.push(cb);
  return () => {
    const i = subscribers.indexOf(cb);
    if (i >= 0) subscribers.splice(i, 1);
  };
}
