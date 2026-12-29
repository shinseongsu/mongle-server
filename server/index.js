import { defineServer, defineRoom, Room } from 'colyseus';
import { schema, t } from '@colyseus/schema';
import {
  CHARACTERS, CHAR_IDS, MAX_PLAYERS, SPAWNS, KILL_GOAL, MATCH_SEC, RESPAWN_SEC, TEAM_NAMES,
  PLAYER_RADIUS, projectileBlocked, mouthPos, shotDirections, resolveCircle, stepProjectile, inPuddle,
} from '../shared/game.js';

const Player = schema({
  name: t.string(),
  char: t.string(),
  team: t.int8(),
  x: t.float32(), y: t.float32(), z: t.float32(), ry: t.float32(),
  hp: t.int16(), maxHp: t.int16(),
  alive: t.boolean(),
  kills: t.int16(), deaths: t.int16(),
}, 'Player');

const BattleState = schema({
  players: t.map(Player),
  mode: t.string(),
  phase: t.string(),      // waiting | countdown | playing | ended
  timeLeft: t.float32(),
  score0: t.int16(), score1: t.int16(),
  winner: t.string(),
}, 'BattleState');

const TICK = 1 / 30;
const MIN_PLAYERS = 2;

class BattleRoom extends Room {
  maxClients = MAX_PLAYERS;

  onCreate(options = {}) {
    this.state = new BattleState();
    this.state.mode = options.mode === 'team' ? 'team' : 'ffa';
    this.state.phase = 'waiting';
    this.projectiles = [];
    this.puddles = [];
    this.nextProj = 1;
    this.meta = new Map(); // sessionId -> { lastFire, invulnUntil, lastMove }
    this.now = 0;
    this.setMetadata?.({ mode: this.state.mode });

    this.onMessage('move', (client, m) => this.onMove(client, m));
    this.onMessage('fire', (client, m) => this.onFire(client, m));
    this.onMessage('emote', (client) => {
      const meta = this.meta.get(client.sessionId), p = this.state.players.get(client.sessionId);
      if (!meta || !p?.alive || this.now - (meta.lastEmote || -9) < 2) return;
      meta.lastEmote = this.now;
      this.broadcast('emote', { o: client.sessionId });
    });
    if (process.env.DEBUG_TP) this.onMessage('tp', (client, m) => { const p = this.state.players.get(client.sessionId); if (p) { p.x = m.x; p.z = m.z; p.y = 0; } });
    this.setSimulationInterval((dtMs) => this.tick(dtMs / 1000), TICK * 1000);
  }

  onJoin(client, options = {}) {
    const p = new Player();
    p.name = String(options.name || '').trim().slice(0, 10) || `친구${Math.floor(Math.random() * 900 + 100)}`;
    p.char = CHAR_IDS.includes(options.char) ? options.char : CHAR_IDS[Math.floor(Math.random() * CHAR_IDS.length)];
    p.maxHp = CHARACTERS[p.char].hp;
    p.team = this.state.mode === 'team' ? this.pickTeam() : -1;
    p.kills = 0; p.deaths = 0;
    this.state.players.set(client.sessionId, p);
    this.meta.set(client.sessionId, { lastFire: -99, invulnUntil: 0, lastMove: this.now });
    this.respawn(client.sessionId);
  }

  onLeave(client) {
    this.state.players.delete(client.sessionId);
    this.meta.delete(client.sessionId);
    if (this.state.phase !== 'waiting' && this.state.players.size < MIN_PLAYERS) this.toWaiting();
  }

  pickTeam() {
    const c = [0, 0];
    this.state.players.forEach((p) => { if (p.team >= 0) c[p.team]++; });
    return c[0] <= c[1] ? 0 : 1;
  }

  spawnPoint(p) {
    const pts = this.state.mode === 'team' ? SPAWNS.team[p.team] : SPAWNS.ffa;
    // 적과 가장 먼 지점 선택
    let best = pts[0], bestD = -1;
    for (const s of pts) {
      let minD = Infinity;
      this.state.players.forEach((o) => {
        if (o === p || !o.alive || (p.team >= 0 && o.team === p.team)) return;
        minD = Math.min(minD, Math.hypot(o.x - s[0], o.z - s[1]));
      });
      const d = minD + Math.random() * 4;
      if (d > bestD) { bestD = d; best = s; }
    }
    return best;
  }

  respawn(id) {
    const p = this.state.players.get(id);
    if (!p) return;
    const [x, z] = this.spawnPoint(p);
    p.x = x + (Math.random() - 0.5) * 2; p.z = z + (Math.random() - 0.5) * 2; p.y = 0;
    p.ry = Math.atan2(-p.x, -p.z); // 중앙을 바라봄
    p.hp = p.maxHp; p.alive = true;
    const m = this.meta.get(id);
    if (m) { m.invulnUntil = this.now + 1.5; m.lastMove = this.now; }
    const client = this.clients.find((c) => c.sessionId === id);
    client?.send('respawn', { x: p.x, y: p.y, z: p.z, ry: p.ry });
  }

  onMove(client, m) {
    const p = this.state.players.get(client.sessionId);
    const meta = this.meta.get(client.sessionId);
    if (!p || !meta || !p.alive || !m) return;
    const x = +m.x, y = +m.y, z = +m.z, ry = +m.ry;
    if (![x, y, z, ry].every(Number.isFinite)) return;
    const el = Math.min(0.6, Math.max(TICK, this.now - meta.lastMove));
    const maxD = CHARACTERS[p.char].speed * el * 1.6 + 1.5 + (meta.knockAllow || 0);
    meta.lastMove = this.now;
    if (Math.hypot(x - p.x, z - p.z) > maxD) {
      // 비정상 이동: 서버 위치로 되돌림
      client.send('respawn', { x: p.x, y: p.y, z: p.z, ry: p.ry, soft: true });
      return;
    }
    meta.knockAllow = 0;
    const [cx, cz] = resolveCircle(x, z, PLAYER_RADIUS * 0.9, y);
    p.x = cx; p.z = cz; p.y = Math.max(0, Math.min(12, y)); p.ry = ry;
  }

  onFire(client, m) {
    const p = this.state.players.get(client.sessionId);
    const meta = this.meta.get(client.sessionId);
    if (!p || !meta || !p.alive || this.state.phase === 'ended' || !m) return;
    const a = CHARACTERS[p.char].attack;
    if (this.now - meta.lastFire < a.cd * 0.85) return;
    let aim = [+m.dx, +m.dy, +m.dz];
    const l = Math.hypot(...aim);
    if (!aim.every(Number.isFinite) || l < 0.01) return;
    aim = aim.map((v) => v / l);
    meta.lastFire = this.now;
    meta.invulnUntil = 0; // 공격하면 무적 해제
    const [ox, oy, oz] = mouthPos(p.x, p.y, p.z, p.ry, p.char);
    const shots = [];
    for (const d of shotDirections(p.char, aim)) {
      const pr = {
        id: this.nextProj++, owner: client.sessionId, team: p.team, char: p.char,
        x: ox, y: oy, z: oz, vx: d[0] * a.speed, vy: d[1] * a.speed, vz: d[2] * a.speed,
        life: a.life, hit: new Set(),
      };
      this.projectiles.push(pr);
      shots.push([pr.id, +ox.toFixed(2), +oy.toFixed(2), +oz.toFixed(2), +pr.vx.toFixed(2), +pr.vy.toFixed(2), +pr.vz.toFixed(2)]);
    }
    this.broadcast('fire', { o: client.sessionId, c: p.char, s: shots });
  }

  canHurt(pr, id, target) {
    if (id === pr.owner || !target.alive) return false;
    if (this.state.mode === 'team' && target.team === pr.team) return false;
    const m = this.meta.get(id);
    return !(m && m.invulnUntil > this.now);
  }

  damage(id, target, dmg, pr, dir) {
    if (dmg <= 0) return;
    target.hp = Math.max(0, target.hp - Math.round(dmg));
    this.broadcast('dmg', { t: id, a: pr.owner, d: Math.round(dmg), x: target.x, y: target.y + 2.2, z: target.z });
    const a = CHARACTERS[pr.char].attack;
    if (a.knock && dir) {
      const l = Math.hypot(dir[0], dir[1]) || 1;
      const kx = (dir[0] / l) * a.knock, kz = (dir[1] / l) * a.knock;
      const m = this.meta.get(id); if (m) m.knockAllow = a.knock * 0.6;
      this.clients.find((c) => c.sessionId === id)?.send('knock', { x: kx, z: kz });
    }
    if (target.hp <= 0) this.kill(id, target, pr.owner, pr.char);
  }

  kill(id, victim, killerId, char) {
    victim.alive = false;
    victim.deaths++;
    const killer = this.state.players.get(killerId);
    if (killer && killerId !== id) {
      killer.kills++;
      if (this.state.phase === 'playing' && this.state.mode === 'team') {
        if (killer.team === 0) this.state.score0++; else this.state.score1++;
      }
    }
    this.broadcast('kill', { k: killerId, v: id, c: char, x: victim.x, y: victim.y, z: victim.z });
    this.clock.setTimeout(() => this.respawn(id), RESPAWN_SEC * 1000);
    this.checkGoal();
  }

  explode(pr, x, y, z) {
    const s = CHARACTERS[pr.char].attack.splash;
    this.state.players.forEach((p, id) => {
      if (!this.canHurt(pr, id, p)) return;
      const d = Math.hypot(p.x - x, p.y + 0.9 - y, p.z - z);
      if (d < s.r + PLAYER_RADIUS) this.damage(id, p, s.dmg * (1 - 0.5 * Math.min(1, d / s.r)), pr, [p.x - x, p.z - z]);
    });
  }

  tick(dt) {
    this.now += dt;
    this.updatePhase(dt);

    const alive = [];
    for (const pr of this.projectiles) {
      const a = CHARACTERS[pr.char].attack;
      const sp = Math.hypot(pr.vx, pr.vy, pr.vz);
      const steps = Math.max(1, Math.ceil((sp * dt) / 0.4));
      const h = dt / steps;
      let done = false;
      for (let i = 0; i < steps && !done; i++) {
        stepProjectile(pr, a, h);
        pr.life -= h;
        // 플레이어 명중
        this.state.players.forEach((p, id) => {
          if (done || pr.hit.has(id) || !this.canHurt(pr, id, p)) return;
          const d = Math.hypot(p.x - pr.x, p.y + 0.9 - pr.y, p.z - pr.z);
          if (d < PLAYER_RADIUS + 0.15 + a.radius) {
            pr.hit.add(id);
            this.damage(id, p, a.dmg, pr, [pr.vx, pr.vz]);
            if (!a.pierce) done = true;
          }
        });
        if (!done && projectileBlocked(pr.x, pr.y, pr.z, a.radius)) done = true;
        if (!done && pr.life <= 0) { done = true; if (!a.endBoom) { pr.silent = true; } }
      }
      if (done) {
        if (a.splash) this.explode(pr, pr.x, pr.y, pr.z);
        if (a.puddle) this.addPuddle(pr);
        if (!pr.silent) this.broadcast('impact', { id: pr.id, c: pr.char, x: +pr.x.toFixed(2), y: +pr.y.toFixed(2), z: +pr.z.toFixed(2) });
      } else alive.push(pr);
    }
    this.projectiles = alive;
    this.tickPuddles(dt);
  }

  addPuddle(pr) {
    const s = CHARACTERS[pr.char].attack.puddle;
    const pd = { owner: pr.owner, team: pr.team, char: pr.char, x: pr.x, y: 0, z: pr.z, r: s.r, until: this.now + s.dur, acc: new Map() };
    this.puddles.push(pd);
    this.broadcast('puddle', { x: +pd.x.toFixed(2), z: +pd.z.toFixed(2), r: s.r, d: s.dur, o: pr.owner, t: pr.team, s: s.slow });
  }

  tickPuddles(dt) {
    this.puddles = this.puddles.filter((pd) => pd.until > this.now);
    for (const pd of this.puddles) {
      const s = CHARACTERS[pd.char].attack.puddle;
      this.state.players.forEach((p, id) => {
        if (!inPuddle(pd, p.x, p.y, p.z) || !this.canHurt(pd, id, p)) return;
        const v = (pd.acc.get(id) || 0) + s.dps * dt;
        if (v >= 4) { pd.acc.set(id, v - 4); this.damage(id, p, 4, pd, null); } else pd.acc.set(id, v);
      });
    }
  }

  // ---------- 경기 흐름 ----------
  updatePhase(dt) {
    const s = this.state;
    const n = s.players.size;
    if (s.phase === 'waiting') {
      if (n >= MIN_PLAYERS) { s.phase = 'countdown'; s.timeLeft = 5; }
    } else if (s.phase === 'countdown') {
      s.timeLeft -= dt;
      if (s.timeLeft <= 0) this.startMatch();
    } else if (s.phase === 'playing') {
      s.timeLeft -= dt;
      if (s.timeLeft <= 0) this.endMatch();
    } else if (s.phase === 'ended') {
      s.timeLeft -= dt;
      if (s.timeLeft <= 0) this.toWaiting();
    }
  }

  startMatch() {
    const s = this.state;
    s.phase = 'playing'; s.timeLeft = MATCH_SEC; s.score0 = 0; s.score1 = 0; s.winner = '';
    this.projectiles = []; this.puddles = [];
    s.players.forEach((p, id) => { p.kills = 0; p.deaths = 0; this.respawn(id); });
    this.broadcast('announce', { text: '경기 시작!' });
  }

  checkGoal() {
    const s = this.state;
    if (s.phase !== 'playing') return;
    const goal = KILL_GOAL[s.mode];
    if (s.mode === 'team') { if (s.score0 >= goal || s.score1 >= goal) this.endMatch(); }
    else { let hit = false; s.players.forEach((p) => { if (p.kills >= goal) hit = true; }); if (hit) this.endMatch(); }
  }

  endMatch() {
    const s = this.state;
    if (s.mode === 'team') {
      s.winner = s.score0 === s.score1 ? '무승부' : `${TEAM_NAMES[s.score0 > s.score1 ? 0 : 1]} 승리!`;
    } else {
      let best = null;
      s.players.forEach((p) => { if (!best || p.kills > best.kills || (p.kills === best.kills && p.deaths < best.deaths)) best = p; });
      s.winner = best ? `${best.name} 우승!` : '';
    }
    s.phase = 'ended'; s.timeLeft = 8;
  }

  toWaiting() {
    this.state.phase = 'waiting';
    this.state.timeLeft = 0;
  }
}

const PORT = Number(process.env.PORT || 2567);
const server = defineServer({
  rooms: { battle: defineRoom(BattleRoom).filterBy(['mode']) },
  express: (app) => { app.get('/health', (_req, res) => res.json({ ok: true })); },
});
server.listen(PORT).then(() => console.log(`🎮 몽글섬 배틀 서버: ws://localhost:${PORT}`));
