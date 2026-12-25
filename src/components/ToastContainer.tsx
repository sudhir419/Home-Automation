// ============================================================
// COMPACT STACKED NOTIFICATION CAPSULE DECK
// Newest change pops up cleanly; earlier notifications tuck behind
// and above it so screen space stays uncluttered on mobile & desktop.
// ============================================================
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

  if (toasts.length === 0) return null;

  return (
    <div
      className="toast-container"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast, idx) => {
          const Icon = ICONS[toast.level];
          // 0 = newest (front, full visibility); 1, 2 = tucked neatly behind & above
          const depthFromFront = toasts.length - 1 - idx;
          const isFront = depthFromFront === 0;
          const translateY = -depthFromFront * 7;
          const scale = 1 - depthFromFront * 0.05;
          const opacity = isFront ? 1 : Math.max(0.28, 0.72 - depthFromFront * 0.28);

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 14, scale: 0.94 }}
              animate={{
                opacity,
                y: translateY,
                scale,
              }}
              exit={{ opacity: 0, y: -10, scale: 0.92 }}
              transition={MOTION_SPRINGS.snappy}
              className={`toast ${toast.level}`}
              role="status"
              style={{
                position: isFront ? 'relative' : 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                zIndex: 10 - depthFromFront,
                pointerEvents: isFront ? 'auto' : 'none',
              }}
            >
              <Icon size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {toast.message}
              </span>
              {isFront && (
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  style={{
                    width: 24,
                    height: 24,
                    padding: 0,
                    margin: 0,
                    border: 'none',
                    borderRadius: 9999,
                    background: 'transparent',
                    color: 'var(--color-text-secondary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
