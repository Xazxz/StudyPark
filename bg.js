/* =====================================================
   StudyPark — bg.js
   Three.js WebGL Fluid Background
   ===================================================== */

(function () {
  const canvas = document.getElementById('bg-canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Vertex shader — simple fullscreen quad
  const vertShader = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position, 1.0);
    }
  `;

  // Fragment shader — fluid plasma / lava lamp
  const fragShader = `
    uniform float uTime;
    uniform vec2 uMouse;
    uniform vec2 uRes;
    varying vec2 vUv;

    #define PI 3.14159265358979

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1,0));
      float c = hash(i + vec2(0,1));
      float d = hash(i + vec2(1,1));
      return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
    }

    float fbm(vec2 p) {
      float v = 0.0; float a = 0.5;
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p = p * 2.1 + vec2(1.7, 9.2);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = vUv;
      vec2 mouse = uMouse;

      float t = uTime * 0.18;

      // Distorted coordinates
      vec2 q = vec2(fbm(uv + vec2(0.0, t)), fbm(uv + vec2(5.2, 1.3 + t)));
      vec2 r = vec2(fbm(uv + 4.0 * q + vec2(1.7, 9.2) + t * 0.4),
                    fbm(uv + 4.0 * q + vec2(8.3, 2.8) + t * 0.3));

      float f = fbm(uv + 4.0 * r);

      // Mouse influence
      float dist = length(uv - mouse);
      float mouseFx = smoothstep(0.4, 0.0, dist) * 0.2;
      f += mouseFx;

      // Color palette — dark green-blue-purple
      vec3 col1 = vec3(0.03, 0.05, 0.12); // deep dark blue
      vec3 col2 = vec3(0.05, 0.18, 0.14); // deep teal
      vec3 col3 = vec3(0.07, 0.05, 0.20); // deep violet
      vec3 col4 = vec3(0.02, 0.02, 0.08); // almost black

      vec3 color = mix(col4, col1, clamp(f * f * 4.0, 0.0, 1.0));
      color = mix(color, col2, clamp(f * 2.0, 0.0, 1.0));
      color = mix(color, col3, clamp((f - 0.5) * 3.0, 0.0, 1.0));

      // Subtle glow blob near center
      float glow = exp(-length(uv - vec2(0.5, 0.5)) * 2.5) * 0.06;
      color += vec3(0.1, 0.4, 0.8) * glow;

      // Vignette
      float vig = 1.0 - smoothstep(0.4, 1.2, length(uv - 0.5) * 1.6);
      color *= vig * 0.9 + 0.1;

      gl_FragColor = vec4(color, 1.0);
    }
  `;

  const uniforms = {
    uTime: { value: 0.0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uRes: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
  };

  const geometry = new THREE.PlaneGeometry(2, 2);
  const material = new THREE.ShaderMaterial({ vertexShader: vertShader, fragmentShader: fragShader, uniforms });
  scene.add(new THREE.Mesh(geometry, material));

  // Mouse tracking
  let targetMouse = { x: 0.5, y: 0.5 };
  let currentMouse = { x: 0.5, y: 0.5 };
  document.addEventListener('mousemove', (e) => {
    targetMouse.x = e.clientX / window.innerWidth;
    targetMouse.y = 1.0 - e.clientY / window.innerHeight;
  });

  // Resize
  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    uniforms.uRes.value.set(window.innerWidth, window.innerHeight);
  });

  // Animate
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    uniforms.uTime.value = clock.getElapsedTime();
    // Lerp mouse
    currentMouse.x += (targetMouse.x - currentMouse.x) * 0.05;
    currentMouse.y += (targetMouse.y - currentMouse.y) * 0.05;
    uniforms.uMouse.value.set(currentMouse.x, currentMouse.y);
    renderer.render(scene, camera);
  }
  animate();
})();
