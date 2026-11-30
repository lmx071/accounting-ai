js


/**
 * 海洋首屏背景（WebGL1，无依赖）。
 *
 * 风格化的「黄昏海面 → 沉入水下」：不是写实照片，而是用渐变 + 等深线
 * 画出海的层次，配合滚动驱动的 dive 参数完成「滚动入海」。
 *
 *   - dive = 0：黄昏天空 + 深蓝海面 + 太阳光路
 *   - dive = 1：整屏沉到水下，光柱从水面透下来
 *
 *   const ocean = createOcean(canvas, { dive: 0 });
 *   ocean.setDive(0.4);
 */

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG = `
precision highp float;

uniform vec2  uRes;
uniform float uTime;
uniform float uDive;      // 0 = 海面上, 1 = 水下
uniform vec2  uSun;       // 太阳位置（uv 空间，y 向下）
uniform float uWarm;      // 黄昏强度
uniform float uGrain;     // 颗粒感

varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float s = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    s += amp * noise(p);
    p *= 2.03;
    amp *= 0.5;
  }
  return s;
}

vec3 sky(vec2 uv) {
  float y = clamp(uv.y, 0.0, 1.0);
  vec3 top = vec3(0.30, 0.50, 0.72);
  vec3 mid = vec3(0.66, 0.79, 0.90);
  vec3 low = vec3(0.99, 0.83, 0.63);

  vec3 col = mix(top, mid, smoothstep(0.0, 0.50, y));
  col = mix(col, low, smoothstep(0.20, 0.64, y) * uWarm);

  // 云：分层噪声，越靠近地平线越亮
  float cloud = fbm(vec2(uv.x * 2.2 + uTime * 0.005, y * 3.2 - uTime * 0.003));
  cloud = smoothstep(0.50, 0.90, cloud) * smoothstep(0.96, 0.34, y);
  vec3 cloudCol = mix(vec3(0.99, 0.98, 0.96), vec3(1.0, 0.88, 0.74), smoothstep(0.12, 0.60, y));
  col = mix(col, cloudCol, cloud * 0.75);

  // 太阳与光晕
  vec2 d = (uv - uSun) * vec2(uRes.x / uRes.y, 1.0);
  float r = length(d);
  col += vec3(1.0, 0.80, 0.52) * exp(-r * 5.5) * 0.32 * uWarm;
  col += vec3(1.0, 0.86, 0.62) * exp(-r * 26.0) * 0.55 * uWarm;
  col += vec3(1.0, 0.97, 0.90) * smoothstep(0.016, 0.004, r) * 0.95;
  return col;
}

// 等深线：把 sines 叠成一个「水面高度场」，取出它的零等值线当线条
float waveField(vec2 p, float t) {
  float v = 0.0;
  v += sin(p.x * 1.35 + p.y * 0.55 + t * 0.55) * 0.55;
  v += sin(p.x * 2.30 - p.y * 1.10 + t * 0.42) * 0.28;
  v += sin(p.x * 4.10 + p.y * 1.90 - t * 0.72) * 0.13;
  v += (fbm(vec2(p.x * 0.7, p.y * 0.9 + t * 0.06)) - 0.5) * 0.9;
  return v;
}

vec3 surface(vec2 uv, float wl) {
  float d = max(uv.y - wl, 0.0001);
  float depth = clamp(d / max(1.0 - wl, 0.0001), 0.0, 1.0);
  float t = uTime;

  // 透视：靠近水平线（远景）横向被压缩，越靠近镜头（近景）越舒展
  float persp = 1.0 / (d + 0.11);
  float x = (uv.x - 0.5) * persp * 1.25;
  float z = persp * 0.42;

  // 底色：远处近乎天空的倒影，近处沉到墨蓝
  vec3 far = vec3(0.34, 0.51, 0.60);
  vec3 mid = vec3(0.085, 0.235, 0.325);
  vec3 near = vec3(0.020, 0.075, 0.130);
  vec3 col = mix(far, mid, smoothstep(0.0, 0.26, depth));
  col = mix(col, near, smoothstep(0.20, 0.95, depth));
  col = mix(col, sky(vec2(uv.x, wl * 0.9)) * 0.92, pow(1.0 - depth, 8.0) * 0.9);

  // 太阳在海面拉出的光路（越近越宽）
  float bandW = 0.05 + 0.42 * depth * depth;
  float band = exp(-pow((uv.x - uSun.x) / bandW, 2.0));

  // 等深线：只在中近景出现，越远越细越淡
  float f = waveField(vec2(x * 1.15, z * 1.25), t);
  float lineD = abs(fract(f * 3.2) - 0.5);
  float lineW = mix(0.010, 0.038, depth);
  float line = smoothstep(lineW, 0.0, lineD);
  line *= smoothstep(0.02, 0.30, depth) * (1.0 - smoothstep(0.86, 1.0, depth));

  vec3 lineCol = mix(vec3(0.55, 0.75, 0.88), vec3(1.0, 0.86, 0.62), band);
  col += lineCol * line * (0.035 + band * 0.10) * 0.9;

  // 光路上的柔光与碎光
  col += vec3(1.0, 0.84, 0.60) * band * pow(1.0 - depth, 2.0) * 0.26 * uWarm;

  vec2 sp = vec2(x * 10.0, z * 6.0 - t * 0.9);
  vec2 cell = floor(sp);
  float rnd = hash(cell);
  float dotMask = smoothstep(0.93, 1.0, rnd);
  vec2 off = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
  float dotDist = length(fract(sp) - 0.5 - off * 0.4);
  float sparkle = dotMask * smoothstep(0.30, 0.04, dotDist);
  sparkle *= 0.4 + 0.6 * sin(t * 2.6 + rnd * 28.0);
  col += vec3(1.0, 0.90, 0.72) * sparkle * band * (1.0 - depth * 0.5) * 0.75 * uWarm;
  return col;
}

vec3 underwater(vec2 uv, float wl) {
  // 水下时水面留在画面顶部一点，让「刚沉下去」这件事看得见
  float surfaceY = max(wl, -0.03);
  float depth = clamp((uv.y - surfaceY) / 1.25, 0.0, 1.0);

  vec3 top = vec3(0.20, 0.58, 0.66);
  vec3 mid = vec3(0.055, 0.26, 0.38);
  vec3 bottom = vec3(0.010, 0.055, 0.105);
  vec3 col = mix(top, mid, smoothstep(0.0, 0.50, depth));
  col = mix(col, bottom, smoothstep(0.42, 1.0, depth));

  // 头顶的水面：一块亮银色的光
  float nearSurf = exp(-max(uv.y - surfaceY, 0.0) * 7.0);
  col += vec3(0.75, 0.93, 1.0) * nearSurf * 0.30;

  // 光柱：从太阳那一侧斜着插下来
  float ang = atan(uv.x - uSun.x, max(uv.y - surfaceY, 0.05));
  float n1 = fbm(vec2(ang * 2.6 + uTime * 0.05, uv.y * 0.8 - uTime * 0.05));
  float n2 = fbm(vec2(ang * 5.5 - uTime * 0.04, uv.y * 1.4));
  float rays = smoothstep(0.42, 0.95, n1) * 0.85 + smoothstep(0.55, 0.98, n2) * 0.55;
  float band = exp(-pow((uv.x - uSun.x) / 0.66, 2.0));
  col += vec3(1.0, 0.90, 0.70) * rays * band * exp(-depth * 1.15) * 0.75 * uWarm;

  // 水面附近的波光：细亮线
  float f = waveField(vec2((uv.x - 0.5) * 3.0, (uv.y - surfaceY) * 4.4), uTime * 0.8);
  float caus = smoothstep(0.032, 0.0, abs(fract(f * 2.6) - 0.5));
  caus *= smoothstep(0.50, 0.0, depth);
  col += vec3(0.72, 0.94, 1.0) * caus * 0.14;

  return col;
}

void main() {
  // vUv 的 y 向上，这里翻成「y 向下、0 在顶部」的屏幕坐标
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  float t = uTime;
  float dive = clamp(uDive, 0.0, 1.0);

  // 水线：随着 dive 一路抬到画面外，并带一点点起伏
  float baseWl = mix(0.635, -0.42, pow(dive, 0.82));
  float wl = baseWl + sin(uv.x * 6.0 + t * 0.6) * 0.004 + sin(uv.x * 17.0 - t * 0.9) * 0.002;

  vec3 col;
  if (uv.y < wl) {
    col = sky(uv);
  } else {
    col = surface(uv, wl);
    // 水平线上的一条细亮边（只在水面附近，不做成硬白线）
    col += vec3(1.0, 0.93, 0.80) * exp(-abs(uv.y - wl) * 420.0) * 0.14 * uWarm;
  }

  // 沉入水下：整体换成水下画面
  float sub = smoothstep(0.14, 0.80, dive);
  if (sub > 0.0) {
    col = mix(col, underwater(uv, wl), sub);
  }

  // 暗角 + 一点点颗粒
  vec2 c = uv - 0.5;
  float vig = smoothstep(0.95, 0.30, length(c * vec2(1.02, 1.12)));
  col *= mix(0.82, 1.0, vig);
  float grain = hash(uv * uRes + t * 60.0) - 0.5;
  col += grain * uGrain;

  gl_FragColor = vec4(col, 1.0);
}
`;

const QUALITY = {
  low: { dpr: 1.0, grain: 0.010 },
  medium: { dpr: 1.35, grain: 0.010 },
  high: { dpr: 2.0, grain: 0.008 },
};

const DEFAULTS = {
  dive: 0,
  sun: [0.705, 0.515],
  warm: 1.0,
  quality: 'medium',
  speed: 1.0,
  paused: false,
};

function createOcean(canvas, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const gl = canvas.getContext('webgl', {
    antialias: false,
    alpha: false,
    premultipliedAlpha: false,
    powerPreference: 'high-performance',
  });
  if (!gl) {
    console.warn('[ocean] WebGL 不可用');
    return null;
  }

  function compile(type, src) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('[ocean] shader 编译失败：', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('[ocean] program 链接失败：', gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const uni = {
    res: gl.getUniformLocation(program, 'uRes'),
    time: gl.getUniformLocation(program, 'uTime'),
    dive: gl.getUniformLocation(program, 'uDive'),
    sun: gl.getUniformLocation(program, 'uSun'),
    warm: gl.getUniformLocation(program, 'uWarm'),
    grain: gl.getUniformLocation(program, 'uGrain'),
  };

  let width = 0;
  let height = 0;
  let raf = 0;
  const start = performance.now();
  let lastDraw = 0;

  function resize() {
    const q = QUALITY[opts.quality] || QUALITY.medium;
    const dpr = Math.min(window.devicePixelRatio || 1, q.dpr);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (w === width && h === height) return;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  }

  function draw(now) {
    resize();
    const q = QUALITY[opts.quality] || QUALITY.medium;
    const t = ((now - start) / 1000) * opts.speed;

    gl.uniform2f(uni.res, width, height);
    gl.uniform1f(uni.time, t);
    gl.uniform1f(uni.dive, opts.dive);
    gl.uniform2f(uni.sun, opts.sun[0], opts.sun[1]);
    gl.uniform1f(uni.warm, opts.warm);
    gl.uniform1f(uni.grain, q.grain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (opts.paused) return;
    if (now - lastDraw < 32) return;   // 30fps 就够，省电
    lastDraw = now;
    draw(now);
  }

  resize();
  draw(performance.now());
  raf = requestAnimationFrame(frame);

  return {
    setDive(v) {
      opts.dive = Math.min(1, Math.max(0, v));
    },
    setOptions(next = {}) {
      Object.assign(opts, next);
    },
    resize() {
      width = 0;
      resize();
      draw(performance.now());
    },
    pause() {
      opts.paused = true;
    },
    resume() {
      opts.paused = false;
    },
    destroy() {
      cancelAnimationFrame(raf);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}
