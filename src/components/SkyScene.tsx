import { useEffect, useRef } from 'react';

/** Warna langit: atas, tengah, cakrawala, awan terang, awan teduh. */
const PALETTES = {
  pagi:  ['#13589f', '#5aa3e4', '#ffe2c4', '#fffaf4', '#aac3e2'],
  siang: ['#07509f', '#3a92e3', '#cfe8fb', '#ffffff', '#a3c4e6'],
  sore:  ['#1c4b92', '#6f97d8', '#ffc794', '#fff1e0', '#ab9fc8'],
  malam: ['#040b1a', '#0c2142', '#26486f', '#56769f', '#132645'],
} as const;

const VERTEX = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

const FRAGMENT = `
precision highp float;
uniform vec2 uSize; uniform float uTime; uniform float uNight; uniform vec3 uColor[5];
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
float fbm(vec2 p){
  float v=0., a=.5;
  for(int i=0;i<6;i++){ v+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; }
  return v;
}
// Satu lapis awan: x = kerapatan, y = cahaya dari kanan atas.
vec2 cloud(vec2 p, float cover){
  vec2 q=p+.55*vec2(fbm(p*.7+uTime*.012),fbm(p*.7+7.3));
  float d=fbm(q), lit=d-fbm(q+vec2(.16,.2));
  return vec2(smoothstep(1.-cover,1.28-cover,d), clamp(.62+lit*2.6,0.,1.));
}
void main(){
  vec2 uv=gl_FragCoord.xy/uSize;
  float unit=min(uSize.x,uSize.y*1.5);
  vec2 p=gl_FragCoord.xy/unit;
  vec3 c=mix(uColor[2],uColor[1],smoothstep(.0,.5,uv.y));
  c=mix(c,uColor[0],smoothstep(.36,1.,uv.y));
  if(uNight>.5){
    vec2 g=floor(gl_FragCoord.xy/18.); float h=hash(g+.5);
    vec2 o=gl_FragCoord.xy-(g+.2+.6*vec2(hash(g+3.7),hash(g+8.1)))*18.;
    float tw=.65+.35*sin(uTime*(.5+h)+h*90.);
    float size=mix(.35,1.1,hash(g+5.3));
    c+=step(.72,h)*tw*exp(-dot(o,o)/size)*mix(.35,1.,size)*smoothstep(.3,.7,uv.y)*vec3(.8,.89,1.);
  }
  // Awan tipis jauh, lalu gumpalan tebal di bawah.
  vec2 far=cloud(p*vec2(2.2,4.6)+vec2(uTime*.010,3.),.50-.22*smoothstep(.45,1.,uv.y));
  c=mix(c,mix(uColor[4],uColor[3],far.y),far.x*.42);
  vec2 near=cloud(p*vec2(2.7,3.5)+vec2(uTime*.022,0.),mix(.92,.12,smoothstep(.0,.58,uv.y)));
  c=mix(c,mix(uColor[4],uColor[3],near.y),near.x*.96);
  c+=(hash(gl_FragCoord.xy+fract(uTime))-.5)/160.;
  gl_FragColor=vec4(c,1.);
}`;

const toRgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

function getPalette(isDark: boolean): keyof typeof PALETTES {
  if (isDark) return 'malam';
  const hour = (new Date().getUTCHours() + 7) % 24; // WIB
  if (hour >= 4 && hour < 10) return 'pagi';
  return hour >= 10 && hour < 15 ? 'siang' : 'sore';
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Langit bergerak di belakang layar login. Tanpa WebGL, gradien CSS di belakangnya yang terlihat. */
export default function SkyScene({ isDark }: { isDark: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDarkRef = useRef(isDark);
  const redrawRef = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
    const program = gl && createProgram(gl);
    if (!canvas || !gl || !program) return;

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const uniform = (name: string) => gl.getUniformLocation(program, name);
    const [uSize, uTime, uNight, uColor] = ['uSize', 'uTime', 'uNight', 'uColor'].map(uniform);

    const draw = (now: number) => {
      const palette = getPalette(isDarkRef.current);
      gl.uniform2f(uSize, canvas.width, canvas.height);
      gl.uniform1f(uTime, 40 + now / 1000);
      gl.uniform1f(uNight, palette === 'malam' ? 1 : 0);
      gl.uniform3fv(uColor, PALETTES[palette].flatMap(toRgb));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.dataset.ready = 'true';
    };

    const resize = () => {
      // Awan lembut, jadi resolusi rendah cukup dan hemat baterai.
      const scale = Math.min(0.6, 760 / Math.max(canvas.clientWidth, 1));
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw(performance.now());
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    redrawRef.current = () => draw(performance.now());

    // 30 fps cukup untuk awan; rAF berhenti sendiri saat tab tidak terlihat.
    let frame = 0;
    let last = 0;
    let slowFrames = 0;
    const tick = (now: number) => {
      const gap = now - last;
      if (gap >= 32) {
        // Perangkat yang tidak kuat: biarkan langit diam agar mengetik tetap lancar.
        if (last && gap > 90 && gap < 1000) slowFrames += 1;
        else slowFrames = Math.max(0, slowFrames - 0.25);
        if (slowFrames >= 6) return;
        last = now;
        draw(now);
      }
      frame = requestAnimationFrame(tick);
    };
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) frame = requestAnimationFrame(tick);

    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, []);

  useEffect(() => {
    isDarkRef.current = isDark;
    redrawRef.current();
  }, [isDark]);

  return <canvas ref={canvasRef} className="login-sky" aria-hidden="true" />;
}
