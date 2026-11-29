/* ------------------------------------------------------------------ */
/*  Dinosaur motion: the layer between the sim's states and the pose   */
/*  the painter draws. The sim says "chase", "eat", "sleep"; this      */
/*  turns that into a body with weight:                                */
/*   · every pose channel eases toward its target at a rate set by     */
/*     the animal's mass (a raptor snaps, a sauropod takes its time);  */
/*   · turning round is a real turn (the body narrows through the      */
/*     turn), slow for the giants;                                     */
/*   · the stride is locked to ground speed, so planted feet don't     */
/*     skate; the body bobs on its footfalls, leans into a sprint and  */
/*     sits back when it brakes; the tail is a damped spring that      */
/*     swings through after every stop and turn;                       */
/*   · idle animals look round, grazers lift their heads to check for  */
/*     danger, a roar winds up before it lands, a bite snaps, a blow   */
/*     makes it flinch, a dying animal sinks onto its side.            */
/*  Render-side only (never touches the sim, never rolls its dice).    */
/* ------------------------------------------------------------------ */
import type { Dino, DinoState, SpeciesDef } from "../sim/types";
import type { DinoPose } from "./drawDino";
import { footSweep } from "./drawDino";

export interface Motion {
  /** renderer time of the last update */
  t: number;
  /** visual facing, eased from -1 to 1 through a turn */
  face: number;
  /** walk phase (radians), advanced by distance walked */
  phase: number;
  /** smoothed ground speed + acceleration */
  v: number;
  acc: number;
  pitch: number;
  tail: number;
  tailV: number;
  headDown: number;
  headUp: number;
  mouth: number;
  lie: number;
  stride: number;
  flip: number;
  /** health last frame (a drop = a hit) */
  hp: number;
  /** seconds since the last hit, and how hard it was */
  hitT: number;
  hitK: number;
  /** seconds since its last attack landed (war dinos: the warCd reset), and the cooldown seen last frame */
  atkT: number;
  warCd: number;
  /** the state last frame + how long we've watched it (the sim's stateT resets on every re-issue) */
  state: DinoState;
  prev: DinoState;
  since: number;
  /** idle look-around: the current glance + when it changes */
  look: number;
  lookAt: number;
  lookN: number;
  /** panting after a run */
  pant: number;
  /** footfalls: seconds since the last one, and where (local x of the planted foot) */
  stepT: number;
  stepX: number;
  /** seconds since a bite / horn / tail blow connected (for the impact effect) */
  impactT: number;
}

/** How heavy the animal moves: ~0.35 for a compy, 1 for a mid-size, ~2.5 for a grown sauropod. */
export function massOf(def: SpeciesDef, L: number) {
  const heavy = def.plan === "sauropod" || def.plan === "ankylosaur" || def.plan === "stegosaur" || def.plan === "ceratopsian" ? 1.25 : 1;
  return Math.max(0.32, Math.min(2.6, Math.pow(L / 72, 1.15) * heavy));
}

const ease = (k: number, dt: number) => 1 - Math.exp(-k * dt);
const towards = (cur: number, want: number, k: number) => cur + (want - cur) * k;

/** Stable pseudo-random 0..1 for a dino + a counter (no sim dice). */
function noise(id: number, n: number) {
  let h = (id * 2654435761 + n * 1597334677) | 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const LOCKED_WALK = new Set<DinoState>(["scratch", "stuck", "tussle", "carried"]);
const CHARGING = new Set<DinoState>(["chase", "defend", "war", "raid", "steal"]);

export class DinoMotion {
  private m = new WeakMap<Dino, Motion>();

  get(dn: Dino) {
    return this.m.get(dn);
  }

  /**
   * Ease this frame's raw pose (what the state asks for) into the animal's body, in place. `near` = distance to
   * whatever it's chasing / fighting (Infinity if nothing). Returns the motion record (for footfall + impact fx).
   */
  animate(dn: Dino, def: SpeciesDef, L: number, p: DinoPose, now: number, near: number): Motion {
    let mo = this.m.get(dn);
    const st = dn.state;
    if (!mo) {
      mo = {
        t: now,
        face: dn.dir,
        phase: p.walk,
        v: Math.hypot(dn.vx, dn.vy),
        acc: 0,
        pitch: 0,
        tail: 0,
        tailV: 0,
        headDown: p.headDown,
        headUp: p.headUp,
        mouth: p.mouth,
        lie: p.lie,
        stride: p.stride,
        flip: p.flip,
        hp: dn.health,
        hitT: 9,
        hitK: 0,
        atkT: 9,
        warCd: dn.warCd ?? 0,
        state: st,
        prev: st,
        since: 5,
        look: 0,
        lookAt: now + noise(dn.id, 0) * 2,
        lookN: 0,
        pant: 0,
        stepT: 9,
        stepX: 0,
        impactT: 9,
      };
      this.m.set(dn, mo);
    }
    const dt = Math.max(0, Math.min(0.1, now - mo.t));
    mo.t = now;
    const m = massOf(def, L);
    const sq = Math.sqrt(m);
    const walker = def.move === "walk";
    const small = m < 0.75;

    // --- what happened since last frame -------------------------------------------------
    if (st !== mo.state) {
      mo.prev = mo.state;
      mo.state = st;
      mo.since = 0;
      // a scuffle or a pounce that lands: the impact
      if (st === "tussle") mo.impactT = 0;
    } else mo.since += dt;
    const hurt = mo.hp - dn.health;
    if (hurt > 0.004 && dn.health > 0) {
      mo.hitT = 0;
      mo.hitK = Math.max(0.3, Math.min(1, hurt * 12));
    }
    mo.hp = dn.health;
    mo.hitT += dt;
    const cd = dn.warCd ?? 0;
    if (cd > mo.warCd + 0.5) {
      mo.atkT = 0;
      mo.impactT = 0.12;
    }
    mo.warCd = cd;
    mo.atkT += dt;
    mo.impactT += dt;
    mo.stepT += dt;

    // --- speed, acceleration, gait --------------------------------------------------------
    const v = Math.hypot(dn.vx, dn.vy);
    const accRaw = dt > 0 ? (v - mo.v) / dt : 0;
    mo.acc = towards(mo.acc, accRaw, ease(6 / sq, dt));
    mo.v = v;
    const gait = Math.max(0, Math.min(1, (v - def.speed * 0.85) / Math.max(4, def.run - def.speed * 0.85)));
    if (gait > 0.5) mo.pant = Math.min(1, mo.pant + dt * 0.25);
    else mo.pant = Math.max(0, mo.pant - dt * 0.08);
    const charging = CHARGING.has(st) && v > def.speed * 0.6;
    const load = dn.work?.cargo && dn.work.cargoN > 0 ? Math.min(1, dn.work.cargoN / 160) : 0;
    const limp = dn.health < 0.35 && dn.health > 0 && v > 4 ? 1 - dn.health / 0.35 : 0;

    // --- targets: start from the state's raw pose, then shape it ---------------------------
    let headDown = p.headDown;
    let headUp = p.headUp;
    let mouth = p.mouth;
    let lie = p.lie;
    let pitch = 0;
    let lunge = 0;
    let tailWant = 0;
    let flip = p.flip;
    let eyesClosed = p.eyesClosed;

    // idle animals glance round (small hunters in quick darts, big grazers in slow sweeps)
    if (now >= mo.lookAt) {
      mo.lookN++;
      const r = noise(dn.id, mo.lookN);
      mo.look = r < 0.35 ? 0 : (r - 0.6) * (small ? 0.9 : 0.6);
      mo.lookAt = now + (small ? 0.45 + noise(dn.id, mo.lookN + 99) * 1.3 : 1.8 + noise(dn.id, mo.lookN + 99) * 3.5);
    }
    const calm = st === "idle" || st === "wander" || st === "follow" || st === "ridden" || st === "work" || st === "investigate";
    if (calm && walker) {
      if (mo.look > 0) headUp = Math.max(headUp, mo.look);
      else headDown = Math.max(headDown, -mo.look * 0.8);
    }
    // grazing: head down chewing, but every few seconds it comes up to check for danger
    if (st === "eat" && def.diet === "herbivore" && def.reach !== "high") {
      const cyc = (mo.since + noise(dn.id, 7) * 6) % 7;
      if (cyc > 5.4) {
        headDown = 0.05;
        headUp = 0.3;
        mouth = (Math.sin(now * 8 + dn.id) + 1) * 0.15;
      } else headDown = 0.75 + Math.sin(now * (3.5 / sq) + dn.id) * 0.12;
    }
    if (st === "drink") {
      headDown = 0.85;
      mouth = 0.2 + Math.max(0, Math.sin(now * (7 / sq) + dn.id)) * 0.3;
    }
    // a roar: rear back and draw breath, then throw the head forward with the jaws wide, then settle
    if (st === "roar") {
      const t = dn.stateT;
      if (t < 0.3) {
        headDown = 0.3;
        headUp = 0;
        mouth = 0.12;
        pitch = -0.07;
      } else if (t < 1.45) {
        headDown = 0;
        headUp = 0.75;
        mouth = 1 + Math.sin(now * 38) * 0.06;
        pitch = 0.06;
      } else {
        headUp = 0.3;
        mouth = 0.2;
      }
    }
    // the chase: head low + forward, jaws parting as it closes; a predator's last bound before it strikes
    if (st === "chase" && def.diet !== "herbivore") {
      headDown = Math.max(headDown, 0.22);
      headUp = 0;
      const close = near < L * 1.4 ? 1 - near / (L * 1.4) : 0;
      mouth = Math.max(0.25, close * 0.95);
      pitch += 0.04 + close * 0.04;
    }
    if (st === "stalk") {
      headDown = 0.45;
      pitch += 0.05;
      mouth = 0;
    }
    // a scuffle: jaws snapping, lunging in and back (plant-eaters shove with horn + head)
    if (st === "tussle") {
      const bite = def.diet !== "herbivore";
      const k = Math.sin(now * (bite ? 13 : 8) + dn.id);
      mouth = bite ? 0.45 + 0.55 * Math.max(0, k) : 0.15;
      headDown = bite ? 0.15 : 0.75;
      lunge = k * L * 0.035;
      pitch += 0.05;
    }
    // a herbivore's charge: head down, horns first, weight thrown forward
    if (st === "defend") {
      headDown = 0.85;
      pitch += def.plan === "ceratopsian" || def.plan === "pachy" ? 0.08 : 0.03;
      if (near < L * 0.9) lunge = Math.sin(now * 9) * L * 0.03;
    }
    if (st === "flee") {
      headUp = Math.max(headUp, 0.35);
      mouth = Math.max(mouth, 0.15 + mo.pant * 0.2);
    }
    // waking: a long yawn and a stretch
    if (mo.prev === "sleep" && st !== "sleep" && mo.since < 1.6) {
      const y = Math.sin(Math.min(1, mo.since / 1.6) * Math.PI);
      headUp = Math.max(headUp, y * 0.6);
      mouth = Math.max(mouth, y * 0.75);
      pitch -= y * 0.04;
    }
    if (st === "sleep") tailWant -= 0.6;
    // death: the legs give way, it slumps flat, the head sinks to the ground, the jaw goes slack
    if (st === "faint") {
      lie = 1;
      headDown = 1;
      headUp = 0;
      mouth = 0.22;
      eyesClosed = true;
      tailWant -= 0.5;
    }
    // war dino strike (its cooldown just reset): a plan-specific blow
    if (mo.atkT < 0.5) {
      const a = Math.sin((mo.atkT / 0.5) * Math.PI);
      switch (def.plan) {
        case "ceratopsian":
          headDown = 1;
          headUp = mo.atkT > 0.25 ? a * 0.6 : 0;
          lunge = a * L * 0.07;
          pitch += a * 0.1;
          break;
        case "stegosaur":
        case "ankylosaur":
          lunge = -a * L * 0.02;
          break;
        case "sauropod":
          pitch -= a * 0.12;
          break;
        case "pachy":
          headDown = 1;
          lunge = a * L * 0.07;
          break;
        default:
          mouth = Math.max(mouth, a);
          lunge = a * L * 0.06;
          pitch += a * 0.07;
      }
    }
    // a blow lands: flinch back, eyes squeezed shut, a grunt
    if (mo.hitT < 0.4) {
      const f = (1 - mo.hitT / 0.4) * mo.hitK;
      pitch -= 0.1 * f;
      lunge -= L * 0.03 * f;
      mouth = Math.max(mouth, 0.35 * f);
      if (mo.hitT < 0.14) eyesClosed = true;
      tailWant += 0.6 * f;
    }
    // hauling: head lower, leaning into the load
    if (load > 0) {
      headDown = Math.max(headDown, 0.12 * load);
      pitch += 0.03 * load;
    }
    if (limp > 0) headDown = Math.max(headDown, 0.2 * limp);

    // --- ease everything into the body ----------------------------------------------------
    const kHead = ease(7 / sq, dt);
    mo.headDown = towards(mo.headDown, headDown, kHead);
    mo.headUp = towards(mo.headUp, headUp, kHead);
    mo.mouth = towards(mo.mouth, mouth, ease(st === "tussle" || mo.atkT < 0.5 || st === "roar" ? 30 : 12, dt));
    mo.lie = towards(mo.lie, lie, ease((lie > mo.lie ? 2.4 : 3) / sq, dt));
    mo.flip = st === "knocked" ? flip : towards(mo.flip, flip, ease(5, dt));

    // the lean: into a sprint, back on the brakes (heavier = slower to shift its weight)
    pitch += walker ? gait * 0.05 + Math.max(-0.08, Math.min(0.08, mo.acc / Math.max(30, def.run * 4))) * 0.9 : 0;
    if (charging) pitch += 0.025;
    mo.pitch = towards(mo.pitch, pitch, ease(8 / sq, dt));

    // facing: a turn takes time, and the bigger the longer
    const turnTime = 0.14 + 0.32 * m;
    const want = dn.dir;
    if (mo.face !== want) {
      const step = (dt * 2) / turnTime;
      mo.face = want > mo.face ? Math.min(want, mo.face + step) : Math.max(want, mo.face - step);
      // the tail swings out through a turn
      mo.tailV += (want > 0 ? 1 : -1) * dt * 2.4 * (1 - Math.abs(mo.face));
    }
    const turning = 1 - Math.abs(mo.face);

    // the tail: a damped spring (stiff + quick on a raptor, slow + heavy on a giant)
    tailWant += gait * 0.45 - mo.pitch * 2 - mo.lie * 0.3;
    const K = 34 / m;
    const D = 7 / sq;
    mo.tailV += ((tailWant - mo.tail) * K - mo.tailV * D) * dt;
    mo.tailV -= mo.acc * dt * 0.012;
    mo.tail = Math.max(-1.2, Math.min(1.2, mo.tail + mo.tailV * dt));

    // stride: locked to the ground, so a planted foot stays planted
    const strideWant = walker ? Math.min(1.25, p.stride * (1 + gait * 0.25) * (1 - limp * 0.2) * (1 - load * 0.12)) : p.stride;
    mo.stride = towards(mo.stride, strideWant, ease(5 / sq, dt));
    if (walker && !LOCKED_WALK.has(st)) {
      const amp = footSweep(def, L) * Math.max(0.3, mo.stride);
      const prevPh = mo.phase;
      mo.phase += (dt * Math.PI * v) / Math.max(1, 2 * amp);
      // a footfall each time a foot comes down (twice a cycle)
      if (Math.floor((prevPh + Math.PI / 2) / Math.PI) !== Math.floor((mo.phase + Math.PI / 2) / Math.PI) && v > 6) {
        mo.stepT = 0;
        mo.stepX = Math.sin(mo.phase) * amp;
      }
      p.walk = mo.phase;
    } else if (LOCKED_WALK.has(st)) mo.phase = p.walk;

    // --- write the pose -----------------------------------------------------------------
    p.headDown = mo.headDown;
    p.headUp = mo.headUp;
    p.mouth = Math.max(0, Math.min(1.1, mo.mouth));
    p.lie = mo.lie;
    p.flip = mo.flip;
    p.stride = mo.stride;
    p.eyesClosed = eyesClosed;
    p.pitch = mo.pitch;
    p.tailLift = mo.tail;
    p.lunge = lunge;
    p.look = mo.look;
    p.tempo = 1 / sq;
    // the body bobs on its footfalls: springy on a small runner, a heavy dip on a giant (with a limp, one side drops)
    if (walker && mo.lie < 0.5) {
      const c = Math.abs(Math.cos(mo.phase));
      const amp = L * (small ? 0.02 : m > 1.6 ? 0.008 : 0.013) * mo.stride * (1 + gait * 0.6) * (1 + load * 0.4);
      let bob = -(Math.pow(c, m > 1.4 ? 0.55 : 1) - 0.5) * amp;
      if (limp > 0) bob += Math.max(0, Math.sin(mo.phase)) * amp * 1.2 * limp;
      p.bob = bob * (1 - mo.lie * 2);
    } else p.bob = 0;
    p.steady = small ? 0.85 : 0.6;
    // breathing: slow and deep for the big ones, quick and shallow for the small, heaving after a run
    p.breathRate = (2.6 / sq) * (st === "sleep" ? 0.55 : 1) * (1 + mo.pant * 0.9);
    p.breathAmp = (st === "sleep" ? 0.02 : 0.011) * (1 + mo.pant * 0.8);
    // a turn foreshortens the body only a little (it's a solid animal swinging round, not a card
    // flipping edge-on: the narrowest it gets is ~3/4 width) + a slight dip of the head into it
    p.face = 0.74 + 0.26 * smooth(Math.abs(mo.face));
    if (turning > 0.05) p.headDown = Math.max(p.headDown, turning * 0.2);
    return mo;
  }

  /** The way it's facing on screen right now (the sign of the eased facing). */
  dirOf(dn: Dino): 1 | -1 {
    const mo = this.m.get(dn);
    if (!mo) return dn.dir;
    return mo.face > 0 ? 1 : mo.face < 0 ? -1 : dn.dir;
  }
}

const smooth = (x: number) => x * x * (3 - 2 * x);
