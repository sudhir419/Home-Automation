// ============================================================
// APP SHELL — Sidebar, Top Bar, Direction-Aware Transitions & Bottom Nav
// Phase 3 & 4 Polish: 44x44px hit targets, sliding bottom indicator, zero overlap
// ============================================================
import { useState, useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Home, Layers, Zap, Lightbulb, Thermometer, Tv,
  Calendar, Bluetooth, Activity, Settings, ChevronLeft,
  ChevronRight, Sun, Moon, Gauge, Sparkles, ArrowLeft,
  MoreVertical, Bell, Sliders, X, Download,
} from 'lucide-react';
import { useTheme } from '../hooks/useTheme';
import { useAppStore } from '../store/appStore';
import { MOTION_SPRINGS, PAGE_TRANSITION_VARIANTS } from '../styles/motion';
import BluetoothBadge from './BluetoothBadge';
import UserProfileModal from './UserProfileModal';

const NAV_GROUPS = [
  {
    label: 'Main',
    items: [
      { to: '/', icon: Home, label: 'Overview', exact: true },
      { to: '/rooms', icon: Layers, label: 'Rooms' },
      { to: '/devices', icon: Zap, label: 'All Devices' },
      { to: '/electricity', icon: Gauge, label: 'Electricity' },
    ],
  },
  {
    label: 'Categories',
    items: [
      { to: '/lighting', icon: Lightbulb, label: 'Lighting' },
      { to: '/climate', icon: Thermometer, label: 'Climate' },
      { to: '/entertainment', icon: Tv, label: 'Entertainment' },
    ],
  },
  {
    label: 'Control',
    items: [
      { to: '/schedules', icon: Calendar, label: 'Schedules' },
      { to: '/bluetooth', icon: Bluetooth, label: 'Bluetooth' },
      { to: '/activity', icon: Activity, label: 'Activity' },
      { to: '/smart-modes', icon: Sliders, label: 'Smart Modes' },
      { to: '/notifications', icon: Bell, label: 'Notifications' },
    ],
  },
  {
    label: 'App',
    items: [{ to: '/settings', icon: Settings, label: 'Settings' }],
  },
];

const BOTTOM_NAV = [
  { to: '/', icon: Home, label: 'Home', exact: true },
  { to: '/rooms', icon: Layers, label: 'Rooms' },
  { to: '/devices', icon: Zap, label: 'Devices' },
  { to: '/bluetooth', icon: Bluetooth, label: 'Bluetooth' },
  { to: '/settings', icon: Settings, label: 'More' },
];

const OVERFLOW_MENU = [
  { to: '/smart-modes', icon: Sliders, label: 'Smart Modes' },
  { to: '/notifications', icon: Bell, label: 'Notifications' },
  { to: '/schedules', icon: Calendar, label: 'Schedules' },
  { to: '/activity', icon: Activity, label: 'Activity Log' },
  { to: '/electricity', icon: Gauge, label: 'Electricity' },
];

interface ShellProps {
  children: React.ReactNode;
  onOpen3D?: () => void;
}

export default function AppShell({ children, onOpen3D }: ShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [, setCanInstall] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { toggle, isDark } = useTheme();
  const activity = useAppStore((s) => s.activity);
  const demoMode = useAppStore((s) => s.preferences.demoMode);
  const overflowBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!overflowOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOverflowOpen(false);
        overflowBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [overflowOpen]);

  useEffect(() => {
    if ((window as unknown as { deferredPrompt?: unknown }).deferredPrompt) {
      setCanInstall(true);
    }
    const handleReady = () => setCanInstall(true);
    window.addEventListener('pwa-install-ready', handleReady);
    return () => window.removeEventListener('pwa-install-ready', handleReady);
  }, []);

  const handleInstallClick = async () => {
    const promptEvent = (
      window as unknown as {
        deferredPrompt?: { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
      }
    ).deferredPrompt;
    if (promptEvent) {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setCanInstall(false);
      }
      (window as unknown as { deferredPrompt?: unknown }).deferredPrompt = null;
    } else {
      alert(
        'To install Home Automation, tap your browser menu (⋮) and select "Add to Home screen" or "Install app".'
      );
    }
    setOverflowOpen(false);
  };

  const pageTitle = getPageTitle(location.pathname);
  const unreadCount = activity.filter((e) => e.level === 'warning' || e.level === 'error').length;

  useEffect(() => {
    setOverflowOpen(false);
  }, [location.pathname]);

  const overflowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!overflowOpen) return;
    function handleClick(e: MouseEvent) {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [overflowOpen]);

  const navBg = isDark ? 'rgba(13, 18, 30, 0.86)' : 'rgba(255, 255, 255, 0.88)';
  const navBorder = isDark
    ? '1px solid rgba(148, 163, 184, 0.16)'
    : '1px solid rgba(148, 163, 184, 0.25)';

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <UserProfileModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />

      {/* Desktop Sidebar */}
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`} aria-label="Main navigation">
        <div
          className="sidebar-logo"
          style={{ cursor: 'pointer', userSelect: 'none' }}
          onClick={() => setProfileOpen(true)}
          title="Click to view Resident Profile"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setProfileOpen(true);
          }}
        >
          <div className="sidebar-logo-icon">
            <HomeIcon />
          </div>
          {!collapsed && (
            <div className="sidebar-logo-text" style={{ flex: 1, minWidth: 0 }}>
              <div className="flex items-center justify-between">
                <h1>Home Auto</h1>
                <span
                  style={{
                    fontSize: '10px',
                    padding: '1px 6px',
                    borderRadius: 'var(--radius-full)',
                    background: 'rgba(59,130,246,0.15)',
                    color: '#3B82F6',
                    fontWeight: 600,
                    letterSpacing: '0.03em',
                  }}
                >
                  BETA
                </span>
              </div>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-tertiary)', marginTop: 1 }}>
                ESP32 · Smart Home
              </p>
            </div>
          )}
        </div>

        <nav className="sidebar-nav" aria-label="Sidebar navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="nav-group">
              {!collapsed && <div className="nav-group-label">{group.label}</div>}
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.exact}
                  className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                  title={collapsed ? item.label : undefined}
                >
                  <item.icon size={18} aria-hidden="true" />
                  {!collapsed && <span className="nav-label">{item.label}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <button
          type="button"
          className="sidebar-collapse-btn"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </aside>

      {/* Desktop Top Bar */}
      <header className="topbar" aria-label="Application header">
        <div className="topbar-left">
          {location.pathname !== '/' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              style={{ minWidth: 44, minHeight: 44 }}
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <h2 className="topbar-title">{pageTitle}</h2>
        </div>
        <div className="topbar-right">
          {demoMode && (
            <span
              className="badge"
              style={{
                background: 'rgba(56, 189, 248, 0.14)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                color: '#38BDF8',
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              DEMO
            </span>
          )}
          {onOpen3D && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onOpen3D}
              aria-label="Open 3D Residence View"
              title="Open 3D Residency View"
              style={{ minWidth: 44, minHeight: 44, gap: 'var(--space-1)' }}
            >
              <Sparkles size={18} />
            </button>
          )}
          <BluetoothBadge compact />
          <button
            type="button"
            className="theme-toggle"
            style={{ minWidth: 44, minHeight: 44 }}
            onClick={toggle}
            aria-label="Toggle color theme"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      {/* Mobile Top Bar (Minimum 44x44 tap targets on every icon button) */}
      <header className="mobile-topbar" aria-label="Mobile application header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
          {location.pathname !== '/' ? (
            <button
              type="button"
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                minWidth: 44,
                minHeight: 44,
                borderRadius: 12,
                color: 'var(--color-text-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onClick={() => navigate(-1)}
              aria-label="Go back"
            >
              <ArrowLeft size={20} />
            </button>
          ) : (
            <div style={{ width: 6 }} />
          )}
          <span
            style={{
              fontWeight: 700,
              fontSize: 17,
              color: 'var(--color-text-primary)',
              letterSpacing: '-0.01em',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {location.pathname === '/' ? 'Home Auto' : pageTitle}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
          {onOpen3D && (
            <button
              type="button"
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                minWidth: 44,
                minHeight: 44,
                borderRadius: 12,
                color: '#3B82F6',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onClick={onOpen3D}
              aria-label="Open 3D view"
            >
              <Sparkles size={18} />
            </button>
          )}
          <BluetoothBadge compact />
          <button
            type="button"
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              minWidth: 44,
              minHeight: 44,
              borderRadius: 12,
              color: 'var(--color-text-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onClick={toggle}
            aria-label="Toggle color theme"
          >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <div ref={overflowRef} style={{ position: 'relative' }}>
            <button
              ref={overflowBtnRef}
              type="button"
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                minWidth: 44,
                minHeight: 44,
                borderRadius: 12,
                color: 'var(--color-text-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'relative',
              }}
              onClick={() => setOverflowOpen((o) => !o)}
              aria-label="More options"
              aria-expanded={overflowOpen}
            >
              <MoreVertical size={20} />
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: 10,
                    right: 10,
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: '#ef4444',
                  }}
                />
              )}
            </button>

            {overflowOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  right: 0,
                  minWidth: 210,
                  borderRadius: 16,
                  background: isDark ? 'rgba(13, 18, 30, 0.96)' : 'rgba(255, 255, 255, 0.97)',
                  backdropFilter: 'blur(20px)',
                  WebkitBackdropFilter: 'blur(20px)',
                  border: '1px solid var(--color-border)',
                  boxShadow: '0 10px 34px rgba(0,0,0,0.28)',
                  zIndex: 500,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px 8px',
                    borderBottom: '1px solid var(--color-border)',
                  }}
                >
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      color: 'var(--color-text-tertiary)',
                    }}
                  >
                    More
                  </span>
                  <button
                    type="button"
                    aria-label="Close menu"
                    onClick={() => setOverflowOpen(false)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      minWidth: 32,
                      minHeight: 32,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--color-text-tertiary)',
                    }}
                  >
                    <X size={14} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleInstallClick}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    width: '100%',
                    minHeight: 44,
                    padding: '10px 16px',
                    background: 'rgba(59,130,246,0.12)',
                    border: 'none',
                    borderBottom: '1px solid var(--color-border)',
                    color: '#3B82F6',
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <Download size={18} style={{ color: '#3B82F6', flexShrink: 0 }} />
                  <span>Install App</span>
                </button>

                {OVERFLOW_MENU.map((item) => {
                  const Icon = item.icon;
                  const isActive = location.pathname === item.to;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setOverflowOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        minHeight: 44,
                        padding: '10px 16px',
                        textDecoration: 'none',
                        color: isActive ? '#3B82F6' : 'var(--color-text-primary)',
                        background: isActive ? 'rgba(59,130,246,0.08)' : 'transparent',
                        fontSize: 14,
                        fontWeight: isActive ? 600 : 400,
                      }}
                    >
                      <Icon
                        size={17}
                        style={{
                          color: isActive ? '#3B82F6' : 'var(--color-text-secondary)',
                          flexShrink: 0,
                        }}
                      />
                      {item.label}
                      {item.to === '/notifications' && unreadCount > 0 && (
                        <span
                          className="tabular-numbers"
                          style={{
                            marginLeft: 'auto',
                            background: '#ef4444',
                            color: '#fff',
                            borderRadius: 10,
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            minWidth: 18,
                            textAlign: 'center',
                          }}
                        >
                          {unreadCount}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content with GPU Page Transitions */}
      <main
        className={`main-content ${collapsed ? 'sidebar-collapsed' : ''}`}
        id="main-content"
        tabIndex={-1}
        aria-label="Page content"
      >
        <motion.div
          key={location.pathname}
          variants={PAGE_TRANSITION_VARIANTS}
          initial="initial"
          animate="animate"
          style={{ width: '100%' }}
        >
          {children}
        </motion.div>
      </main>

      {/* Mobile Floating Bottom Nav with Framer Motion layoutId Sliding Pill */}
      <nav
        className="bottom-nav"
        aria-label="Bottom navigation"
        style={{
          position: 'fixed',
          bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
          left: 12,
          right: 12,
          width: 'auto',
          maxWidth: 420,
          margin: '0 auto',
          zIndex: 200,
          borderRadius: 28,
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          background: navBg,
          border: navBorder,
          boxShadow: '0 8px 32px rgba(0,0,0,0.28), 0 2px 8px rgba(0,0,0,0.12)',
        }}
      >
        <div
          className="bottom-nav-inner"
          style={{
            display: 'flex',
            justifyContent: 'space-evenly',
            alignItems: 'stretch',
            padding: '6px 4px',
            position: 'relative',
          }}
        >
          {BOTTOM_NAV.map((item) => {
            const isActive = item.exact
              ? location.pathname === item.to
              : location.pathname === item.to || location.pathname.startsWith(item.to + '/');

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className="bottom-nav-item"
                aria-label={item.label}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 3,
                  minHeight: 46,
                  padding: '6px 8px',
                  borderRadius: 22,
                  textDecoration: 'none',
                  color: isActive ? '#3B82F6' : 'var(--color-text-secondary)',
                  minWidth: 48,
                  position: 'relative',
                  flex: 1,
                }}
              >
                {isActive && (
                  <motion.div
                    layoutId="bottom-nav-sliding-pill"
                    transition={MOTION_SPRINGS.pill}
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 2,
                      borderRadius: 22,
                      background: isDark ? 'rgba(59,130,246,0.18)' : 'rgba(59,130,246,0.13)',
                      zIndex: 0,
                    }}
                  />
                )}
                <motion.span
                  animate={{ scale: isActive ? 1.1 : 1 }}
                  transition={MOTION_SPRINGS.snappy}
                  style={{ position: 'relative', zIndex: 1, display: 'flex' }}
                >
                  <item.icon
                    size={20}
                    aria-hidden="true"
                    style={{
                      color: isActive ? '#3B82F6' : 'var(--color-text-secondary)',
                    }}
                  />
                </motion.span>
                <span
                  style={{
                    position: 'relative',
                    zIndex: 1,
                    fontSize: 10,
                    fontWeight: isActive ? 700 : 500,
                    lineHeight: 1,
                    color: isActive ? '#3B82F6' : 'var(--color-text-secondary)',
                  }}
                >
                  {item.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function HomeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}

function getPageTitle(path: string): string {
  const map: Record<string, string> = {
    '/': 'Overview',
    '/rooms': 'Rooms',
    '/devices': 'All Devices',
    '/electricity': 'Electricity',
    '/lighting': 'Lighting',
    '/climate': 'Climate',
    '/entertainment': 'Entertainment',
    '/schedules': 'Schedules',
    '/bluetooth': 'Bluetooth',
    '/activity': 'Activity',
    '/settings': 'Settings',
    '/smart-modes': 'Smart Modes',
    '/notifications': 'Notifications',
  };
  return map[path] ?? 'Home Auto';
}
