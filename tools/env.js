/* Loads the simulation in node with a fake clock, for the tests. */
const fs = require("fs"), vm = require("vm"), path = require("path"), g = path.join(__dirname, "../game/");
module.exports = function (seedShift, opt) {
  const F = { t: 0 }, ctx = { performance: { now: () => F.t }, console, setTimeout, setInterval, Math, Date, btoa, atob, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } } }; ctx.dispatchEvent = () => {}; ctx.window = ctx; vm.createContext(ctx);
  const run = f => vm.runInContext(fs.readFileSync(g + f, "utf8"), ctx, { filename: f });
  run("world.js"); ctx.FROSTHOLM.seed += +seedShift || 0; run("sim.js"); if (!(opt && opt.plain)) { run("brain_base.js"); run("brain.js"); run("civ.js"); run("society.js"); run("ages.js"); run("space.js"); if (fs.existsSync(g + "self_base.js") && !(opt && opt.blank)) run("self_base.js"); run("self.js"); if (fs.existsSync(g + "faith.js")) run("faith.js"); } if (opt && opt.persist) run("persist.js");
  const S = ctx.FrostSim, C = ctx.FrostCiv, Y = ctx.FrostSociety, G = ctx.FrostAges;
  return { ctx, S, C, Y, G, F, step: (sec, speed) => { S.clock.speed = speed || S.clock.speed; const end = F.t + sec * 1000; while (F.t < end) { F.t += 250; S.update(0.25); } } };
};
