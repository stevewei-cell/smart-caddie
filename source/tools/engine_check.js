// node tools/engine_check.js <old engine.js> : the rewritten flight engine against the original, on random shots.
// playsLike must be identical to the last bit; single flights may differ only by float rounding.
const path = require("path"), New = require("../src/engine.js"), Old = require(path.resolve(process.argv[2]));
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
let worst = 0, diff = 0, n = 3000;
const conds = [];
for (let i = 0; i < n; i++) {
  const b = Math.floor((i * 3) / n), base = { temp: [60, 70, 55][b], alt: [0, 0, 500][b] }; // grouped: the speed table is rebuilt whenever the base changes
  const cond = { temp: 40 + rnd() * 60, alt: rnd() * 3000, along: (rnd() - 0.5) * 60, cross: (rnd() - 0.5) * 50, rise: i % 4 ? (rnd() - 0.5) * 30 : 0, eff: i % 5 ? 0 : 0.9 + rnd() * 0.12 };
  const D = 5 + rnd() * 290, c = 10 + rnd() * 310;
  conds.push([D, c, cond, base]);
}
let t = process.hrtime.bigint();
const A = conds.map(([D, c, cond, base]) => [Old.playsLike(D, cond, base), Old.shot(c, cond, base).carry, Old.shot(c, cond, base).side]);
const tOld = Number(process.hrtime.bigint() - t) / 1e6; t = process.hrtime.bigint();
const B = conds.map(([D, c, cond, base]) => [New.playsLike(D, cond, base), New.shot(c, cond, base).carry, New.shot(c, cond, base).side]);
const tNew = Number(process.hrtime.bigint() - t) / 1e6;
A.forEach((a, i) => { if (a[0] !== B[i][0]) { diff++; if (diff < 5) console.log("playsLike differs", conds[i], a[0], B[i][0]); } worst = Math.max(worst, Math.abs(a[1] - B[i][1]), Math.abs(a[2] - B[i][2])); });
for (const base of [{ temp: 60, alt: 0 }, { temp: 75, alt: 1200 }]) for (let c = 10; c <= 330; c += 7) if (Old.speed(c, base) !== New.speed(c, base)) { diff++; console.log("speed differs", c, base); }
console.log(`playsLike/speed differences: ${diff} of ${n}; worst single-flight difference ${worst.toExponential(1)} yds; old ${tOld.toFixed(0)} ms, new ${tNew.toFixed(0)} ms`);
process.exit(diff ? 1 : 0);
