const canvas = document.getElementById("glcanvas");
const gl = canvas.getContext("webgl");
if (!gl) alert("WebGL غير مدعوم في هذا المتصفح");

// ---------- Shaders ----------
const vsSrc = `
attribute vec3 aPos;
attribute vec3 aNormal;
uniform mat4 uMVP;
uniform mat4 uModel;
varying float vLight;
void main() {
  vec3 n = normalize((uModel * vec4(aNormal, 0.0)).xyz);
  vLight = 0.35 + 0.65 * max(dot(n, normalize(vec3(0.5, 0.8, 1.0))), 0.0);
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;
const fsSrc = `
precision mediump float;
uniform vec3 uColor;
varying float vLight;
void main() { gl_FragColor = vec4(uColor * vLight, 1.0); }`;

function makeShader(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
  return s;
}
const prog = gl.createProgram();
gl.attachShader(prog, makeShader(gl.VERTEX_SHADER, vsSrc));
gl.attachShader(prog, makeShader(gl.FRAGMENT_SHADER, fsSrc));
gl.linkProgram(prog);
gl.useProgram(prog);

// ---------- Cube (unit cube) ----------
const faces = [
  [[0,0,1],[1,0,0],[0,1,0]], [[0,0,-1],[-1,0,0],[0,1,0]],
  [[1,0,0],[0,0,-1],[0,1,0]], [[-1,0,0],[0,0,1],[0,1,0]],
  [[0,1,0],[1,0,0],[0,0,-1]], [[0,-1,0],[1,0,0],[0,0,1]]
];
const pos = [], nor = [], idx = [];
faces.forEach(([n, u, v], f) => {
  [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([a, b]) => {
    for (let i = 0; i < 3; i++) pos.push((n[i] + a * u[i] + b * v[i]) * 0.5);
    nor.push(...n);
  });
  const o = f * 4;
  idx.push(o, o+1, o+2, o, o+2, o+3);
});

function bindBuffer(data, name, size) {
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, name);
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
}
bindBuffer(pos, "aPos", 3);
bindBuffer(nor, "aNormal", 3);
const ib = gl.createBuffer();
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

// ---------- Matrix helpers (column-major) ----------
const ident = () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k*4+r] * b[c*4+k];
      o[c*4+r] = s;
    }
  return o;
}
function translate(x, y, z) { const m = ident(); m[12]=x; m[13]=y; m[14]=z; return m; }
function scale(x, y, z) { const m = ident(); m[0]=x; m[5]=y; m[10]=z; return m; }
function rotX(a) { const m = ident(), c=Math.cos(a), s=Math.sin(a); m[5]=c; m[6]=s; m[9]=-s; m[10]=c; return m; }
function rotY(a) { const m = ident(), c=Math.cos(a), s=Math.sin(a); m[0]=c; m[2]=-s; m[8]=s; m[10]=c; return m; }
function perspective(fov, asp, n, f) {
  const t = 1 / Math.tan(fov / 2), m = new Float32Array(16);
  m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f);
  return m;
}

// ---------- Uniforms ----------
const uMVP = gl.getUniformLocation(prog, "uMVP");
const uModel = gl.getUniformLocation(prog, "uModel");
const uColor = gl.getUniformLocation(prog, "uColor");
const proj = perspective(Math.PI / 4, canvas.width / canvas.height, 0.1, 50);
const view = translate(0, 0, -7);

function drawCube(model, sx, sy, sz, color) {
  const mvp = mul(proj, mul(view, mul(model, scale(sx, sy, sz))));
  gl.uniformMatrix4fv(uMVP, false, mvp);
  gl.uniformMatrix4fv(uModel, false, model);
  gl.uniform3fv(uColor, color);
  gl.drawElements(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0);
}

// ---------- State & controls ----------
let rx = 0.2, ry = 0.5, zoom = 1, t = 0, playing = true;
document.addEventListener("keydown", e => {
  if (e.key === "ArrowLeft") ry -= 0.1;
  if (e.key === "ArrowRight") ry += 0.1;
  if (e.key === "ArrowUp") rx -= 0.1;
  if (e.key === "ArrowDown") rx += 0.1;
  if (e.key === "+" || e.key === "=") zoom *= 1.1;
  if (e.key === "-") zoom /= 1.1;
  if (e.key === " ") { playing = !playing; e.preventDefault(); }
});

// ---------- Robot ----------
const BLUE = [0.2, 0.5, 0.9], GRAY = [0.6, 0.65, 0.72], DARK = [0.25, 0.3, 0.4], EYE = [0.2, 1, 0.9];

function drawRobot(root) {
  const swing = Math.sin(t) * 0.6;

  drawCube(root, 1.2, 1.6, 0.7, BLUE);                                  // Body
  drawCube(mul(root, translate(0, 1.25, 0)), 0.8, 0.8, 0.8, GRAY);      // Head
  drawCube(mul(root, translate(-0.2, 1.3, 0.41)), 0.15, 0.15, 0.05, EYE); // Left eye
  drawCube(mul(root, translate(0.2, 1.3, 0.41)), 0.15, 0.15, 0.05, EYE);  // Right eye

  // Arms (rotate around shoulder)
  [[-0.9, swing], [0.9, -swing]].forEach(([x, a]) => {
    const m = mul(root, mul(translate(x, 0.7, 0), mul(rotX(a), translate(0, -0.55, 0))));
    drawCube(m, 0.3, 1.1, 0.3, GRAY);
  });

  // Legs (rotate around hip)
  [[-0.3, -swing], [0.3, swing]].forEach(([x, a]) => {
    const m = mul(root, mul(translate(x, -0.8, 0), mul(rotX(a), translate(0, -0.6, 0))));
    drawCube(m, 0.45, 1.2, 0.45, DARK);
  });
}

function render() {
  if (playing) t += 0.04;
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.DEPTH_TEST);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const root = mul(rotX(rx), mul(rotY(ry), scale(zoom, zoom, zoom)));
  drawRobot(root);
  requestAnimationFrame(render);
}
render();

// ---------- Touch / on-screen controls ----------
const actions = {
  left:    () => ry -= 0.06,
  right:   () => ry += 0.06,
  up:      () => rx -= 0.06,
  down:    () => rx += 0.06,
  zoomIn:  () => zoom = Math.min(zoom * 1.03, 3),
  zoomOut: () => zoom = Math.max(zoom / 1.03, 0.4),
};
const toggleBtn = document.getElementById("toggleBtn");

document.querySelectorAll(".controls button").forEach(btn => {
  const name = btn.dataset.action;
  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; };

  btn.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (name === "toggle") {
      playing = !playing;
      toggleBtn.textContent = playing ? "⏸" : "▶";
      return;
    }
    actions[name]();
    timer = setInterval(actions[name], 30); // الضغط المستمر
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach(ev => btn.addEventListener(ev, stop));
});

// السحب بالإصبع على الـ Canvas للتدوير
let dragging = false, lastX = 0, lastY = 0;
canvas.addEventListener("pointerdown", e => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
canvas.addEventListener("pointermove", e => {
  if (!dragging) return;
  ry += (e.clientX - lastX) * 0.01;
  rx += (e.clientY - lastY) * 0.01;
  lastX = e.clientX; lastY = e.clientY;
});
["pointerup", "pointerleave", "pointercancel"].forEach(ev =>
  canvas.addEventListener(ev, () => dragging = false));
