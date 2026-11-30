import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCarePlan,
  buildPlan,
  careSeconds,
  createCounter,
  demoPose,
  matchPlayers,
  mirrorPerson,
  planSeconds,
  simulate,
  standPose,
  walkMinutes,
} from "./public/logic.js";

test("session length stays in the living-room window", () => {
  assert.equal(buildPlan(2).length, 14);
  assert.ok(planSeconds(1) > 6 * 60 && planSeconds(1) < 8 * 60);
  assert.ok(planSeconds(2) > 12 * 60 && planSeconds(2) < 14 * 60);
});

test("demo motions produce reps and standing still does not", () => {
  assert.ok(simulate("jack") >= 5 && simulate("jack") <= 8, `jack ${simulate("jack")}`);
  assert.ok(simulate("squat") >= 3 && simulate("squat") <= 5, `squat ${simulate("squat")}`);
  assert.ok(simulate("highknee") >= 12 && simulate("highknee") <= 20, `knee ${simulate("highknee")}`);
  assert.ok(simulate("lunge") >= 2 && simulate("lunge") <= 5, `lunge ${simulate("lunge")}`);
  assert.ok(simulate("slam") >= 4 && simulate("slam") <= 8, `slam ${simulate("slam")}`);
  assert.equal(simulate("reach"), 0);
  for (const id of ["jack", "squat", "highknee", "lunge", "slam"]) {
    const counter = createCounter(id);
    let reps = 0;
    for (let i = 0; i < 20; i++) {
      if (counter.push({ hipX: 0.5, vis: 1, pts: standPose() }, i * 50).rep) reps += 1;
    }
    assert.equal(reps, 0, id);
  }
});

test("care session stays small and slow", () => {
  assert.equal(buildCarePlan().length, 10);
  assert.ok(careSeconds() > 7 * 60 && careSeconds() < 9 * 60);
  assert.ok(simulate("shift") >= 4, `shift ${simulate("shift")}`);
  assert.ok(simulate("halfsquat") >= 2 && simulate("halfsquat") <= 5, `half ${simulate("halfsquat")}`);
  assert.ok(simulate("march") >= 8 && simulate("march") <= 18, `march ${simulate("march")}`);
  assert.ok(simulate("sidestep") >= 2 && simulate("sidestep") <= 5, `side ${simulate("sidestep")}`);
  const hold = createCounter("breathe").push({ hipX: 0.5, vis: 1, pts: standPose() }, 0);
  assert.equal(hold.holding, true);
  for (const id of ["shift", "halfsquat", "march", "sidestep"]) {
    const counter = createCounter(id);
    let reps = 0;
    for (let i = 0; i < 20; i += 1) {
      if (counter.push({ hipX: 0.5, vis: 1, pts: standPose() }, i * 80).rep) reps += 1;
    }
    assert.equal(reps, 0, id);
  }
});

test("reach pose is a hold, not a rep", () => {
  const counter = createCounter("reach");
  const pose = { hipX: 0.5, vis: 1, pts: demoPose("reach", 1, 0.5) };
  const hit = counter.push(pose, 1000);
  assert.equal(hit.rep, false);
  assert.equal(hit.holding, true);
});

test("two people stay left and right", () => {
  const people = [
    { hipX: 0.7, vis: 0.9, pts: standPose(0.7) },
    { hipX: 0.3, vis: 0.9, pts: standPose(0.3) },
  ];
  const matched = matchPlayers(people, 2);
  assert.equal(matched[0].hipX, 0.3);
  assert.equal(matched[1].hipX, 0.7);
  const mirrored = mirrorPerson(matched[0]);
  assert.ok(Math.abs(mirrored.hipX - 0.7) < 1e-6);
  assert.ok(Math.abs(mirrored.pts.nose[0] - 0.7) < 1e-6);
});

test("walk equivalent is a plausible minute count", () => {
  const minutes = walkMinutes(100, 65);
  assert.ok(minutes > 24 && minutes < 27);
});
