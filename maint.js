// Maintenance crew: cleaners and technicians. Mixed into World.prototype (see npc.js).
import { DEPOT, front } from './nav.js';
import { BUMBLEBEE, WEB_SLINGER, TEA_PARTY, RIDES } from './public/activities.js';
import { PARADE_CYCLE_SECONDS } from './public/parade-motion.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const BAG = 5;
const MAX_LITTER = 60;
const PRIORITY = { rideMajor: 4, rideMinor: 3, call: 3, spill: 3, litter: 1 };

export const RIDE_DEFS = {
  wheel: { name: 'Megasaurus', x: RIDES.wheel.x, z: RIDES.wheel.z, cycleSeconds: 42, inspectionEvery: 3, drillEvery: 5, inspectionSeconds: 6, drillSeconds: 4 },
  carousel: { name: 'Prehistoric Parade', x: RIDES.carousel.x, z: RIDES.carousel.z, cycleSeconds: PARADE_CYCLE_SECONDS, inspectionEvery: 3, drillEvery: 5, inspectionSeconds: 6, drillSeconds: 4 },
  bumblebee: { name: 'Flight of the Bumblebee', x: RIDES.bumblebee.x, z: RIDES.bumblebee.z, cycleSeconds: BUMBLEBEE.cycleSeconds, inspectionEvery: 3, drillEvery: 5, inspectionSeconds: 6, drillSeconds: 4 },
  webSlinger: { name: 'Web Slinger', x: RIDES.webSlinger.x, z: RIDES.webSlinger.z, cycleSeconds: WEB_SLINGER.cycleSeconds, inspectionEvery: 3, drillEvery: 5, inspectionSeconds: 6, drillSeconds: 4 },
  teaParty: { name: 'Tea Party', x: RIDES.teaParty.x, z: RIDES.teaParty.z, cycleSeconds: TEA_PARTY.cycleSeconds, inspectionEvery: 3, drillEvery: 5, inspectionSeconds: 6, drillSeconds: 4 }
};

export const maintMethods = {
  initMaintenance() {
    this.litter = []; this.nextLitter = 1;
    this.rides = Object.fromEntries(Object.entries(RIDE_DEFS).map(([k, d]) => [k, {
      key: k, ...d, state: 'ok', major: false, wear: 0, phase: 'loading', cycle: 0, timer: 0, checks: [], checkIndex: 0, stopId: 0
    }]));
    this.rides.teaParty.cups = Array.from({ length: TEA_PARTY.cars }, () => ({ angle: 0, speed: 0 }));
    this.cleanT = 0; this.maintStatusT = 45;
    for (const key of Object.keys(this.rides)) {
      this.spawnRideOperator(key, 0);
      this.spawnRideOperator(key, 1);
    }
    this.spawn('maintenance', 'technician'); this.spawn('maintenance', 'technician');
    this.spawn('maintenance', 'cleaner'); this.spawn('maintenance', 'cleaner');
  },

  spawnRideOperator(rideKey, index) {
    const n = this.spawn('operator', 'ride');
    const ride = this.rides[rideKey];
    n.rideKey = rideKey; n.operatorIndex = index;
    n.x = ride.x + (index === 0 ? -2.5 : 2.5); n.z = ride.z + (rideKey === 'teaParty' ? 2.8 : 1.5);
    n.tx = n.x; n.tz = n.z; n.state = 'attend'; n.wait = 0;
    return n;
  },

  availableRideOperators(rideKey) {
    return this.npcs.filter(n => n.role === 'operator' && n.rideKey === rideKey && !n.down)
      .sort((a, b) => a.operatorIndex - b.operatorIndex);
  },

  rideOperator(n) {
    const ride = this.rides[n.rideKey];
    const checking = ride.phase === 'checking' && ride.checks[ride.checkIndex]?.operatorId === n.id;
    n.state = checking ? 'work' : 'attend';
    const staffed = this.availableRideOperators(n.rideKey).length >= 2;
    const stage = `${ride.phase}:${ride.checkIndex}:${ride.cycle}:${ride.stopId}:${staffed}`;
    if (n.operatorStage === stage) return;
    n.operatorStage = stage;
    const messages = {
      loading: staffed ? 'Boarding is open. Please take a seat and follow the attendant.' : 'Boarding is on hold until two operators are available.',
      checking: checking ? 'Checking every occupied restraint before dispatch.' : 'Stand by while the other operator completes the restraint check.',
      running: 'Cycle dispatched. Stay seated until we signal it is safe to exit.',
      unloading: 'Cycle complete. Please exit carefully; we are here to assist.',
      inspection: 'Ride closed for a scheduled maintenance inspection.',
      drill: 'Safety drill: rehearsing ride stop, guest evacuation and radio coordination.',
      stopped: 'Ride stopped. Please stay clear while staff respond.'
    };
    if (messages[ride.phase]) this.speak(n, messages[ride.phase]);
    if (ride.phase === 'stopped' && n.lastEmergencyReport !== ride.stopId) {
      n.lastEmergencyReport = ride.stopId;
      this.radio(n.name, `The ${ride.name} is secured. I am coordinating with park management, security and maintenance.`);
    }
  },

  rideOperations(dt) {
    const tea = this.rides.teaParty;
    for (let i = 0; i < tea.cups.length; i++) {
      const cup = tea.cups[i];
      const riders = [...this.players.values()].filter(p => p.ride === 'teaParty' && Math.floor(p.rideSeat / TEA_PARTY.seatsPerCar) === i);
      const input = tea.state === 'ok' && tea.phase === 'running' && riders.length
        ? riders.reduce((sum, p) => sum + (Date.now() - (p.teaSteerAt || 0) < 500 && !p.down ? p.teaSteer : 0), 0) / riders.length : 0;
      const target = input * 1.4;
      const step = Math.min(1, dt * 2);
      cup.speed += (target - cup.speed) * step;
      const speedLimit = 1.4 * Math.min(1, Math.max(0, (tea.timer - dt) / 2));
      cup.speed = Math.max(-speedLimit, Math.min(speedLimit, cup.speed));
      if (tea.phase !== 'running' || tea.state !== 'ok') cup.speed = 0;
      cup.angle = (cup.angle + cup.speed * dt) % (Math.PI * 2);
    }
    for (const ride of Object.values(this.rides)) {
      if (ride.state !== 'ok') { ride.phase = 'stopped'; continue; }
      const riders = [...this.players.values()].filter(p => p.ride === ride.key);
      const operators = this.availableRideOperators(ride.key);
      if (ride.phase === 'running' && operators.length < 2) {
        this.radio('Ride Control', `The ${ride.name} is stopping because two operators are no longer available.`);
        this.emergencyRideStop(ride.key, null);
        continue;
      }
      if (ride.phase === 'loading') {
        if (!riders.length) { ride.timer = 0; ride.checks = []; ride.checkIndex = 0; continue; }
        if (operators.length < 2) continue;
        ride.timer = Math.max(0, ride.timer - dt);
        if (ride.timer === 0) {
          ride.phase = 'checking'; ride.checks = []; ride.checkIndex = 0;
          ride.timer = Math.min(5, Math.max(1, riders.length * 0.4));
          this.radio('Ride Control', `Boarding closed for the ${ride.name}; two operators are checking every occupied restraint.`);
        }
      } else if (ride.phase === 'checking') {
        if (!riders.length) {
          ride.phase = 'loading'; ride.timer = 0; ride.checks = []; ride.checkIndex = 0;
          continue;
        }
        if (operators.length < 2) {
          if (!ride.staffHoldReported) {
            ride.staffHoldReported = true;
            this.radio('Ride Control', `Dispatch held: the ${ride.name} needs two available, different operators to complete restraint checks.`);
          }
          continue;
        }
        ride.staffHoldReported = false;
        ride.timer -= dt;
        if (ride.timer > 0) continue;
        const operator = operators[ride.checkIndex];
        const seats = riders.map(p => p.rideSeat).sort((a, b) => a - b);
        if (ride.checkIndex === 0) riders.forEach(p => { p.restraintLocked = true; });
        riders.filter(p => p.restraintLocked).forEach(p => {
          p.restraintChecks = [...new Set([...(p.restraintChecks || []), operator.id])];
        });
        ride.checks.push({ operatorId: operator.id, operatorName: operator.name, cycle: ride.cycle + 1, seats });
        this.radio(operator.name, `Restraint check ${ride.checks.length}/2 complete on the ${ride.name}; all ${riders.length} occupied seat(s) checked.`);
        if (ride.checks.length < 2) {
          ride.checkIndex = 1;
          ride.timer = Math.min(5, Math.max(1, riders.length * 0.4));
        } else if (ride.checks[0].operatorId !== ride.checks[1].operatorId
          && ride.checks.every(check => check.seats.length === seats.length && check.seats.every((seat, index) => seat === seats[index]))
          && riders.every(p => p.restraintLocked && ride.checks.every(check => p.restraintChecks.includes(check.operatorId)))) {
          ride.phase = 'running'; ride.cycle++; ride.timer = ride.cycleSeconds;
          this.radio('Ride Control', `Both independent restraint checks are complete. The ${ride.name} is dispatched for cycle ${ride.cycle}.`);
        } else {
          this.radio('Ride Control', `Dispatch held on the ${ride.name}: an occupied restraint or independent check needs verification. Repeating both checks.`);
          ride.checks = []; ride.checkIndex = 0;
          ride.timer = Math.min(5, Math.max(1, riders.length * 0.4));
        }
      } else if (ride.phase === 'running') {
        ride.timer = Math.max(0, ride.timer - dt);
        if (ride.timer === 0) {
          ride.phase = 'unloading'; ride.timer = 3;
          this.radio('Ride Control', `The ${ride.name} cycle is complete. Operators are assisting guests to disembark.`);
        }
      } else if (ride.phase === 'unloading') {
        ride.timer = Math.max(0, ride.timer - dt);
        if (ride.timer === 0) {
          ride.checks = []; ride.checkIndex = 0;
          ride.pendingDrill = ride.cycle % ride.drillEvery === 0;
          if (ride.cycle % ride.inspectionEvery === 0) {
            ride.phase = 'inspection'; ride.inspectionTechId = null; ride.inspectionStarted = false; ride.timer = 0;
            this.radio('Park Management', `Scheduled inspection due on the ${ride.name}; boarding remains closed until maintenance signs off.`);
          } else if (ride.pendingDrill) this.startRideDrill(ride);
          else ride.phase = 'loading';
        }
      } else if (ride.phase === 'inspection') {
        let inspector = this.npcs.find(n => n.id === ride.inspectionTechId);
        if (!inspector || inspector.down) {
          if (inspector) { delete inspector.rideInspectionKey; inspector.state = 'idle'; }
          inspector = this.npcs.find(n => n.role === 'maintenance' && n.duty === 'technician' && !n.down && !n.task && !n.rideInspectionKey && ['idle', 'walk'].includes(n.state));
          if (!inspector) {
            if (!ride.inspectionHoldReported) {
              ride.inspectionHoldReported = true;
              this.radio('Ride Control', `The ${ride.name} remains closed until a maintenance technician is available for its scheduled inspection.`);
            }
            continue;
          }
          ride.inspectionTechId = inspector.id; inspector.rideInspectionKey = ride.key; ride.inspectionStarted = false;
          const target = { x: ride.x + 4, z: ride.z + 2 };
          this.goTo(inspector, target.x, target.z);
        }
        ride.inspectionHoldReported = false;
        const target = { x: ride.x + 4, z: ride.z + 2 };
        if (!this.reached(inspector, target, 1.3)) { this.goTo(inspector, target.x, target.z); continue; }
        if (!ride.inspectionStarted) {
          ride.inspectionStarted = true; ride.timer = ride.inspectionSeconds;
          this.radio(inspector.name, `Starting the scheduled mechanical and safety inspection of the ${ride.name}.`);
        }
        ride.timer = Math.max(0, ride.timer - dt);
        if (ride.timer === 0) {
          delete inspector.rideInspectionKey; inspector.state = 'idle'; inspector.wait = 1;
          ride.inspectionTechId = null; ride.inspectionStarted = false;
          this.radio(inspector.name, `Scheduled inspection complete; the ${ride.name} passed and is ready for its next operating checks.`);
          this.radio('Park Management', `Maintenance signed off the ${ride.name}; boarding may resume.`);
          if (ride.pendingDrill) this.startRideDrill(ride);
          else ride.phase = 'loading';
        }
      } else if (ride.phase === 'drill') {
        ride.timer = Math.max(0, ride.timer - dt);
        if (ride.timer === 0) {
          ride.phase = 'loading'; ride.pendingDrill = false;
          this.radio('Park Management', `The ${ride.name} safety drill is complete; staff confirmed the stop, evacuation and communication steps.`);
        }
      }
    }
  },

  startRideDrill(ride) {
    ride.phase = 'drill'; ride.timer = ride.drillSeconds; ride.drillCount = (ride.drillCount || 0) + 1;
    this.radio('Park Management', `Scheduled safety drill on the ${ride.name}: operators rehearse emergency stop, guest assistance and responder coordination.`);
    this.radio('Ride Control', `Drill ${ride.drillCount} started on the ${ride.name}; confirm stop, evacuation and radio procedures.`);
    this.radio('Dispatch', `Safety drill at the ${ride.name}; this is a simulation, no guest emergency reported.`);
    this.addIncident({ kind: 'hazard', drill: true, x: ride.x, z: ride.z, ride, t: Infinity, hold: () => ride.phase === 'drill' });
  },

  rideInspector(n) {
    const ride = this.rides[n.rideInspectionKey];
    if (!ride || ride.phase !== 'inspection' || ride.inspectionTechId !== n.id) {
      delete n.rideInspectionKey;
      if (n.state === 'respond' || n.state === 'work') n.state = 'idle';
      return;
    }
    const target = { x: ride.x + 4, z: ride.z + 2 };
    if (this.reached(n, target, 1.3)) { n.state = 'work'; this.face(n, ride); }
    else { n.state = 'respond'; this.goTo(n, target.x, target.z); }
  },

  emergencyRideStop(rideKey, guest) {
    const ride = this.rides[rideKey];
    if (!ride || ride.state !== 'ok') return;
    ride.state = 'fault'; ride.major = false; ride.phase = 'stopped'; ride.timer = 0; ride.checks = []; ride.stopId++;
    if (ride.cups) ride.cups.forEach(cup => { cup.speed = 0; });
    this.radio('Ride Control', `Emergency stop on the ${ride.name}: park staff are responding; medical and maintenance teams notified.`);
    this.radio('Park Management', `${guest ? guest.name : 'Ride Control'} triggered an emergency stop on the ${ride.name}; responders are being coordinated.`);
    if (guest) this.radio(guest.name, `Emergency stop confirmed on the ${ride.name}. Stay clear while staff respond.`);
    this.addIncident({ kind: 'hazard', major: false, x: ride.x, z: ride.z, ref: null, hold: () => ride.state === 'fault', t: Infinity, ride });
  },

  requestRideAssistance(rideKey, guest) {
    const ride = this.rides[rideKey];
    if (!ride) return false;
    const operator = this.npcs
      .filter(n => n.role === 'operator' && n.rideKey === rideKey && !n.down)
      .sort((a, b) => Math.hypot(a.x - guest.x, a.z - guest.z) - Math.hypot(b.x - guest.x, b.z - guest.z))[0];
    this.radio(guest.name, `Requesting boarding or accessibility assistance at the ${ride.name}.`);
    if (!operator) {
      this.radio('Ride Control', `No operator is currently available at the ${ride.name}; assistance cannot be provided yet.`);
      return false;
    }
    this.radio('Ride Control', `${guest.name} requested assistance at the ${ride.name}; an operator will help at the accessible boarding gate.`);
    operator.cool = 0;
    this.speak(operator, 'I can help with boarding or disembarking. Please wait at the wide, step-free gate.');
    return true;
  },

  dropLitter(x, z, type = 0) {
    if (this.litter.length >= MAX_LITTER) return null;
    const it = { id: this.nextLitter++, x, z, type, hue: Math.floor(rnd(0, 360)), seen: false };
    this.litter.push(it); return it;
  },

  cleanliness() {
    const l = this.litter.filter(i => i.type === 0).length, s = this.litter.length - l;
    return Math.max(0, Math.round(100 - l * 2 - s * 5));
  },

  maintAction(p, act) {
    if (act === 'litter') {
      if ((p.litterT || 0) > Date.now()) return;
      p.litterT = Date.now() + 2000; return this.dropLitter(p.x, p.z);
    } else if (act === 'maint' && !p.maintCall) {
      p.maintCall = true;
      this.radio('Dispatch', `Guest ${p.name} requests maintenance near ${this.place(p.x, p.z)}.`);
    }
  },

  // random wear, spills, litter, slipping, ride faults
  maintWorld(dt, visitors) {
    const rain = this.weather === 'rain';
    this.rideCrowd = visitors;
    if (this.litter.length < MAX_LITTER && visitors.length) {
      const v = pick(visitors);
      if (v.state === 'walk' && !v.down && Math.random() < dt * (rain ? 0.05 : 0.12)) this.dropLitter(v.x, v.z, 0);
      if (Math.random() < dt * (rain ? 0.06 : 0.015)) this.dropLitter(v.x + rnd(-1, 1), v.z + rnd(-1, 1), 1); // puddles/spills
    }
    // players slip on spills (minor injury); the medic system handles the rest
    for (const p of this.players.values()) {
      if (p.down || p.hurt || p.hospUntil) continue;
      const s = this.litter.find(i => i.type === 1 && !i.slipped && Math.hypot(i.x - p.x, i.z - p.z) < 0.9);
      if (s) {
        p.hurt = true; p.sev = 'minor'; p.cause = 'slip'; p.reported = true; p.downT = 0;
        this.emit({ t: 'hurt', id: p.id, v: true });
        this.radio('Dispatch', `Guest ${p.name} slipped on a spill near ${this.place(p.x, p.z)}. First aid and cleanup needed.`);
        s.seen = true; s.slipped = true;
      }
    }
    // ride faults: more likely with crowds nearby and when nobody is servicing
    for (const r of Object.values(this.rides)) {
      if (r.state !== 'ok') continue;
      const crowd = this.npcs.filter(n => n.role === 'visitor' && dist(n, r) < 14).length;
      if (Math.random() < dt * (0.002 + crowd * 0.0008)) {
        r.state = 'fault'; r.major = Math.random() < 0.3; r.fixT = 0; r.stopId++;
        r.phase = 'stopped'; r.timer = 0;
        this.radio('Ride Control', `${r.major ? 'MAJOR FAULT' : 'Fault'} on the ${r.name}${r.major ? ', smoke detected. Evacuate the area!' : '. Ride stopped.'}`);
        this.radio('Park Management', `Ride fault reported on the ${r.name}; dispatch held while operators secure the area.`);
        this.addIncident({ kind: 'hazard', major: r.major, x: r.x, z: r.z, ref: null, hold: () => r.state === 'fault', t: Infinity, ride: r });
      }
    }
    // staffing adapts to how messy the park is
    const mess = this.litter.length + this.litter.filter(i => i.type === 1).length * 2;
    const want = 2 + (mess > 20 ? 1 : 0) + (mess > 40 ? 1 : 0);
    const cleaners = this.npcs.filter(n => n.duty === 'cleaner');
    if (cleaners.length < want) this.spawn('maintenance', 'cleaner');
    else if (cleaners.length > want) {
      const x = cleaners.reverse().find(c => !c.task && c.state !== 'work' && !c.haulId);
      if (x) this.npcs.splice(this.npcs.indexOf(x), 1);
    }
    this.cleanT -= dt;
    if (this.cleanT <= 0) { this.cleanT = 0.5; this.clean = this.cleanliness(); }
    this.maintStatusT -= dt;
    if (this.maintStatusT <= 0) {
      this.maintStatusT = 60;
      const m = this.npcs.find(n => n.duty === 'technician');
      if (m) this.radio(m.name, `Maintenance status: cleanliness ${this.cleanliness()}%, ${this.litter.length} item(s) outstanding, rides ${Object.values(this.rides).map(r => r.name + ' ' + (r.state === 'ok' ? r.phase : 'FAULT')).join(', ')}.`);
    }
  },

  workRange() { return this.clock < 360 || this.clock > 1200 ? 12 : this.weather === 'rain' ? 14 : 20; },

  maintenance(n, dt) {
    const home = front(DEPOT, 9);
    n.bag = n.bag || 0;
    const isTech = n.duty === 'technician';
    if ((n.state === 'fetch' || n.state === 'haul') && this.haulStep(n)) return;
    const cur = n.task;
    const stillNeeded = t => !t ? false
      : t.type === 'ride' ? t.e.state === 'fault'
      : t.type === 'call' ? t.e.maintCall && this.players.has(t.e.id)
      : this.litter.includes(t.e);
    if (cur && !stillNeeded(cur)) { n.task = null; if (n.state === 'work' || n.state === 'respond') n.state = 'idle'; }

    if (n.state === 'work' && n.task) {
      n.wait -= dt; this.face(n, n.task.e);
      if (n.wait <= 0) this.finishTask(n);
      return;
    }
    if (n.state === 'dump') {
      this.goTo(n, home[0], home[1]);
      if (n.arrived) {
        n.wait = (n.wait || 2) - dt;
        if (n.wait <= 0) { this.radio(n.name, `Emptied ${n.bag} bag(s) at the ${DEPOT.name}.`); n.bag = 0; n.state = 'idle'; n.wait = 0; }
      } else n.wait = 2;
      return;
    }

    // detect tasks: rides are monitored remotely; litter and calls need line of sight or a report
    const range = this.workRange();
    const tasks = [];
    if (isTech) for (const r of Object.values(this.rides)) if (r.state === 'fault') tasks.push({ type: 'ride', e: r, x: r.x, z: r.z, pr: r.major ? PRIORITY.rideMajor : PRIORITY.rideMinor });
    for (const p of this.players.values()) if (p.maintCall && !p.down) tasks.push({ type: 'call', e: p, x: p.x, z: p.z, pr: PRIORITY.call });
    for (const it of this.litter) {
      if (isTech && it.type === 0) continue; // technicians handle spills (safety) but not litter
      if (!(it.seen || dist(n, it) < range)) continue;
      tasks.push({ type: it.type === 1 ? 'spill' : 'litter', e: it, x: it.x, z: it.z, pr: it.type === 1 ? PRIORITY.spill : PRIORITY.litter });
    }
    const claims = new Map();
    this.npcs.forEach(m => { if (m.role === 'maintenance' && m !== n && m.task) claims.set(m.task.e, (claims.get(m.task.e) || 0) + 1); });
    const open = tasks.filter(t => (claims.get(t.e) || 0) < (t.type === 'ride' && t.e.major ? 2 : 1));
    open.sort((a, b) => (b.pr - a.pr) || dist(n, a) - dist(n, b));

    const mine = n.task && open.find(x => x.e === n.task.e);
    const t = mine && !(open[0].pr > mine.pr) ? mine : open[0];
    if (t && !isTech && n.bag >= BAG && t.type !== 'call') { n.state = 'dump'; n.wait = 2; this.radio(n.name, 'Bag full, heading to the depot.'); return; }
    if (t) {
      if (!n.task || n.task.e !== t.e) {
        n.task = t;
        const backup = (claims.get(t.e) || 0) > 0;
        if (t.type === 'ride') this.radio(n.name, backup ? `Backing up on the ${t.e.name}.` : `On my way to the ${t.e.name}${t.e.major ? ', code red' : ''}.`);
        else if (t.type === 'call') this.radio(n.name, `Heading to guest ${t.e.name} near ${this.place(t.x, t.z)}.`);
        else if (t.type === 'spill') this.radio(n.name, `Spill near ${this.place(t.x, t.z)}, cleaning it up.`);
      }
      n.state = 'respond';
      const [gx, gz] = t.type === 'ride' ? [t.e.x, t.e.z] : [t.x, t.z];
      this.goTo(n, gx, gz);
      if (this.reached(n, { x: gx, z: gz }, t.type === 'ride' ? 3 : 1.2)) {
        n.state = 'work';
        const helpers = (claims.get(t.e) || 0) + 1;
        n.wait = t.type === 'ride' ? (t.e.major ? 14 : 7) / helpers : t.type === 'spill' ? 3 : t.type === 'call' ? 3 : 1.5;
        if (t.type === 'call') { this.face(n, t.e); this.speak(n, `Hi ${t.e.name}, how can I help?`); }
        else if (t.type === 'ride') this.speak(n, 'Inspecting the fault.');
      }
      return;
    }
    n.task = null;
    if (n.state === 'respond') { n.state = 'idle'; n.wait = 0; }
    if (!isTech && n.bag < BAG && n.wait <= 0 && this.findStray(n)) return;
    if (!isTech && n.bag >= 3 && n.state !== 'dump') { n.state = 'dump'; n.wait = 2; return; }

    // routine: technicians inspect rides (rest at the depot at night), cleaners sweep the walkways
    n.wait -= dt;
    if (n.state === 'walk' && !n.arrived) return;
    if (n.state === 'walk' && n.arrived) { n.state = 'idle'; n.wait = rnd(2, 5); if (n.cool <= 0) { this.speak(n, isTech ? pick(['Checking the bolts.', 'All looks good here.']) : pick(['Keep the park tidy!', this.weather === 'rain' ? 'Mopping up the wet spots.' : 'Sweeping up.'])); n.cool = 12; } return; }
    if (n.wait <= 0) {
      n.state = 'walk'; n.arrived = false;
      const night = this.clock < 360 || this.clock > 1200;
      if (isTech) { const r = night ? null : pick(Object.values(this.rides)); if (r) this.goTo(n, r.x + rnd(-2, 2), r.z + rnd(-2, 2)); else this.goTo(n, home[0], home[1]); }
      else { n.pi = (n.pi + 1) % 6; const a = (n.pi + (n.id % 2) * 3) / 6 * Math.PI * 2; this.goTo(n, Math.cos(a) * 12, Math.sin(a) * 12); }
      n.wait = rnd(4, 8);
    } else if (n.state !== 'walk') n.state = 'idle';
  },

  finishTask(n) {
    const t = n.task; if (!t) return;
    const e = t.e;
    if (t.type === 'litter') { this.litter.splice(this.litter.indexOf(e), 1); n.bag++; }
    else if (t.type === 'spill') { this.litter.splice(this.litter.indexOf(e), 1); this.radio(n.name, `Spill near ${this.place(t.x, t.z)} cleaned.`); }
    else if (t.type === 'call') {
      e.maintCall = false;
      const near = this.litter.filter(i => Math.hypot(i.x - e.x, i.z - e.z) < 6);
      near.forEach(i => { this.litter.splice(this.litter.indexOf(i), 1); if (i.type === 0) n.bag++; });
      this.speak(n, near.length ? 'All sorted, enjoy!' : 'Nothing wrong here. Let us know if anything comes up!');
      this.radio(n.name, `Assisted ${e.name}${near.length ? `, cleared ${near.length} item(s)` : ''}.`);
    } else if (t.type === 'ride') {
      e.state = 'ok'; e.major = false; e.phase = 'loading'; e.timer = 0; e.checks = []; e.checkIndex = 0;
      if (e.inspectionTechId) {
        const inspector = this.npcs.find(npc => npc.id === e.inspectionTechId);
        if (inspector) { delete inspector.rideInspectionKey; inspector.state = 'idle'; }
      }
      e.inspectionTechId = null; e.inspectionStarted = false; e.pendingDrill = false;
      this.speak(n, 'Fixed and tested.');
      this.radio(n.name, `The ${e.name} is repaired and back in service.`);
      this.radio('Ride Control', `${e.name[0].toUpperCase() + e.name.slice(1)} reopened to guests.`);
    }
    n.task = null; n.state = 'idle'; n.wait = 0.5;
  },

  maintSnapshot() {
    return {
      l: this.litter.map(i => [i.id, +i.x.toFixed(1), +i.z.toFixed(1), i.type, i.hue]),
      r: Object.values(this.rides).map(ride => ride.state === 'ok' ? 0 : ride.major ? 2 : 1),
      ops: Object.fromEntries(Object.entries(this.rides).map(([key, ride]) => {
        const riders = [...this.players.values()].filter(p => p.ride === key);
        return [key, {
          phase: ride.phase, cycle: ride.cycle, timer: Math.ceil(ride.timer), checks: ride.checks.map(c => c.operatorName),
          staffed: this.availableRideOperators(key).length >= 2,
          ...(['carousel', 'bumblebee', 'webSlinger', 'teaParty'].includes(key) && ride.phase === 'running' ? { elapsed: ride.cycleSeconds - ride.timer } : {}),
          ...(key === 'teaParty' ? { cups: ride.cups.map(cup => ({ ...cup })) } : {}),
          seats: riders.map(p => p.rideSeat), lockedSeats: riders.filter(p => p.restraintLocked).map(p => p.rideSeat)
        }];
      })),
      cl: this.clean ?? 100
    };
  }
};
