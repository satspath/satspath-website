"use client";

import { useEffect, useRef } from "react";

type SceneState = "idle" | "resolving" | "resolved" | "error";
type Rail = "LIGHTNING" | "ON-CHAIN" | "ARK";

// The test profile advertises Lightning, on-chain and Ark. Silent Payments and
// BOLT12 are drawn dimmed: real rails, but not in this profile.
const NODES = [
  { key: "LIGHTNING", label: "Lightning", pos: [2.3, 1.15, 0.4], inProfile: true },
  { key: "ON-CHAIN", label: "On-chain", pos: [2.6, 0.05, -0.5], inProfile: true },
  { key: "ARK", label: "Ark", pos: [2.2, -1.1, 0.5], inProfile: true },
  { key: "SP", label: "Silent Payments", pos: [0.6, 1.75, -1.9], inProfile: false },
  { key: "BOLT12", label: "BOLT12", pos: [0.6, -1.75, -1.8], inProfile: false },
] as const;

const ORANGE = 0xff6b2c;
const PAPER = 0xece9e2;

/**
 * 3D route explorer for the router demo: the recipient identity on the left,
 * every rail in its profile on the right, packets flowing along each candidate
 * route. When the policy decides, the chosen route lights up and the camera
 * leans toward it.
 */
export function RouteScene({ state, rail }: { state: SceneState; rail: Rail | null }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const identityRef = useRef<HTMLSpanElement>(null);
  const live = useRef({ state, rail });

  useEffect(() => {
    live.current = { state, rail };
  }, [state, rail]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    import("three")
      .then((THREE) => {
        if (disposed) return;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        let renderer: InstanceType<typeof THREE.WebGLRenderer>;
        try {
          renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
        } catch {
          host.classList.add("no-webgl");
          return;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setClearColor(0x000000, 0);
        host.prepend(renderer.domElement);

        const scene = new THREE.Scene();
        scene.fog = new THREE.Fog(0x080808, 6, 14);
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
        const world = new THREE.Group();
        scene.add(world);

        // Soft glow sprite shared by every node.
        const glowCanvas = document.createElement("canvas");
        glowCanvas.width = glowCanvas.height = 128;
        const g = glowCanvas.getContext("2d")!;
        const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(0.25, "rgba(255,255,255,0.35)");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
        const glowTex = new THREE.CanvasTexture(glowCanvas);
        const makeGlow = (color: number, size: number, opacity: number) => {
          const sprite = new THREE.Sprite(
            new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }),
          );
          sprite.scale.setScalar(size);
          return sprite;
        };

        // Floor grid for depth.
        const grid = new THREE.GridHelper(16, 32, PAPER, PAPER);
        (grid.material as InstanceType<typeof THREE.Material>).transparent = true;
        (grid.material as InstanceType<typeof THREE.Material>).opacity = 0.06;
        grid.position.y = -2.4;
        world.add(grid);

        // Identity node: wire icosahedron around a bright core.
        const origin = new THREE.Vector3(-2.4, 0, 0);
        const identity = new THREE.Group();
        identity.position.copy(origin);
        const shell = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.62, 1),
          new THREE.MeshBasicMaterial({ color: PAPER, wireframe: true, transparent: true, opacity: 0.35 }),
        );
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        identity.add(shell, core, makeGlow(ORANGE, 2.4, 0.55));
        world.add(identity);

        // Rails: node, curve, line, packets.
        const rails = NODES.map((node) => {
          const end = new THREE.Vector3(...node.pos);
          const mid = origin.clone().lerp(end, 0.5).add(new THREE.Vector3(0, end.y * 0.25, 0.9));
          const curve = new THREE.CatmullRomCurve3([origin, mid, end]);
          const line = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(curve.getPoints(64)),
            new THREE.LineBasicMaterial({ color: PAPER, transparent: true, opacity: 0.2 }),
          );
          const mesh = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.17, 0),
            new THREE.MeshBasicMaterial({ color: PAPER, wireframe: !node.inProfile, transparent: true, opacity: node.inProfile ? 0.9 : 0.35 }),
          );
          mesh.position.copy(end);
          const glow = makeGlow(PAPER, 0.9, node.inProfile ? 0.25 : 0.08);
          glow.position.copy(end);
          world.add(line, mesh, glow);
          return { node, end, curve, line, mesh, glow, heat: 0 };
        });

        const packetGeo = new THREE.SphereGeometry(0.045, 10, 10);
        const packets = Array.from({ length: 26 }, (_, i) => {
          const mesh = new THREE.Mesh(packetGeo, new THREE.MeshBasicMaterial({ color: PAPER, transparent: true }));
          world.add(mesh);
          return { mesh, rail: i % 3, t: (i * 0.137) % 1, speed: 0.004 + (i % 5) * 0.0012 };
        });

        // Ambient dust for depth.
        const dustGeo = new THREE.BufferGeometry();
        const dust = new Float32Array(240 * 3);
        for (let i = 0; i < dust.length; i += 3) {
          dust[i] = (Math.sin(i * 12.9898) * 0.5) * 12;
          dust[i + 1] = (Math.sin(i * 78.233) * 0.5) * 6;
          dust[i + 2] = (Math.sin(i * 37.719) * 0.5) * 8 - 2;
        }
        dustGeo.setAttribute("position", new THREE.BufferAttribute(dust, 3));
        world.add(new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: PAPER, size: 0.02, transparent: true, opacity: 0.35 })));

        const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
        const onPointer = (event: PointerEvent) => {
          const rect = host.getBoundingClientRect();
          pointer.tx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
          pointer.ty = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
        };
        host.addEventListener("pointermove", onPointer);

        let width = 1;
        let height = 1;
        const resize = () => {
          width = host.clientWidth || 1;
          height = host.clientHeight || 1;
          renderer.setSize(width, height, false);
          camera.aspect = width / height;
          // Narrow stages pull the camera back so both ends stay in frame.
          camera.userData.dist = width < 520 ? 10.5 : 7.2;
          camera.updateProjectionMatrix();
        };
        const ro = new ResizeObserver(resize);
        ro.observe(host);
        resize();

        const start = performance.now();
        const tmp = new THREE.Vector3();
        const orangeColor = new THREE.Color(ORANGE);
        let raf = 0;
        let visible = true;
        let lean = 0;

        const frame = (now: number) => {
          const t = (now - start) / 1000;
          const { state: s, rail: chosen } = live.current;
          const chosenIndex = s === "resolved" ? rails.findIndex((r) => r.node.key === chosen) : -1;

          // 3D entrance: camera dollies in from far and swings into place (expo out).
          const intro = reduced ? 1 : 1 - Math.pow(2, -10 * Math.min(1, t / 1.8));
          const dist = camera.userData.dist as number;
          pointer.x += (pointer.tx - pointer.x) * 0.06;
          pointer.y += (pointer.ty - pointer.y) * 0.06;
          const targetLean = chosenIndex >= 0 ? rails[chosenIndex].end.y * 0.12 : 0;
          lean += (targetLean - lean) * 0.05;
          const yaw = (1 - intro) * -1.1 + (reduced ? 0 : Math.sin(t * 0.25) * 0.12) + pointer.x * 0.18;
          camera.position.set(Math.sin(yaw) * (dist + (1 - intro) * 6), 0.9 + lean * 4 - pointer.y * 0.5, Math.cos(yaw) * (dist + (1 - intro) * 6));
          camera.lookAt(0, lean, 0);

          shell.rotation.y = t * 0.35;
          shell.rotation.x = t * 0.18;
          core.scale.setScalar(1 + Math.sin(t * 3) * (s === "resolving" ? 0.18 : 0.05));

          rails.forEach((r, i) => {
            const target = i === chosenIndex ? 1 : 0;
            r.heat += (target - r.heat) * 0.08;
            const lineMat = r.line.material as InstanceType<typeof THREE.LineBasicMaterial>;
            const meshMat = r.mesh.material as InstanceType<typeof THREE.MeshBasicMaterial>;
            const dim = chosenIndex >= 0 && i !== chosenIndex ? 0.35 : 1;
            lineMat.color.setHex(PAPER).lerp(orangeColor, r.heat);
            lineMat.opacity = (r.node.inProfile ? 0.22 : 0.08) * dim + r.heat * 0.7;
            meshMat.color.setHex(PAPER).lerp(orangeColor, r.heat);
            r.mesh.rotation.y = t * (0.6 + i * 0.1);
            r.mesh.scale.setScalar(1 + r.heat * 0.9);
            (r.glow.material as InstanceType<typeof THREE.SpriteMaterial>).color.setHex(r.heat > 0.5 ? ORANGE : PAPER);
            r.glow.scale.setScalar(0.9 + r.heat * 1.6);
          });

          packets.forEach((p) => {
            const r = rails[p.rail];
            r.curve.getPointAt(Math.min(1, p.t), p.mesh.position);
            const mat = p.mesh.material as InstanceType<typeof THREE.MeshBasicMaterial>;
            const hot = p.rail === chosenIndex;
            mat.color.setHex(hot ? ORANGE : PAPER);
            mat.opacity = Math.sin(Math.min(1, p.t) * Math.PI) * (hot ? 1 : chosenIndex >= 0 ? 0.25 : 0.8);
            if (!reduced) p.t += p.speed * (s === "resolving" ? 2.6 : 1);
            if (p.t >= 1) {
              p.t = 0;
              p.rail = chosenIndex >= 0 && Math.random() < 0.8 ? chosenIndex : Math.floor(Math.random() * 3);
            }
          });

          renderer.render(scene, camera);

          // Pin HTML labels to the projected positions.
          if (identityRef.current) {
            tmp.copy(origin).project(camera);
            identityRef.current.style.transform = `translate(${((tmp.x * 0.5 + 0.5) * width).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * height).toFixed(1)}px)`;
            identityRef.current.style.opacity = String(intro);
          }
          rails.forEach((r, i) => {
            const el = labelRefs.current[i];
            if (!el) return;
            tmp.copy(r.end).project(camera);
            const x = (tmp.x * 0.5 + 0.5) * width;
            const y = (-tmp.y * 0.5 + 0.5) * height;
            el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
            el.dataset.hot = r.heat > 0.5 ? "1" : "0";
            el.style.opacity = String(intro * (chosenIndex >= 0 && i !== chosenIndex ? 0.4 : 1));
          });

          if (visible && !reduced) raf = requestAnimationFrame(frame);
        };

        const io = new IntersectionObserver(([entry]) => {
          const was = visible;
          visible = entry.isIntersecting;
          if (visible && !was && !reduced) raf = requestAnimationFrame(frame);
        });
        io.observe(host);
        raf = requestAnimationFrame(frame);

        // Reduced motion: redraw once whenever the decision changes.
        const redraw = reduced ? window.setInterval(() => requestAnimationFrame(frame), 400) : 0;

        host.classList.add("is-ready");
        cleanup = () => {
          cancelAnimationFrame(raf);
          window.clearInterval(redraw);
          io.disconnect();
          ro.disconnect();
          host.removeEventListener("pointermove", onPointer);
          scene.traverse((obj) => {
            const o = obj as { geometry?: { dispose(): void }; material?: { dispose(): void } };
            o.geometry?.dispose();
            o.material?.dispose();
          });
          glowTex.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };
      })
      .catch(() => host.classList.add("no-webgl"));

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div className="route-scene" ref={hostRef} aria-hidden="true">
      <span className="scene-label scene-identity" ref={identityRef}>Recipient identity</span>
      {NODES.map((node, i) => (
        <span
          key={node.key}
          ref={(el) => {
            labelRefs.current[i] = el;
          }}
          className={`scene-label${node.inProfile ? "" : " is-off"}`}
        >
          {node.label}
          {!node.inProfile && <small>not in profile</small>}
        </span>
      ))}
    </div>
  );
}
