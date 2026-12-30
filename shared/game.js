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

// 밸런스 패치: 모든 캐릭터가 똑같은 입 공격(곧게 날아가는 탄 1발)을 쓴다.
// 캐릭터마다 다른 건 공격 이름과 탄 색깔뿐. 판정·쿨다운·피해량은 ATTACK 하나로 통일.
export const ATTACK = { cd: 0.35, speed: 32, life: 1.0, dmg: 12, radius: 0.3, jitter: 0.015 };

const C = (name, region, hp, speed, mouthY, desc, atk, color) => ({ name, region, hp, speed, mouthY, desc, color, attack: { ...ATTACK, name: atk } });
export const CHARACTERS = {
  goyang: C('고양고양이', '고양시', 100, 7.6, 1.16, '털뭉치를 퉤! 뱉는 하얀 고양이', '냥냥 털뭉치', '#f1f3f5'),
  suwon: C('수원이', '수원시', 110, 7.2, 1.38, '개굴! 물방울을 쏘는 개구리', '개굴 물방울', '#74c0fc'),
  joayong: C('조아용', '용인시', 110, 7.2, 1.18, '불덩이를 뿜는 아기 용', '용의 불덩이', '#ff922b'),
  podong: C('포동이', '안양시', 100, 7.0, 1.07, '포도알을 뱉는 포도송이', '포도알', '#8b6fd6'),
  bonggong: C('봉공이', '경기도', 100, 7.4, 1.19, '입김으로 구름을 쏘는 경기도 대표', '구름 입김', '#ffe066'),
  koriyo: C('코리요', '화성시', 90, 7.6, 1.15, '입에서 별빛을 쏘는 화성 친구', '코리요 별빛', '#ffd43b'),
  yeoju: C('여주뭉치', '여주시', 160, 6.8, 1.33, '이끼 뭉치를 날리는 여주 친구', '이끼 뭉치', '#69db7c'),
  kkasan: C('까산이', '오산시', 100, 7.4, 1.07, '깃털을 뱉는 까마귀', '깃털', '#5c5470'),
  danggeun: C('당근이', '당근', 100, 7.4, 0.95, '당근을 쏘는 동네 당근', '당근 미사일', '#ff6f0f'),
  choonsik: C('춘식이', '카카오', 130, 6.8, 1.02, '군고구마를 던지는 통통한 고양이', '군고구마', '#c77d3a'),
  goodoil: C('구도일', 'S-OIL', 105, 7.2, 0.99, '기름방울을 쏘는 기름방울', '기름방울', '#3b3a45'),
  kodee: C('Kodee', 'Kotlin', 95, 7.8, 1.06, '코루틴 탄을 쏘는 Kotlin 마스코트', '코루틴 탄', '#9b5cff'),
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

// 투사체 한 스텝 (직선 비행)
export function stepProjectile(p, h) {
  p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
}

// 입 위치 (발 기준 y + mouthY(기본 1.0), 앞으로 0.75)
export function mouthPos(x, y, z, ry, char) {
  const s = char === 'yeoju' ? 1.15 : 1;
  const my = CHARACTERS[char]?.mouthY ?? 1.0 * s;
  return [x + Math.sin(ry) * 0.75 * s, y + my, z + Math.cos(ry) * 0.75 * s];
}

// 발사 방향 (aim은 정규화된 벡터). 살짝 흔들림만 준다.
export function shotDirection(aim, rnd = Math.random) {
  const j = ATTACK.jitter;
  const x = aim[0] + (rnd() - 0.5) * 2 * j, y = aim[1] + (rnd() - 0.5) * 2 * j, z = aim[2] + (rnd() - 0.5) * 2 * j;
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}
