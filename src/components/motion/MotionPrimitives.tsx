// ============================================================
// REUSABLE MOTION PRIMITIVES — PHASE 2
// GPU-only transforms/opacity + reduced-motion awareness
// ============================================================
import React, { useEffect, useState } from 'react';
import {
  motion,
  AnimatePresence,
  useReducedMotion,
  type HTMLMotionProps,
} from 'framer-motion';
import {
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_SPRINGS,
  STAGGER_CONTAINER_VARIANTS,
  STAGGER_ITEM_VARIANTS,
} from '../../styles/motion';

interface WrapperProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  delay?: number;
}

export function FadeIn({ children, delay = 0, style, className, ...rest }: WrapperProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: MOTION_DURATIONS.base, delay, ease: MOTION_EASINGS.standard }}
      style={style}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function SlideUp({ children, delay = 0, style, className, ...rest }: WrapperProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
      transition={{ duration: MOTION_DURATIONS.base, delay, ease: MOTION_EASINGS.emphasised }}
      style={style}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function ScaleIn({ children, delay = 0, style, className, ...rest }: WrapperProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      transition={prefersReduced ? { duration: MOTION_DURATIONS.fast } : { ...MOTION_SPRINGS.snappy, delay }}
      style={style}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function StaggerList({ children, style, className, ...rest }: WrapperProps) {
  return (
    <motion.div
      variants={STAGGER_CONTAINER_VARIANTS}
      initial="hidden"
      animate="visible"
      style={style}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, style, className, ...rest }: WrapperProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      variants={
        prefersReduced
          ? {
              hidden: { opacity: 0 },
              visible: { opacity: 1, transition: { duration: MOTION_DURATIONS.fast } },
            }
          : STAGGER_ITEM_VARIANTS
      }
      style={style}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

interface PressableProps extends HTMLMotionProps<'div'> {
  children: React.ReactNode;
  disabled?: boolean;
}

export function Pressable({ children, disabled, style, className, ...rest }: PressableProps) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      whileTap={disabled || prefersReduced ? undefined : { scale: 0.96 }}
      transition={MOTION_SPRINGS.snappy}
      style={style}
      className={className}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function SkeletonShimmer({
  width = '100%',
  height = 16,
  borderRadius = 10,
}: {
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'relative',
        overflow: 'hidden',
        width,
        height,
        borderRadius,
        background: 'rgba(148, 163, 184, 0.12)',
      }}
    >
      {!prefersReduced && (
        <motion.div
          animate={{ x: ['-100%', '100%'] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }}
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(90deg, transparent 0%, rgba(148, 163, 184, 0.22) 50%, transparent 100%)',
            willChange: 'transform',
          }}
        />
      )}
    </div>
  );
}

export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
}: {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
}) {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (prefersReduced) {
      setDisplay(value);
      return;
    }
    let rafId: number;
    const startVal = display;
    const delta = value - startVal;
    if (Math.abs(delta) < 0.001) {
      setDisplay(value);
      return;
    }
    const startTime = performance.now();
    const durationMs = MOTION_DURATIONS.slow * 1000;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(startVal + delta * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, prefersReduced]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toString();
  return (
    <span className="tabular-numbers">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export function Presence({ children }: { children: React.ReactNode }) {
  return <AnimatePresence mode="wait">{children}</AnimatePresence>;
}
