// ============================================================
// RESIDENCY 3D VIEW — Premium Blue 3D Smart Home & Orbital Appliances
// Architectural Blue Residence + Solar-System Revolution for 6 Smart Appliances
// Optimized 60fps GPU rendering & 9:16 mobile framing (360px-430px)
// ============================================================
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, Sparkles, X, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../store/appStore';

interface Props {
  onBackToHome: () => void;
  onBackToIntro?: () => void;
}

interface ApplianceMeta {
  id: string;
  name: string;
  category: string;
  powerRating: string;
  baseAngle: number;
}

const APPLIANCES_LIST: ApplianceMeta[] = [
  { id: 'bulb', name: 'Bulb', category: 'Lighting', powerRating: '18W', baseAngle: 0 },
  { id: 'refrigerator', name: 'Refrigerator', category: 'Kitchen', powerRating: '180W', baseAngle: (1 * Math.PI) / 3 },
  { id: 'washer', name: 'Washing Machine', category: 'Laundry', powerRating: '550W', baseAngle: (2 * Math.PI) / 3 },
  { id: 'fan', name: 'Fan', category: 'Ventilation', powerRating: '65W', baseAngle: (3 * Math.PI) / 3 },
  { id: 'ac', name: 'AC', category: 'Climate', powerRating: '1450W', baseAngle: (4 * Math.PI) / 3 },
  { id: 'tv', name: 'TV', category: 'Entertainment', powerRating: '140W', baseAngle: (5 * Math.PI) / 3 },
];

export default function Residency3DView({ onBackToHome, onBackToIntro }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const tagRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [mode, setMode] = useState<'house' | 'appliances'>('house');
  const [activeApplianceId, setActiveApplianceId] = useState<string | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : true
  );
  const reducedMotionPref = useAppStore((s) => s.preferences.reducedMotion);

  // Animation & interaction state
  const stateRef = useRef({
    mode: 'house' as 'house' | 'appliances',
    morphProgress: 0,
    targetMorph: 0,
    time: 0,
    userRotationY: 0,
    userRotationX: 0.1,
    isPointerDown: false,
    lastPointerX: 0,
    lastPointerY: 0,
    velocityRotationY: 0,
    velocityRotationX: 0,
    lastTapTime: 0,
  });

  const handleReturnTo3DHome = () => {
    stateRef.current.mode = 'house';
    stateRef.current.targetMorph = 0.0;
    setMode('house');
    setActiveApplianceId(null);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      reducedMotionPref ||
      (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;

    const computeCameraMetrics = (w: number, h: number) => {
      const mobile = w < 768;
      const aspect = Math.max(0.35, w / Math.max(1, h));
      // Guarantee full 9:16 portrait visibility of house + orbital ring at 360px/390px/430px
      const portraitFactor = aspect < 0.72 ? (0.72 / aspect) * 0.78 : 1.0;
      const camZ = mobile ? Math.max(9.2, 8.6 * portraitFactor) : 5.8;
      const houseBaseScale = mobile ? 0.58 : 1.0;
      const orbitBaseRadius = mobile ? Math.min(1.52, Math.max(1.25, w / 280)) : 2.45;
      return { mobile, aspect, camZ, houseBaseScale, orbitBaseRadius };
    };

    let metrics = computeCameraMetrics(width, height);
    setIsMobileViewport(metrics.mobile);

    // --- 1. Three.js Scene Setup ---
    const scene = new THREE.Scene();

    // --- 2. Camera Setup ---
    const camera = new THREE.PerspectiveCamera(
      metrics.mobile ? 38 : 42,
      width / height,
      0.1,
      100
    );
    camera.position.set(0, metrics.mobile ? 1.45 : 1.4, metrics.camZ);
    camera.updateProjectionMatrix();
    camera.lookAt(0, metrics.mobile ? 0.05 : 0.1, 0);

    // --- 3. WebGL Renderer ---
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
      precision: 'highp',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, metrics.mobile ? 1.75 : 2.0));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // --- 4. Pure Blue Architectural Lighting Rig ---
    const ambientLight = new THREE.AmbientLight(0xdbeafe, 1.35);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0b1a36, 1.55);
    hemiLight.position.set(0, 12, 0);
    scene.add(hemiLight);

    // Key Directional Light (Cool architectural daylight)
    const dirLight = new THREE.DirectionalLight(0xf0f7ff, 2.75);
    dirLight.position.set(7, 12, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 30;
    dirLight.shadow.bias = -0.0004;
    scene.add(dirLight);

    // Electric Sky Blue Accent Rim Light
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 2.1);
    rimLight.position.set(-8, 6, -6);
    scene.add(rimLight);

    // Royal Blue Secondary Edge Fill
    const blueFillLight = new THREE.DirectionalLight(0x3b82f6, 1.35);
    blueFillLight.position.set(6, 3, -7);
    scene.add(blueFillLight);

    // Luminous Cool Blue Interior Glow inside House
    const interiorLight = new THREE.PointLight(0x60a5fa, 3.6, 5.5);
    interiorLight.position.set(0, 0.45, 0.2);
    scene.add(interiorLight);

    // --- 5. Blue Holographic Circular Pedestal & Concentric Rings ---
    const groundGroup = new THREE.Group();
    groundGroup.position.y = -0.75;

    // Deep Midnight Sapphire Pedestal Disc
    const baseDiscGeo = new THREE.CircleGeometry(2.7, 96);
    const baseDiscMat = new THREE.MeshStandardMaterial({
      color: 0x07132b,
      roughness: 0.78,
      metalness: 0.25,
      transparent: true,
      opacity: 0.9,
    });
    const baseDisc = new THREE.Mesh(baseDiscGeo, baseDiscMat);
    baseDisc.rotation.x = -Math.PI / 2;
    baseDisc.position.y = -0.01;
    groundGroup.add(baseDisc);

    // Outer Concentric Glowing Ring (Brand Blue #3B82F6)
    const ringGeo1 = new THREE.RingGeometry(2.47, 2.51, 128);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const groundRing1 = new THREE.Mesh(ringGeo1, ringMat1);
    groundRing1.rotation.x = Math.PI / 2;
    groundGroup.add(groundRing1);

    // Mid Planetary Orbital Guide Ring (Electric Sky Blue #60A5FA)
    const orbitRingGeo = new THREE.RingGeometry(2.38, 2.398, 128);
    const orbitRingMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });
    const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
    orbitRing.rotation.x = Math.PI / 2;
    groundGroup.add(orbitRing);

    // Inner Concentric Glowing Ring (Sky Cyan Blue #38BDF8)
    const ringGeo2 = new THREE.RingGeometry(1.48, 1.512, 96);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.58,
    });
    const groundRing2 = new THREE.Mesh(ringGeo2, ringMat2);
    groundRing2.rotation.x = Math.PI / 2;
    groundGroup.add(groundRing2);

    groundGroup.scale.setScalar(metrics.houseBaseScale);
    scene.add(groundGroup);

    // ============================================================
    // 6. ARCHITECTURAL BLUE SMART HOME MODEL
    // ============================================================
    const houseGroup = new THREE.Group();

    const wallMaterial = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9, // Cool Architectural Ice Pearl
      roughness: 0.25,
      metalness: 0.08,
    });

    const slateMaterial = new THREE.MeshStandardMaterial({
      color: 0x0f1c36, // Deep Midnight Navy Slate
      roughness: 0.32,
      metalness: 0.4,
    });

    const blueWindowMaterial = new THREE.MeshStandardMaterial({
      color: 0xdbeafe, // Sky Frost Glass
      emissive: 0x3b82f6, // Electric Blue Interior Radiance
      emissiveIntensity: 0.85,
      roughness: 0.12,
      metalness: 0.2,
    });

    const glassBalconyMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.62,
      roughness: 0.08,
      metalness: 0.12,
      transmission: 0.7,
      ior: 1.5,
    });

    const roofMaterial = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8, // Royal Cobalt Blue Roof
      roughness: 0.28,
      metalness: 0.35,
    });

    // --- Ground Floor (Level 1) ---
    const groundGeo = new THREE.BoxGeometry(1.82, 0.76, 1.52);
    const groundFloor = new THREE.Mesh(groundGeo, wallMaterial);
    groundFloor.position.set(0, -0.32, 0);
    groundFloor.castShadow = true;
    groundFloor.receiveShadow = true;
    houseGroup.add(groundFloor);

    const windowFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.38 });

    const groundFrameGeo = new THREE.BoxGeometry(1.04, 0.50, 0.04);
    const groundFrame = new THREE.Mesh(groundFrameGeo, windowFrameMat);
    groundFrame.position.set(-0.24, -0.30, 0.77);
    houseGroup.add(groundFrame);

    const groundWindowGeo = new THREE.BoxGeometry(0.96, 0.42, 0.02);
    const groundWindow = new THREE.Mesh(groundWindowGeo, blueWindowMaterial);
    groundWindow.position.set(-0.24, -0.30, 0.785);
    houseGroup.add(groundWindow);

    // Front Entrance Door with Glowing Blue Handle
    const doorFrameGeo = new THREE.BoxGeometry(0.38, 0.66, 0.04);
    const doorFrame = new THREE.Mesh(doorFrameGeo, windowFrameMat);
    doorFrame.position.set(0.62, -0.35, 0.77);
    houseGroup.add(doorFrame);

    const doorGeo = new THREE.BoxGeometry(0.32, 0.60, 0.03);
    const door = new THREE.Mesh(doorGeo, slateMaterial);
    door.position.set(0.62, -0.35, 0.79);
    houseGroup.add(door);

    const doorHandleGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.24, 16);
    const doorHandleMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.4,
    });
    const doorHandle = new THREE.Mesh(doorHandleGeo, doorHandleMat);
    doorHandle.position.set(0.72, -0.35, 0.825);
    houseGroup.add(doorHandle);

    // --- Cantilevered Upper Residence (Level 2) ---
    const upperGeo = new THREE.BoxGeometry(1.62, 0.72, 1.42);
    const upperFloor = new THREE.Mesh(upperGeo, wallMaterial);
    upperFloor.position.set(-0.14, 0.42, 0.1);
    upperFloor.castShadow = true;
    upperFloor.receiveShadow = true;
    houseGroup.add(upperFloor);

    const upperFrameGeo = new THREE.BoxGeometry(1.24, 0.44, 0.05);
    const upperFrame = new THREE.Mesh(upperFrameGeo, windowFrameMat);
    upperFrame.position.set(-0.2, 0.45, 0.82);
    houseGroup.add(upperFrame);

    const upperWindowGeo = new THREE.BoxGeometry(1.16, 0.36, 0.04);
    const upperWindow = new THREE.Mesh(upperWindowGeo, blueWindowMaterial);
    upperWindow.position.set(-0.2, 0.45, 0.84);
    houseGroup.add(upperWindow);

    // Balcony Deck with Blue-Tinted Glass Railing
    const balconyGeo = new THREE.BoxGeometry(0.72, 0.06, 0.62);
    const balcony = new THREE.Mesh(balconyGeo, slateMaterial);
    balcony.position.set(0.56, 0.08, 0.96);
    houseGroup.add(balcony);

    const railingGeo = new THREE.BoxGeometry(0.72, 0.22, 0.025);
    const railing = new THREE.Mesh(railingGeo, glassBalconyMaterial);
    railing.position.set(0.56, 0.22, 1.26);
    houseGroup.add(railing);

    // Right Side Wall Dual Casement Windows
    for (let w = 0; w < 2; w++) {
      const zOffset = -0.28 + w * 0.58;
      const sideFrameGeo = new THREE.BoxGeometry(0.04, 0.46, 0.28);
      const sideFrame = new THREE.Mesh(sideFrameGeo, windowFrameMat);
      sideFrame.position.set(0.92, -0.3, zOffset);
      houseGroup.add(sideFrame);

      const sidePaneGeo = new THREE.BoxGeometry(0.03, 0.4, 0.24);
      const sidePane = new THREE.Mesh(sidePaneGeo, blueWindowMaterial);
      sidePane.position.set(0.93, -0.3, zOffset);
      houseGroup.add(sidePane);
    }

    // Left Side Wall Studio Window
    const leftFrameGeo = new THREE.BoxGeometry(0.04, 0.38, 0.44);
    const leftFrame = new THREE.Mesh(leftFrameGeo, windowFrameMat);
    leftFrame.position.set(-0.96, 0.44, 0.1);
    houseGroup.add(leftFrame);

    const leftPaneGeo = new THREE.BoxGeometry(0.03, 0.32, 0.38);
    const leftPane = new THREE.Mesh(leftPaneGeo, blueWindowMaterial);
    leftPane.position.set(-0.97, 0.44, 0.1);
    houseGroup.add(leftPane);

    // Cantilever Blue Roof Canopy with Sky-Blue LED Halo Underneath
    const roofGeo = new THREE.BoxGeometry(2.14, 0.1, 1.84);
    const roof = new THREE.Mesh(roofGeo, roofMaterial);
    roof.position.set(-0.08, 0.83, 0.1);
    roof.castShadow = true;
    houseGroup.add(roof);

    const ledStripGeo = new THREE.BoxGeometry(1.98, 0.018, 1.68);
    const ledStripMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const ledStrip = new THREE.Mesh(ledStripGeo, ledStripMat);
    ledStrip.position.set(-0.08, 0.77, 0.1);
    houseGroup.add(ledStrip);

    // Architectural Roof Utility Box
    const chimneyGeo = new THREE.BoxGeometry(0.36, 0.12, 0.36);
    const chimney = new THREE.Mesh(chimneyGeo, slateMaterial);
    chimney.position.set(0.0, 0.94, 0.0);
    houseGroup.add(chimney);

    scene.add(houseGroup);

    // ============================================================
    // 7. 6 BLUE-HARMONIZED ORBITING APPLIANCES
    // ============================================================
    const orbitMasterGroup = new THREE.Group();
    orbitMasterGroup.visible = false;
    scene.add(orbitMasterGroup);

    const applianceHolders: THREE.Group[] = [];
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.92, roughness: 0.14 });
    const applianceWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18, metalness: 0.08 });

    // APPLIANCE 1: SMART BULB (Blue Radiant Core)
    const bulbHolder = new THREE.Group();
    const bulbSub = new THREE.Group();

    const bulbBaseGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.16, 24);
    const bulbBaseMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, metalness: 0.9, roughness: 0.22 });
    const bulbBase = new THREE.Mesh(bulbBaseGeo, bulbBaseMat);
    bulbBase.position.y = -0.22;
    bulbSub.add(bulbBase);

    for (let r = 0; r < 3; r++) {
      const threadGeo = new THREE.TorusGeometry(0.092, 0.01, 12, 24);
      const thread = new THREE.Mesh(threadGeo, bulbBaseMat);
      thread.rotation.x = Math.PI / 2;
      thread.position.y = -0.26 + r * 0.045;
      bulbSub.add(thread);
    }

    const glassSphereGeo = new THREE.SphereGeometry(0.24, 32, 32);
    const glassEnvelopeMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.48,
      roughness: 0.05,
      metalness: 0.05,
      transmission: 0.85,
      ior: 1.5,
    });
    const glassEnvelope = new THREE.Mesh(glassSphereGeo, glassEnvelopeMat);
    glassEnvelope.position.y = 0.04;
    bulbSub.add(glassEnvelope);

    const filamentGeo = new THREE.TorusGeometry(0.08, 0.015, 16, 32);
    const filamentMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.6,
    });
    const filament = new THREE.Mesh(filamentGeo, filamentMat);
    filament.position.y = 0.04;
    bulbSub.add(filament);

    const bulbGlowLight = new THREE.PointLight(0x38bdf8, 2.5, 3.2);
    bulbGlowLight.position.y = 0.04;
    bulbSub.add(bulbGlowLight);

    bulbHolder.add(bulbSub);
    orbitMasterGroup.add(bulbHolder);
    applianceHolders.push(bulbHolder);

    // APPLIANCE 2: REFRIGERATOR (Sapphire Titanium)
    const fridgeHolder = new THREE.Group();
    const fridgeSub = new THREE.Group();

    const fridgeBodyGeo = new THREE.BoxGeometry(0.72, 1.45, 0.62);
    const fridgeBodyMat = new THREE.MeshStandardMaterial({
      color: 0x101d38,
      roughness: 0.22,
      metalness: 0.85,
    });
    const fridgeBody = new THREE.Mesh(fridgeBodyGeo, fridgeBodyMat);
    fridgeBody.castShadow = true;
    fridgeSub.add(fridgeBody);

    const seamGeo = new THREE.BoxGeometry(0.012, 0.95, 0.63);
    const seamMat = new THREE.MeshBasicMaterial({ color: 0x050b18 });
    const seam = new THREE.Mesh(seamGeo, seamMat);
    seam.position.set(0, 0.24, 0);
    fridgeSub.add(seam);

    const fHandleGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.58, 16);
    const fHandleL = new THREE.Mesh(fHandleGeo, chromeMat);
    fHandleL.position.set(-0.05, 0.24, 0.33);
    fridgeSub.add(fHandleL);

    const fHandleR = new THREE.Mesh(fHandleGeo, chromeMat);
    fHandleR.position.set(0.05, 0.24, 0.33);
    fridgeSub.add(fHandleR);

    const fridgeScreenGeo = new THREE.PlaneGeometry(0.18, 0.3);
    const fridgeScreenMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const fridgeScreen = new THREE.Mesh(fridgeScreenGeo, fridgeScreenMat);
    fridgeScreen.position.set(0.2, 0.34, 0.315);
    fridgeSub.add(fridgeScreen);

    const freezerHandleGeo = new THREE.BoxGeometry(0.44, 0.022, 0.03);
    const freezerHandle = new THREE.Mesh(freezerHandleGeo, chromeMat);
    freezerHandle.position.set(0, -0.42, 0.33);
    fridgeSub.add(freezerHandle);

    fridgeHolder.add(fridgeSub);
    orbitMasterGroup.add(fridgeHolder);
    applianceHolders.push(fridgeHolder);

    // APPLIANCE 3: WASHING MACHINE
    const washerHolder = new THREE.Group();
    const washerSub = new THREE.Group();

    const washerBodyGeo = new THREE.BoxGeometry(0.72, 0.92, 0.68);
    const washerBody = new THREE.Mesh(washerBodyGeo, applianceWhiteMat);
    washerBody.castShadow = true;
    washerSub.add(washerBody);

    const portholeGeo = new THREE.TorusGeometry(0.24, 0.032, 16, 48);
    const porthole = new THREE.Mesh(portholeGeo, chromeMat);
    porthole.position.set(0, -0.06, 0.345);
    washerSub.add(porthole);

    const portholeGlassGeo = new THREE.CircleGeometry(0.22, 32);
    const portholeGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0a1c3f,
      roughness: 0.1,
      metalness: 0.72,
      transparent: true,
      opacity: 0.85,
    });
    const portholeGlass = new THREE.Mesh(portholeGlassGeo, portholeGlassMat);
    portholeGlass.position.set(0, -0.06, 0.348);
    washerSub.add(portholeGlass);

    const dialGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.025, 24);
    const dial = new THREE.Mesh(dialGeo, chromeMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 0.32, 0.35);
    washerSub.add(dial);

    const washerScreenGeo = new THREE.PlaneGeometry(0.18, 0.07);
    const washerScreenMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    const washerScreen = new THREE.Mesh(washerScreenGeo, washerScreenMat);
    washerScreen.position.set(0.19, 0.32, 0.345);
    washerSub.add(washerScreen);

    washerHolder.add(washerSub);
    orbitMasterGroup.add(washerHolder);
    applianceHolders.push(washerHolder);

    // APPLIANCE 4: CEILING FAN (Continuously Spinning Blue Accent)
    const fanHolder = new THREE.Group();
    const fanSub = new THREE.Group();

    const fanRodGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.42, 16);
    const fanRod = new THREE.Mesh(fanRodGeo, slateMaterial);
    fanRod.position.y = 0.35;
    fanSub.add(fanRod);

    const fanBladesRotor = new THREE.Group();
    fanBladesRotor.position.y = 0.14;

    const motorHubGeo = new THREE.CylinderGeometry(0.15, 0.18, 0.1, 32);
    const motorHub = new THREE.Mesh(motorHubGeo, slateMaterial);
    fanBladesRotor.add(motorHub);

    const fanLightGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.03, 32);
    const fanLightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.0,
    });
    const fanLight = new THREE.Mesh(fanLightGeo, fanLightMat);
    fanLight.position.y = -0.055;
    fanBladesRotor.add(fanLight);

    for (let b = 0; b < 3; b++) {
      const bladeArm = new THREE.Group();
      bladeArm.rotation.y = (b * Math.PI * 2) / 3;

      const bladeGeo = new THREE.BoxGeometry(0.62, 0.018, 0.11);
      const bladeMat = new THREE.MeshStandardMaterial({
        color: 0x1e3a8a,
        roughness: 0.3,
        metalness: 0.35,
      });
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.x = 0.42;
      blade.rotation.x = 0.12;
      bladeArm.add(blade);

      fanBladesRotor.add(bladeArm);
    }
    fanSub.add(fanBladesRotor);

    fanHolder.add(fanSub);
    orbitMasterGroup.add(fanHolder);
    applianceHolders.push(fanHolder);

    // APPLIANCE 5: AC (AIR CONDITIONER)
    const acHolder = new THREE.Group();
    const acSub = new THREE.Group();

    const acBodyGeo = new THREE.BoxGeometry(1.05, 0.36, 0.28);
    const acBody = new THREE.Mesh(acBodyGeo, applianceWhiteMat);
    acBody.castShadow = true;
    acSub.add(acBody);

    const louverGeo = new THREE.BoxGeometry(0.96, 0.05, 0.1);
    const louverMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe });
    const louver = new THREE.Mesh(louverGeo, louverMat);
    louver.position.set(0, -0.14, 0.1);
    louver.rotation.x = 0.25;
    acSub.add(louver);

    const acLedGeo = new THREE.PlaneGeometry(0.12, 0.05);
    const acLedMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    const acLed = new THREE.Mesh(acLedGeo, acLedMat);
    acLed.position.set(0.34, 0.04, 0.145);
    acSub.add(acLed);

    acHolder.add(acSub);
    orbitMasterGroup.add(acHolder);
    applianceHolders.push(acHolder);

    // APPLIANCE 6: SMART TV (OLED Sapphire Frame)
    const tvHolder = new THREE.Group();
    const tvSub = new THREE.Group();

    const tvPanelGeo = new THREE.BoxGeometry(1.28, 0.76, 0.025);
    const tvPanelMat = new THREE.MeshStandardMaterial({
      color: 0x0a1326,
      roughness: 0.1,
      metalness: 0.9,
    });
    const tvPanel = new THREE.Mesh(tvPanelGeo, tvPanelMat);
    tvPanel.position.y = 0.16;
    tvPanel.castShadow = true;
    tvSub.add(tvPanel);

    const tvScreenGeo = new THREE.PlaneGeometry(1.22, 0.7);
    const tvScreenMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.75,
      roughness: 0.05,
    });
    const tvScreen = new THREE.Mesh(tvScreenGeo, tvScreenMat);
    tvScreen.position.set(0, 0.16, 0.016);
    tvSub.add(tvScreen);

    const tvStemGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.28, 16);
    const tvStem = new THREE.Mesh(tvStemGeo, chromeMat);
    tvStem.position.set(0, -0.26, 0);
    tvSub.add(tvStem);

    const tvBaseGeo = new THREE.BoxGeometry(0.48, 0.018, 0.24);
    const tvBase = new THREE.Mesh(tvBaseGeo, chromeMat);
    tvBase.position.set(0, -0.4, 0);
    tvSub.add(tvBase);

    const soundbarGeo = new THREE.BoxGeometry(0.95, 0.065, 0.08);
    const soundbarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75 });
    const soundbar = new THREE.Mesh(soundbarGeo, soundbarMat);
    soundbar.position.set(0, -0.28, 0.07);
    tvSub.add(soundbar);

    tvHolder.add(tvSub);
    orbitMasterGroup.add(tvHolder);
    applianceHolders.push(tvHolder);

    // ============================================================
    // 8. DOUBLE-CLICK / DOUBLE-TAP TOGGLE & POINTER DRAG
    // ============================================================
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const checkHouseIntersection = (clientX: number, clientY: number): boolean => {
      const rect = container.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObjects([houseGroup, baseDisc], true);
      return intersects.length > 0;
    };

    const toggleOrbitMode = (clientX: number, clientY: number) => {
      if (!checkHouseIntersection(clientX, clientY)) return;
      const nextMode = stateRef.current.mode === 'house' ? 'appliances' : 'house';
      stateRef.current.mode = nextMode;
      stateRef.current.targetMorph = nextMode === 'appliances' ? 1.0 : 0.0;
      setMode(nextMode);
      if (nextMode === 'house') setActiveApplianceId(null);
    };

    const handleDesktopDblClick = (e: MouseEvent) => {
      toggleOrbitMode(e.clientX, e.clientY);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.changedTouches.length === 0) return;
      const touch = e.changedTouches[0];
      const now = Date.now();
      const timeDiff = now - stateRef.current.lastTapTime;
      stateRef.current.lastTapTime = now;
      if (timeDiff > 40 && timeDiff < 360) {
        toggleOrbitMode(touch.clientX, touch.clientY);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      stateRef.current.isPointerDown = true;
      stateRef.current.lastPointerX = e.clientX;
      stateRef.current.lastPointerY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!stateRef.current.isPointerDown) {
        const rect = container.getBoundingClientRect();
        const normY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        if (stateRef.current.mode === 'house' && !prefersReduced) {
          stateRef.current.userRotationX = 0.1 - normY * 0.12;
        }
        return;
      }
      const deltaX = e.clientX - stateRef.current.lastPointerX;
      const deltaY = e.clientY - stateRef.current.lastPointerY;
      stateRef.current.lastPointerX = e.clientX;
      stateRef.current.lastPointerY = e.clientY;
      stateRef.current.velocityRotationY += deltaX * 0.005;
      stateRef.current.velocityRotationX += deltaY * 0.003;
    };

    const onPointerUp = () => {
      stateRef.current.isPointerDown = false;
    };

    container.addEventListener('dblclick', handleDesktopDblClick);
    container.addEventListener('touchend', handleTouchEnd);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // ============================================================
    // 9. GPU-FRIENDLY 60FPS ANIMATION LOOP (Zero React Re-render per Frame)
    // ============================================================
    let animId: number;
    const clock = new THREE.Clock();
    const tempVec = new THREE.Vector3();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      stateRef.current.time += dt;
      const t = stateRef.current.time;

      const targetM = stateRef.current.targetMorph;
      const curM = stateRef.current.morphProgress;
      const diff = targetM - curM;
      if (prefersReduced) {
        stateRef.current.morphProgress = targetM;
      } else if (Math.abs(diff) > 0.0005) {
        stateRef.current.morphProgress += diff * (dt * 4.0);
      } else {
        stateRef.current.morphProgress = targetM;
      }

      const morph = stateRef.current.morphProgress;
      const ease = morph < 0.5 ? 4 * morph * morph * morph : 1 - Math.pow(-2 * morph + 2, 3) / 2;

      stateRef.current.userRotationY += stateRef.current.velocityRotationY;
      stateRef.current.userRotationX += stateRef.current.velocityRotationX;
      stateRef.current.velocityRotationY *= 0.92;
      stateRef.current.velocityRotationX *= 0.92;
      stateRef.current.userRotationX = THREE.MathUtils.clamp(stateRef.current.userRotationX, -0.3, 0.65);

      const autoRotate = prefersReduced ? 0.5 : t * 0.32;
      houseGroup.rotation.y = autoRotate + stateRef.current.userRotationY;
      houseGroup.rotation.x = stateRef.current.userRotationX;
      houseGroup.position.y = prefersReduced ? 0 : Math.sin(t * 1.5) * 0.04;

      const houseScale = THREE.MathUtils.lerp(
        metrics.houseBaseScale,
        metrics.houseBaseScale * 0.48,
        ease
      );
      houseGroup.scale.setScalar(houseScale);

      if (morph > 0.01) {
        orbitMasterGroup.visible = true;

        const orbitSpeed = prefersReduced ? 0 : 0.22;
        const currentRevolutionAngle = t * orbitSpeed + stateRef.current.userRotationY * 0.4;
        const targetRadius = metrics.orbitBaseRadius * ease;

        if (!prefersReduced) {
          fanBladesRotor.rotation.y += 0.09;
        }

        const applianceScale = (metrics.mobile ? 0.56 : 0.96) * ease;

        for (let i = 0; i < APPLIANCES_LIST.length; i++) {
          const item = APPLIANCES_LIST[i];
          const holder = applianceHolders[i];
          const theta = item.baseAngle + currentRevolutionAngle;
          const x = Math.cos(theta) * targetRadius;
          const z = Math.sin(theta) * targetRadius;
          const yBob = prefersReduced ? 0 : Math.sin(t * 2.0 + i * 1.05) * 0.04;

          holder.position.set(x, yBob, z);
          holder.scale.setScalar(applianceScale);
          holder.rotation.y = -theta + Math.PI / 2 + (prefersReduced ? 0 : Math.sin(t * 1.2 + i) * 0.1);

          // Update DOM tag directly via transform (GPU composited, zero React state churn!)
          const tagEl = tagRefs.current[item.id];
          if (tagEl) {
            if (morph > 0.55) {
              holder.getWorldPosition(tempVec);
              tempVec.y += metrics.mobile ? 0.56 : 0.72;
              tempVec.project(camera);

              const isFront = tempVec.z < 1.0;
              const rawX = (tempVec.x * 0.5 + 0.5) * width;
              const rawY = (-(tempVec.y * 0.5) + 0.5) * height;
              const clampedX = Math.max(54, Math.min(width - 54, rawX));
              const clampedY = Math.max(76, Math.min(height - 96, rawY));

              tagEl.style.opacity = isFront ? '1' : '0';
              tagEl.style.pointerEvents = isFront ? 'auto' : 'none';
              tagEl.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -100%)`;
            } else {
              tagEl.style.opacity = '0';
              tagEl.style.pointerEvents = 'none';
            }
          }
        }
      } else {
        orbitMasterGroup.visible = false;
      }

      if (!prefersReduced) {
        groundRing1.rotation.z += 0.002;
        groundRing2.rotation.z -= 0.003;
      }

      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      metrics = computeCameraMetrics(width, height);
      setIsMobileViewport(metrics.mobile);

      camera.aspect = width / height;
      camera.fov = metrics.mobile ? 38 : 42;
      camera.position.set(0, metrics.mobile ? 1.45 : 1.4, metrics.camZ);
      camera.lookAt(0, metrics.mobile ? 0.05 : 0.1, 0);
      camera.updateProjectionMatrix();

      groundGroup.scale.setScalar(metrics.houseBaseScale);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, metrics.mobile ? 1.75 : 2.0));
      renderer.setSize(width, height);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      container.removeEventListener('dblclick', handleDesktopDblClick);
      container.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [reducedMotionPref]);

  return (
    <div
      className="residency-3d-overlay"
      role="region"
      aria-label="3D Blue Smart Residency Experience"
      style={{ touchAction: 'none' }}
    >
      {/* 3D WebGL Canvas */}
      <div
        ref={mountRef}
        className="residency-canvas-container"
        style={{
          width: '100%',
          height: '100%',
          position: 'absolute',
          inset: 0,
        }}
      />

      {/* Cinematic Blue Ambient Vignette */}
      <div className="residency-cinematic-vignette" />

      {/* Top HUD Bar — No cluttered left info badge, crisp single-line orbit cue on top-right */}
      <div
        className="residency-hud-top"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: '100%',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px 12px',
          zIndex: 20,
          gap: 8,
        }}
      >
        <button
          type="button"
          onClick={onBackToIntro || onBackToHome}
          aria-label="Back to Home"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            minHeight: 44,
            padding: '8px 14px',
            borderRadius: 'var(--radius-full)',
            background: 'rgba(10, 22, 48, 0.82)',
            border: '1px solid rgba(96, 165, 250, 0.35)',
            color: '#DBEAFE',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            boxShadow: '0 4px 16px rgba(2, 8, 23, 0.5)',
            transition: 'transform 180ms ease, background 180ms ease',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <ArrowLeft size={15} style={{ color: '#60A5FA' }} aria-hidden="true" />
          <span>Home</span>
        </button>

        {mode === 'appliances' ? (
          <button
            type="button"
            onClick={handleReturnTo3DHome}
            aria-label="Return to 3D Home view"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              minHeight: 44,
              padding: '8px 14px',
              borderRadius: 'var(--radius-full)',
              background: 'rgba(29, 78, 216, 0.72)',
              border: '1px solid rgba(96, 165, 250, 0.6)',
              color: '#EFF6FF',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              boxShadow: '0 4px 18px rgba(59, 130, 246, 0.35)',
              transition: 'transform 180ms ease, background 180ms ease',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            <Sparkles size={13} style={{ color: '#93C5FD' }} aria-hidden="true" />
            <span>3D House View</span>
          </button>
        ) : (
          <div
            style={{
              minHeight: 36,
              padding: isMobileViewport ? '7px 12px' : '8px 16px',
              borderRadius: 'var(--radius-full)',
              background: 'rgba(10, 22, 48, 0.82)',
              border: '1px solid rgba(59, 130, 246, 0.42)',
              color: '#BFDBFE',
              fontSize: isMobileViewport ? '11px' : '12px',
              fontWeight: 600,
              letterSpacing: '0.01em',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              whiteSpace: 'nowrap',
              flexShrink: 1,
              maxWidth: 'calc(100vw - 124px)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              boxShadow: '0 4px 18px rgba(3, 12, 32, 0.5)',
            }}
          >
            <Sparkles size={13} style={{ color: '#60A5FA', flexShrink: 0 }} aria-hidden="true" />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {isMobileViewport ? 'Double-Tap House to Orbit' : 'Double-Click House to Orbit'}
            </span>
          </div>
        )}
      </div>

      {/* 2D Floating Labels Tracking Each Orbiting 3D Appliance (GPU-composited via refs) */}
      {mode === 'appliances' && (
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 15 }}>
          {APPLIANCES_LIST.map((item) => {
            const isActive = activeApplianceId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                ref={(el) => {
                  tagRefs.current[item.id] = el;
                }}
                onClick={() => setActiveApplianceId(isActive ? null : item.id)}
                aria-label={`Inspect ${item.name} (${item.powerRating})`}
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  opacity: 0,
                  minHeight: 32,
                  padding: '5px 12px',
                  borderRadius: 'var(--radius-full)',
                  background: isActive ? 'rgba(37, 99, 235, 0.96)' : 'rgba(9, 21, 48, 0.88)',
                  border: isActive
                    ? '1px solid rgba(147, 197, 253, 0.9)'
                    : '1px solid rgba(59, 130, 246, 0.5)',
                  color: isActive ? '#FFFFFF' : '#DBEAFE',
                  fontSize: '12px',
                  fontWeight: 700,
                  fontFamily: 'var(--font-heading)',
                  letterSpacing: '0.02em',
                  boxShadow: isActive
                    ? '0 0 20px rgba(59, 130, 246, 0.65)'
                    : '0 4px 16px rgba(2, 8, 23, 0.6)',
                  backdropFilter: 'blur(10px)',
                  WebkitBackdropFilter: 'blur(10px)',
                  whiteSpace: 'nowrap',
                  pointerEvents: 'none',
                  cursor: 'pointer',
                  willChange: 'transform, opacity',
                }}
              >
                {item.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Appliance Detail Panel */}
      {activeApplianceId && (() => {
        const appliance = APPLIANCES_LIST.find((a) => a.id === activeApplianceId);
        if (!appliance) return null;
        return (
          <div
            role="dialog"
            aria-label={`${appliance.name} details`}
            style={
              isMobileViewport
                ? {
                    position: 'fixed',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    zIndex: 50,
                    backdropFilter: 'blur(24px) saturate(180%)',
                    WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                    background: 'rgba(10, 18, 38, 0.92)',
                    borderRadius: '22px 22px 0 0',
                    borderTop: '1px solid rgba(96, 165, 250, 0.3)',
                    padding: '20px 24px',
                    paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)',
                    boxShadow: '0 -12px 44px rgba(2, 8, 23, 0.75)',
                  }
                : {
                    position: 'absolute',
                    right: 24,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    zIndex: 50,
                    backdropFilter: 'blur(24px) saturate(180%)',
                    WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                    background: 'rgba(10, 18, 38, 0.90)',
                    borderRadius: 20,
                    border: '1px solid rgba(96, 165, 250, 0.35)',
                    padding: '20px 24px',
                    minWidth: 250,
                    boxShadow: '0 12px 44px rgba(2, 8, 23, 0.7)',
                  }
            }
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <span style={{ color: '#60A5FA', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                {appliance.category}
              </span>
              <button
                type="button"
                onClick={() => setActiveApplianceId(null)}
                aria-label="Close appliance details"
                style={{
                  background: 'rgba(59, 130, 246, 0.14)',
                  border: '1px solid rgba(96, 165, 250, 0.25)',
                  borderRadius: '50%',
                  width: 36,
                  height: 36,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#DBEAFE',
                }}
              >
                <X size={16} />
              </button>
            </div>
            <div style={{ color: '#F8FAFC', fontSize: 20, fontWeight: 700, marginBottom: 4 }}>{appliance.name}</div>
            <div style={{ color: '#94A3B8', fontSize: 13, marginBottom: 18 }}>
              Power rating:{' '}
              <span className="tabular-numbers" style={{ color: '#60A5FA', fontWeight: 700 }}>
                {appliance.powerRating}
              </span>
            </div>
            <Link
              to="/devices"
              onClick={onBackToHome}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                minHeight: 44,
                padding: '10px 18px',
                borderRadius: 'var(--radius-full)',
                background: 'rgba(59, 130, 246, 0.2)',
                border: '1px solid rgba(59, 130, 246, 0.5)',
                color: '#93C5FD',
                fontSize: 13,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              <ExternalLink size={14} />
              Open Devices Control
            </Link>
          </div>
        );
      })()}

      {/* Floating Enter Dashboard Button — Brand Blue */}
      <div
        style={{
          position: 'absolute',
          bottom: 'calc(24px + env(safe-area-inset-bottom, 0px))',
          left: 20,
          right: 20,
          zIndex: 40,
          pointerEvents: 'auto',
          maxWidth: 340,
          margin: '0 auto',
          display: 'flex',
          justifyContent: 'center',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onBackToHome}
          aria-label="Enter Residence Dashboard"
          style={{
            width: '100%',
            minHeight: 48,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: '14px 28px',
            fontSize: 'var(--text-base)',
            fontFamily: 'var(--font-heading)',
            fontWeight: 700,
            color: '#ffffff',
            boxShadow: '0 8px 32px rgba(2, 8, 23, 0.65), 0 0 28px rgba(59, 130, 246, 0.5)',
            backdropFilter: 'blur(20px) saturate(180%)',
            WebkitBackdropFilter: 'blur(20px) saturate(180%)',
            background: 'linear-gradient(135deg, #3B82F6 0%, #2563EB 100%)',
            borderRadius: 'var(--radius-full)',
            border: '1px solid rgba(147, 197, 253, 0.45)',
            cursor: 'pointer',
            transition: 'transform 180ms ease, box-shadow 180ms ease',
          }}
        >
          <span>Enter Dashboard</span>
          <Sparkles size={18} style={{ color: '#ffffff' }} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
