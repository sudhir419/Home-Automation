// Intro / splash screen — Blue-first staggered entrance with accessible motion
import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { MOTION_SPRINGS } from '../styles/motion';

interface Props {
  onDone: () => void;
}

export default function IntroScreen({ onDone }: Props) {
  const [exiting, setExiting] = useState(false);

  function handleDone() {
    if (exiting) return;
    setExiting(true);
    setTimeout(onDone, 360);
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: 0.28 }}
      className={`intro-screen intro-bg ${exiting ? 'exiting' : ''}`}
      role="region"
      aria-label="Welcome to Home Automation"
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          maxWidth: 400,
          minHeight: '100dvh',
          margin: '0 auto',
          padding: '0 24px',
          paddingTop: 'calc(40px + env(safe-area-inset-top, 0px))',
          paddingBottom: 'calc(32px + env(safe-area-inset-bottom, 0px))',
          gap: 0,
          textAlign: 'center',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 'auto', marginBottom: 'auto' }}>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.35 }}
            className="intro-badge"
          >
            <span>Smart Living System</span>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ ...MOTION_SPRINGS.gentle, delay: 0.14 }}
            className="intro-logo-mark"
            style={{
              width: 64,
              height: 64,
              marginTop: 22,
            }}
          >
            <svg
              width="40"
              height="40"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 10.5L12 3l9 7.5v9.75a1.5 1.5 0 0 1-1.5 1.5H4.5A1.5 1.5 0 0 1 3 20.25V10.5z" />
              <path d="M9 21v-7.5h6V21" />
              <circle cx="12" cy="8.5" r="1.2" fill="currentColor" />
            </svg>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.22, duration: 0.42 }}
            className="intro-title-wrap"
            style={{ marginTop: 24 }}
          >
            <div className="intro-title">
              <h1>
                Home
                <br />
                <span>Automation</span>
              </h1>
            </div>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.32, duration: 0.35 }}
            className="intro-subtitle"
            style={{ marginTop: 12 }}
          >
            Smart Living &middot; Simple Control
          </motion.p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...MOTION_SPRINGS.snappy, delay: 0.38 }}
          className="intro-actions"
          style={{ width: '100%', maxWidth: 340 }}
        >
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            className="btn btn-primary btn-lg"
            onClick={handleDone}
            style={{
              width: '100%',
              minHeight: 50,
              fontFamily: 'var(--font-heading)',
              fontSize: 'var(--text-base)',
              fontWeight: 700,
              letterSpacing: '0.03em',
              padding: '15px 32px',
              boxShadow: '0 8px 32px var(--color-blue-glow)',
              borderRadius: 'var(--radius-full)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              background: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)',
              borderColor: '#3B82F6',
              color: '#ffffff',
            }}
            aria-label="Enter 3D Residence View"
          >
            <span>Enter Residence</span>
            <ArrowRight size={17} aria-hidden="true" />
          </motion.button>
        </motion.div>
      </div>
    </motion.div>
  );
}
