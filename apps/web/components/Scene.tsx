"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

// Scattered grey points lock into an ordered yellow lattice as the page scrolls:
// exposure becoming structure. Purely decorative; the page works without it.

const VERT = /* glsl */ `
  uniform float uP; uniform float uTime; uniform float uSize;
  attribute vec3 aB; attribute float aD;
  varying float vP;
  void main() {
    float p = clamp((uP - aD * 0.35) / 0.65, 0.0, 1.0);
    p = p * p * (3.0 - 2.0 * p);
    vec3 pos = mix(position, aB, p);
    pos += (1.0 - p) * 0.14 * vec3(sin(uTime * 0.8 + position.x * 3.0), cos(uTime * 0.7 + position.y * 3.0), sin(uTime * 0.6 + position.z * 3.0));
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = uSize * (1.0 + (1.0 - p) * 0.25) / -mv.z;
    gl_Position = projectionMatrix * mv;
    vP = p;
  }
`;
const FRAG = /* glsl */ `
  varying float vP;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.15, d);
    vec3 col = mix(vec3(0.55, 0.54, 0.5), vec3(1.0, 0.84, 0.04), vP);
    gl_FragColor = vec4(col, a * (0.3 + 0.7 * vP));
  }
`;

export default function Scene() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
    } catch {
      return; // no WebGL: the page is complete without the scene
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = window.innerWidth < 720;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
    camera.position.z = 8;

    const count = small ? 700 : 1800;
    const scatter = new Float32Array(count * 3);
    const lattice = new Float32Array(count * 3);
    const delay = new Float32Array(count);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      // ordered target: two nested Fibonacci spheres
      const shell = i % 3 === 0 ? 1.4 : 2.3;
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const t = i * golden;
      lattice.set([Math.cos(t) * r * shell, y * shell, Math.sin(t) * r * shell], i * 3);
      // disorder: a wide random cloud
      scatter.set([(Math.random() - 0.5) * 12, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8], i * 3);
      delay[i] = Math.random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(scatter, 3));
    geometry.setAttribute("aB", new THREE.BufferAttribute(lattice, 3));
    geometry.setAttribute("aD", new THREE.BufferAttribute(delay, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: { uP: { value: 0 }, uTime: { value: 0 }, uSize: { value: small ? 48 : 58 } },
    });
    const points = new THREE.Points(geometry, material);
    const group = new THREE.Group();
    group.add(points);
    scene.add(group);

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      // desktop: the lattice sits right of the text; phone: behind it
      group.position.x = w > 900 ? 2.4 : 0;
      group.scale.setScalar(w > 900 ? 1 : 0.85);
    };
    resize();
    window.addEventListener("resize", resize);

    let target = 0;
    let shown = 0;
    const onScroll = () => {
      target = Math.min(1, window.scrollY / (window.innerHeight * 1.1));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      shown = reduced ? target : shown + (target - shown) * Math.min(1, dt * 4);
      material.uniforms.uP!.value = shown;
      if (!reduced) {
        material.uniforms.uTime!.value = now / 1000;
        group.rotation.y += dt * (0.12 + shown * 0.2);
        group.rotation.x = Math.sin(now / 4000) * 0.12;
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className="scene" aria-hidden="true" />;
}
