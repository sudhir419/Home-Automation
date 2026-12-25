# HomeAuto Flagship Smart-Home PWA — Phase 0 Audit & Implementation Plan

> Generated: 2026-12-25 (Phase 0 baseline audit before application edits)
> Workspace Root: `/Users/m.s.sudhir/Desktop/CampusCare/Home Automation`
> Branch: `feature/matrix-background` (commit `02e7994`)

---

## 1. Executive Summary & Local Baseline Results

### Stack & Tooling Detected
- **Runtime / Package Manager:** Node `v24.21.0`, npm `11.19.0` (single lockfile at repo root `package-lock.json`).
- **Frontend Framework & Build:** React `19.0.0`, React DOM `19.0.0`, TypeScript (strict `noEmit`), Vite `6.4.5` (`base: './'`, manual chunks: `vendor-react`, `vendor-motion`, `vendor-three`).
- **Routing & State:** `react-router-dom` `^7.6.0` using `<HashRouter>` in `src/main.tsx`; `zustand` `^5.0.4` (`persist` middleware with key `'home-automation-state'`, currently unversioned).
- **Motion, Icons, 3D & Dates:** `framer-motion` `^14.14.0`, `lucide-react` `^0.511.0`, `three` `^0.186.1`, `date-fns` `^4.1.0`.
- **Fonts & PWA:** `Plus Jakarta Sans` & `JetBrains Mono` loaded via Google Fonts in `index.html`; `public/manifest.json` (`display: standalone`, `theme_color: #3B82F6`); `public/sw.js` (`home-auto-v5`, network-only bypass for `/api/`, `/health`, `/ws`, `:5001`).
- **Test Runner:** None installed in `package.json` yet. (Will add unit test suite using Node 24's built-in `node:test` + TypeScript type-stripped/compiled test runner to avoid unnecessary dependency bloat.)

### Baseline Verification (Captured Before Code Changes)
- `npm run lint` (`eslint .`): **Exited 0** (0 errors, 0 warnings).
- `npm run build` (`tsc -b && vite build`): **Exited 0** in `1.69s` (largest chunks: `vendor-three` 530.87 kB / 132.66 kB gzip, `index` 265.70 kB / 81.52 kB gzip, `vendor-motion` 186.66 kB / 59.62 kB gzip, `DashboardPage` 42.28 kB, `ElectricityPage` 36.69 kB).
- `npm --prefix backend run build` (`tsc`): **Exited 0**.
- **Local Preview (`http://127.0.0.1:4173/`) Browser Baseline:**
  - `0` console errors, `0` failed network requests (`HTTP 200` on initial shell assets).
  - **Pre-existing Bug 1 — Cold Deep Link Blocked (`src/App.tsx`):** Navigating directly to `http://127.0.0.1:4173/#/devices` in a fresh tab renders `<IntroScreen>` (`appStage = 'intro'`) with `mainCount: 0`, trapping deep-linked users behind `Enter Residence` -> `Enter Dashboard`.
  - **Pre-existing Bug 2 — Mobile Dashboard Horizontal Overflow (`390x844`):** On `390x844`, Dashboard (`#/`) measures `811px` total document width (`+421px` overflow) because the `240px` desktop sidebar stays open beside the `571px` header/main column instead of collapsing at mobile breakpoints.
  - **Pre-existing Bug 3 — Unauthenticated Mode Switch Mutates Devices (`src/styles/modes.ts` & `src/pages/DashboardPage.tsx`):** Switching visual spatial modes automatically invokes `setDeviceState` writes on devices instead of keeping visual mode separate from explicit, user-confirmed preset execution.
  - **Pre-existing Bug 4 — High-Frequency Drag Writes (`src/components/spatial/SpatialDimmerCard.tsx`):** `onPointerMove` calls `setDeviceState` & `sendDeviceCommand` on every pointer move frame instead of keeping drag previews local and committing once on release.
  - **Pre-existing Bug 5 — Demo Leaks Live Backend Requests (`src/services/bluetooth/useBluetooth.ts`):** `sendDeviceCommand(deviceId, action, demoMode)` fires `apiClient.controlDevice(..., true)` even when `demoMode === true`.
  - **Pre-existing Bug 6 — BLE Persistence Key Mismatch:** `src/services/bluetooth/bluetoothService.ts` reads `localStorage.getItem('ble-config')` whereas `src/pages/SettingsPage.tsx` reads/writes `'bleConfig'`.
  - **Pre-existing Bug 7 — Unbounded/Unseparated Rotary Dial (`src/components/spatial/RotaryThermostatDial.tsx`):** Lacks separate measured room temp vs. target setpoint, C/F unit conversion, capability min/max/step clamping, 44x44 +/- step buttons, direct numeric entry, full ARIA slider keyboard navigation (`Arrow`/`Home`/`End`/`PageUp`/`PageDown`), and `pointercancel` rollback.
  - **Pre-existing Bug 8 — Unseparated Live Telemetry Simulation (`src/components/spatial/SpatialTelemetryHub.tsx`):** Hardcodes `Math.sin(Date.now() / 2000)` jitter without Demo vs. Live attribution, bounded timestamped intervals, gap-aware trapezoidal kWh integration, or tabular accessibility inspection.
  - **Unrelated Workspace State Preserved:** 5 deleted files in `mobile/src/` (`seed.ts`, `types.ts`, `simulator.ts`, `transport.ts`, `tokens.ts`) are pre-existing unstaged changes and will be preserved untouched.

---

## 2. Architecture Inventory (Routes, Store, Adapters, Data Boundaries)

| Layer | File Path | Responsibility & Notes |
|---|---|---|
| Entry & Router | `src/main.tsx` | Mounts `<HashRouter>` wrapping `<App />`. |
| App Shell & Stages | `src/App.tsx`, `src/components/AppShell.tsx` | Manages `intro \| residency3d \| dashboard` stages; lazy-loads 13 routes (`/`, `/rooms`, `/devices`, `/electricity`, `/lighting`, `/climate`, `/entertainment`, `/schedules`, `/bluetooth`, `/activity`, `/settings`, `/smart-modes`, `/notifications`). |
| State Store | `src/store/appStore.ts` | Single Zustand persisted store (`'home-automation-state'`). Needs additive `version: 2` migration, separated `deviceTruth`, `pendingCommands`, `uiPreferences`, and isolated Demo slice/storage. |
| BLE Transport | `src/services/bluetooth/bluetoothService.ts`, `useBluetooth.ts` | `WebBluetoothAdapter` (`4fafc201-1fb5-459e-8fcc-c5c9c331914b` / `beb5483e-36e1-4688-b7f5-ea07361b26a8`), `MockBluetoothAdapter`, `COMMANDS` (`light-1`=`L1_ON/OFF`, `light-2`=`L2_ON/OFF`). |
| REST / WS Bridge | `src/services/api/apiClient.ts` | Connects to `VITE_API_URL` (`http://localhost:5001/api`) & `VITE_WS_URL` (`ws://localhost:5001/ws`). Disabled during isolated Demo mode. |
| Analytics Engine | `src/services/electricity/electricityService.ts` | Watt ratings (`DEVICE_POWER_RATINGS`) & historical/session calculations. |
| Spatial Modules | `src/styles/modes.ts`, `src/styles/tokens.css`, `src/styles/motion.ts`, `src/components/spatial/*` | Mode palette registry, ambient mesh, dock, thermostat dial, dimmer card, telemetry hub. |

### Real Capabilities vs. Explicitly Labeled Simulation
- **Real / Hardware-Backed:**
  - `light-1` (`L1_ON`/`L1_OFF`) and `light-2` (`L2_ON`/`L2_OFF`) via Web Bluetooth BLE GATT TX characteristic (`4fafc201-...` / `beb5483e-...`) or optional local Express/WS bridge (`apiClient`). Requires HTTPS/supported Chromium browser (`'bluetooth' in navigator`) and explicit user gesture.
  - Browser availability (`unavailable` vs `permission-required` vs `ready` vs `connected` vs `disconnected`) and BLE device pairing/ACK reconciliation.
- **Explicitly Simulated / Demo-Only:**
  - Demo mode (`DemoAdapter`) with deterministic seed fixtures across 5 canonical Demo rooms (`All Rooms`, `Living Room`, `Bedroom`, `Kitchen`, `Studio` — mapped in Demo without polluting Live user rooms) and hardware-unconfigured device categories (fans, AC rotary HVAC setpoint/ambient temp, media/TV, geysers, security gate lock, camera status, live energy waveform, presence badges).
  - Visual modes (`Morning`, `Focus`, `Cinema`, `Eco`, `Party`) drive UI atmosphere only. Triggering any real/simulated preset automation requires intentional review & **Apply Preset** confirmation (never modifying lock/security state).

---

## 3. State Separation, Capability Model & Migration Strategy

### State Domains
1. **Live Device Truth (`devices` + `confirmedState` + `lastConfirmedAt` + `capabilities`):**
   - States expanded cleanly to include `confirmedState: 'on' | 'off' | 'unknown' | 'stale' | 'offline' | 'permission-denied' | 'unsupported'`.
   - `unknown` is NEVER silently coerced into `off`, `locked`, or `0`.
   - Capability descriptors per device (`canSwitch`, `dimmer: { min, max, step }`, `thermostat: { minC, maxC, stepC, measuredTempC, targetTempC, mode }`, `kelvin: { min, max }`, `rgbSupported`).
2. **In-Flight Commands (`pendingCommands` map keyed by `deviceId`):**
   - Tracks `requestedValue`, `previousConfirmed`, `startedAt`, `status: 'pending' | 'failed'`, and `errorMessage`.
   - Optimistic pending indicator shows requested target without erasing `previousConfirmed`; late ACK reconciles cleanly; timeout/error restores `previousConfirmed` and exposes retry/error banner.
3. **Transient Drag Previews:**
   - Kept strictly local inside widget state / Framer `useMotionValue` during pointer drag (`onPointerMove`), triggering zero global store updates until pointer release / `Enter` / step button commit.
4. **Isolated Demo Environment (`DemoAdapter` + `'home-automation-demo-v1'`):**
   - Completely separate persisted Demo snapshot and local deterministic simulator (`DemoAdapter`) that never touches `bluetoothAdapter` or `apiClient` and never enqueues writes on reconnect or exit.
   - Visible `DEMO` status pill & per-widget `Simulated` labels on Demo telemetry, presence, security, and media.
5. **UI Preferences & Additive Versioned Migration:**
   - Persists theme (`light | dark | system`), visual `activeMode`, reduced-motion preference (`system | reduced | full`), temperature unit (`C | F`), card pinning/order, and layout presets inside `'home-automation-state'` (`version: 2`, additive `migrate()` that upgrades v0/v1 snapshots without clearing data + unifies `'ble-config'` / `'bleConfig'` via shared helper + safe rollback).

---

## 4. Design System, Five-Mode Choreography & Hardware Controls

- **Obsidian Canvas & Surface Tiers (`src/styles/tokens.css`):**
  - Default dark canvas starts at `--color-bg: #08090B` with elevated tonal steps (`--surface-solid`, `--surface-frosted`, `--surface-elevated`) and static 1px specular border highlights.
  - `@supports (backdrop-filter: blur(1px))` frosted surface rules with solid high-contrast fallbacks; zero stacked full-grid blurs.
  - Typography: `Plus Jakarta Sans` headings/UI + `JetBrains Mono` (`font-variant-numeric: tabular-nums`) metrics; desktop projector-scale boost (`>= 1440px`) preserving legibility from distance.
  - Color discipline: semantic alert/warning/focus rings (`#EF4444`, `#F59E0B`, `#60A5FA`) never overridden by device RGB glow.
- **Five Tuned Modes (`src/styles/modes.ts`):**
  - `morning` (Wake — warm gold/peach lower-edge lift): `stiffness: 190, damping: 24, mass: 1.0`
  - `focus` (Work — restrained ice cyan directional edge): `stiffness: 320, damping: 34, mass: 0.85`
  - `cinema` (Night — near-black indigo + subdued edge violet, full contrast text): `stiffness: 145, damping: 24, mass: 1.1`
  - `eco` (Away — desaturated jade receding intensity): `stiffness: 225, damping: 30, mass: 1.05`
  - `party` (Lounge — controlled magenta/cyan bleed, zero strobing): `stiffness: 300, damping: 27, mass: 0.9`
  - GPU-composited `transform` & `opacity` only; rapid switching cancels prior transitions cleanly under a single owner with scoped `LayoutGroup`.
- **Signature Controls & Floorplan:**
  - `RotaryThermostatDial`: `270°` SVG sweep, `setPointerCapture` / `pointercancel` rollback, measured temp vs target setpoint, C/F formatting, min/max/step clamping, 44x44 `+/-` buttons, direct numeric input, full keyboard slider semantics, commit-once on release.
  - `SpatialDimmerCard`: Separate 44x44 Power button vs dedicated dimmer slider track (`scaleX` fill below WCAG AA text scrim), Kelvin/RGB controls gated by capability, 0% != disconnected/unknown semantics, time-of-day preview selector (static preview, no fake clock scheduler).
  - `EnergyCard`: Bounded timestamped power history buffer (`maxPoints = 60`), trapezoidal integration `(P_i + P_{i+1})/2 * dt_hours` skipping intervals over stale gap threshold (`> 5 min`), stale/error states, and collapsible keyboard-accessible data table.
  - `FloorplanView` (lazy-loaded `React.lazy`): SVG/CSS architectural overview + High-Contrast mode + pin/reorder card preferences with reset.

---

## 5. Phased Implementation Slices & Acceptance Criteria

| Slice | Scope | Key Acceptance Criteria |
|---|---|---|
| **Slice 1** | State separation, capability model, versioned `persist` migration, `DemoAdapter` isolation, BLE config key fix, deep-link routing bypass (`#/devices` etc.), explicit Preset Apply confirmation | Cold `#/devices` opens route directly; Demo commands trigger zero network calls to `:5001`; switching modes writes 0 devices; partial preset failures report per-device status; migration preserves v0/v1 data. |
| **Slice 2** | `#08090B` obsidian tokens, surface tiers, projector scale, 5 tuned mode springs, GPU ambient mesh, accessible `tablist`/`tabpanel` room switcher, mobile `AppShell` overflow fix (`390x844`) | `0px` horizontal overflow on `320px`/`390px`/`768px`/`1024px`/`1440px+`; exact spring values in `modes.ts`; roving Arrow/Home/End focus & exit cards non-focusable. |
| **Slice 3** | Upgrade `RotaryThermostatDial`, `SpatialDimmerCard`, `EnergyCard` (bounded trapezoidal kWh), security/presence badges (1-shot confirmed pulse), pausable audio visualizer, lazy SVG/CSS `FloorplanView` + pin/reorder | Pointer release commits once (verified in tests/traces); `pointercancel` restores confirmed setpoint; 44x44 touch targets; data table & chart axes labeled; floorplan lazy-loaded. |
| **Slice 4** | WCAG 2.2 AA landmarks, skip-link, dialog focus trap/Escape, reduced-motion override, hidden-tab pauses, automated unit test suite (`node:test`) | All dialogs trap focus & restore trigger on Close; `prefers-reduced-motion` suppresses motion; unit tests pass 100% covering migration, capabilities, C/F & trapezoidal kWh math, Demo isolation. |
| **Slice 5** | Full browser verification matrix (`320`, `390`, `768`, `1024`, `1440` px), rapid mode/room stress test, 200%/400% zoom reflow check, SW/manifest check, `implementation_plan.md` & `README.md` presentation update | Zero console/page/network errors; all checks green (`lint`, `build`, `test`); screenshots & trace evidence captured; wait for deployment confirmation if required by read-only rule. |

---

## 6. Rollback Strategy & Known Pre-Existing Risks
- **Store Migration Rollback:** `persist` migration keeps all original `devices`, `rooms`, `schedules`, `activity`, `preferences`, `bluetooth` keys intact and adds new metadata additively (`capability`, `lastConfirmedAt`, `demoSnapshot`), so older bundles can still read existing keys if reverted.
- **Git Rollback:** Each slice is scoped cleanly on the working branch so any slice can be reverted independently without altering `mobile/src/` or live backend UUIDs (`4fafc201-...` / `beb5483e-...`).
- **Pre-Existing Limitation Preserved:** Live Web Bluetooth testing requires a physical ESP32 peripheral over HTTPS (`'bluetooth' in navigator`); local HTTP verification validates capability detection, unsupported-browser messaging, explicit permission gating, and isolated Demo mode without pretending live hardware pairing succeeded.

---

## 7. Execution Summary & Verified Results (2026-12-25)

### Completed Slices
- **Slice 1 (State Separation & Demo Isolation):**
  - Expanded `DeviceState` and added capability models (`DeviceCapabilities`, `PendingCommand`, `EnergySample`, `PresetApplyResult`) in `src/models/types.ts` and `src/models/capabilities.ts`.
  - Isolated the Demo dataset (`Living Room`, `Bedroom`, `Kitchen`, `Studio`) into `src/models/demoSeed.ts` and `src/services/demo/DemoAdapter.ts` persisted strictly under `'home-automation-demo-v1'` with zero `apiClient` or Web Bluetooth calls.
  - Added idempotent v0/v1 -> v2 store migration (`APP_STORE_VERSION = 2`) in `src/store/appStore.ts`, unified BLE config persistence (`src/services/bluetooth/bleConfig.ts`), preserved cold deep links in `src/App.tsx`, and enforced explicit preset review + apply in `src/pages/SmartModesPage.tsx`.
- **Slice 2 (Obsidian `#08090B` Design Tokens, Mode Engine & Shell):**
  - Upgraded `src/styles/tokens.css`, `public/manifest.json`, and `public/sw.js` (`home-auto-v6`) to obsidian `#08090B` surface tiers with no-blur / `prefers-reduced-transparency` fallbacks and projector scaling (`>= 1440px`).
  - Configured the 5 visual mode springs (`Morning 190/24/1.0`, `Focus 320/34/0.85`, `Cinema 145/24/1.1`, `Eco 225/30/1.05`, `Party 300/27/0.9`) in `src/styles/modes.ts` with GPU-composited `transform`/`opacity` layers (`SpatialAmbientMesh.tsx`, `SpatialModeDock.tsx`) that pause on reduced motion or hidden tab.
- **Slice 3 (Precision Controls, Telemetry & Lazy Floorplan):**
  - Rebuilt `RotaryThermostatDial.tsx` (measured vs target temp, 270° clamp, Pointer capture/cancel, commit-on-release, 44x44 `+/-` steps, direct numeric entry, C/F formatting, ARIA slider keys).
  - Rebuilt `SpatialDimmerCard.tsx` (independent 44x44 switch vs dedicated dimmer track, commit-on-release, Kelvin/RGB/daylight preview swatches, WCAG AA contrast scrim, long-press delete).
  - Upgraded `SpatialTelemetryHub.tsx` (roving-focus `tablist` room switcher, bounded trapezoidal kWh energy integration skipping gaps `> 5 min`, collapsible data table, single-shot gate lock pulse, pausable Party equalizer) and lazy-loaded `FloorplanView.tsx` (`React.lazy` chunk).
- **Slice 4 & 5 (WCAG 2.2 AA, Mobile Wrap Fix, Unit Tests & Production Sync):**
  - Added skip-link and `<main>` landmark focus target in `AppShell.tsx`, fixed `:focus:not(:focus-visible)` in `src/styles/globals.css`, enforced single-column full-width `.mobile-device-grid` + wrapped `SpatialModeDock` / `SpatialTelemetryHub` pills at `390px`, added `useDialogA11y` focus-trap/Escape/restore in `DeviceModal.tsx` and `UserProfileModal.tsx`, bumped SW to `home-auto-v7`, and added unit test suite `tests/capabilities.test.ts` + `tsconfig.test.json`.

### Observed Verification Results
- `npm test`: **10/10 tests passed** (`42.9ms`).
- `npm run lint`: **Passed (0 errors)**.
- `npm run build`: **Passed** (`tsc -b && vite build` in `1.77s`; lazy `FloorplanView` chunk `3.36 kB` / `1.39 kB` gzip).
- **Local Preview (`http://127.0.0.1:4173/`) Browser Matrix:**
  - `1440x900`, `1024x768`, `768x1024`, `390x844`, `320x640`: **`0px` horizontal overflow** on all 5 viewports (`scrollWidth === innerWidth`).
  - Cold deep link `#/devices`: Opens directly without splash lock.
  - Console errors, uncaught page errors, and failed/`:5001` network calls in Demo mode: **`0`**.
  - Rapid 5-mode switch (`Morning -> Focus -> Cinema -> Eco -> Party`), room filtering, Floorplan High Contrast, energy table toggle, rotary dial commit, and Smart Modes review/apply (`Succeeded: 10 · Failed: 0 · Skipped: 0`) verified cleanly.

### Remaining Limitations
- **Live ESP32 Hardware & Deployment:** Per verification safety rules, no live hardware commands were transmitted and no production push/deploy to GitHub/Vercel was performed during local verification (branch remains local on `feature/matrix-background`; pre-existing unstaged deletions in `mobile/src/` remain untouched). Live BLE hardware testing still requires Chromium over HTTPS paired with the ESP32 peripheral.

