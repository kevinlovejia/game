import * as THREE from "three";
import { ABSOLUTE_MAX_KMH, CARS, buildCar, disposeObject } from "./cars.js";

const MAX_SPEED = ABSOLUTE_MAX_KMH / 3.6;

function wrapAngle(angle) {
  let value = angle;
  while (value > Math.PI) value -= Math.PI * 2;
  while (value < -Math.PI) value += Math.PI * 2;
  return value;
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createRace(track, scene) {
  const cars = [];
  let elapsed = 0;
  let startedAt = 0;

  function clear() {
    while (cars.length) {
      const car = cars.pop();
      scene.remove(car.view.group);
      disposeObject(car.view.group);
    }
  }

  function place(car) {
    const pose = track.pose(car.racePos, car.lateral);
    car.view.group.position.copy(pose.pos);
    car.view.group.rotation.set(0, car.heading, -car.steerVisual * 0.06);
    car.hint = track.indexAt(car.racePos);
  }

  function setup(playerSpec) {
    clear();
    const rivals = shuffle(CARS.filter((car) => car.id !== playerSpec.id)).slice(0, 3);
    const lineup = [playerSpec, ...rivals];
    const offsets = [0, -8, -14, -21];
    const laterals = [2.1, -2.1, 2.3, -2.3];
    lineup.forEach((spec, index) => {
      const view = buildCar(spec, { headlights: index === 0 });
      const frame = track.frame(track.wrap(offsets[index]));
      const car = {
        spec,
        view,
        racePos: offsets[index],
        lateral: laterals[index],
        heading: frame.yaw,
        speed: 0,
        hint: track.indexAt(offsets[index]),
        nitro: index === 0 ? 0.62 : 0.45,
        nitroOn: false,
        drift: false,
        scrape: false,
        slip: 0,
        steerVisual: 0,
        ai: index === 0 ? null : { skill: 0.8 + index * 0.035, phase: index * 1.7 },
      };
      scene.add(view.group);
      cars.push(car);
      place(car);
    });
    elapsed = 0;
  }

  function integrate(car, dt, steer, driftHeld, nitroHeld, time) {
    const frame = track.frame(car.racePos);
    const slip = Math.abs(wrapAngle(car.heading - frame.yaw));
    car.slip = slip;
    car.drift = driftHeld && car.speed > 16;
    car.steerVisual = steer;
    const assist = (car.drift ? 0.1 : 0.72) * (0.32 + car.spec.grip * 0.85);
    car.heading += wrapAngle(frame.yaw - car.heading) * assist * dt;
    const yawRate = (car.drift ? 2.25 : 1.32)
      * (0.78 + (car.drift ? car.spec.drift * 0.48 : car.spec.grip * 0.18))
      * (1.08 - Math.min(car.speed, 72) / 150);
    car.heading += steer * yawRate * dt;

    car.justNitro = false;
    if (nitroHeld && car.nitro > 0.02 && car.speed > 8) {
      if (!car.nitroOn) car.justNitro = true;
      car.nitroOn = true;
      car.nitro = Math.max(0, car.nitro - dt * (0.3 - car.spec.nitro * 0.1));
    } else {
      car.nitroOn = false;
      const refill = 0.035 + (car.drift && slip > 0.16 ? 0.11 * car.spec.drift : 0);
      car.nitro = Math.min(1, car.nitro + dt * refill);
    }

    const pose = track.pose(car.racePos, car.lateral);
    const hx = Math.sin(car.heading);
    const hz = Math.cos(car.heading);
    const proj = track.project(pose.pos.x + hx * car.speed * dt, pose.pos.z + hz * car.speed * dt, car.hint);
    let next = car.racePos - track.wrap(car.racePos) + track.wrap(proj.dist);
    if (next - car.racePos > track.length * 0.5) next -= track.length;
    if (car.racePos - next > track.length * 0.5) next += track.length;
    car.racePos = next;
    car.lateral = proj.lateral;
    car.hint = proj.index;
    car.scrape = Math.abs(car.lateral) > track.limit;
    if (car.scrape) car.lateral = Math.sign(car.lateral) * track.limit;

    let top = Math.min(MAX_SPEED, (car.spec.kmh / 3.6) * (car.nitroOn ? 1 + car.spec.nitro * 0.09 : 1));
    const corner = Math.min(1, slip / 0.5);
    let target = top * (1 - corner * (0.64 - car.spec.grip * 0.38));
    if (car.drift) target *= 0.9;
    if (car.ai) {
      const player = cars[0];
      const gap = car.racePos - player.racePos;
      if (gap > 45) target *= 0.93;
      else if (gap < -28) target *= 1.04;
      target *= 0.97;
    }
    let accel = (10 + car.spec.accel * 16) * (car.nitroOn ? 1 + car.spec.nitro * 0.5 : 1);
    if (car.ai) accel *= 0.94;
    if (car.speed < target) car.speed = Math.min(target, car.speed + accel * dt);
    else car.speed = Math.max(target, car.speed - 16 * dt);
    if (car.scrape) car.speed = Math.max(8, car.speed - 24 * dt);
    car.speed = Math.min(car.speed, MAX_SPEED);
    place(car);
    car.view.update(dt, {
      speed: car.speed,
      steer,
      nitro: car.nitroOn ? car.nitro + 0.4 : 0,
      brake: driftHeld,
    });
    void time;
  }

  function aiInput(car, time) {
    const now = track.frame(car.racePos);
    const ahead = track.frame(car.racePos + 16 + car.ai.skill * 10);
    const signed = now.right.x * ahead.tan.x + now.right.z * ahead.tan.z;
    let steer = THREE.MathUtils.clamp(signed * 3.4, -1, 1);
    const line = Math.sin(car.racePos * 0.012 + car.ai.phase) * 1.5;
    steer += THREE.MathUtils.clamp((line - car.lateral) * 0.2, -0.4, 0.4);
    steer += Math.sin(time * 1.7 + car.ai.phase) * (1 - car.ai.skill) * 0.2;
    const drift = Math.abs(signed) > 0.2 && car.speed > 30 && car.ai.skill > 0.78;
    const nitro = car.nitro > 0.7 && Math.abs(signed) < 0.1;
    return { steer, drift, nitro };
  }

  return {
    cars,
    setup,
    clear,
    player: () => cars[0],
    update(dt, input, running, time) {
      if (!cars.length) return;
      if (!running) {
        cars.forEach((car) => {
          car.view.update(dt, { speed: 0, steer: 0, nitro: 0, brake: false });
          place(car);
        });
        return;
      }
      if (!startedAt) startedAt = time;
      elapsed += dt;
      cars.forEach((car) => {
        if (car.ai) {
          const ai = aiInput(car, time);
          integrate(car, dt, ai.steer, ai.drift, ai.nitro, time);
        } else {
          integrate(car, dt, input.steer, input.drift, input.nitro, time);
        }
      });
    },
    standings() {
      return [...cars].sort((a, b) => b.racePos - a.racePos);
    },
    placeOf(car) {
      return this.standings().indexOf(car) + 1;
    },
    lapOf(car) {
      return Math.min(3, Math.floor(Math.max(0, car.racePos) / track.length) + 1);
    },
    finished(car) {
      return car.racePos >= track.length * 3;
    },
    time() {
      return elapsed;
    },
    resetClock() {
      elapsed = 0;
      startedAt = 0;
    },
  };
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}
