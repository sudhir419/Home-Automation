// ============================================================
// MATRIX BACKGROUND — Interactive Two-Tier Grid & Repulsion Mesh
// High-performance Canvas 2D renderer:
//   (a) Static two-tier grid (minor + major lines) cached in offscreen canvas
//   (b) Varying blue dots anchored to every grid intersection
//   (c) Smoothly eased cursor/touch repulsion ring with hollow center &
//       spatial-hashed polygonal mesh linking nearby displaced nodes
// Completely independent of CustomCursor; passive window listeners; z-index: 0.
// ============================================================
import { useEffect, useRef } from 'react';
import { useAppStore } from '../store/appStore';
import { MATRIX_CONFIG, type MatrixBackgroundConfig } from '../styles/matrixConfig';

interface GridNode {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  radius: number;
  baseAlpha: number;
  useAccent: boolean;
  displacement: number;
}

interface ThemeColors {
  bg: string;
  minorLine: string;
  majorLine: string;
  dotRgb: string;
  dotAccentRgb: string;
  linkRgb: string;
  opacity: number;
}

function readThemeColors(): ThemeColors {
  const styles = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  const parsedOpacity = parseFloat(v('--matrix-opacity', '0.92'));
  return {
    bg: v('--matrix-bg', '#0A0F1D'),
    minorLine: v('--matrix-grid-minor', 'rgba(148, 163, 184, 0.065)'),
    majorLine: v('--matrix-grid-major', 'rgba(148, 163, 184, 0.13)'),
    dotRgb: v('--matrix-dot-rgb', '96, 165, 250'),
    dotAccentRgb: v('--matrix-dot-accent-rgb', '59, 130, 246'),
    linkRgb: v('--matrix-link-rgb', '96, 165, 250'),
    opacity: Number.isFinite(parsedOpacity) ? parsedOpacity : 0.92,
  };
}

function hashCoord(col: number, row: number): number {
  let n = col * 374761393 + row * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

export default function MatrixBackground({
  config = MATRIX_CONFIG,
}: {
  config?: MatrixBackgroundConfig;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const motionPref = useAppStore(
    (s) => s.preferences.motionPreference ?? (s.preferences.reducedMotion ? 'reduced' : 'system')
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let isReducedMotion =
      motionPref === 'reduced' || (motionPref === 'system' && motionQuery.matches);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, config.maxDevicePixelRatio);
    let spacing = config.minorGridSpacing;
    let themeColors = readThemeColors();

    const offscreen = document.createElement('canvas');
    const offCtx = offscreen.getContext('2d');

    let nodes: GridNode[] = [];
    const spatialBuckets = new Map<number, number[]>();
    const activeNodeIndices: number[] = [];

    const pointer = {
      targetX: -9999,
      targetY: -9999,
      x: -9999,
      y: -9999,
      active: false,
      strength: 0,
    };

    let slowFrameCount = 0;
    let linkStep = 1;
    let maxDisplacement = 0;

    const buildGrid = () => {
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      dpr = Math.min(window.devicePixelRatio || 1, config.maxDevicePixelRatio);

      const isLowPower =
        typeof navigator !== 'undefined' &&
        typeof navigator.hardwareConcurrency === 'number' &&
        navigator.hardwareConcurrency <= 4 &&
        width < 768;

      spacing = isLowPower ? Math.max(config.minorGridSpacing, 48) : config.minorGridSpacing;
      let cols = Math.floor(width / spacing) + 2;
      let rows = Math.floor(height / spacing) + 2;
      while (cols * rows > config.maxNodes && spacing < 96) {
        spacing += 8;
        cols = Math.floor(width / spacing) + 2;
        rows = Math.floor(height / spacing) + 2;
      }

      const backingW = Math.round(width * dpr);
      const backingH = Math.round(height * dpr);
      canvas.width = backingW;
      canvas.height = backingH;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      offscreen.width = backingW;
      offscreen.height = backingH;

      if (offCtx) {
        offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        offCtx.fillStyle = themeColors.bg;
        offCtx.fillRect(0, 0, width, height);

        offCtx.beginPath();
        offCtx.lineWidth = config.minorLineWidth;
        offCtx.strokeStyle = themeColors.minorLine;
        for (let c = 0; c <= cols; c++) {
          if (c % config.majorGridEvery === 0) continue;
          const x = Math.round(c * spacing) + 0.5;
          offCtx.moveTo(x, 0);
          offCtx.lineTo(x, height);
        }
        for (let r = 0; r <= rows; r++) {
          if (r % config.majorGridEvery === 0) continue;
          const y = Math.round(r * spacing) + 0.5;
          offCtx.moveTo(0, y);
          offCtx.lineTo(width, y);
        }
        offCtx.stroke();

        offCtx.beginPath();
        offCtx.lineWidth = config.majorLineWidth;
        offCtx.strokeStyle = themeColors.majorLine;
        for (let c = 0; c <= cols; c += config.majorGridEvery) {
          const x = Math.round(c * spacing) + 0.5;
          offCtx.moveTo(x, 0);
          offCtx.lineTo(x, height);
        }
        for (let r = 0; r <= rows; r += config.majorGridEvery) {
          const y = Math.round(r * spacing) + 0.5;
          offCtx.moveTo(0, y);
          offCtx.lineTo(width, y);
        }
        offCtx.stroke();
      }

      nodes = [];
      for (let r = 0; r <= rows; r++) {
        for (let c = 0; c <= cols; c++) {
          const hx = c * spacing;
          const hy = r * spacing;
          const h1 = hashCoord(c, r);
          const h2 = hashCoord(c + 97, r + 193);
          const radius = config.dotRadiusMin + h1 * (config.dotRadiusMax - config.dotRadiusMin);
          const baseAlpha = config.dotAlphaMin + h2 * (config.dotAlphaMax - config.dotAlphaMin);
          nodes.push({
            homeX: hx,
            homeY: hy,
            x: hx,
            y: hy,
            radius,
            baseAlpha,
            useAccent: h1 > 0.62,
            displacement: 0,
          });
        }
      }
      maxDisplacement = 0;
    };

    const renderStaticFrame = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(offscreen, 0, 0, width, height);
      ctx.globalAlpha = themeColors.opacity;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        ctx.fillStyle = `rgba(${n.useAccent ? themeColors.dotAccentRgb : themeColors.dotRgb}, ${n.baseAlpha})`;
        ctx.beginPath();
        ctx.arc(n.homeX, n.homeY, n.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawFrame = (dt: number) => {
      const targetStrength = pointer.active ? 1 : 0;
      const followFactor = 1 - Math.exp(-config.pointerFollowSpeed * dt);
      const springFactor = 1 - Math.exp(-config.nodeSpringSpeed * dt);

      if (pointer.active) {
        if (pointer.x < -5000) {
          pointer.x = pointer.targetX;
          pointer.y = pointer.targetY;
        } else {
          pointer.x += (pointer.targetX - pointer.x) * followFactor;
          pointer.y += (pointer.targetY - pointer.y) * followFactor;
        }
      }
      pointer.strength += (targetStrength - pointer.strength) * Math.min(1, dt * 7.5);
      if (!pointer.active && pointer.strength < 0.002) pointer.strength = 0;

      const isMobile = width < 640;
      const ringRadius = isMobile ? config.ringRadiusMobile : config.ringRadiusDesktop;
      const influenceRadius = ringRadius + config.repulsionFeather;
      const influenceSq = influenceRadius * influenceRadius;
      const meshZoneRadius = influenceRadius + config.linkDistance * 0.65;
      const meshZoneSq = meshZoneRadius * meshZoneRadius;
      const px = pointer.x;
      const py = pointer.y;
      const pStrength = pointer.strength;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(offscreen, 0, 0, width, height);
      ctx.globalAlpha = themeColors.opacity;

      for (const arr of spatialBuckets.values()) arr.length = 0;
      activeNodeIndices.length = 0;

      const linkDist = config.linkDistance;
      const linkDistSq = linkDist * linkDist;
      const invCell = 1 / linkDist;
      maxDisplacement = 0;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        let desiredX = n.homeX;
        let desiredY = n.homeY;

        let cursorDistSq = Infinity;
        if (pStrength > 0.005 && px > -2000) {
          const dx = n.homeX - px;
          const dy = n.homeY - py;
          cursorDistSq = dx * dx + dy * dy;

          if (cursorDistSq < influenceSq) {
            const dist = Math.sqrt(cursorDistSq);
            if (dist < 0.001) {
              desiredX = n.homeX + ringRadius * pStrength;
              desiredY = n.homeY;
            } else if (dist < ringRadius) {
              // Spread interior nodes smoothly along a balanced medium halo band
              const pushTarget = ringRadius + (dist / ringRadius) * 14 * config.repulsionStrength;
              const pushed = dist + (pushTarget - dist) * pStrength;
              desiredX = px + (dx / dist) * pushed;
              desiredY = py + (dy / dist) * pushed;
            } else {
              const featherRatio = 1 - (dist - ringRadius) / config.repulsionFeather;
              const nudge = featherRatio * featherRatio * 14 * pStrength * config.repulsionStrength;
              desiredX = n.homeX + (dx / dist) * nudge;
              desiredY = n.homeY + (dy / dist) * nudge;
            }
          }
        }

        n.x += (desiredX - n.x) * springFactor;
        n.y += (desiredY - n.y) * springFactor;
        if (!pointer.active && pStrength === 0 && Math.abs(n.x - n.homeX) < 0.08 && Math.abs(n.y - n.homeY) < 0.08) {
          n.x = n.homeX;
          n.y = n.homeY;
        }

        const dispDx = n.x - n.homeX;
        const dispDy = n.y - n.homeY;
        n.displacement = Math.sqrt(dispDx * dispDx + dispDy * dispDy);
        if (n.displacement > maxDisplacement) maxDisplacement = n.displacement;

        // Include both displaced perimeter nodes and nearby boundary intersections
        // so wireframe triangles cleanly bridge the hollow ring to outer grid dots
        if (n.displacement > 0.75 || (pStrength > 0.05 && cursorDistSq < meshZoneSq)) {
          activeNodeIndices.push(i);
          const gx = Math.floor(n.x * invCell);
          const gy = Math.floor(n.y * invCell);
          const key = (gx + 512) * 2048 + (gy + 512);
          let bucket = spatialBuckets.get(key);
          if (!bucket) {
            bucket = [];
            spatialBuckets.set(key, bucket);
          }
          bucket.push(i);
        }
      }

      if (activeNodeIndices.length > 1 && pStrength > 0.01) {
        ctx.lineWidth = 0.85;
        for (let k = 0; k < activeNodeIndices.length; k += linkStep) {
          const i = activeNodeIndices[k];
          const a = nodes[i];
          const agx = Math.floor(a.x * invCell);
          const agy = Math.floor(a.y * invCell);
          const aWeight = Math.max(0.16, Math.min(1, a.displacement / 18));
          let linksDrawnForNode = 0;

          for (let oy = -1; oy <= 1 && linksDrawnForNode < 5; oy++) {
            for (let ox = -1; ox <= 1 && linksDrawnForNode < 5; ox++) {
              const key = (agx + ox + 512) * 2048 + (agy + oy + 512);
              const bucket = spatialBuckets.get(key);
              if (!bucket) continue;

              for (let m = 0; m < bucket.length && linksDrawnForNode < 5; m++) {
                const j = bucket[m];
                if (j <= i) continue;
                const b = nodes[j];
                // Balanced constellation: connect displaced ring nodes and adjacent border dots
                if (a.displacement < 1.8 && b.displacement < 1.8) continue;

                const dx = a.x - b.x;
                const dy = a.y - b.y;
                const dSq = dx * dx + dy * dy;
                if (dSq > 0.1 && dSq < linkDistSq) {
                  const d = Math.sqrt(dSq);
                  const bWeight = Math.max(0.16, Math.min(1, b.displacement / 18));
                  const alpha =
                    (1 - d / linkDist) *
                    config.linkMaxAlpha *
                    pStrength *
                    Math.min(1, (aWeight + bWeight) * 0.68);
                  if (alpha > 0.015) {
                    ctx.strokeStyle = `rgba(${themeColors.linkRgb}, ${alpha.toFixed(3)})`;
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.stroke();
                    linksDrawnForNode++;
                  }
                }
              }
            }
          }
        }
      }

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const boost = n.displacement > 2 ? Math.min(0.45, n.displacement / 60) : 0;
        const alpha = Math.min(0.95, n.baseAlpha + boost);
        const radius = n.radius + (n.displacement > 2 ? Math.min(0.85, n.displacement / 45) : 0);
        ctx.fillStyle = `rgba(${n.useAccent ? themeColors.dotAccentRgb : themeColors.dotRgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    buildGrid();
    renderStaticFrame();

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      if (document.hidden || isReducedMotion) {
        rafId = 0;
        return;
      }
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      if (rawDt > 0.032) {
        slowFrameCount++;
        if (slowFrameCount > 12) linkStep = 2;
      } else if (slowFrameCount > 0) {
        slowFrameCount = Math.max(0, slowFrameCount - 1);
        if (slowFrameCount === 0) linkStep = 1;
      }

      drawFrame(dt);

      // Pause RAF automatically when idle and all nodes have relaxed back to grid intersections
      if (!pointer.active && pointer.strength === 0 && maxDisplacement < 0.08) {
        rafId = 0;
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (isReducedMotion) {
        renderStaticFrame();
        return;
      }
      if (!rafId && !document.hidden) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isReducedMotion) return;
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
      pointer.active = true;
      startLoop();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isReducedMotion) return;
      pointer.targetX = e.clientX;
      pointer.targetY = e.clientY;
      pointer.active = true;
      startLoop();
    };

    const onTouchEnd = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        pointer.active = false;
      }
    };

    const onPointerLeaveWindow = () => {
      pointer.active = false;
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else if (pointer.active || maxDisplacement > 0.08) {
        startLoop();
      }
    };

    const onMotionChange = () => {
      isReducedMotion =
        motionPref === 'reduced' || (motionPref === 'system' && motionQuery.matches);
      if (isReducedMotion) {
        stopLoop();
        renderStaticFrame();
      } else if (pointer.active) {
        startLoop();
      }
    };

    const themeObserver = new MutationObserver(() => {
      themeColors = readThemeColors();
      buildGrid();
      renderStaticFrame();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        buildGrid();
        renderStaticFrame();
        if (pointer.active && !isReducedMotion) startLoop();
      }, config.resizeDebounceMs);
    });
    resizeObserver.observe(document.documentElement);

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onTouchEnd, { passive: true });
    window.addEventListener('pointercancel', onTouchEnd, { passive: true });
    document.addEventListener('mouseleave', onPointerLeaveWindow, { passive: true });
    window.addEventListener('blur', onPointerLeaveWindow);
    document.addEventListener('visibilitychange', onVisibilityChange);
    motionQuery.addEventListener('change', onMotionChange);

    return () => {
      stopLoop();
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeObserver.disconnect();
      themeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onTouchEnd);
      window.removeEventListener('pointercancel', onTouchEnd);
      document.removeEventListener('mouseleave', onPointerLeaveWindow);
      window.removeEventListener('blur', onPointerLeaveWindow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      motionQuery.removeEventListener('change', onMotionChange);
    };
  }, [config, motionPref]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        zIndex: 0,
        pointerEvents: 'none',
        display: 'block',
      }}
    />
  );
}
