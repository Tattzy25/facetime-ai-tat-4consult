import React, { useEffect, useRef } from 'react';

export interface CustomOrbProps {
  audioLevel?: number;
  visualMode?: 'idle' | 'listening' | 'speaking';
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video';
  className?: string;
}

const INTRO_SECONDS = 1.1;
const FOCAL = 3.2;
const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogg|ogv)(\?.*)?$/i;

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform float uRotation;
uniform vec2 uReach;
uniform float uNear;
uniform float uAwake;
uniform vec3 uBackground;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uScale;
uniform float uWobble;
uniform float uGlow;
uniform float uBleed;
uniform float uHighlight;
uniform float uSwirl;
uniform float uOrbit;
uniform vec2 uEcho;
uniform float uReveal;
uniform float uOpacity;
uniform float uTrail;
uniform vec2 uTilt;

// Optional face / video texture inside the orb ring
uniform sampler2D uMediaTex;
uniform float uHasMedia;
uniform float uMediaAspect;
uniform float uFaceOpacity;
uniform float uFaceZoom;
uniform vec2 uFaceOffset;

out vec4 outColor;

vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.11369, 0.13787));
  p3 += dot(p3, p3.yxz + 19.19);
  return -1.0 + 2.0 * fract(vec3(p3.x + p3.y, p3.x + p3.z, p3.y + p3.z) * p3.zyx);
}

float snoise3(vec3 p) {
  const float K1 = 0.333333333;
  const float K2 = 0.166666667;
  vec3 i = floor(p + (p.x + p.y + p.z) * K1);
  vec3 d0 = p - (i - (i.x + i.y + i.z) * K2);
  vec3 e = step(vec3(0.0), d0 - d0.yzx);
  vec3 i1 = e * (1.0 - e.zxy);
  vec3 i2 = 1.0 - e.zxy * (1.0 - e);
  vec3 d1 = d0 - (i1 - K2);
  vec3 d2 = d0 - (i2 - K1);
  vec3 d3 = d0 - 0.5;
  vec4 h = max(0.6 - vec4(dot(d0, d0), dot(d1, d1), dot(d2, d2), dot(d3, d3)), 0.0);
  vec4 n = h * h * h * h * vec4(dot(d0, hash33(i)), dot(d1, hash33(i + i1)), dot(d2, hash33(i + i2)), dot(d3, hash33(i + 1.0)));
  return dot(vec4(31.316), n);
}

float light1(float intensity, float attenuation, float dist) {
  return intensity / (1.0 + dist * attenuation);
}

float light2(float intensity, float attenuation, float dist) {
  return intensity / (1.0 + dist * dist * attenuation);
}

vec4 draw(vec2 uv) {
  float rawLen = length(uv);
  vec2 dir = rawLen > 0.0001 ? uv / rawLen : vec2(1.0, 0.0);
  float reachAmount = length(uReach);
  vec2 reachDir = reachAmount > 0.00001 ? uReach / reachAmount : vec2(1.0, 0.0);
  float facing = exp((dot(dir, reachDir) - 1.0) * 3.2);
  float len = max(rawLen - reachAmount * facing * smoothstep(0.25, 0.65, rawLen), 0.0);
  uv = dir * len;
  float ang = atan(dir.y, dir.x);
  float invLen = len > 0.0 ? 1.0 / len : 0.0;
  float near = facing * uNear;
  float bgLuminance = dot(uBackground, vec3(0.299, 0.587, 0.114));

  float n0 = snoise3(vec3(uv * 0.65, uTime * 0.5)) * 0.5 + 0.5;
  float r0 = mix(0.8 - 0.04 * uWobble, 0.8 + 0.04 * uWobble, n0);
  float d0 = distance(uv, (r0 * invLen) * uv);
  float v0 = light1(1.0, 10.0 / uGlow, d0);
  v0 *= smoothstep(r0 * 1.05, r0, len);
  float reach = max(uBleed, 0.04);
  float innerFade = smoothstep(r0 * (1.0 - 0.2 * reach), r0 * (1.0 - 0.05 * reach), len);
  v0 *= mix(innerFade, 1.0, bgLuminance * 0.7 * min(uBleed, 1.0));
  float body = smoothstep(0.8 - 0.2 * reach, 0.8, len);
  float cl = cos(ang + uSwirl) * 0.5 + 0.5;

  vec2 pos = vec2(cos(uOrbit), sin(uOrbit)) * r0;
  float d = distance(uv, pos);
  vec2 head = vec2(cos(uOrbit), sin(uOrbit));
  float lag = atan(head.x * dir.y - head.y * dir.x, dot(dir, head));
  float trail = uTrail > 0.0 ? smoothstep(0.0, 0.35, lag) * exp(-max(lag, 0.0) * 2.6 / uTrail) : 0.0;
  float v1 = (light2(1.5, 5.0, d) + trail * 0.6) * uHighlight;
  v1 *= light1(1.0, 50.0, d0);
  float band = v0 * smoothstep(1.0, mix(0.6, 1.0, n0 * 0.5), len) * body;
  float heat = pow(clamp(band / 0.82, 0.0, 1.0), 3.0);
  float bloom = light2(1.0, 160.0 / uGlow, max(len - r0, 0.0)) * smoothstep(0.4, 0.0, len - r0) * step(r0, len);

  float v2 = smoothstep(1.0, mix(0.6, 1.0, n0 * 0.5), len);
  float v3 = body;

  vec3 colBase = mix(uColor1, uColor2, cl);
  float fadeAmount = mix(1.0, 0.1, bgLuminance);

  float echoD = abs(len - r0 - uEcho.x);
  float echo = light1(1.0, 60.0, echoD) * smoothstep(0.12, 0.0, echoD) * uEcho.y;

  vec3 darkCol = mix(uColor3, colBase, v0);
  darkCol = (darkCol + v1) * v2 * v3 * (1.0 + uAwake + near * 0.35) + mix(colBase, vec3(1.0), 0.25) * heat * (0.28 + near * 0.3);
  darkCol = clamp(darkCol + colBase * (bloom * 0.1 + echo), 0.0, 1.0);

  vec3 lightCol = (colBase + v1) * mix(1.0, v2 * v3, fadeAmount);
  lightCol = mix(uBackground, lightCol, clamp(v0 + echo, 0.0, 1.0));
  lightCol = mix(lightCol, colBase, clamp(v0, 0.0, 1.0) * clamp(near * 0.4 + uAwake, 0.0, 0.6));
  lightCol = clamp(mix(lightCol, vec3(1.0), clamp(v1 * 0.35, 0.0, 0.6)), 0.0, 1.0);

  vec3 finalCol = mix(darkCol, lightCol, bgLuminance);
  float alpha = max(max(finalCol.r, finalCol.g), finalCol.b);
  return vec4(finalCol / (alpha + 1e-5), alpha);
}

vec2 toPlane(vec2 p, out float hit) {
  float cx = cos(uTilt.x);
  float sx = sin(uTilt.x);
  float cy = cos(uTilt.y);
  float sy = sin(uTilt.y);
  vec3 ex = vec3(cy, 0.0, -sy);
  vec3 ey = vec3(sy * sx, cx, cy * sx);
  vec3 normal = vec3(sy * cx, -sx, cy * cx);
  vec3 origin = vec3(0.0, 0.0, 3.2);
  vec3 ray = vec3(p, -3.2);
  float denom = dot(normal, ray);
  float t = -dot(normal, origin) / (abs(denom) > 0.00001 ? denom : -0.00001);
  hit = t > 0.0 ? 1.0 : 0.0;
  vec3 q = origin + ray * t;
  return vec2(dot(q, ex), dot(q, ey));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uResolution * 0.5) / min(uResolution.x, uResolution.y) * 2.0;
  uv *= uScale;
  float hit = 1.0;
  if (abs(uTilt.x) + abs(uTilt.y) > 0.0001) uv = toPlane(uv, hit);

  vec2 unrotatedUv = uv;

  float s = sin(uRotation);
  float c = cos(uRotation);
  uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y);

  vec4 col = draw(uv);
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  float orbAlpha = clamp(col.a * hit * uReveal * uOpacity + dither, 0.0, 1.0);
  vec3 orbPremul = col.rgb * orbAlpha * orbAlpha;

  if (uHasMedia < 0.5) {
    outColor = vec4(orbPremul, orbAlpha);
    return;
  }

  // Upright image or looping video tucked cleanly inside the glowing orb ring
  vec2 p = unrotatedUv * (0.5 / max(uFaceZoom, 0.2));
  if (uMediaAspect > 1.0) p.x /= uMediaAspect;
  else p.y *= uMediaAspect;

  vec2 mediaUv = p + vec2(0.5 + uFaceOffset.x, 0.5 + uFaceOffset.y);
  float radial = 1.0 - smoothstep(0.56, 0.78, length(unrotatedUv));
  float bounds =
    smoothstep(0.0, 0.02, mediaUv.x) * (1.0 - smoothstep(0.98, 1.0, mediaUv.x)) *
    smoothstep(0.0, 0.02, mediaUv.y) * (1.0 - smoothstep(0.98, 1.0, mediaUv.y));

  vec4 media = texture(uMediaTex, clamp(mediaUv, 0.0, 1.0));
  float mediaAlpha = radial * bounds * media.a * uFaceOpacity * hit * uReveal * uOpacity;

  vec3 baseRgb = media.rgb * mediaAlpha;
  vec3 composed = clamp(baseRgb * (1.0 - orbAlpha * 0.42) + orbPremul, 0.0, 1.0);
  float finalAlpha = clamp(max(orbAlpha, mediaAlpha), 0.0, 1.0);
  outColor = vec4(composed, finalAlpha);
}`;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const CustomOrb: React.FC<CustomOrbProps> = ({
  audioLevel = 0,
  visualMode = 'idle',
  mediaUrl = null,
  mediaType,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef(audioLevel);
  const modeRef = useRef(visualMode);
  const mediaStateRef = useRef<{
    gl: WebGL2RenderingContext | null;
    tex: WebGLTexture | null;
    hasMedia: boolean;
    aspect: number;
    video: HTMLVideoElement | null;
  }>({ gl: null, tex: null, hasMedia: false, aspect: 1, video: null });

  useEffect(() => { audioRef.current = audioLevel; }, [audioLevel]);
  useEffect(() => { modeRef.current = visualMode; }, [visualMode]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (!gl) throw new Error('WebGL2 context unavailable');

    const compile = (type: number, source: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile failed');
      }
      return sh;
    };

    const program = gl.createProgram()!;
    const vs = compile(gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'aPosition');
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'Program link failed');
    }

    const u: Record<string, WebGLUniformLocation | null> = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      if (info) u[info.name] = gl.getUniformLocation(program, info.name);
    }

    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const mediaTex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mediaTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    mediaStateRef.current.gl = gl;
    mediaStateRef.current.tex = mediaTex;

    const hexToRgb = (hex: string): [number, number, number] => {
      const clean = hex.replace('#', '');
      return [
        parseInt(clean.slice(0, 2), 16) / 255,
        parseInt(clean.slice(2, 4), 16) / 255,
        parseInt(clean.slice(4, 6), 16) / 255,
      ];
    };

    const shiftHue = (rgb: [number, number, number], deg: number): [number, number, number] => {
      if (!deg) return rgb;
      const a = (deg * Math.PI) / 180;
      const c = Math.cos(a), sn = Math.sin(a);
      const [r, g, b] = rgb;
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      const i = 0.596 * r - 0.274 * g - 0.322 * b;
      const q = 0.211 * r - 0.523 * g + 0.312 * b;
      const ni = i * c - q * sn;
      const nq = i * sn + q * c;
      return [y + 0.956 * ni + 0.621 * nq, y - 0.272 * ni - 0.647 * nq, y - 1.106 * ni + 1.703 * nq];
    };

    const c1 = shiftHue(hexToRgb('#009dff'), 0);
    const c2 = shiftHue(hexToRgb('#000000'), 0);
    const c3 = shiftHue(hexToRgb('#000000'), 0);
    const bg = hexToRgb('#000000');

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const view = { width: 1, height: 1 };
    const pointer = { x: 0, y: 0, inside: false };
    const sim = {
      time: 0, swirl: 0, orbit: 0, echo: 1, rotation: 0, hover: 0, near: 0,
      reachX: 0, reachY: 0, reachSpeedX: 0, reachSpeedY: 0, pulse: 0, pulseSpeed: 0,
      kick: true && !reduce ? 2.5 : 0,
      reveal: true && !reduce ? 0 : 1,
      audio: 0,
    };

    const toOrb = (x: number, y: number): [number, number] => {
      const side = Math.min(view.width, view.height);
      const scale = 1 / (0.9 * (1 + sim.pulse));
      let ux = ((x - view.width / 2) / side) * 2 * scale;
      let uy = ((view.height / 2 - y) / side) * 2 * scale;
      const sin = Math.sin(sim.rotation);
      const cos = Math.cos(sim.rotation);
      return [cos * ux - sin * uy, sin * ux + cos * uy];
    };

    let raf = 0;
    let last = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
      last = now;
      const motion = reduce ? 0 : 1;
      sim.audio += (audioRef.current - sim.audio) * 0.18;

      const [px, py] = toOrb(pointer.x, pointer.y);
      const distance = Math.hypot(px, py);
      const region = pointer.inside && motion ? clamp((1.45 - distance) / 0.4, 0, 1) : 0;
      const zone = region * region * (3 - 2 * region);
      const aimed = zone * clamp((distance - 0.15) / 0.45, 0, 1);
      const target = true ? 1 : Math.max(zone, modeRef.current === 'speaking' ? 0.85 : modeRef.current === 'listening' ? 0.45 : 0);
      sim.hover += (target - sim.hover) * (1 - Math.exp(-dt / 0.16));

      const reach = 0.075 * 1 * aimed;
      const goalX = distance > 0.0001 ? (px / distance) * reach : 0;
      const goalY = distance > 0.0001 ? (py / distance) * reach : 0;
      sim.reachSpeedX += (70 * (goalX - sim.reachX) - 7 * sim.reachSpeedX) * dt;
      sim.reachSpeedY += (70 * (goalY - sim.reachY) - 7 * sim.reachSpeedY) * dt;
      sim.reachX += sim.reachSpeedX * dt;
      sim.reachY += sim.reachSpeedY * dt;
      sim.near += (aimed * 1 - sim.near) * (1 - Math.exp(-dt / 0.12));

      const step = dt * (0.95 + sim.audio * 0.9) * motion;
      sim.time += step;
      sim.swirl += step * 2 * (1 + sim.kick);
      sim.echo = Math.min(1, sim.echo + dt / 1.2);
      if (true) sim.rotation += dt * 0.3 * sim.hover * motion;

      const aim = Math.atan2(py, px);
      if (true && zone > 0.5 && motion) {
        const delta = Math.atan2(Math.sin(aim - sim.orbit), Math.cos(aim - sim.orbit));
        sim.orbit += delta * (1 - Math.exp(-dt * 6));
      } else {
        sim.orbit -= step;
      }
      sim.orbit = Math.atan2(Math.sin(sim.orbit), Math.cos(sim.orbit));

      sim.pulseSpeed += (-170 * sim.pulse - 11 * sim.pulseSpeed) * dt;
      sim.pulse += sim.pulseSpeed * dt;
      sim.kick *= Math.exp(-dt * 2.5);
      if (!true || reduce) sim.reveal = 1;
      else if (sim.reveal < 1) sim.reveal = Math.min(1, sim.reveal + dt / INTRO_SECONDS);

      const ms = mediaStateRef.current;
      if (ms.video && ms.video.readyState >= 2) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, mediaTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ms.video);
      }

      const reveal = sim.reveal;
      const back = reveal - 1;
      const grow = 1 + 2.2 * back * back * back + 1.2 * back * back;
      const revSmooth = Math.min(1, reveal / 0.55);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, mediaTex);
      gl.uniform1i(u.uMediaTex, 0);

      gl.uniform2f(u.uResolution, canvas.width, canvas.height);
      gl.uniform1f(u.uTime, sim.time);
      gl.uniform2f(u.uReach, sim.reachX, sim.reachY);
      gl.uniform1f(u.uNear, sim.near);
      gl.uniform1f(u.uAwake, sim.hover * 1 * 0.18 + sim.audio * 0.35);
      gl.uniform1f(u.uRotation, sim.rotation);
      gl.uniform3fv(u.uBackground, bg);
      gl.uniform3fv(u.uColor1, c1);
      gl.uniform3fv(u.uColor2, c2);
      gl.uniform3fv(u.uColor3, c3);
      gl.uniform1f(u.uScale, 1 / ((0.9 + sim.audio * 0.12) * (1 + sim.pulse) * (0.62 + 0.38 * grow)));
      gl.uniform1f(u.uWobble, 1 + sim.audio * 1.4);
      gl.uniform1f(u.uGlow, 0.8 + sim.audio * 0.5);
      gl.uniform1f(u.uBleed, 3);
      gl.uniform1f(u.uHighlight, 0.3);
      gl.uniform2f(u.uEcho, sim.echo * 0.55, sim.echo < 1 ? (1 - sim.echo) * (1 - sim.echo) : 0);
      gl.uniform1f(u.uSwirl, sim.swirl);
      gl.uniform1f(u.uOrbit, sim.orbit);
      gl.uniform1f(u.uReveal, revSmooth * revSmooth * (3 - 2 * revSmooth));
      gl.uniform1f(u.uOpacity, 1);
      gl.uniform1f(u.uTrail, 0.35);
      gl.uniform2f(u.uTilt, (-12 * Math.PI) / 180, (-15 * Math.PI) / 180);

      gl.uniform1f(u.uHasMedia, ms.hasMedia ? 1 : 0);
      gl.uniform1f(u.uMediaAspect, ms.aspect);
      gl.uniform1f(u.uFaceOpacity, 0.92);
      gl.uniform1f(u.uFaceZoom, 0.5);
      gl.uniform2f(u.uFaceOffset, 0, 0.04);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      view.width = w;
      view.height = h;
      canvas.width = Math.max(1, Math.round(w * ratio));
      canvas.height = Math.max(1, Math.round(h * ratio));
    };

    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.inside = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= rect.width && pointer.y <= rect.height;
    };

    const onDown = (e: PointerEvent) => {
      if (!true || reduce) return;
      onMove(e);
      if (!pointer.inside) return;
      const [px, py] = toOrb(pointer.x, pointer.y);
      if (Math.hypot(px, py) > 1) return;
      sim.pulseSpeed += 0.9;
      sim.kick = 2.2;
      sim.echo = 0;
    };

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    resize();
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      if (mediaStateRef.current.video) {
        mediaStateRef.current.video.pause();
        mediaStateRef.current.video.removeAttribute('src');
        mediaStateRef.current.video.load();
      }
      gl.deleteTexture(mediaTex);
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      mediaStateRef.current = { gl: null, tex: null, hasMedia: false, aspect: 1, video: null };
    };
  }, []);

  useEffect(() => {
    const ms = mediaStateRef.current;
    if (!ms.gl || !ms.tex) return;

    if (ms.video) {
      ms.video.pause();
      ms.video.removeAttribute('src');
      ms.video.load();
      ms.video = null;
    }

    if (!mediaUrl) {
      ms.hasMedia = false;
      ms.aspect = 1;
      return;
    }

    let cancelled = false;
    const resolvedType = mediaType ?? (VIDEO_EXT_RE.test(mediaUrl) ? 'video' : 'image');

    if (resolvedType === 'video') {
      const video = document.createElement('video');
      video.crossOrigin = 'anonymous';
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.autoplay = true;
      video.src = mediaUrl;
      video.addEventListener('loadeddata', async () => {
        if (cancelled) return;
        await video.play();
        ms.video = video;
        ms.hasMedia = true;
        ms.aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 1;
      }, { once: true });
      video.load();
    } else {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled || !ms.gl || !ms.tex) return;
        ms.hasMedia = true;
        ms.aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
        ms.gl.activeTexture(ms.gl.TEXTURE0);
        ms.gl.bindTexture(ms.gl.TEXTURE_2D, ms.tex);
        ms.gl.texImage2D(ms.gl.TEXTURE_2D, 0, ms.gl.RGBA, ms.gl.RGBA, ms.gl.UNSIGNED_BYTE, img);
      };
      img.src = mediaUrl;
    }

    return () => { cancelled = true; };
  }, [mediaUrl, mediaType]);

  return (
    <div ref={containerRef} className={`relative w-full h-full overflow-hidden ${className}`}>
      <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full" aria-hidden="true" />
    </div>
  );
};
