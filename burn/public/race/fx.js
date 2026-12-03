import * as THREE from "three";

function softTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

function makePoints(count, fragment) {
  const positions = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const size = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aLife", new THREE.BufferAttribute(life, 1));
  geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: softTexture() } },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: `
      attribute float aLife;
      attribute float aSize;
      varying float vLife;
      void main() {
        vLife = aLife;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (220.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: fragment,
  });
  return { points: new THREE.Points(geo, mat), positions, life, size, cursor: 0, count };
}

export function createFX(scene) {
  const smoke = makePoints(90, `
    uniform sampler2D uMap;
    varying float vLife;
    void main() {
      vec4 tex = texture2D(uMap, gl_PointCoord);
      float alpha = tex.a * vLife * 0.45;
      if (alpha < 0.02) discard;
      gl_FragColor = vec4(0.78, 0.76, 0.72, alpha);
    }
  `);
  const sparks = makePoints(70, `
    uniform sampler2D uMap;
    varying float vLife;
    void main() {
      vec4 tex = texture2D(uMap, gl_PointCoord);
      float alpha = tex.a * vLife;
      if (alpha < 0.03) discard;
      gl_FragColor = vec4(1.0, 0.72, 0.28, alpha);
    }
  `);
  sparks.points.material.blending = THREE.AdditiveBlending;
  scene.add(smoke.points, sparks.points);
  const smokeVel = new Float32Array(90 * 3);
  const sparkVel = new Float32Array(70 * 3);

  const shake = { amp: 0, x: 0, y: 0 };
  let flash = 0;

  function emit(pool, vel, x, y, z, vx, vy, vz, size) {
    const i = pool.cursor % pool.count;
    pool.cursor += 1;
    pool.positions[i * 3] = x;
    pool.positions[i * 3 + 1] = y;
    pool.positions[i * 3 + 2] = z;
    vel[i * 3] = vx;
    vel[i * 3 + 1] = vy;
    vel[i * 3 + 2] = vz;
    pool.life[i] = 1;
    pool.size[i] = size;
  }

  function stepPool(pool, vel, dt, fade, drag) {
    for (let i = 0; i < pool.count; i += 1) {
      if (pool.life[i] <= 0) continue;
      pool.life[i] = Math.max(0, pool.life[i] - fade * dt);
      pool.positions[i * 3] += vel[i * 3] * dt;
      pool.positions[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pool.positions[i * 3 + 2] += vel[i * 3 + 2] * dt;
      vel[i * 3] *= drag;
      vel[i * 3 + 2] *= drag;
    }
    pool.points.geometry.attributes.position.needsUpdate = true;
    pool.points.geometry.attributes.aLife.needsUpdate = true;
    pool.points.geometry.attributes.aSize.needsUpdate = true;
  }

  return {
    burstNitro() {
      flash = 1;
      shake.amp = Math.max(shake.amp, 0.34);
    },
    scrape() {
      shake.amp = Math.max(shake.amp, 0.16);
    },
    update(dt, cars) {
      cars.forEach((car) => {
        if (!car.view) return;
        const pos = car.view.group.position;
        const hx = Math.sin(car.heading);
        const hz = Math.cos(car.heading);
        const slip = car.slip || 0;
        if ((car.drift && car.speed > 16) || slip > 0.22) {
          emit(
            smoke, smokeVel,
            pos.x - hx * 1.2, 0.25, pos.z - hz * 1.2,
            -hx * 2 + (Math.random() - 0.5) * 2,
            1.2 + Math.random(),
            -hz * 2 + (Math.random() - 0.5) * 2,
            2.4,
          );
        }
        if (car.scrape) {
          emit(
            sparks, sparkVel,
            pos.x, 0.3, pos.z,
            -hx * 8 + (Math.random() - 0.5) * 4,
            1 + Math.random() * 3,
            -hz * 8,
            1.1,
          );
        }
      });
      stepPool(smoke, smokeVel, dt, 0.7, 0.96);
      stepPool(sparks, sparkVel, dt, 1.8, 0.9);
      shake.amp = Math.max(0, shake.amp - dt * 1.4);
      const rumble = cars[0] ? cars[0].speed * 0.00035 : 0;
      const amp = shake.amp + rumble;
      shake.x = (Math.random() - 0.5) * amp;
      shake.y = (Math.random() - 0.5) * amp * 0.6;
      flash = Math.max(0, flash - dt * 2.4);
    },
    readShake() {
      return shake;
    },
    flashAmount() {
      return flash;
    },
  };
}

export const speedShader = {
  name: "SpeedBlur",
  uniforms: {
    tDiffuse: { value: null },
    amount: { value: 0 },
    chroma: { value: 0 },
    flash: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float amount;
    uniform float chroma;
    uniform float flash;
    varying vec2 vUv;
    void main() {
      vec2 center = vec2(0.5, 0.4);
      vec2 dir = (vUv - center) * amount;
      vec4 col = vec4(0.0);
      const int N = 9;
      for (int i = 0; i < N; i++) {
        float t = float(i) / float(N - 1);
        vec2 uv = vUv - dir * t;
        float r = texture2D(tDiffuse, uv + dir * chroma).r;
        float g = texture2D(tDiffuse, uv).g;
        float b = texture2D(tDiffuse, uv - dir * chroma).b;
        col += vec4(r, g, b, 1.0);
      }
      col /= float(N);
      float vig = smoothstep(0.92, 0.28, length(vUv - vec2(0.5)));
      col.rgb *= mix(0.72, 1.0, vig);
      col.rgb += vec3(0.65, 0.86, 1.0) * flash * 0.45;
      gl_FragColor = col;
    }
  `,
};

export const dofShader = {
  name: "ChaseDof",
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    focus: { value: 12 },
    aperture: { value: 0.025 },
    near: { value: 0.1 },
    far: { value: 2000 },
    resolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform float focus;
    uniform float aperture;
    uniform float near;
    uniform float far;
    uniform vec2 resolution;
    varying vec2 vUv;
    float viewZFromDepth(float depth) {
      return (near * far) / ((far - near) * depth - far);
    }
    void main() {
      float depth = texture2D(tDepth, vUv).x;
      float dist = clamp(-viewZFromDepth(depth), 0.0, 180.0);
      float coc = clamp(abs(dist - focus) * aperture, 0.0, 2.4);
      coc += smoothstep(0.55, 1.0, vUv.y) * 0.35;
      vec2 texel = 1.0 / resolution;
      vec4 col = texture2D(tDiffuse, vUv) * 0.3;
      float w = 0.3;
      for (int i = 0; i < 8; i++) {
        float ang = float(i) * 0.785398;
        vec2 off = vec2(cos(ang), sin(ang)) * texel * (2.0 + coc * 4.0);
        col += texture2D(tDiffuse, vUv + off);
        w += 1.0;
      }
      gl_FragColor = vec4(col.rgb / w, 1.0);
    }
  `,
};
