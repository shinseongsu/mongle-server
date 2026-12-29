// 서버와 클라이언트가 함께 쓰는 게임 데이터: 캐릭터 능력치, 맵, 충돌 판정.

export const MAX_PLAYERS = 10;
export const ARENA = 46; // 맵 절반 크기 (-46 ~ 46)
export const PLAYER_RADIUS = 0.75;
export const GRAVITY = 26;
export const JUMP_V = 10;
export const RESPAWN_SEC = 3;
export const MATCH_SEC = 180;
export const KILL_GOAL = { ffa: 15, team: 30 };
export const TEAM_NAMES = ['빨강팀', '파랑팀'];
export const TEAM_COLORS = ['#ff6b6b', '#4dabf7'];

// attack: 입에서 발사되는 공격 정의
//  count/spread: 부채꼴 발사, jitter: 랜덤 흔들림, lift: 위로 띄우는 정도(포물선)
//  splash: 폭발 범위 피해, knock: 넉백, pierce: 관통
export const CHARACTERS = {
  goyang: {
    name: '고양고양이', region: '고양시', hp: 100, speed: 7.6, mouthY: 1.16,
    desc: '털뭉치를 따다닥 연사하는 하얀 고양이',
    attack: { name: '냥냥 연사', cd: 0.12, count: 1, spread: 0, jitter: 0.06, speed: 36, life: 0.55, dmg: 6, radius: 0.22 },
  },
  suwon: {
    name: '수원이', region: '수원시', hp: 110, speed: 7.2, mouthY: 1.38,
    desc: '개굴! 물대포로 상대를 밀어내는 개구리',
    attack: { name: '개굴 물대포', cd: 0.28, count: 1, spread: 0, jitter: 0.02, speed: 28, life: 0.8, dmg: 15, radius: 0.45, knock: 9 },
  },
  joayong: {
    name: '조아용', region: '용인시', hp: 110, speed: 7.2, mouthY: 1.18,
    desc: '가까이서 불을 뿜는 아기 용',
    attack: { name: '용의 브레스', cd: 0.14, count: 3, spread: 0.34, jitter: 0.08, speed: 18, life: 0.45, dmg: 4, radius: 0.5 },
  },
  podong: {
    name: '포동이', region: '안양시', hp: 100, speed: 7.0, mouthY: 1.07,
    desc: '포도알을 퉤! 뱉어 터뜨리는 포도송이',
    attack: { name: '포도알 폭탄', cd: 0.9, count: 1, spread: 0, jitter: 0, speed: 21, life: 2.5, dmg: 8, radius: 0.4, gravity: 22, lift: 0.35, splash: { r: 3.2, dmg: 36 } },
  },
  bonggong: {
    name: '봉공이', region: '경기도', hp: 100, speed: 7.4, mouthY: 1.19,
    desc: '입김으로 번개구름을 불어 보내는 경기도 대표',
    attack: { name: '구름 폭탄', cd: 0.95, count: 1, spread: 0, jitter: 0, speed: 13, life: 1.2, dmg: 0, radius: 0.6, splash: { r: 3.8, dmg: 38 }, endBoom: true },
  },
  koriyo: {
    name: '코리요', region: '화성시', hp: 90, speed: 7.6, mouthY: 1.15,
    desc: '입에서 레이저를 쏘는 화성의 저격수',
    attack: { name: '코리요 빔', cd: 0.75, count: 1, spread: 0, jitter: 0, speed: 75, life: 0.6, dmg: 30, radius: 0.28, pierce: true },
  },
  yeoju: {
    name: '여주뭉치', region: '여주시', hp: 160, speed: 6.8, mouthY: 1.33,
    desc: '포효 충격파로 주변을 날려버리는 이끼 뭉치',
    attack: { name: '뭉치 충격파', cd: 0.85, count: 1, spread: 0, jitter: 0, speed: 15, life: 0.46, dmg: 32, radius: 1.6, knock: 7, pierce: true },
  },
  kkasan: {
    name: '까산이', region: '오산시', hp: 100, speed: 7.4, mouthY: 1.07,
    desc: '깃털을 다섯 갈래로 뱉는 까마귀',
    attack: { name: '깃털 산탄', cd: 0.7, count: 5, spread: 0.5, jitter: 0.04, speed: 28, life: 0.45, dmg: 7, radius: 0.3 },
  },
  danggeun: {
    name: '당근이', region: '당근', hp: 100, speed: 7.4, mouthY: 0.95,
    desc: '점점 빨라지는 당근 미사일을 쏘는 동네 당근',
    attack: { name: '당근 미사일', cd: 0.6, count: 1, spread: 0, jitter: 0.02, speed: 12, accel: 55, maxSpeed: 42, life: 1.0, dmg: 14, radius: 0.3, splash: { r: 2.0, dmg: 14 } },
  },
  choonsik: {
    name: '춘식이', region: '카카오', hp: 130, speed: 6.8, mouthY: 1.02,
    desc: '군고구마를 데굴데굴 굴려 보내는 통통한 고양이',
    attack: { name: '군고구마 데굴', cd: 0.8, count: 1, spread: 0, jitter: 0, speed: 19, life: 2.0, dmg: 28, radius: 0.45, gravity: 24, lift: 0.22, bounce: 0.62, knock: 4 },
  },
  goodoil: {
    name: '구도일', region: 'S-OIL', hp: 105, speed: 7.2, mouthY: 0.99,
    desc: '기름 웅덩이로 상대를 미끄러지게 하는 기름방울',
    attack: { name: '기름 웅덩이', cd: 1.0, count: 1, spread: 0, jitter: 0, speed: 20, life: 2.5, dmg: 12, radius: 0.4, gravity: 22, lift: 0.3, puddle: { r: 3.0, dur: 4, dps: 12, slow: 0.45 } },
  },
  kodee: {
    name: 'Kodee', region: 'Kotlin', hp: 95, speed: 7.8, mouthY: 1.06,
    desc: '공중에서 suspend 했다가 resume 하는 코루틴 탄',
    attack: { name: '코루틴 suspend', cd: 0.5, count: 1, spread: 0, jitter: 0.01, speed: 22, life: 1.1, dmg: 20, radius: 0.32, suspend: { at: 0.18, dur: 0.3, boost: 2.2 } },
  },
};
export const CHAR_IDS = Object.keys(CHARACTERS);

// ---------- 맵 (팀전 공정성을 위해 z축 대칭) ----------
const HALF = [
  { t: 'box', x: -14, z: 24, w: 6, d: 5, h: 4.2, kind: 'house' },
  { t: 'box', x: 16, z: 20, w: 5, d: 6, h: 4.2, kind: 'house' },
  { t: 'box', x: 0, z: 30, w: 9, d: 1.4, h: 1.6, kind: 'wall' },
  { t: 'box', x: -26, z: 6, w: 1.4, d: 8, h: 1.6, kind: 'wall' },
  { t: 'box', x: 30, z: 26, w: 4, d: 4, h: 2.4, kind: 'crate' },
  { t: 'circle', x: -30, z: 16, r: 2.0, h: 6, kind: 'tree' },
  { t: 'circle', x: 27, z: 9, r: 2.2, h: 2.4, kind: 'rock' },
  { t: 'circle', x: -8, z: 14, r: 1.4, h: 1.8, kind: 'rock' },
  { t: 'circle', x: 7, z: 11, r: 1.2, h: 6, kind: 'tree' },
  { t: 'circle', x: -33, z: 34, r: 1.6, h: 6, kind: 'tree' },
  { t: 'circle', x: 34, z: 38, r: 1.6, h: 6, kind: 'tree' },
  { t: 'circle', x: -20, z: 38, r: 1.2, h: 1.6, kind: 'rock' },
  { t: 'circle', x: 22, z: 40, r: 1.3, h: 6, kind: 'tree' },
  { t: 'circle', x: -38, z: 22, r: 1.3, h: 1.6, kind: 'rock' },
  { t: 'circle', x: 40, z: 16, r: 1.6, h: 6, kind: 'tree' },
];
const mirror = (o) => ({ ...o, x: -o.x, z: -o.z });
export const OBSTACLES = [
  { t: 'circle', x: 0, z: 0, r: 3.0, h: 8, kind: 'bigtree' },
  { t: 'box', x: -13, z: 0, w: 4, d: 2, h: 2.2, kind: 'crate' },
  { t: 'box', x: 13, z: 0, w: 4, d: 2, h: 2.2, kind: 'crate' },
  ...HALF,
  ...HALF.map(mirror),
];

export const SPAWNS = {
  team: [
    [[-8, 40], [-3, 42], [3, 42], [8, 40], [0, 37]],
    [[8, -40], [3, -42], [-3, -42], [-8, -40], [0, -37]],
  ],
  ffa: [[-38, 40], [38, 30], [-40, -10], [40, -6], [-20, -38], [20, -40], [0, 40], [0, -36], [-36, 2], [36, -36], [-22, 12], [22, -14]],
};

// 원 충돌: 장애물·경계 밖으로 밀어내기 (y가 장애물 높이보다 높으면 통과 = 위에 올라섬은 미지원)
export function resolveCircle(x, z, r, y = 0) {
  for (const o of OBSTACLES) {
    if (y > o.h - 0.1) continue;
    if (o.t === 'circle') {
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
      if (d < m && d > 1e-5) { x = o.x + (dx / d) * m; z = o.z + (dz / d) * m; }
    } else {
      const hw = o.w / 2, hd = o.d / 2;
      const cx = Math.max(o.x - hw, Math.min(x, o.x + hw));
      const cz = Math.max(o.z - hd, Math.min(z, o.z + hd));
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-5) { x = cx + (dx / d) * r; z = cz + (dz / d) * r; }
        else { // 중심이 박스 안: 가장 가까운 면으로
          const px = hw - Math.abs(x - o.x), pz = hd - Math.abs(z - o.z);
          if (px < pz) x = o.x + Math.sign(x - o.x || 1) * (hw + r);
          else z = o.z + Math.sign(z - o.z || 1) * (hd + r);
        }
      }
    }
  }
  const lim = ARENA - r;
  x = Math.max(-lim, Math.min(lim, x));
  z = Math.max(-lim, Math.min(lim, z));
  return [x, z];
}

// 지면 높이: 장애물 위에 서 있을 수 있게 (점프로 올라가기)
export function groundAt(x, z, r = PLAYER_RADIUS * 0.6) {
  let g = 0;
  for (const o of OBSTACLES) {
    if (o.kind === 'tree' || o.kind === 'bigtree') continue;
    if (o.t === 'circle') { if (Math.hypot(x - o.x, z - o.z) < o.r + r * 0.3) g = Math.max(g, o.h); }
    else if (Math.abs(x - o.x) < o.w / 2 + r * 0.3 && Math.abs(z - o.z) < o.d / 2 + r * 0.3) g = Math.max(g, o.h);
  }
  return g;
}

// 투사체가 지형/장애물에 닿았는지
export function projectileBlocked(x, y, z, rad) {
  if (y < 0.05) return true;
  if (Math.abs(x) > ARENA + 2 || Math.abs(z) > ARENA + 2 || y > 40) return true;
  for (const o of OBSTACLES) {
    if (y - rad * 0.5 > o.h) continue;
    if (o.t === 'circle') { if (Math.hypot(x - o.x, z - o.z) < o.r + rad * 0.5) return true; }
    else if (Math.abs(x - o.x) < o.w / 2 + rad * 0.5 && Math.abs(z - o.z) < o.d / 2 + rad * 0.5) return true;
  }
  return false;
}

// 투사체 한 스텝 (서버·클라이언트 공통). p: {x,y,z,vx,vy,vz,age}. 멈춰 있으면 'hold'
export function stepProjectile(p, a, h) {
  p.age = (p.age || 0) + h;
  const s = a.suspend;
  if (s && !p.resumed) {
    if (p.age >= s.at + s.dur) { p.vx *= s.boost; p.vy *= s.boost; p.vz *= s.boost; p.resumed = true; }
    else if (p.age >= s.at) return 'hold';
  }
  if (a.accel) {
    const sp = Math.hypot(p.vx, p.vy, p.vz);
    if (sp > 0 && sp < a.maxSpeed) { const k = Math.min(a.maxSpeed, sp + a.accel * h) / sp; p.vx *= k; p.vy *= k; p.vz *= k; }
  }
  p.vy -= (a.gravity || 0) * h;
  p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
  if (a.bounce && p.y < a.radius && p.vy < 0) { p.y = a.radius; p.vy = -p.vy * a.bounce; p.vx *= 0.88; p.vz *= 0.88; }
}

// 웅덩이 안에 있는지
export function inPuddle(pd, x, y, z) { return y < 0.6 && Math.hypot(x - pd.x, z - pd.z) < pd.r; }

// 입 위치 (발 기준 y + mouthY(기본 1.0), 앞으로 0.75)
export function mouthPos(x, y, z, ry, char) {
  const s = char === 'yeoju' ? 1.15 : 1;
  const my = CHARACTERS[char]?.mouthY ?? 1.0 * s;
  return [x + Math.sin(ry) * 0.75 * s, y + my, z + Math.cos(ry) * 0.75 * s];
}

// 발사 방향들 계산 (aim은 정규화된 벡터). rnd는 서버에서만 랜덤, 클라 미리보기는 0.
export function shotDirections(char, aim, rnd = Math.random) {
  const a = CHARACTERS[char].attack;
  const out = [];
  let [dx, dy, dz] = aim;
  if (a.lift) { dy += a.lift; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; }
  for (let i = 0; i < a.count; i++) {
    const off = a.count > 1 ? (i / (a.count - 1) - 0.5) * a.spread : 0;
    const yaw = off + (rnd() - 0.5) * 2 * a.jitter;
    const pitch = (rnd() - 0.5) * 2 * a.jitter;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let x = dx * c + dz * s, z = -dx * s + dz * c, y = dy + pitch;
    const l = Math.hypot(x, y, z);
    out.push([x / l, y / l, z / l]);
  }
  return out;
}
