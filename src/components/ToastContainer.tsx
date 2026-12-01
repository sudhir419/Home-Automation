// Toast container component with Framer Motion spring in/out
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import {
  subscribeToasts,
  dismissToast,
  type Toast,
  type ToastLevel,
} from '../hooks/useToast';
import { MOTION_SPRINGS } from '../styles/motion';

const ICONS: Record<ToastLevel, React.ElementType> = {
  info: Info,
  success: CheckCircle,
  warning: AlertTriangle,
  error: AlertCircle,
};

export default function ToastContainer() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    return subscribeToasts(setToasts);
  }, []);

  return (
    <div className="toast-container" aria-live="polite" aria-atomic="false">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const Icon = ICONS[toast.level];
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.94 }}
              transition={MOTION_SPRINGS.snappy}
              className={`toast ${toast.level}`}
              role="status"
            >
              <Icon size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span style={{ flex: 1 }}>{toast.message}</span>
              <button
                type="button"
                className="btn btn-ghost btn-icon sm"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                style={{ minWidth: 36, minHeight: 36 }}
              >
                <X size={14} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
