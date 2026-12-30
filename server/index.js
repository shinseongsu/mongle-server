// 몽글섬 배틀 게임 서버 (판정·점수·리스폰).
// Godot 클라이언트가 내장 WebSocketPeer로 붙을 수 있게 JSON 웹소켓 프로토콜을 쓴다.
//
// 클라 → 서버: {t:'join', kind:'quick'|'create'|'code', code, name, char, mode}
//              {t:'move', x,y,z,ry}  {t:'fire', dx,dy,dz}  {t:'emote'}
// 서버 → 클라: {t:'joined', id, room, mode} / {t:'error', msg}
//              {t:'state', ...} (20Hz 스냅샷) + 이벤트(respawn, fire, impact, dmg, kill, announce, emote)
import http from 'node:http';
import { WebSocketServer } from 'ws';
import {
  CHARACTERS, CHAR_IDS, MAX_PLAYERS, SPAWNS, KILL_GOAL, MATCH_SEC, RESPAWN_SEC, TEAM_NAMES, ATTACK,
  PLAYER_RADIUS, projectileBlocked, mouthPos, shotDirection, resolveCircle, stepProjectile,
} from '../shared/game.js';

const TICK = 1 / 30;
const SNAP_EVERY = 2; // 2틱마다 상태 전송 (15Hz)
const MIN_PLAYERS = 2;
const rooms = new Map(); // code -> Room

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do c = Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join('');
  while (rooms.has(c));
  return c;
}
const r2 = (v) => Math.round(v * 100) / 100;

class Room {
  constructor(mode) {
    this.code = newCode();
    this.mode = mode === 'team' ? 'team' : 'ffa';
    this.phase = 'waiting'; // waiting | countdown | playing | ended
    this.timeLeft = 0;
    this.score = [0, 0];
    this.winner = '';
    this.players = new Map(); // id -> player
    this.projectiles = [];
    this.timers = [];
    this.nextProj = 1;
    this.nextId = 1;
    this.now = 0;
    this.tickN = 0;
    rooms.set(this.code, this);
    this.interval = setInterval(() => this.tick(TICK), TICK * 1000);
  }

  get full() { return this.players.size >= MAX_PLAYERS; }

  send(p, msg) { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); }
  broadcast(msg) { const s = JSON.stringify(msg); for (const p of this.players.values()) if (p.ws.readyState === 1) p.ws.send(s); }
  after(sec, fn) { this.timers.push({ at: this.now + sec, fn }); }

  join(ws, opts) {
    const id = 'p' + this.nextId++;
    const char = CHAR_IDS.includes(opts.char) ? opts.char : CHAR_IDS[Math.floor(Math.random() * CHAR_IDS.length)];
    const p = {
      id, ws, char,
      name: String(opts.name || '').trim().slice(0, 10) || `친구${Math.floor(Math.random() * 900 + 100)}`,
      team: this.mode === 'team' ? this.pickTeam() : -1,
      x: 0, y: 0, z: 0, ry: 0, hp: CHARACTERS[char].hp, maxHp: CHARACTERS[char].hp, alive: true,
      kills: 0, deaths: 0, lastFire: -99, invulnUntil: 0, lastMove: this.now, lastEmote: -9,
    };
    this.players.set(id, p);
    this.send(p, { t: 'joined', id, room: this.code, mode: this.mode });
    this.respawn(p);
    this.sendState();
    return p;
  }

  leave(p) {
    this.players.delete(p.id);
    if (this.players.size === 0) { clearInterval(this.interval); rooms.delete(this.code); return; }
    if (this.phase !== 'waiting' && this.players.size < MIN_PLAYERS) this.toWaiting();
  }

  pickTeam() {
    const c = [0, 0];
    for (const p of this.players.values()) if (p.team >= 0) c[p.team]++;
    return c[0] <= c[1] ? 0 : 1;
  }

  spawnPoint(p) {
    const pts = this.mode === 'team' ? SPAWNS.team[p.team] : SPAWNS.ffa;
    let best = pts[0], bestD = -1;
    for (const s of pts) {
      let minD = Infinity;
      for (const o of this.players.values()) {
        if (o === p || !o.alive || (p.team >= 0 && o.team === p.team)) continue;
        minD = Math.min(minD, Math.hypot(o.x - s[0], o.z - s[1]));
      }
      const d = minD + Math.random() * 4;
      if (d > bestD) { bestD = d; best = s; }
    }
    return best;
  }

  respawn(p) {
    if (!this.players.has(p.id)) return;
    const [x, z] = this.spawnPoint(p);
    p.x = x + (Math.random() - 0.5) * 2; p.z = z + (Math.random() - 0.5) * 2; p.y = 0;
    p.ry = Math.atan2(-p.x, -p.z); // 중앙을 바라봄
    p.hp = p.maxHp; p.alive = true;
    p.invulnUntil = this.now + 1.5; p.lastMove = this.now;
    this.send(p, { t: 'respawn', x: p.x, y: p.y, z: p.z, ry: p.ry });
  }

  onMessage(p, m) {
    if (m.t === 'move') this.onMove(p, m);
    else if (m.t === 'fire') this.onFire(p, m);
    else if (m.t === 'emote') {
      if (!p.alive || this.now - p.lastEmote < 2) return;
      p.lastEmote = this.now;
      this.broadcast({ t: 'emote', o: p.id });
    }
  }

  onMove(p, m) {
    if (!p.alive) return;
    const x = +m.x, y = +m.y, z = +m.z, ry = +m.ry;
    if (![x, y, z, ry].every(Number.isFinite)) return;
    const el = Math.min(0.6, Math.max(TICK, this.now - p.lastMove));
    const maxD = CHARACTERS[p.char].speed * el * 1.6 + 1.5;
    p.lastMove = this.now;
    if (Math.hypot(x - p.x, z - p.z) > maxD) {
      // 비정상 이동: 서버 위치로 되돌림
      this.send(p, { t: 'respawn', x: p.x, y: p.y, z: p.z, ry: p.ry, soft: true });
      return;
    }
    const [cx, cz] = resolveCircle(x, z, PLAYER_RADIUS * 0.9, y);
    p.x = cx; p.z = cz; p.y = Math.max(0, Math.min(12, y)); p.ry = ry;
  }

  onFire(p, m) {
    if (!p.alive || this.phase === 'ended') return;
    if (this.now - p.lastFire < ATTACK.cd * 0.85) return;
    let aim = [+m.dx, +m.dy, +m.dz];
    const l = Math.hypot(...aim);
    if (!aim.every(Number.isFinite) || l < 0.01) return;
    aim = aim.map((v) => v / l);
    p.lastFire = this.now;
    p.invulnUntil = 0; // 공격하면 무적 해제
    const [ox, oy, oz] = mouthPos(p.x, p.y, p.z, p.ry, p.char);
    const d = shotDirection(aim);
    const pr = {
      id: this.nextProj++, owner: p.id, team: p.team, char: p.char,
      x: ox, y: oy, z: oz, vx: d[0] * ATTACK.speed, vy: d[1] * ATTACK.speed, vz: d[2] * ATTACK.speed, life: ATTACK.life,
    };
    this.projectiles.push(pr);
    this.broadcast({ t: 'fire', o: p.id, c: p.char, s: [pr.id, r2(ox), r2(oy), r2(oz), r2(pr.vx), r2(pr.vy), r2(pr.vz)] });
  }

  canHurt(pr, target) {
    if (target.id === pr.owner || !target.alive) return false;
    if (this.mode === 'team' && target.team === pr.team) return false;
    return !(target.invulnUntil > this.now);
  }

  damage(target, dmg, pr) {
    target.hp = Math.max(0, target.hp - dmg);
    this.broadcast({ t: 'dmg', v: target.id, a: pr.owner, d: dmg, x: r2(target.x), y: r2(target.y + 2.2), z: r2(target.z) });
    if (target.hp <= 0) this.kill(target, pr.owner, pr.char);
  }

  kill(victim, killerId, char) {
    victim.alive = false;
    victim.deaths++;
    const killer = this.players.get(killerId);
    if (killer && killer !== victim) {
      killer.kills++;
      if (this.phase === 'playing' && this.mode === 'team') this.score[killer.team]++;
    }
    this.broadcast({ t: 'kill', k: killerId, v: victim.id, c: char, x: r2(victim.x), y: r2(victim.y), z: r2(victim.z) });
    this.after(RESPAWN_SEC, () => this.respawn(victim));
    this.checkGoal();
  }

  tick(dt) {
    this.now += dt;
    this.timers = this.timers.filter((t) => (t.at <= this.now ? (t.fn(), false) : true));
    this.updatePhase(dt);

    const alive = [];
    for (const pr of this.projectiles) {
      const steps = Math.max(1, Math.ceil((ATTACK.speed * dt) / 0.4));
      const h = dt / steps;
      let done = false;
      for (let i = 0; i < steps && !done; i++) {
        stepProjectile(pr, h);
        pr.life -= h;
        for (const p of this.players.values()) {
          if (!this.canHurt(pr, p)) continue;
          if (Math.hypot(p.x - pr.x, p.y + 0.9 - pr.y, p.z - pr.z) < PLAYER_RADIUS + 0.15 + ATTACK.radius) {
            this.damage(p, ATTACK.dmg, pr);
            done = true;
            break;
          }
        }
        if (!done && (projectileBlocked(pr.x, pr.y, pr.z, ATTACK.radius) || pr.life <= 0)) done = true;
      }
      if (done) this.broadcast({ t: 'impact', id: pr.id, c: pr.char, x: r2(pr.x), y: r2(pr.y), z: r2(pr.z) });
      else alive.push(pr);
    }
    this.projectiles = alive;
    if (++this.tickN % SNAP_EVERY === 0) this.sendState();
  }

  sendState() {
    this.broadcast({
      t: 'state', mode: this.mode, phase: this.phase, timeLeft: r2(this.timeLeft), score0: this.score[0], score1: this.score[1], winner: this.winner,
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, char: p.char, team: p.team, x: r2(p.x), y: r2(p.y), z: r2(p.z), ry: r2(p.ry),
        hp: p.hp, maxHp: p.maxHp, alive: p.alive, kills: p.kills, deaths: p.deaths,
      })),
    });
  }

  // ---------- 경기 흐름 ----------
  updatePhase(dt) {
    const n = this.players.size;
    if (this.phase === 'waiting') {
      if (n >= MIN_PLAYERS) { this.phase = 'countdown'; this.timeLeft = 5; }
    } else {
      this.timeLeft -= dt;
      if (this.timeLeft > 0) return;
      if (this.phase === 'countdown') this.startMatch();
      else if (this.phase === 'playing') this.endMatch();
      else if (this.phase === 'ended') this.toWaiting();
    }
  }

  startMatch() {
    this.phase = 'playing'; this.timeLeft = MATCH_SEC; this.score = [0, 0]; this.winner = '';
    this.projectiles = [];
    for (const p of this.players.values()) { p.kills = 0; p.deaths = 0; this.respawn(p); }
    this.broadcast({ t: 'announce', text: '경기 시작!' });
  }

  checkGoal() {
    if (this.phase !== 'playing') return;
    const goal = KILL_GOAL[this.mode];
    const hit = this.mode === 'team' ? this.score.some((s) => s >= goal) : [...this.players.values()].some((p) => p.kills >= goal);
    if (hit) this.endMatch();
  }

  endMatch() {
    const [s0, s1] = this.score;
    if (this.mode === 'team') this.winner = s0 === s1 ? '무승부' : `${TEAM_NAMES[s0 > s1 ? 0 : 1]} 승리!`;
    else {
      let best = null;
      for (const p of this.players.values()) if (!best || p.kills > best.kills || (p.kills === best.kills && p.deaths < best.deaths)) best = p;
      this.winner = best ? `${best.name} 우승!` : '';
    }
    this.phase = 'ended'; this.timeLeft = 8;
  }

  toWaiting() { this.phase = 'waiting'; this.timeLeft = 0; }
}

function findRoom(m) {
  if (m.kind === 'create') return new Room(m.mode);
  if (m.kind === 'code') {
    const r = rooms.get(String(m.code || '').trim().toUpperCase());
    if (!r) throw new Error('그 방은 이미 끝났거나 없어요. 새 방을 만들어 보세요!');
    if (r.full) throw new Error('방이 꽉 찼어요 (최대 10명)');
    return r;
  }
  const mode = m.mode === 'team' ? 'team' : 'ffa';
  for (const r of rooms.values()) if (r.mode === mode && !r.full) return r;
  return new Room(mode);
}

const PORT = Number(process.env.PORT || 2567);
const server = http.createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}'); return; }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server, maxPayload: 4096 });
wss.on('connection', (ws) => {
  let room = null, me = null;
  ws.on('message', (data) => {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join') {
      if (room) return;
      try { room = findRoom(m); me = room.join(ws, m); }
      catch (e) { ws.send(JSON.stringify({ t: 'error', msg: e.message })); }
    } else if (room && me) room.onMessage(me, m);
  });
  ws.on('close', () => { if (room && me) room.leave(me); });
});
server.listen(PORT, () => console.log(`🎮 몽글섬 배틀 서버: ws://localhost:${PORT}`));
