import React, { useEffect, useRef, useState } from 'react';

const VERTEX_SHADER_SOURCE = `
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

/**
 * Prism Orbit Rings — Silk-style WebGL orbital dispersion shader.
 * Palette: #60A5FA (blue), #A78BFA (violet), #F0ABFC (orchid), #FDE68A (gold)
 * layered over a deep Orbyte royal-violet base so foreground typography stays legible.
 */
const FRAGMENT_SHADER_SOURCE = `
  precision highp float;

  uniform vec2 u_resolution;
  uniform float u_time;
  uniform vec2 u_mouse;

  vec2 rot(vec2 p, float a) {
    float c = cos(a);
    float s = sin(a);
    return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  }

  float ringBand(vec2 p, float rx, float ry, float width, float phase) {
    vec2 q = vec2(p.x / rx, p.y / ry);
    float d = length(q) - 1.0;
    float ang = atan(q.y, q.x);
    float silk = 0.78 + 0.22 * sin(ang * 3.0 + phase) * cos(ang * 2.0 - phase * 0.65);
    float dist = abs(d) / max(width, 0.001);
    float core = exp(-dist * dist * 1.45);
    float halo = exp(-dist * 0.55) * 0.42;
    return (core + halo) * silk;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);

    // Shift focal center slightly right so dashboard hero headline has clean contrast
    vec2 center = vec2(0.18 * clamp(aspect, 0.6, 2.6), -0.02);
    vec2 mouseOffset = (u_mouse - 0.5) * vec2(0.18, 0.12);
    vec2 p = uv - center - mouseOffset;

    float t = u_time * 0.42;

    // Deep Orbyte royal-violet silk canvas
    vec3 baseDeep = vec3(0.086, 0.055, 0.188);
    vec3 baseMid  = vec3(0.188, 0.118, 0.365);
    float bgGrad = smoothstep(1.9, 0.0, length(p * vec2(0.55, 0.95)));
    vec3 col = mix(baseDeep, baseMid, bgGrad);

    // Prism palette (#60A5FA, #A78BFA, #F0ABFC, #FDE68A)
    vec3 cBlue   = vec3(0.376, 0.647, 0.980);
    vec3 cViolet = vec3(0.655, 0.545, 0.980);
    vec3 cPink   = vec3(0.941, 0.671, 0.988);
    vec3 cGold   = vec3(0.992, 0.902, 0.541);

    // 4 tilted, slowly precessing silk orbital rings with chromatic dispersion
    vec2 p1 = rot(p, 0.38 + sin(t * 0.55) * 0.14);
    float r1a = ringBand(p1, 1.48, 0.56, 0.095, t * 1.1);
    float r1b = ringBand(rot(p1, 0.045), 1.52, 0.59, 0.12, t * 1.1 + 1.2);
    col += cBlue * r1a * 0.58 + cViolet * r1b * 0.34;

    vec2 p2 = rot(p, -0.44 + cos(t * 0.42) * 0.16);
    float r2a = ringBand(p2, 1.16, 0.44, 0.085, -t * 1.3 + 0.8);
    float r2b = ringBand(rot(p2, -0.05), 1.20, 0.47, 0.11, -t * 1.3 + 2.1);
    col += cPink * r2a * 0.52 + cBlue * r2b * 0.28;

    vec2 p3 = rot(p, 0.86 + sin(t * 0.36 + 1.4) * 0.18);
    float r3a = ringBand(p3, 0.88, 0.38, 0.085, t * 1.55 + 2.3);
    float r3b = ringBand(p3 + vec2(0.025, -0.015), 0.91, 0.40, 0.12, t * 1.55 + 3.1);
    col += cGold * r3a * 0.48 + cPink * r3b * 0.30;

    vec2 p4 = rot(p, -0.10 + sin(t * 0.48 + 2.5) * 0.10);
    float r4 = ringBand(p4, 1.88, 0.72, 0.11, -t * 0.85 + 1.9);
    col += mix(cViolet, cBlue, 0.5 + 0.5 * sin(t + p4.x * 1.6)) * r4 * 0.38;

    // Soft traveling prismatic glow nodes orbiting the rings
    vec2 node1 = rot(vec2(cos(t * 1.15) * 1.48, sin(t * 1.15) * 0.56), -(0.38 + sin(t * 0.55) * 0.14));
    vec2 node2 = rot(vec2(cos(-t * 1.35 + 1.7) * 1.16, sin(-t * 1.35 + 1.7) * 0.44), -(-0.44 + cos(t * 0.42) * 0.16));
    vec2 node3 = rot(vec2(cos(t * 1.6 + 3.4) * 0.88, sin(t * 1.6 + 3.4) * 0.38), -(0.86 + sin(t * 0.36 + 1.4) * 0.18));

    col += cGold * exp(-dot(p - node1, p - node1) * 9.0) * 0.72;
    col += cPink * exp(-dot(p - node2, p - node2) * 10.5) * 0.65;
    col += cBlue * exp(-dot(p - node3, p - node3) * 11.0) * 0.68;

    // Subtle central core glow
    float coreGlow = exp(-dot(p, p) * 2.1);
    col += mix(cViolet, cGold, 0.35 + 0.25 * sin(t * 0.8)) * coreGlow * 0.30;

    // Gentle filmic tone curve to preserve silk richness without clipping text contrast
    col = col / (1.0 + col * 0.28);
    col = pow(max(col, vec3(0.0)), vec3(0.96));

    // Delicate vignette for edge depth
    vec2 q = gl_FragCoord.xy / u_resolution.xy - 0.5;
    float vig = 1.0 - dot(q, q) * 0.52;
    col *= clamp(vig, 0.68, 1.0);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export interface PrismOrbitRingsProps {
  className?: string;
}

export function PrismOrbitRings({ className = '' }: PrismOrbitRingsProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5 });
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    });

    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const vertShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
    const fragShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
    if (!vertShader || !fragShader) {
      if (vertShader) gl.deleteShader(vertShader);
      if (fragShader) gl.deleteShader(fragShader);
      setWebglFailed(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vertShader);
      gl.deleteShader(fragShader);
      setWebglFailed(true);
      return;
    }

    gl.attachShader(program, vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vertShader);
      gl.deleteShader(fragShader);
      setWebglFailed(true);
      return;
    }

    gl.useProgram(program);

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const positionLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 0, 0);

    const resLoc = gl.getUniformLocation(program, 'u_resolution');
    const timeLoc = gl.getUniformLocation(program, 'u_time');
    const mouseLoc = gl.getUniformLocation(program, 'u_mouse');

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      const parent = canvas.parentElement;
      const width = parent ? parent.clientWidth : canvas.clientWidth;
      const height = parent ? parent.clientHeight : canvas.clientHeight;
      if (width <= 0 || height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
      const nextW = Math.floor(width * dpr);
      const nextH = Math.floor(height * dpr);
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const drawFrame = (seconds: number) => {
      if (canvas.width === 0 || canvas.height === 0) return;
      mouseRef.current.x += (mouseRef.current.targetX - mouseRef.current.x) * 0.06;
      mouseRef.current.y += (mouseRef.current.targetY - mouseRef.current.y) * 0.06;
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.uniform1f(timeLoc, seconds);
      gl.uniform2f(mouseLoc, mouseRef.current.x, 1.0 - mouseRef.current.y);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (prefersReducedMotion) drawFrame(2.4);
    });
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      mouseRef.current.targetX = (e.clientX - rect.left) / rect.width;
      mouseRef.current.targetY = (e.clientY - rect.top) / rect.height;
    };

    const handlePointerLeave = () => {
      mouseRef.current.targetX = 0.5;
      mouseRef.current.targetY = 0.5;
    };

    const host = canvas.parentElement;
    host?.addEventListener('pointermove', handlePointerMove, { passive: true });
    host?.addEventListener('pointerleave', handlePointerLeave, { passive: true });

    let rafId = 0;
    let isVisible = true;
    let isDocVisible = !document.hidden;
    const start = performance.now();

    const startLoop = () => {
      if (prefersReducedMotion || rafId || !isVisible || !isDocVisible) return;
      const loop = (now: number) => {
        if (!isVisible || !isDocVisible) {
          rafId = 0;
          return;
        }
        drawFrame((now - start) / 1000);
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = Boolean(entries[0]?.isIntersecting);
              if (isVisible) startLoop();
              else stopLoop();
            },
            { threshold: 0.02 },
          )
        : null;
    if (io && host) io.observe(host);

    const handleVisibility = () => {
      isDocVisible = !document.hidden;
      if (isDocVisible) startLoop();
      else stopLoop();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (prefersReducedMotion) {
      drawFrame(2.4);
    } else {
      startLoop();
    }

    return () => {
      stopLoop();
      io?.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
      ro.disconnect();
      host?.removeEventListener('pointermove', handlePointerMove);
      host?.removeEventListener('pointerleave', handlePointerLeave);
      gl.deleteBuffer(positionBuffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertShader);
      gl.deleteShader(fragShader);
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden bg-[#1e1240] ${className}`}
      >
        <div
          className="orbyte-aura-glow absolute left-[64%] top-1/2 h-[180%] w-[90%] rounded-full blur-[60px]"
          style={{
            background:
              'conic-gradient(from 90deg, rgba(96,165,250,0.42), rgba(167,139,250,0.48), rgba(240,171,252,0.45), rgba(253,230,138,0.38), rgba(96,165,250,0.42))',
          }}
        />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 block h-full w-full ${className}`}
    />
  );
}
