// ============================================================
// APP ROOT — MotionConfig, Lazy Code-Splitting & Blue 3D Residence Flow
// ============================================================
import { Routes, Route } from 'react-router-dom';
import { useState, useEffect, lazy, Suspense } from 'react';
import { MotionConfig } from 'framer-motion';
import AppShell from './components/AppShell';
import IntroScreen from './components/IntroScreen';
import MatrixBackground from './components/MatrixBackground';
import ToastContainer from './components/ToastContainer';
import CustomCursor from './components/CustomCursor';
import { SkeletonShimmer } from './components/motion/MotionPrimitives';
import { useTheme } from './hooks/useTheme';
import { useAppStore } from './store/appStore';
import { apiClient } from './services/api/apiClient';
import { showToast } from './hooks/useToast';

// Lazy-loaded 3D stage & route pages for fast initial render & code-splitting
const Residency3DView = lazy(() => import('./components/Residency3DView'));

// Lazy-loaded route pages for optimal initial load performance
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const DevicesPage = lazy(() => import('./pages/DevicesPage'));
const RoomsPage = lazy(() => import('./pages/RoomsPage'));
const ElectricityPage = lazy(() => import('./pages/ElectricityPage'));
const LightingPage = lazy(() => import('./pages/LightingPage'));
const ClimatePage = lazy(() => import('./pages/ClimatePage'));
const EntertainmentPage = lazy(() => import('./pages/EntertainmentPage'));
const SchedulesPage = lazy(() => import('./pages/SchedulesPage'));
const BluetoothPage = lazy(() => import('./pages/BluetoothPage'));
const ActivityPage = lazy(() => import('./pages/ActivityPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const SmartModesPage = lazy(() => import('./pages/SmartModesPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));

function PageSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '8px 0' }} aria-busy="true">
      <SkeletonShimmer height={76} borderRadius={20} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <SkeletonShimmer height={100} borderRadius={16} />
        <SkeletonShimmer height={100} borderRadius={16} />
      </div>
      <SkeletonShimmer height={180} borderRadius={20} />
    </div>
  );
}

export default function App() {
  useTheme();

  const preferences = useAppStore((s) => s.preferences);
  const hasDeepLinkRoute =
    typeof window !== 'undefined' &&
    Boolean(window.location.hash) &&
    window.location.hash !== '#/' &&
    window.location.hash !== '#';

  const [appStage, setAppStage] = useState<'intro' | 'residency3d' | 'dashboard'>(() =>
    hasDeepLinkRoute || !preferences.showIntro ? 'dashboard' : 'intro'
  );

  useEffect(() => {
    const motionPref = preferences.motionPreference ?? (preferences.reducedMotion ? 'reduced' : 'system');
    const prefersReduced =
      motionPref === 'reduced' ||
      (motionPref === 'system' &&
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const root = document.documentElement;
    if (prefersReduced) {
      root.style.setProperty('--transition-instant', '0ms');
      root.style.setProperty('--transition-fast', '0ms');
      root.style.setProperty('--transition-base', '0ms');
      root.style.setProperty('--transition-slow', '0ms');
      root.style.setProperty('--transition-panel', '0ms');
      root.dataset.reducedMotion = 'true';
    } else {
      root.style.removeProperty('--transition-instant');
      root.style.removeProperty('--transition-fast');
      root.style.removeProperty('--transition-base');
      root.style.removeProperty('--transition-slow');
      root.style.removeProperty('--transition-panel');
      delete root.dataset.reducedMotion;
    }
  }, [preferences.motionPreference, preferences.reducedMotion]);

  useEffect(() => {
    if (preferences.demoMode) return;
    const unsubSchedule = apiClient.on('SCHEDULE_TRIGGERED', (payload) => {
      showToast(`Schedule "${payload.name}" triggered (${payload.devicesTriggered} devices)`, 'info');
    });

    const unsubController = apiClient.on('CONTROLLER_STATUS', (payload) => {
      if (payload.status === 'online') {
        showToast('ESP32-WROOM-32 Controller Connected (Online)', 'success');
      } else {
        showToast('ESP32 Controller Disconnected (Offline)', 'warning');
      }
    });

    return () => {
      unsubSchedule();
      unsubController();
    };
  }, [preferences.demoMode]);

  const effectiveMotion =
    (preferences.motionPreference ?? (preferences.reducedMotion ? 'reduced' : 'system')) === 'reduced'
      ? 'always'
      : preferences.motionPreference === 'full'
        ? 'never'
        : 'user';

  return (
    <MotionConfig reducedMotion={effectiveMotion}>
      <MatrixBackground />

      {appStage === 'intro' && (
        <IntroScreen onDone={() => setAppStage('residency3d')} />
      )}

      {appStage === 'residency3d' && (
        <Suspense
          fallback={
            <div className="residency-3d-overlay" style={{ alignItems: 'center', justifyContent: 'center' }}>
              <SkeletonShimmer width={220} height={220} borderRadius="50%" />
            </div>
          }
        >
          <Residency3DView
            onBackToHome={() => setAppStage('dashboard')}
            onBackToIntro={() => setAppStage('intro')}
          />
        </Suspense>
      )}

      {appStage === 'dashboard' && (
        <AppShell onOpen3D={() => setAppStage('residency3d')}>
          <Suspense fallback={<PageSkeleton />}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/rooms" element={<RoomsPage />} />
              <Route path="/devices" element={<DevicesPage />} />
              <Route path="/electricity" element={<ElectricityPage />} />
              <Route path="/lighting" element={<LightingPage />} />
              <Route path="/climate" element={<ClimatePage />} />
              <Route path="/entertainment" element={<EntertainmentPage />} />
              <Route path="/schedules" element={<SchedulesPage />} />
              <Route path="/bluetooth" element={<BluetoothPage />} />
              <Route path="/activity" element={<ActivityPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/smart-modes" element={<SmartModesPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
            </Routes>
          </Suspense>
        </AppShell>
      )}

      <ToastContainer />
      <CustomCursor />
    </MotionConfig>
  );
}
