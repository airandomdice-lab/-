// 帯5 原子の系統のAI（AI API v1）  rdr_b5_atom 0.1.0
// リリース版対戦AI作成プロジェクト（2026-12-18）。対戦トロフィークラス19・20（帯5）の相手用。
// エンジン：AnotherRD 1.6.0（変えない）。乱数は使わない（判断は決定的）。
//
// AIのID（1デッキに1つ。帯5_AI作業計画 §B.1'）
//   rdr_b5_p8：楽園原子コンボ（推し対面）　原子・吹雪・コンボ・成長・ジョーカー（楽園）
//   rdr_b5_n4：原子スピードガン（プラズマ）　原子・吹雪・スピードガン・成長・ジョーカー
//   rdr_b5_n5：原子スピードガン（コロシアム・空虚）　同上（N4と同じ動き）
//   rdr_b5_n6：光の剣原子　光の剣・原子・吹雪・成長・ジョーカー
//   rdr_b5_n7：原子盾太陽　原子・盾・太陽・成長・ジョーカー（パープルクラブEX）
//
// 通常の対面（N4〜N7）は帯4のAIのまま（rdr_b4_atom 0.2.1 の rdr_b4_r2・r13、rdr_b4_atomshield 0.1.0 の rdr_b4_r15）。IDだけ付け直した。
// 推し対面（P8）はユーザーの「原子コンボAI」（atomcombo）が土台。帯5で足したこと（ユーザーと決めた）：
//   ・楽園マスの決まり：楽園マスにあるコンボのうち出目の高いほうは合成に使わない。楽園マスを含む合成は、
//     出目4以上なら楽園マスでないほうへ、出目3以下なら楽園マスへ（外周・内側の向きの決まりより先）。critRule
//   ・SPが召喚6回分以上たまったら、評価の上がる合成がなくても合成を続ける（楽園マスの決まりは守る。
//     ジョーカー・成長の組と、出目6以上の組は使わない）。richSummons
//   ・星（出目7）のジョーカーがコピーしてよいのは原子とコンボだけ。starCopy
//   ・PUは 原子 → コンボ → 吹雪。stuckPu
//   ・HPの見積もりにトロフィークラスのHPの補正（cfg.hpScale）を入れる。useHpScale
// 判断の間隔 0.5秒（limits.interval。5つとも）。
'use strict';

(function () {
const BASE_OPTIONS = {
    useHpScale: true, forceSpend: false, noStallSec: 6, saveForPu: true,
    puAll: [['atom', 5], ['fire', 5], ['blizzard', 5]],
    puLast: [['growth', 5], ['joker', 5]],
    comboJokerMax: 0, comboMergeUntil: 0,
    comboMergeMaxPips: 2, comboMergeMinDice: 8, comboMergeCombo: false,
    sunPen: 0,
    sword: false, celestialPen: 40, celestialFrom: 6, swordCopyBonus: 30, swordJokerMin: 2,
    points: { 10: 10, 5: 15, 0: 20, 1: 15, 2: 10, 3: 8, 4: 8, 9: 4, 14: 2 },
    pointsLate: { 10: 10, 5: 15, 0: 20, 1: 15, 2: 15, 3: 15, 4: 20, 9: 10, 14: 8 },
    lateFrom: 6, pipPow: 1.2, outer7: [10, 5, 0, 1, 2, 3, 4], sandMul: 1.5,
    hpRef: 1500, fireWeight: 0.1, hitsPerPoint: 0.28, borderMin: 20,
    bossBorder: { slime: 3, basilisk: 2.5, magician: 1.15 },
    basiliskLeftBonus: 3, earlyBorder: { 1: 0.4, 2: 0.4, 3: 0.5, 4: 0.6 },
    kappa: 0.3, wAtom: 100, wBliz: 40, wFire: 15, wGrowth: 15, growthShort: 3.0, wJoker: 2, wPips: 0.5,
    blizGoal: 0.5, knightBliz: 2.0,
    blizAtomFrom: 5, blizA: 1.0, blizB: 0.75, blizRef: 0.8,
    earlyReserveSummons: 3, earlyUntil: 4, fireUnit: 300, firePerLv: 0.9,
    fireIgnoreFrom: 4, fireIgnorePips: 2, fireOuterMul: 0.5, topFireMul: 1.3,
    hackPen: 30, pip7Pen: 25, jgMergePen: 30, jgMergeMin: 40, forceGrowthUntil: 4,
    jokerMergeMin: -2, mergeMin: 0.5, emptyDiscount: 0.8, knightHpRatio: 0.25, knightLook: 6,
    w2FireLv: 2, stuckPu: [['atom', 5], ['blizzard', 3], ['fire', 3], ['fire', 5], ['blizzard', 5]],
    sinkSummons: 3, sinkMaxPips: 2, sinkTol: 15, debug: 0,
};

function createAtom(ctx) {
    const O = ctx.options;
    const CFG = ctx.info.cfg || {};
    const RG = ctx.info.deck.some(d => d.type === 'randomgrowth');
    const gmap = t => (RG && t === 'randomgrowth' ? 'growth' : t);
    const DECK = ctx.info.deck.map(d => gmap(d.type));
    const CLS = {}; for (const d of ctx.info.deck) CLS[gmap(d.type)] = d.cls;
    const ROLE_T = ['atom', 'blizzard', 'growth', 'joker'];
    const FIRE = DECK.find(t => !ROLE_T.includes(t)) || null;
    const role = t => (t === FIRE ? 'fire' : t);
    const typeOf = r => (r === 'fire' ? FIRE : r);
    const OUTER7 = new Set(O.outer7);
    let POINTS = O.points;
    let LEFT_BONUS = 0;
    const pt = i => (POINTS[i] || 0) + (POINTS[i] && i % 5 === 0 ? LEFT_BONUS : 0);
    const pw = n => Math.pow(n, O.pipPow);
    const COL_X = [0.9, 1.7, 2.5, 3.3, 4.1], ROW_Y = [2.42, 1.62, 0.82];
    const posXY = d => (d <= 3.5 ? [0, d] : d <= 8.5 ? [d - 3.5, 3.5] : [5, 3.5 - (d - 8.5)]);
    const TRACK = ctx.info.trackLength || 12;

    const v650 = ctx.info.hpSpec !== '6.0.5';
    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = w => (w === 1 ? 100 : v650 ? 20 * (w - 1) * (w + 4) * (w + 6) : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const baseHP = w => { let s = 0; for (let k = 1; k < w; k++) s += waveK(k) * dHP(k); return s; };
    const spawnSteps = w => { let n = 0; for (let k = 1; waveT(w) - (k - 1) * waveDt(w) > 0; k++) n++; return n; };
    const HPS = O.useHpScale && CFG.hpScale != null ? CFG.hpScale : 1;
    const lastHP = w => (baseHP(w) + spawnSteps(w) * dHP(w)) * HPS;

    const atomCls = CLS.atom || 11;
    const atomP = lv => 0.04 + 0.003 * (atomCls - 7) + 0.005 * (lv - 1);
    const L5 = -Math.log(1 - atomP(5));
    function rangeOf(i, enemyD) {
      const x = COL_X[i % 5], y = ROW_Y[Math.floor(i / 5)], R = 1.3 + enemyD / 2, out = [];
      const seg = (dist, c, lo, hi, off, dir) => {
        if (Math.abs(dist) > R) return;
        const h = Math.sqrt(R * R - dist * dist), a = Math.max(lo, c - h), b = Math.min(hi, c + h);
        if (b <= a) return;
        if (dir === 'L') out.push([a, b]);
        else if (dir === 'T') out.push([a + 3.5, b + 3.5]);
        else out.push([8.5 + (3.5 - b), 8.5 + (3.5 - a)]);
      };
      seg(x, y, 0, 3.5, 0, 'L'); seg(3.5 - y, x, 0, 5, 0, 'T'); seg(5 - x, y, 0, 3.5, 0, 'R');
      return out;
    }
    const RANGE = Array.from({ length: 15 }, (_, i) => rangeOf(i, 0.75));
    const rangeEnd = i => RANGE[i].reduce((m, r) => Math.max(m, r[1]), 0);

    const S = { wave: 0, pair: null, idle: null, knightSeen: false };

    const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };
    const lvR = (obs, r) => lv(obs, typeOf(r));
    const puCost = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d && d.puCost != null ? d.puCost : Infinity; };
    const canPu = (obs, t) => !!t && (obs.legal.powerUp || []).includes(t) && obs.sp >= puCost(obs, t);
    const summonsCost = (obs, n) => n * obs.summonCost + 5 * n * (n - 1);
    const keepMerging = obs => obs.wave <= O.earlyUntil && obs.sp >= summonsCost(obs, O.earlyReserveSummons);
    const clone = b => b.map(d => (d ? Object.assign({}, d) : null));
    const full = b => !b.some(d => !d);
    const summonReady = obs => obs.legal.summon && !(obs.control && obs.control.summonReadyIn > 1e-9);
    const merges = obs => obs.legal.acts.filter(a => a.result === 'merge');
    const copies = obs => obs.legal.acts.filter(a => a.result === 'copy');
    const opAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
    const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });
    const opPu = (t, note) => ({ ops: [{ op: 'powerUp', type: t }], more: true, note });
    const SWORD = 'lightsword';
    const noCelestial = obs => O.sword && obs.wave >= O.celestialFrom && DECK.includes(SWORD) && !obs.board.some(d => d && d.type === SWORD && d.celestial);
    function idle(reason) { if (S.idle === reason) return null; S.idle = reason; return { ops: [], note: reason }; }
    const nm = { atom: '原子', blizzard: '吹雪', growth: '成長', joker: 'ジョーカー', fire: '火力枠' };
    const dn = d => `${nm[role(d.type)] || d.type}${d.pips}`;
    const avgPips = b => { let s = 0, n = 0; for (const d of b) if (d) { s += d.pips; n++; } return n ? s / n : 0; };

    function atomScore(obs, b) {
      let s = 0, best = -1, bd = Infinity;
      const sand = obs.field && obs.field.sand;
      const sp = sand ? posXY(sand.pos) : null;
      b.forEach((d, i) => {
        if (!d || d.type !== 'atom' || !pt(i)) return;
        s += pt(i) * pw(d.pips);
        if (sp) { const dist = Math.hypot(COL_X[i % 5] - sp[0], ROW_Y[Math.floor(i / 5)] - sp[1]); if (dist < bd) { bd = dist; best = i; } }
      });
      if (best >= 0) s += (O.sandMul - 1) * pt(best) * pw(b[best].pips);
      return s;
    }

    const blizStep = (obs, pips) => (0.05 + 0.005 * ((CLS.blizzard || 11) - 7)) * pips + 0.01 * (lv(obs, 'blizzard') - 1);
    function blizSum(obs, b) { let s = 0; for (const d of b) if (d && d.type === 'blizzard' && !d.sealed) s += blizStep(obs, d.pips); return s; }
    function blizVal(obs, b) { let s = 0; for (const d of b) if (d && d.type === 'blizzard' && !d.sealed) s += blizStep(obs, pw(d.pips)); return s; }
    const blizF = sg => 1 + O.blizA * (1 - Math.exp(-sg / O.blizB));
    const blizMul = (obs, b) => (CLS.blizzard && obs.wave >= O.blizAtomFrom ? blizF(blizSum(obs, b)) / blizF(O.blizRef) : 1);
    const atomEff = (obs, b) => atomScore(obs, b) * blizMul(obs, b);
    const fireMul = obs => 1 + O.firePerLv * (lvR(obs, 'fire') - 1);
    function topFire(b) {
      let best = -1;
      b.forEach((d, i) => { if (d && d.type === FIRE && !d.sealed && !d.hacked && (best < 0 || d.pips > b[best].pips)) best = i; });
      return best;
    }
    function fireW(obs, b, i, top) {
      const d = b[i];
      if (obs.wave >= O.fireIgnoreFrom && d.pips <= O.fireIgnorePips) return 0;
      return ((POINTS[i] || 0) > 0 ? O.fireOuterMul : 1) * (i === top ? O.topFireMul : 1);
    }
    function fireCap(obs, b) {
      let s = 0;
      const top = topFire(b);
      b.forEach((d, i) => {
        if (!d || d.type !== FIRE || d.sealed || d.hacked) return;
        s += d.pips * fireW(obs, b, i, top);
      });
      return s * O.fireUnit * fireMul(obs);
    }
    const speedMul = obs => (obs.deathWave ? 1 + (CFG.deathSpeedUp != null ? CFG.deathSpeedUp : 0.2) : 1);
    function afterTime(obs, b) {
      let w = 0, sw = 0;
      b.forEach((d, i) => { if (d && d.type === 'atom' && pt(i)) { w += pt(i) * pw(d.pips); sw += pt(i) * pw(d.pips) * rangeEnd(i); } });
      const end = w ? sw / w : 0;
      const slow = Math.min(0.5, 2 * blizSum(obs, b));
      return (TRACK - end) / (0.6 * speedMul(obs) * (1 - slow));
    }

    function border(obs, b) {
      const w = Math.max(1, obs.wave), hp = lastHP(w);
      const ft = Math.max(1, fireCap(obs, b) * afterTime(obs, b));
      const ref = Math.exp((1 - O.fireWeight) * Math.log(O.hpRef) + O.fireWeight * Math.log(ft));
      let B = Math.max(O.borderMin, Math.log(Math.max(1, hp / ref)) / L5 / O.hitsPerPoint);
      B *= Math.pow(Math.max(1, avgPips(b)), O.pipPow - 1);
      const nb = obs.nextBoss && obs.nextBoss.type;
      if (nb && O.bossBorder[nb] && obs.phase !== 'boss') B *= O.bossBorder[nb];
      if (O.earlyBorder[w]) B = Math.max(O.borderMin, B * O.earlyBorder[w]);
      return B;
    }

    function U(obs, b, B, ex) {
      const S0 = atomEff(obs, b), short = Math.max(0, (B - S0) / B);
      let u = O.wAtom * (Math.min(S0, B) + O.kappa * Math.max(0, S0 - B)) / B;
      const bz = blizVal(obs, b), knightNext = obs.nextBoss && obs.nextBoss.type === 'knight' && obs.phase !== 'boss';
      if (obs.wave < O.blizAtomFrom || knightNext)
        u += O.wBliz * (knightNext ? O.knightBliz : 1) * (Math.min(bz, O.blizGoal) + 0.1 * Math.max(0, bz - O.blizGoal)) / O.blizGoal;
      const hp = lastHP(Math.max(1, obs.wave));
      const resid = hp * Math.exp(-O.hitsPerPoint * S0 * L5);
      const need = Math.max(1, resid / Math.max(1, afterTime(obs, b)));
      const fc = fireCap(obs, b);
      u += O.wFire * (Math.min(fc, need) + 0.1 * Math.max(0, fc - need)) / need;
      const top = topFire(b);
      b.forEach((d, i) => {
        if (!d) return;
        if (d.type === 'growth' && d.pips < 7) u += O.wGrowth * (1 + O.growthShort * short) * (7 - d.pips) / 6;
        if (d.type === 'joker') u += O.wJoker * d.pips;
        if (d.type === FIRE && d.hacked) u -= O.hackPen;
        const m = d.type === FIRE && !d.hacked ? fireW(obs, b, i, top) : 1;
        u += O.wPips * d.pips * m;
      });
      if (ex && ex.pip7) u -= O.pip7Pen;
      if (O.sunPen && FIRE === 'sun') {
        const n = b.filter(d => d && d.type === 'sun').length;
        if (n && ![1, 4, 7].includes(n)) u -= O.sunPen;
      }
      return u;
    }
    function mergeValue(obs, b, a, B) {
      const p = b[a.to].pips + 1, sumOk = obs.sp >= obs.summonCost;
      let tot = 0;
      for (const t of DECK) {
        const nb = clone(b); nb[a.to] = { type: t, pips: p }; nb[a.from] = null;
        let v = U(obs, nb, B, { pip7: p >= 7 }), e = 0;
        for (const t2 of DECK) { const nb2 = clone(nb); nb2[a.from] = { type: t2, pips: 1 }; e += U(obs, nb2, B, { pip7: p >= 7 }); }
        e /= DECK.length;
        tot += v + (e - v) * (sumOk ? 1 : O.emptyDiscount);
      }
      tot /= DECK.length;
      if (['joker', 'growth'].includes(b[a.to].type)) tot -= O.jgMergePen;
      if (O.sword && ((b[a.from] && b[a.from].celestial) || (b[a.to] && b[a.to].celestial))) tot -= O.celestialPen;
      return tot;
    }
    function copyValue(obs, b, a, B) {
      const nb = clone(b); nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips };
      return U(obs, nb, B);
    }
    function dirOk(b, a) {
      const fo = OUTER7.has(a.from), to = OUTER7.has(a.to);
      if (fo === to) return true;
      const n = b[a.to].pips, av = avgPips(b);
      if (n <= av + 1) return to;
      if (n >= av + 2) return !to;
      return true;
    }
    function bestMerges(obs, list, B) {
      const b = obs.board, m = new Map();
      for (const a of list) {
        if (!dirOk(b, a)) continue;
        const key = Math.min(a.from, a.to) * 15 + Math.max(a.from, a.to);
        const v = mergeValue(obs, b, a, B), cur = m.get(key);
        if (!cur || v > cur.v) m.set(key, { a, v });
      }
      return [...m.values()];
    }
    function pairMerge(obs) {
      if (!S.pair) return null;
      const P = S.pair; S.pair = null;
      const b = obs.board;
      if (!b[P.to] || b[P.to].id !== P.toId) return null;
      const a = merges(obs).filter(x => (x.from === P.from && x.to === P.to) || (x.from === P.to && x.to === P.from))
        .sort((x, y) => (dirOk(b, y) ? 1 : 0) - (dirOk(b, x) ? 1 : 0))[0];
      return a ? opAct(a, obs, `作った組を合成（${dn(b[a.to])}）`) : null;
    }
    function satisfied(obs, b, B) {
      const S0 = atomEff(obs, b);
      if (S0 < B) return false;
      if (CLS.blizzard && blizSum(obs, b) < O.blizGoal) return false;
      const hp = lastHP(Math.max(1, obs.wave)), resid = hp * Math.exp(-O.hitsPerPoint * S0 * L5);
      return fireCap(obs, b) * afterTime(obs, b) >= resid;
    }

    function killHacked(obs) {
      const b = obs.board;
      const m = merges(obs).find(a => b[a.from].type === FIRE && b[a.from].hacked);
      if (m) return opAct(m, obs, `ハッキングされた${dn(b[m.from])}を合成して消す`);
      const c = copies(obs).find(a => b[a.to].type === FIRE && b[a.to].hacked);
      if (c) { S.pair = { from: c.from, to: c.to, toId: b[c.to].id }; return opAct(c, obs, `ハッキングされた${dn(b[c.to])}をジョーカーでコピーして消す組を作る`); }
      return null;
    }
    function comboJoker(obs) {
      if (!O.comboJokerMax || FIRE !== 'combo') return null;
      const b = obs.board;
      const a = copies(obs).filter(x => b[x.to].type === 'combo' && b[x.from].pips <= O.comboJokerMax).sort((x, y) => b[x.from].pips - b[y.from].pips)[0];
      return a ? opAct(a, obs, `ジョーカー${b[a.from].pips}でコンボをコピー`) : null;
    }
    function comboMerge(obs, B) {
      if (!O.comboMergeUntil || FIRE !== 'combo' || obs.wave > O.comboMergeUntil) return null;
      const b = obs.board;
      if (b.filter(Boolean).length < O.comboMergeMinDice) return null;
      const ex = O.comboMergeCombo ? ['growth', 'joker'] : ['combo', 'growth', 'joker'];
      const list = merges(obs).filter(a => !ex.includes(b[a.to].type) && b[a.to].pips <= O.comboMergeMaxPips);
      const k = bestMerges(obs, list, B).sort((x, y) => y.v - x.v)[0];
      return k ? opAct(k.a, obs, `W${obs.wave}：コンボ数を稼ぐ（${dn(b[k.a.to])}どうしを合成）`) : null;
    }
    function copyGrowth(obs, tag) {
      const b = obs.board;
      const a = copies(obs).filter(x => b[x.to].type === 'growth').sort((x, y) => b[y.from].pips - b[x.from].pips)[0];
      return a ? opAct(a, obs, `${tag}：ジョーカー${b[a.from].pips}で成長をコピー`) : null;
    }
    function knightFight(obs) {
      const B = obs.boss, b = obs.board;
      const e = obs.enemies.find(x => x.id === B.id) || obs.enemies[0];
      const cs = copies(obs).filter(a => b[a.to].type === 'atom');
      if (!cs.length) return null;
      let pick = null;
      if (e && B.hp >= B.maxHp * O.knightHpRatio) {
        const lo = e.pos, hi = Math.min(TRACK, e.pos + Math.max(0.3, e.speed || 0.6) * O.knightLook);
        let best = 0;
        for (const a of cs) {
          const ov = rangeOf(a.from, e.size || 1.12).reduce((s, r) => s + Math.max(0, Math.min(hi, r[1]) - Math.max(lo, r[0])), 0) * b[a.from].pips;
          if (ov > best) { best = ov; pick = a; }
        }
      }
      if (!pick) pick = cs.sort((x, y) => b[y.from].pips - b[x.from].pips)[0];
      return opAct(pick, obs, `ナイト戦：ジョーカー${b[pick.from].pips}（${pick.from}）で原子をコピー`);
    }

    function jokerRole(obs, B, u0) {
      const b = obs.board, cs = copies(obs);
      if (!cs.length) return null;
      const outerAtom = cs.filter(a => pt(a.from) && b[a.to].type === 'atom').sort((x, y) => pt(y.from) - pt(x.from) || b[y.from].pips - b[x.from].pips)[0];
      if (outerAtom) return opAct(outerAtom, obs, `ジョーカー：外周（${outerAtom.from}）のジョーカー${b[outerAtom.from].pips}で原子をコピー`);
      if (noCelestial(obs)) {
        let bs = null;
        for (const a of cs) {
          if (pt(a.from) || b[a.from].pips < O.swordJokerMin || b[a.to].type !== SWORD) continue;
          const v = copyValue(obs, b, a, B) - u0 + O.swordCopyBonus;
          if (v > O.mergeMin && (!bs || v > bs.v)) bs = { a, v };
        }
        if (bs) return opAct(bs.a, obs, `天上の剣を狙う：内側（${bs.a.from}）のジョーカー${b[bs.a.from].pips}で光の剣をコピー（${bs.v.toFixed(1)}）`);
      }
      if (CLS.blizzard && blizSum(obs, b) < O.blizGoal) {
        const bz = cs.filter(a => b[a.to].type === 'blizzard').sort((x, y) => pt(x.from) - pt(y.from) || b[y.from].pips - b[x.from].pips)[0];
        if (bz) return opAct(bz, obs, `ジョーカー：吹雪が足りないのでジョーカー${b[bz.from].pips}で吹雪をコピー`);
      }
      if (!full(b)) return null;
      let best = null;
      for (const a of cs) {
        if (b[a.to].type === 'growth') continue;
        const nb = copyBoard(b, a);
        const pair = { from: a.from, to: a.to };
        const back = { from: a.to, to: a.from };
        const ob = Object.assign({}, obs, { board: nb });
        let v = -Infinity, dir = null;
        for (const m of [pair, back]) { if (!dirOk(nb, m)) continue; const x = mergeValue(ob, nb, m, B); if (x > v) { v = x; dir = m; } }
        if (dir && (!best || v > best.v)) best = { a, v };
      }
      if (best && best.v - u0 >= O.jokerMergeMin) {
        S.pair = { from: best.a.from, to: best.a.to, toId: b[best.a.to].id };
        return opAct(best.a, obs, `ジョーカー：${dn(b[best.a.to])}をコピーして合成の組を作る（${(best.v - u0).toFixed(1)}）`);
      }
      return null;
    }
    function copyBoard(b, a) { const nb = clone(b); nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips }; return nb; }

    function earlyOrder(obs, B, tag) {
      const b = obs.board, ms = merges(obs);
      const pick = f => {
        const list = ms.filter(a => f(b[a.from], b[a.to], a));
        const best = bestMerges(obs, list, B).sort((x, y) => y.v - x.v)[0];
        return best ? best.a : null;
      };
      const steps = [
        ['0点原子', (x, y, a) => x.type === 'atom' && y.type === 'atom' && x.pips <= 2 && !pt(a.from) && !pt(a.to)],
        ['吹雪1', (x, y) => x.type === 'blizzard' && y.type === 'blizzard' && x.pips === 1],
        ['火力枠1', (x, y) => x.type === FIRE && y.type === FIRE && x.pips === 1],
        ['吹雪2', (x, y) => x.type === 'blizzard' && y.type === 'blizzard' && x.pips === 2],
        ['火力枠2', (x, y) => x.type === FIRE && y.type === FIRE && x.pips === 2],
      ];
      for (const [label, f] of steps) { const a = pick(f); if (a) return opAct(a, obs, `${tag}：${label}どうしを合成（${a.from}→${a.to}）`); }
      return null;
    }
    function jokerPair(obs, p, tag, skipLeft) {
      const b = obs.board;
      const cs = copies(obs).filter(a => b[a.from].pips === p && !(skipLeft && a.from % 5 === 0));
      const order = [
        a => b[a.to].type === 'atom' && !pt(a.to),
        a => b[a.to].type === FIRE,
        a => b[a.to].type === 'blizzard',
      ];
      for (const f of order) {
        const a = cs.find(f);
        if (a) { S.pair = { from: a.from, to: a.to, toId: b[a.to].id }; return opAct(a, obs, `${tag}：ジョーカー${p}で${dn(b[a.to])}をコピーして合成の組を作る`); }
      }
      return null;
    }
    function growthMerge(obs, B, maxG, tag, exclude) {
      const b = obs.board;
      const gs = [...new Set(b.filter(d => d && d.type === 'growth' && d.pips >= 2 && d.pips <= maxG).map(d => d.pips))].sort((x, y) => x - y);
      for (const g of gs) {
        const list = merges(obs).filter(a => b[a.to].pips === g - 1 && !['joker', 'growth'].includes(b[a.to].type) && !(exclude && exclude(a)));
        const best = bestMerges(obs, list, B).sort((x, y) => y.v - x.v)[0];
        if (best) return opAct(best.a, obs, `${tag}：成長${g}があるので出目${g - 1}の${dn(b[best.a.to])}どうしを合成`);
      }
      return null;
    }
    function stuckPu(obs, tag) {
      for (const [r, L] of O.stuckPu) {
        const t = typeOf(r);
        if (t && lv(obs, t) < L && canPu(obs, t)) return opPu(t, `${tag}：詰まったので${nm[r]}をLv${lv(obs, t) + 1}に`);
      }
      return null;
    }

    function wave1(obs, B) {
      const b = obs.board;
      const r = copyGrowth(obs, 'W1'); if (r) return r;
      const r2 = growthMerge(obs, B, 2, 'W1'); if (r2) return r2;
      if (!full(b)) return summonReady(obs) && obs.sp >= obs.summonCost ? opSummon('W1：並べる') : null;
      if (satisfied(obs, b, B) && !keepMerging(obs)) return idle('W1：規定値を満たしているので合成しない');
      return earlyOrder(obs, B, 'W1');
    }
    function wave2(obs, B) {
      const b = obs.board;
      if (FIRE && lv(obs, FIRE) < O.w2FireLv && canPu(obs, FIRE)) return opPu(FIRE, `W2：火力枠をLv${lv(obs, FIRE) + 1}に`);
      const r0 = pairMerge(obs); if (r0) return r0;
      const r = copyGrowth(obs, 'W2'); if (r) return r;
      const r2 = growthMerge(obs, B, 3, 'W2', a => b[a.to].type === 'atom' && b[a.to].pips === 2 && a.from % 5 === 0 && a.to % 5 === 0);
      if (r2) return r2;
      if (!full(b)) return summonReady(obs) && obs.sp >= obs.summonCost ? opSummon('W2：召喚') : null;
      if (!satisfied(obs, b, B) || keepMerging(obs)) {
        const r3 = earlyOrder(obs, B, 'W2') || jokerPair(obs, 1, 'W2', false) || jokerPair(obs, 2, 'W2', true);
        if (r3) return r3;
      }
      return stuckPu(obs, 'W2');
    }
    function wave3(obs, B) {
      const b = obs.board;
      if (lv(obs, 'atom') < 5 && canPu(obs, 'atom')) return opPu('atom', `W${obs.wave}：原子をLv${lv(obs, 'atom') + 1}に`);
      const r0 = pairMerge(obs); if (r0) return r0;
      if (obs.wave <= O.forceGrowthUntil) { const g = copyGrowth(obs, `W${obs.wave}`); if (g) return g; }
      const u0 = U(obs, b, B);
      let best = null;
      for (const a of copies(obs)) {
        if (b[a.to].type !== 'growth') continue;
        const v = copyValue(obs, b, a, B) - u0;
        if (v > O.mergeMin && (!best || v > best.v)) best = { a, v, copy: true };
      }
      if (best) return opAct(best.a, obs, `W${obs.wave}：ジョーカー${b[best.a.from].pips}で成長をコピー（+${best.v.toFixed(1)}）`);
      const jr = jokerRole(obs, B, u0); if (jr) return jr;
      if (!full(b)) return summonReady(obs) && obs.sp >= obs.summonCost ? opSummon(`W${obs.wave}：召喚`) : null;
      const BM = bestMerges(obs, merges(obs), B);
      if (O.debug && obs.wave >= O.debug) ctx.log(`DBG W${obs.wave} u0=${u0.toFixed(1)} S=${atomScore(obs,b).toFixed(0)} B=${B.toFixed(0)} bz=${blizSum(obs,b).toFixed(2)} fc=${fireCap(obs,b).toFixed(0)} T=${afterTime(obs,b).toFixed(1)} ` + BM.map(m => `${dn(b[m.a.to])}${m.a.from}>${m.a.to}:${(m.v-u0).toFixed(1)}`).join(' '));
      const isJG = m => ['joker', 'growth'].includes(b[m.a.to].type);
      for (const pass of [false, true]) {
        for (const m of BM) {
          if (isJG(m) !== pass) continue;
          const v = m.v - u0;
          if (v > (pass ? O.jgMergeMin : O.mergeMin) && (!best || v > best.v)) best = { a: m.a, v };
        }
        if (best) break;
      }
      if (best) {
        const a = best.a;
        return opAct(a, obs, best.copy
          ? `W${obs.wave}：ジョーカー${b[a.from].pips}で${dn(b[a.to])}をコピー（+${best.v.toFixed(1)}）`
          : `W${obs.wave}：${dn(b[a.to])}どうしを合成 ${a.from}→${a.to}（+${best.v.toFixed(1)}、原子点数${atomScore(obs, b).toFixed(0)}/${B.toFixed(0)}）`);
      }
      if (keepMerging(obs)) {
        const k = BM.filter(m => !isJG(m)).sort((x, y) => y.v - x.v)[0];
        if (k) return opAct(k.a, obs, `W${obs.wave}：合成を止めない（${dn(b[k.a.to])}どうし ${(k.v - u0).toFixed(1)}）`);
      }
      if (noCelestial(obs) && obs.sp >= obs.summonCost) {
        const k = BM.filter(m => !isJG(m)).sort((x, y) => y.v - x.v)[0];
        if (k) return opAct(k.a, obs, `W${obs.wave}：天上の剣がないので合成を続ける（${dn(b[k.a.to])}どうし ${(k.v - u0).toFixed(1)}）`);
      }
      return stuckPu(obs, `W${obs.wave}`) || spSink(obs, B, BM, u0);
    }
    function spSink(obs, B, BM, u0) {
      if (obs.sp < obs.summonCost * O.sinkSummons) return null;
      const b = obs.board;
      const c = BM.filter(m => b[m.a.to].pips <= O.sinkMaxPips && !['joker', 'growth'].includes(b[m.a.to].type))
        .sort((x, y) => y.v - x.v)[0];
      if (!c || c.v - u0 < -O.sinkTol) return null;
      return opAct(c.a, obs, `W${obs.wave}：SPが余っているので${dn(b[c.a.to])}どうしを合成して召喚に回す（${(c.v - u0).toFixed(1)}）`);
    }

    function decideInner(obs) {
      if (obs.over) return null;
      POINTS = obs.wave >= O.lateFrom ? O.pointsLate : O.points;
      LEFT_BONUS = obs.nextBoss && obs.nextBoss.type === 'basilisk' && obs.phase !== 'boss' ? O.basiliskLeftBonus : 0;
      if (obs.wave !== S.wave) { S.wave = obs.wave; S.pair = null; ctx.log(`W${obs.wave}：ボーダー ${border(obs, obs.board).toFixed(0)}・原子点数 ${atomScore(obs, obs.board).toFixed(0)}`); }
      POINTS = obs.wave >= O.lateFrom ? O.pointsLate : O.points;
      LEFT_BONUS = obs.nextBoss && obs.nextBoss.type === 'basilisk' && obs.phase !== 'boss' ? O.basiliskLeftBonus : 0;
      const B = border(obs, obs.board);
      const r1 = killHacked(obs); if (r1) return r1;
      if (obs.phase === 'boss' && obs.boss && obs.boss.type === 'knight') { const r = knightFight(obs); if (r) return r; }
      const rc = comboJoker(obs) || comboMerge(obs, B); if (rc) return rc;
      if (obs.wave <= 1) return wave1(obs, B) || idle('W1：待つ');
      if (obs.wave === 2) return wave2(obs, B) || idle('W2：待つ');
      return wave3(obs, B) || idle(`W${obs.wave}：待つ`);
    }

    function adapt(obs) {
      if (!RG) return obs;
      const mapD = d => (d && d.type === 'randomgrowth' ? Object.assign({}, d, { type: 'growth' }) : d);
      return Object.assign({}, obs, {
        board: obs.board.map(mapD),
        deck: (obs.deck || []).map(mapD),
        legal: Object.assign({}, obs.legal, { powerUp: (obs.legal.powerUp || []).map(gmap) }),
      });
    }
    function unadapt(r) {
      if (!RG || !r || !r.ops) return r;
      for (const o of r.ops) if (o.op === 'powerUp' && o.type === 'growth') o.type = 'randomgrowth';
      return r;
    }

    function savingForPu(obs) {
      if (!O.saveForPu) return false;
      for (const [r, L] of O.puAll) {
        const t = typeOf(r);
        if (!t || lv(obs, t) >= L || !(obs.legal.powerUp || []).includes(t)) continue;
        return obs.sp < puCost(obs, t);
      }
      return false;
    }
    function spendable(obs) {
      const b = obs.board;
      if (full(b) && savingForPu(obs)) return false;
      if (!full(b)) return obs.sp >= obs.summonCost;
      if (obs.sp >= obs.summonCost && (merges(obs).length || copies(obs).length)) return true;
      return (obs.legal.powerUp || []).some(t => obs.sp >= puCost(obs, t));
    }
    function forceSpend(obs, B) {
      const b = obs.board;
      if (!full(b)) return summonReady(obs) && obs.sp >= obs.summonCost ? opSummon('止まり対策：召喚') : null;
      const pu = list => { for (const [r, L] of list) { const t = typeOf(r); if (t && lv(obs, t) < L && canPu(obs, t)) return opPu(t, `止まり対策：${nm[r] || t}をLv${lv(obs, t) + 1}に`); } return null; };
      const p1 = pu(O.puAll); if (p1) return p1;
      if (obs.sp >= obs.summonCost) {
        const bad = a => ['joker', 'growth'].includes(b[a.to].type) || (O.sword && (b[a.from].celestial || b[a.to].celestial));
        const k = bestMerges(obs, merges(obs).filter(a => !bad(a)), B).sort((x, y) => y.v - x.v)[0];
        if (k) return opAct(k.a, obs, `止まり対策：${dn(b[k.a.to])}どうしを合成して召喚に回す`);
      }
      const pl = pu(O.puLast); if (pl) return pl;
      if (obs.sp >= obs.summonCost) {
        const k = bestMerges(obs, merges(obs), B).sort((x, y) => y.v - x.v)[0];
        if (k) return opAct(k.a, obs, `止まり対策：${dn(b[k.a.to])}どうしを合成して召喚に回す`);
      }
      let bc = null;
      for (const a of copies(obs)) { const v = copyValue(obs, b, a, B); if (!bc || v > bc.v) bc = { a, v }; }
      return bc ? opAct(bc.a, obs, `止まり対策：ジョーカー${b[bc.a.from].pips}で${dn(b[bc.a.to])}をコピー`) : null;
    }

    return {
      decide(obs0) {
        const obs = adapt(obs0);
        const saved = S.pair;
        let r = decideInner(obs);
        const has = x => x && x.ops && x.ops.length;
        if (O.forceSpend && !has(r) && !obs.over) {
          if (spendable(obs)) { if (S.spendSince == null) S.spendSince = obs.t; } else S.spendSince = null;
          if (S.spendSince != null && obs.t - S.spendSince >= O.noStallSec) { const f = forceSpend(obs, border(obs, obs.board)); if (f) r = f; }
        }
        if (has(r) && r.ops[0].op === 'act' && obs.control && obs.control.actReadyIn > 1e-9) { S.pair = saved; return null; }
        if (has(r) && r.ops[0].op === 'summon' && obs.control && obs.control.summonReadyIn > 1e-9) return null;
        if (has(r)) { S.idle = null; S.spendSince = null; }
        return unadapt(r);
      },
    };
  }

const DECKS = {
  // 帯4の原子スピードガン（rdr_b4_r2）と同じ動き。N4・N5 はスキンだけ違うので、IDだけ分ける
  rdr_b5_n4: { name: '帯5 原子スピードガン（プラズマ）', desc: '原子・吹雪・スピードガン・成長・ジョーカー（プラズマシールド）。帯4の原子スピードガンのまま',
    options: { wBliz: 60, stuckPu: [['atom', 5], ['fire', 3], ['fire', 5], ['blizzard', 3], ['blizzard', 5]] } },
  rdr_b5_n5: { name: '帯5 原子スピードガン（コロシアム・空虚）', desc: '原子・吹雪・スピードガン・成長・ジョーカー（コロシアム・空虚）。帯4の原子スピードガンのまま',
    options: { wBliz: 60, stuckPu: [['atom', 5], ['fire', 3], ['fire', 5], ['blizzard', 3], ['blizzard', 5]] } },
  // 帯4の光の剣原子（rdr_b4_r13）と同じ動き
  rdr_b5_n6: { name: '帯5 光の剣原子', desc: '光の剣・原子・吹雪・成長・ジョーカー（空虚）。帯4の光の剣原子のまま',
    options: { sword: true } },
};
for (const id of Object.keys(DECKS)) {
  const D = DECKS[id];
  RD.defineAgent(id, { name: D.name, desc: D.desc,
    options: Object.assign({}, BASE_OPTIONS, JSON.parse(JSON.stringify(D.options))),
    limits: { interval: 0.5 },
    create: createAtom });
}
})();

(function () {
const OPTIONS = {
  atomSpots: [10, 5, 0, 1, 2, 3, 4], // 原子の場所（左の列・上の段）。バフマスと重なったマスは太陽の場所
  sunGoals: [4, 7],       // 太陽の活性の目標の個数（1個の活性は数えない）
  keepAtomPips: 4,        // 原子の場所のこの出目以上の原子は合成に使わない・ジョーカーでコピーする
  keepSunPips: 4,         // バフマスのこの出目以上の太陽を残す・バフマスのジョーカーでコピーする
  growthCopyUntil: 4,     // このウェーブまで：ジョーカーで成長をコピーできれば必ずコピー
  // 完成形（そろったら動かない）
  finishSunPips: 5,       // バフマスの太陽の出目
  finishAtomSum: 24,      // 原子の場所の原子の出目の合計
  finishShields: 3,       // 盾の数
  holdSpCap: 0,           // 止めている間にSPがこれ以上たまったら、完成形でなければ動く（0で切る）
  richSummons: 6,         // SPが召喚この回数分以上あれば「SPが余っている」：PUできなければ止めるのをやめ、太陽の個数を軽く見て合成する（0で切る）
  richActMul: 0.3,        // そのときの太陽の個数の重みの倍率
  richPair: true,         // SPが余っていて合成できる組がないとき、ジョーカーで守らないダイスをコピーして合成の組を作る
  deadlockAtom: true,     // SPが余っていて合成できる組がほかにないときだけ、原子の場所の出目4以上の原子どうしを合成する（行き先は原子の場所）
  holdNeedFull: true,     // 活性で止めるのは盤面が埋まってから（空きがあるうちは召喚する）
  holdMinAtom: 0,         // 活性で止めるのは、原子の場所の出目の合計がこれ以上のときだけ（0で条件なし）
  // 盤面の評価
  wAct: 60,               // 太陽が目標の個数
  wDist: 12,              // 目標の個数から1つ離れるごとに引く
  wSunPurple: 8,          // バフマスの太陽：出目1あたり（出目4以上）。3以下は wSunPurpleLow
  wSunPurpleLow: 2,
  wAtom: 3, atomPow: 1.3, // 原子の場所の原子：wAtom×出目^atomPow
  wShield: 6, shieldCap: 6, // 盾1個あたり（shieldCap 個まで。それより上は半分）
  wGrowth: 4,             // 成長1個あたり
  wJoker: 1,              // ジョーカー：出目1あたり
  wPips: 0.3,             // 出目の合計
  hackPen: 30,            // ハッキングされた太陽
  mergeMin: 0.5,          // 評価がこれ以上上がる手だけ合成・コピーする
  spendTol: 8,            // SPが召喚 spendSummons 回分以上あるときは、評価の下がりがこれ以内の合成もする
  spendSummons: 3,
  puOrder: [['atom', 5], ['sun', 5], ['shield', 5]],
};

function create(ctx) {
  const O = ctx.options;
  const DECK = ctx.info.deck.map(d => d.type);
  const nm = { atom: '原子', shield: '盾', sun: '太陽', growth: '成長', joker: 'ジョーカー' };
  const dn = d => `${nm[d.type] || d.type}${d.pips}`;
  const S = { idle: null, wave: 0 };

  // ---------- 道具 ----------
  const clone = b => b.map(d => (d ? { type: d.type, pips: d.pips, hacked: !!d.hacked, id: d.id } : null));
  const full = b => !b.some(d => !d);
  const count = (b, t) => b.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
  const merges = obs => obs.legal.acts.filter(a => a.result === 'merge');
  const copies = obs => obs.legal.acts.filter(a => a.result === 'copy');
  const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };
  const puMax = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.puMax || 5 : 5; };
  const puCost = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d && d.puCost != null ? d.puCost : Infinity; };
  const canPu = (obs, t) => (obs.legal.powerUp || []).includes(t) && obs.sp >= puCost(obs, t) && lv(obs, t) < puMax(obs, t);
  const summonReady = obs => obs.legal.summon && obs.sp >= obs.summonCost && !(obs.control && obs.control.summonReadyIn > 1e-9);
  const opAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
  const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });
  const opPu = (t, note) => ({ ops: [{ op: 'powerUp', type: t }], more: true, note });
  function idle(reason) { if (S.idle === reason) return null; S.idle = reason; return { ops: [], note: reason }; }

  // ---------- マスの役割 ----------
  const purpleOf = obs => (obs.field && Array.isArray(obs.field.purple) ? obs.field.purple : []);
  function cellsOf(obs) {
    const P = purpleOf(obs).map(p => p.cell);
    const mul = {}; for (const p of purpleOf(obs)) mul[p.cell] = 1 / Math.max(0.05, 1 - Math.min(0.95, p.spd || 0));
    const atom = O.atomSpots.filter(i => !P.includes(i));
    return { P, mul, atom, atomSet: new Set(atom), Pset: new Set(P) };
  }
  // 盤面でいちばん火力の高い太陽（出目×バフマスの攻撃回数の倍率）。ハッキングされたものは数えない
  function bestSun(b, C) {
    let best = -1, bv = -1;
    b.forEach((d, i) => { if (!d || d.type !== 'sun' || d.hacked) return; const v = d.pips * (C.mul[i] || 1); if (v > bv) { bv = v; best = i; } });
    return best;
  }
  // 合成に使わないマス：いちばん火力の高い太陽、原子の場所の出目4以上の原子
  function protectedCells(b, C) {
    const s = new Set();
    const bs = bestSun(b, C); if (bs >= 0) s.add(bs);
    for (const i of C.atom) if (b[i] && b[i].type === 'atom' && b[i].pips >= O.keepAtomPips) s.add(i);
    return s;
  }
  const sunActive = b => O.sunGoals.includes(count(b, 'sun'));
  const sunDist = n => Math.min(...O.sunGoals.map(g => Math.abs(g - n)));
  const atomSum = (b, C) => C.atom.reduce((s, i) => s + (b[i] && b[i].type === 'atom' ? b[i].pips : 0), 0);
  function purpleSunPips(b, C) { let m = 0; for (const i of C.P) if (b[i] && b[i].type === 'sun' && !b[i].hacked) m = Math.max(m, b[i].pips); return m; }
  function finished(b, C) {
    return purpleSunPips(b, C) >= O.finishSunPips && atomSum(b, C) >= O.finishAtomSum && count(b, 'shield') >= O.finishShields;
  }

  // ---------- 盤面の評価 ----------
  const rich = obs => O.richSummons > 0 && obs.sp >= obs.summonCost * O.richSummons;
  function V(obs, b, C) {
    const n = count(b, 'sun'), am = rich(obs) ? O.richActMul : 1;
    let v = am * (O.sunGoals.includes(n) ? O.wAct : -O.wDist * sunDist(n));
    for (const i of C.P) { const d = b[i]; if (d && d.type === 'sun' && !d.hacked) v += (d.pips >= O.keepSunPips ? O.wSunPurple : O.wSunPurpleLow) * d.pips; }
    for (const i of C.atom) { const d = b[i]; if (d && d.type === 'atom') v += O.wAtom * Math.pow(d.pips, O.atomPow); }
    const sh = count(b, 'shield'); v += O.wShield * (Math.min(sh, O.shieldCap) + 0.5 * Math.max(0, sh - O.shieldCap));
    for (const d of b) {
      if (!d) continue;
      if (d.type === 'growth' && d.pips < 7) v += O.wGrowth;
      if (d.type === 'joker') v += O.wJoker * d.pips;
      if (d.type === 'sun' && d.hacked) v -= O.hackPen;
      v += O.wPips * d.pips;
    }
    return v;
  }
  // 合成の期待値：to にデッキのランダムな種類の出目+1、from は空く（召喚できるなら出目1のランダムな種類）
  function mergeValue(obs, b, a, C, sumOk) {
    const p = b[a.to].pips + 1;
    let tot = 0;
    for (const t of DECK) {
      const nb = clone(b); nb[a.to] = { type: t, pips: p }; nb[a.from] = null;
      if (sumOk) { let e = 0; for (const t2 of DECK) { const nb2 = clone(nb); nb2[a.from] = { type: t2, pips: 1 }; e += V(obs, nb2, C); } tot += e / DECK.length; }
      else tot += V(obs, nb, C);
    }
    return tot / DECK.length;
  }
  function copyBoard(b, a) { const nb = clone(b); nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips }; return nb; }
  const banned = (b, a, prot) => prot.has(a.from) || prot.has(a.to) || (b[a.to].type === b[a.from].type && (b[a.to].type === 'growth' || b[a.to].type === 'joker'));

  // ---------- ジョーカー ----------
  // 序盤：成長をコピー（出目の高いジョーカーから）
  function copyGrowth(obs, tag) {
    if (obs.wave > O.growthCopyUntil) return null;
    const b = obs.board;
    const a = copies(obs).filter(x => b[x.to].type === 'growth').sort((x, y) => b[y.from].pips - b[x.from].pips)[0];
    return a ? opAct(a, obs, `${tag}：ジョーカー${b[a.from].pips}で成長をコピー`) : null;
  }
  // 置き場所のコピー：原子の場所のジョーカーで出目4以上の原子／バフマスのジョーカーで出目4以上の太陽
  function placeCopy(obs, C, allowSun, tag) {
    const b = obs.board;
    for (const a of copies(obs)) {
      const j = b[a.from], t = b[a.to];
      if (C.atomSet.has(a.from) && t.type === 'atom' && j.pips >= O.keepAtomPips) return opAct(a, obs, `${tag}：原子の場所（${a.from}）のジョーカー${j.pips}で原子をコピー`);
      if (allowSun && C.Pset.has(a.from) && t.type === 'sun' && !t.hacked && j.pips >= O.keepSunPips) return opAct(a, obs, `${tag}：バフマス（${a.from}）のジョーカー${j.pips}で太陽をコピー`);
    }
    return null;
  }
  function puStep(obs, tag) {
    for (const [t, L] of O.puOrder) if (lv(obs, t) < Math.min(L, puMax(obs, t))) { if (canPu(obs, t)) return opPu(t, `${tag}：${nm[t]}をLv${lv(obs, t) + 1}に`); return null; }
    return null;
  }

  // ---------- 判断 ----------
  function decideInner(obs) {
    if (obs.over) return null;
    const b = obs.board, C = cellsOf(obs), tag = `W${obs.wave}`;
    if (obs.wave !== S.wave) { S.wave = obs.wave; ctx.log(`${tag}：太陽${count(b, 'sun')}個・バフマスの太陽${purpleSunPips(b, C)}・原子の場所${atomSum(b, C)}・盾${count(b, 'shield')}`); }
    // ① 序盤の成長のコピー（太陽の数は変わらない）
    const g = copyGrowth(obs, tag); if (g) return g;
    // ② 止める：太陽が活性している、または完成形
    const act = sunActive(b) && (!O.holdNeedFull || full(b)) && atomSum(b, C) >= O.holdMinAtom, fin = finished(b, C);
    if ((act || fin) && rich(obs)) { const p = puStep(obs, `${tag}（止め中）`); if (p) return p; }
    const overCap = !fin && ((O.holdSpCap > 0 && obs.sp >= O.holdSpCap) || rich(obs));
    if ((act || fin) && !overCap) {
      const pc = placeCopy(obs, C, false, `${tag}（止め中）`); if (pc) return pc; // 太陽の数を変えないコピーだけ
      return puStep(obs, `${tag}（止め中）`) || idle(act ? `${tag}：太陽が${count(b, 'sun')}個で活性しているので止めてSPを貯める` : `${tag}：完成形なので止める`);
    }
    // ③ 動く
    const pc = placeCopy(obs, C, true, tag); if (pc) return pc;
    const prot = protectedCells(b, C), u0 = V(obs, b, C);
    // ジョーカーのコピー（評価で。成長は①で）
    let best = null;
    for (const a of copies(obs)) {
      if (b[a.to].type === 'growth' || (b[a.to].type === 'sun' && b[a.to].hacked)) continue;
      const v = V(obs, copyBoard(b, a), C) - u0;
      if (v > O.mergeMin && (!best || v > best.v)) best = { a, v, copy: true };
    }
    if (best) return opAct(best.a, obs, `${tag}：ジョーカー${b[best.a.from].pips}で${dn(b[best.a.to])}をコピー（+${best.v.toFixed(1)}）`);
    if (!full(b)) return summonReady(obs) ? opSummon(`${tag}：召喚`) : null;
    const sumOk = obs.sp >= obs.summonCost;
    for (const a of merges(obs)) {
      if (banned(b, a, prot)) continue;
      const v = mergeValue(obs, b, a, C, sumOk) - u0;
      if (!best || v > best.v) best = { a, v };
    }
    const spend = obs.sp >= obs.summonCost * O.spendSummons;
    if (best && (best.v > O.mergeMin || (spend && best.v > -O.spendTol) || rich(obs))) {
      const a = best.a;
      return opAct(a, obs, `${tag}：${dn(b[a.to])}どうしを合成 ${a.from}→${a.to}（${best.v >= 0 ? '+' : ''}${best.v.toFixed(1)}、太陽${count(b, 'sun')}個）`);
    }
    const pu = puStep(obs, tag); if (pu) return pu;
    // SPが余っていて合成できる組がない → ジョーカーで守らないダイス（成長・盾以外、出目の低いもの）をコピーして組を作る
    if (O.richPair && rich(obs) && !best) {
      const k = copies(obs).filter(a => !prot.has(a.to) && !['growth', 'shield'].includes(b[a.to].type) && !C.Pset.has(a.from))
        .sort((x, y) => b[x.to].pips - b[y.to].pips)[0];
      if (k) return opAct(k, obs, `${tag}：SPが余っているのでジョーカー${b[k.from].pips}で${dn(b[k.to])}をコピーして合成の組を作る`);
    }
    // 行き詰まり：SPが余っていて合成できる組がない → 原子の場所の原子どうし（出目の低い組から。行き先は原子の場所）
    if (O.deadlockAtom && rich(obs) && !best) {
      const bs = bestSun(b, C);
      const k = merges(obs).filter(a => a.from !== bs && a.to !== bs && b[a.to].type === 'atom' && C.atomSet.has(a.to))
        .sort((x, y) => b[x.to].pips - b[y.to].pips)[0];
      if (k) return opAct(k, obs, `${tag}：行き詰まったので原子の場所の${dn(b[k.to])}どうしを合成 ${k.from}→${k.to}`);
    }
    return idle(`${tag}：手がないので待つ`);
  }

  return {
    decide(obs) {
      const r = decideInner(obs);
      const has = x => x && x.ops && x.ops.length;
      if (has(r) && r.ops[0].op === 'act' && obs.control && obs.control.actReadyIn > 1e-9) return null;
      if (has(r) && r.ops[0].op === 'summon' && obs.control && obs.control.summonReadyIn > 1e-9) return null;
      if (has(r)) S.idle = null;
      return r;
    },
  };
}

RD.defineAgent('rdr_b5_n7', { name: '帯5 原子盾太陽', desc: '原子・盾・太陽・成長・ジョーカー（パープルクラブEX）。原子は左の列と上の段、太陽はバフマスで4個活性。活性したら止めてSPを貯める',
  options: OPTIONS, limits: { interval: 0.5 }, create });
})();

(function () {

RD.defineAgent('rdr_b5_p8', {
  name: '帯5 楽園原子コンボ',
  desc: '原子吹雪基礎AIをもとに、コンボを育てる（ジョーカーの低い出目はコンボをコピー、楽園のクリティカルマスのコンボを崩しにくい）ルールベースAI',
  options: {
    // 原子点数（マス→点）。左下・左中・左上角・上列2〜5列目・右中・右下。ほかは0点
    points: { 10: 10, 5: 15, 0: 20, 1: 15, 2: 10, 3: 8, 4: 8, 9: 4, 14: 2 },
    pointsLate: { 10: 10, 5: 15, 0: 20, 1: 15, 2: 15, 3: 15, 4: 20, 9: 10, 14: 8 }, // lateFrom ウェーブ以降の点
    lateFrom: 6,
    pipPow: 1.2,           // 原子点数の出目に掛ける乗数（点×出目^pipPow）
    outer7: [10, 5, 0, 1, 2, 3, 4], // 合成の向きの判定に使う外周（左列3＋上列の2〜5列目4）
    sandMul: 1.5,          // コロシアム：砂に最も近い原子の点の倍率
    // ボーダー B(w)
    hpRef: 1500,           // 火力枠が楽に倒せるとみなすHP（ln で混ぜる）
    fireWeight: 0.1,       // とどめ役のDPS×ゴールまでの時間の重み（小さめ）
    hitsPerPoint: 0.28,    // 原子点1あたりの当たる回数（原子PU5・吹雪あり。計算式の資料から）
    borderMin: 20,         // ボーダーの下限
    bossBorder: { slime: 3, basilisk: 2.5, magician: 1.15 }, // ボス前のボーダーの引き上げ
    basiliskLeftBonus: 3,  // バジリスク前：左列（左下・左中・左上角）の原子点数に足す点
    earlyBorder: { 1: 0.4, 2: 0.4, 3: 0.5, 4: 0.6 }, // 4ウェーブまでのボーダーの倍率（大幅に下げる）
    // 評価の重み（3ウェーブ以降の合成・コピー）
    kappa: 0.3,            // ボーダーを超えた分の原子点の価値（足りない分を1とする）
    wAtom: 100, wBliz: 40, wFire: 15, wGrowth: 5, growthShort: 3.0, wJoker: 2, wPips: 0.5,
    blizGoal: 0.5,         // 1回の吹雪で盤面全体が与えたい減速（上限50%）
    knightBliz: 2.0,       // ナイト前：吹雪の重みの倍率
    // 吹雪×原子（blizAtomFrom ウェーブ以降）：盤面の吹雪の総量（1回の減速の合計 σ）で原子の当たる回数が増える分を原子点数に掛ける
    //   倍率 f(σ)＝1＋blizA×(1−e^(−σ/blizB))（左列に原子3つ・吹雪の数を変えたシミュレーションに合わせた値）。
    //   基準 σ＝blizRef（5W以降のふつうの盤面の吹雪の総量ほど）で1倍になるよう f(σ)÷f(blizRef) を掛ける（ボーダーの目盛りはそのまま）
    blizAtomFrom: 5, blizA: 1.0, blizB: 0.75, blizRef: 0.8,
    earlyReserveSummons: 3, // 4ウェーブまで：召喚この回数分のSPがあるうちは合成を止めない
    earlyUntil: 4,         // 「4ウェーブまで」の境目（合成を止めない・召喚SPを残す）
    fireUnit: 300,         // 火力枠の出目1あたりのDPS（Lv1。抽象化した値）
    firePerLv: 0.9,        // 火力枠のPU1段あたりの火力の増え方（Lv1を1として）
    fireIgnoreFrom: 4,     // このウェーブから、出目 fireIgnorePips 以下の火力枠は価値なし（合成で消してよい）
    fireIgnorePips: 2,
    fireOuterMul: 0.5,     // 外周（原子の点があるマス）にある火力枠の価値の倍率
    topFireMul: 1.3,       // 盤面で一番出目の高い火力枠（1個）の価値の倍率（少し重め）
    hackPen: 30,           // ハッキングされた火力枠1個の罰点
    pip7Pen: 25,           // 出目7を作る罰点
    jgMergePen: 30,        // 成長どうし・ジョーカーどうしの合成の罰点（しにくくする）
    jgMergeMin: 40,        // 成長どうし・ジョーカーどうしは、ほかに手がなく、罰点込みでこれ以上評価が上がるときだけ
    forceGrowthUntil: 0,   // このウェーブまでは、ジョーカーで成長をコピーできるときは必ずコピー（原子コンボAIでは使わない：成長コピーも重みで決める）
    jokerMergeMin: -2,     // ジョーカーでコピーして合成する手：評価の変化がこれ以上なら行う
    mergeMin: 0.5,         // 3ウェーブ以降：評価がこれ以上上がる手だけ合成・コピーする
    emptyDiscount: 0.8,    // 合成で空いたマスに召喚できる見込み（SPが足りないとき）
    knightHpRatio: 0.25,   // ナイト戦：ボスのHPがこの割合以上残っていれば、射程に入る原子を作りに行く
    knightLook: 6,         // ナイト戦：ボスがこれから何秒ぶん進む範囲を射程に入れたいか
    w2FireLv: 2,           // 2ウェーブ：火力枠をこのLvに
    stuckPu: [['atom', 5], ['fire', 5], ['blizzard', 5]], // 詰まったときのPUの順（帯5：原子 → コンボ → 吹雪）
    sinkSummons: 3,        // SPが召喚この回数分以上たまっていれば、使い道を作る（低い出目の組を合成して召喚）
    sinkMaxPips: 2,        // そのとき合成してよい出目の上限
    sinkTol: 15,           // そのとき許す評価の下がり幅
    // 原子コンボAIの追加
    comboCopyBase: 2,      // 1ウェーブから：ジョーカーでコンボをコピーする手の重み＝これ×2^(7−出目)（出目7で2、出目3で32、出目1で128）
    otherCopyBase: 1,      // 1ウェーブから：コンボ以外をコピーする手の罰点＝これ×2^(7−出目)（出目7で1、出目3で16、出目1で64）
    critComboMin: 2,       // クリティカルマスの上のこの出目以上のコンボを合成に使う手は…
    critComboPen: 25,      // …この罰点（評価を下げる）
    critPipFrom: 4,        // 合成でクリティカルマスの出目をこの値以上にする手は…
    critPipPen: 8,         // …この罰点×(出目−critPipFrom＋1)（出目が高いほど強くためらう）
    debug: 0,              // このウェーブ以降、合成の評価を判断履歴に出す（0で出さない）
    // 帯5 楽園原子コンボで足した項目
    useHpScale: true,      // HPの見積もりにトロフィークラスのHPの補正（cfg.hpScale）を入れる
    critJokerBonus: 0,     // 会心マスのジョーカーでコンボをコピーする手に足す重み
    starCopy: ['atom', 'combo'], // 星（出目7）のジョーカーがコピーしてよいダイス（帯5：原子・コンボ。null で制限なし）
    critRule: true,        // 楽園マスの決まり（ユーザー）：出目の高いほうの楽園マスのコンボは合成に使わない。楽園マスを含む合成は、出目4以上なら楽園マスでないほうへ、3以下なら楽園マスへ
    critSplit: 4,
    richSummons: 6,        // SPが召喚この回数分以上たまったら、手がなくても合成を続ける（0でしない）
    richComboFirst: false, // そのとき、コンボどうし（会心マスのコンボは除く）を出目の低い組から先に合成してコンボ数を稼ぐ
  },

  limits: { interval: 0.5 },
  create(ctx) {
    const O = ctx.options;
    const CFG = ctx.info.cfg || {};
    const DECK = ctx.info.deck.map(d => d.type);
    const CLS = {}; for (const d of ctx.info.deck) CLS[d.type] = d.cls;
    const ROLE_T = ['atom', 'blizzard', 'growth', 'joker'];
    const FIRE = DECK.find(t => !ROLE_T.includes(t)) || null; // 火力枠の種類ID
    const COMBO = DECK.includes('combo') ? 'combo' : null;
    const role = t => (t === FIRE ? 'fire' : t);
    const typeOf = r => (r === 'fire' ? FIRE : r);
    const OUTER7 = new Set(O.outer7);
    let POINTS = O.points;
    let LEFT_BONUS = 0; // バジリスク前の左列の上乗せ
    const pt = i => (POINTS[i] || 0) + (POINTS[i] && i % 5 === 0 ? LEFT_BONUS : 0);
    const pw = n => Math.pow(n, O.pipPow);
    const COL_X = [0.9, 1.7, 2.5, 3.3, 4.1], ROW_Y = [2.42, 1.62, 0.82];
    const posXY = d => (d <= 3.5 ? [0, d] : d <= 8.5 ? [d - 3.5, 3.5] : [5, 3.5 - (d - 8.5)]);
    const TRACK = ctx.info.trackLength || 12;

    // ---------- HP表（エンジンと同じ式） ----------
    const v650 = ctx.info.hpSpec !== '6.0.5';
    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = w => (w === 1 ? 100 : v650 ? 20 * (w - 1) * (w + 4) * (w + 6) : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const baseHP = w => { let s = 0; for (let k = 1; k < w; k++) s += waveK(k) * dHP(k); return s; };
    const spawnSteps = w => { let n = 0; for (let k = 1; waveT(w) - (k - 1) * waveDt(w) > 0; k++) n++; return n; };
    const HPS = O.useHpScale && CFG.hpScale != null ? CFG.hpScale : 1;
    const lastHP = w => (baseHP(w) + spawnSteps(w) * dHP(w)) * HPS;

    // ---------- 原子 ----------
    const atomCls = CLS.atom || 11;
    const atomP = lv => 0.04 + 0.003 * (atomCls - 7) + 0.005 * (lv - 1);
    const L5 = -Math.log(1 - atomP(5));   // ボーダーはPU5の原子で考える（盤面の形の目標）
    // 原子の射程（雑魚。通路の位置）。ナイト戦ではボスの大きさで計算し直す
    function rangeOf(i, enemyD) {
      const x = COL_X[i % 5], y = ROW_Y[Math.floor(i / 5)], R = 1.3 + enemyD / 2, out = [];
      const seg = (dist, c, lo, hi, off, dir) => {
        if (Math.abs(dist) > R) return;
        const h = Math.sqrt(R * R - dist * dist), a = Math.max(lo, c - h), b = Math.min(hi, c + h);
        if (b <= a) return;
        // 通路の位置に直す
        if (dir === 'L') out.push([a, b]);
        else if (dir === 'T') out.push([a + 3.5, b + 3.5]);
        else out.push([8.5 + (3.5 - b), 8.5 + (3.5 - a)]);
      };
      seg(x, y, 0, 3.5, 0, 'L'); seg(3.5 - y, x, 0, 5, 0, 'T'); seg(5 - x, y, 0, 3.5, 0, 'R');
      return out;
    }
    const RANGE = Array.from({ length: 15 }, (_, i) => rangeOf(i, 0.75));
    const rangeEnd = i => RANGE[i].reduce((m, r) => Math.max(m, r[1]), 0);

    // ---------- 状態 ----------
    const S = { wave: 0, pair: null, idle: null, knightSeen: false };

    // ---------- 道具 ----------
    const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };
    const lvR = (obs, r) => lv(obs, typeOf(r));
    const puCost = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d && d.puCost != null ? d.puCost : Infinity; };
    const canPu = (obs, t) => !!t && (obs.legal.powerUp || []).includes(t) && obs.sp >= puCost(obs, t);
    // 4ウェーブまで：召喚 earlyReserveSummons 回分のSPがあるうちは、規定値を満たしていても合成を止めない
    const summonsCost = (obs, n) => n * obs.summonCost + 5 * n * (n - 1);
    const keepMerging = obs => obs.wave <= O.earlyUntil && obs.sp >= summonsCost(obs, O.earlyReserveSummons);
    const clone = b => b.map(d => (d ? Object.assign({}, d) : null));
    const full = b => !b.some(d => !d);
    const summonReady = obs => obs.legal.summon && !(obs.control && obs.control.summonReadyIn > 1e-9);
    const merges = obs => obs.legal.acts.filter(a => a.result === 'merge' && critOk(obs, a));
    // 楽園マスの決まり
    function critKeep(obs) { // 楽園マスのコンボのうち出目の高いほう（合成に使わない）
      const b = obs.board; let k = -1;
      for (const p of (obs.field && obs.field.paradise) || []) { const d = b[p.cell]; if (d && d.type === 'combo' && (k < 0 || d.pips > b[k].pips)) k = p.cell; }
      return k;
    }
    function critOk(obs, a) {
      if (!O.critRule) return true;
      const C = new Set(((obs.field && obs.field.paradise) || []).map(p => p.cell));
      if (!C.size) return true;
      const k = critKeep(obs);
      if (a.from === k || a.to === k) return false;
      const fc = C.has(a.from), tc = C.has(a.to);
      if (fc === tc) return true;
      return obs.board[a.to].pips >= O.critSplit ? !tc : tc;
    }
    const copies = obs => obs.legal.acts.filter(a => a.result === 'copy' && !(O.starCopy && obs.board[a.from].pips === 7 && !O.starCopy.includes(obs.board[a.to].type)));
    const opAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
    const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });
    const opPu = (t, note) => ({ ops: [{ op: 'powerUp', type: t }], more: true, note });
    function idle(reason) { if (S.idle === reason) return null; S.idle = reason; return { ops: [], note: reason }; }
    const nm = { atom: '原子', blizzard: '吹雪', growth: '成長', joker: 'ジョーカー', fire: '火力枠' };
    const dn = d => `${nm[role(d.type)] || d.type}${d.pips}`;
    const avgPips = b => { let s = 0, n = 0; for (const d of b) if (d) { s += d.pips; n++; } return n ? s / n : 0; };

    // ---------- 原子点数 ----------
    // 砂に最も近い原子（点のあるマスの原子のうち）だけ×sandMul
    function atomScore(obs, b) {
      let s = 0, best = -1, bd = Infinity;
      const sand = obs.field && obs.field.sand;
      const sp = sand ? posXY(sand.pos) : null;
      b.forEach((d, i) => {
        if (!d || d.type !== 'atom' || !pt(i)) return;
        s += pt(i) * pw(d.pips);
        if (sp) { const dist = Math.hypot(COL_X[i % 5] - sp[0], ROW_Y[Math.floor(i / 5)] - sp[1]); if (dist < bd) { bd = dist; best = i; } }
      });
      if (best >= 0) s += (O.sandMul - 1) * pt(best) * pw(b[best].pips);
      return s;
    }

    // ---------- 吹雪・火力枠 ----------
    const blizStep = (obs, pips) => (0.05 + 0.005 * ((CLS.blizzard || 11) - 7)) * pips + 0.01 * (lv(obs, 'blizzard') - 1);
    function blizSum(obs, b) { let s = 0; for (const d of b) if (d && d.type === 'blizzard' && !d.sealed) s += blizStep(obs, d.pips); return s; }
    // 吹雪の価値：出目に^pipPow を掛けて高い出目を重くする（減速の目標との比較もこの値で）
    function blizVal(obs, b) { let s = 0; for (const d of b) if (d && d.type === 'blizzard' && !d.sealed) s += blizStep(obs, pw(d.pips)); return s; }
    // 吹雪×原子の倍率（blizAtomFrom ウェーブ以降）。σ＝盤面の吹雪の1回の減速の合計（出目の総量）
    const blizF = sg => 1 + O.blizA * (1 - Math.exp(-sg / O.blizB));
    const blizMul = (obs, b) => (CLS.blizzard && obs.wave >= O.blizAtomFrom ? blizF(blizSum(obs, b)) / blizF(O.blizRef) : 1);
    // 原子点数（吹雪込み）：評価・残りHPの見積もりに使う
    const atomEff = (obs, b) => atomScore(obs, b) * blizMul(obs, b);
    const fireMul = obs => 1 + O.firePerLv * (lvR(obs, 'fire') - 1);
    // 火力枠の火力：fireIgnoreFrom ウェーブ以降は出目 fireIgnorePips 以下を数えない。外周の火力枠は fireOuterMul 倍
    //   盤面で一番出目の高い火力枠（1個だけ）は topFireMul 倍で少し重く数える
    function topFire(b) {
      let best = -1;
      b.forEach((d, i) => { if (d && d.type === FIRE && !d.sealed && !d.hacked && (best < 0 || d.pips > b[best].pips)) best = i; });
      return best;
    }
    function fireW(obs, b, i, top) {
      const d = b[i];
      if (obs.wave >= O.fireIgnoreFrom && d.pips <= O.fireIgnorePips) return 0;
      return ((POINTS[i] || 0) > 0 ? O.fireOuterMul : 1) * (i === top ? O.topFireMul : 1);
    }
    function fireCap(obs, b) {
      let s = 0;
      const top = topFire(b);
      b.forEach((d, i) => {
        if (!d || d.type !== FIRE || d.sealed || d.hacked) return;
        s += d.pips * fireW(obs, b, i, top);
      });
      return s * O.fireUnit * fireMul(obs);
    }
    const speedMul = obs => (obs.deathWave ? 1 + (CFG.deathSpeedUp != null ? CFG.deathSpeedUp : 0.2) : 1);
    // 原子ゾーンを抜けてからゴールまでの秒（点のある原子の射程の終わりから）
    //   原子ゾーンの終わり＝点のある原子の射程の終わりを、点×出目で重みづけした平均
    function afterTime(obs, b) {
      let w = 0, sw = 0;
      b.forEach((d, i) => { if (d && d.type === 'atom' && pt(i)) { w += pt(i) * pw(d.pips); sw += pt(i) * pw(d.pips) * rangeEnd(i); } });
      const end = w ? sw / w : 0;
      const slow = Math.min(0.5, 2 * blizSum(obs, b));
      return (TRACK - end) / (0.6 * speedMul(obs) * (1 - slow));
    }

    // ---------- ボーダー ----------
    function border(obs, b) {
      const w = Math.max(1, obs.wave), hp = lastHP(w);
      const ft = Math.max(1, fireCap(obs, b) * afterTime(obs, b));
      const ref = Math.exp((1 - O.fireWeight) * Math.log(O.hpRef) + O.fireWeight * Math.log(ft));
      let B = Math.max(O.borderMin, Math.log(Math.max(1, hp / ref)) / L5 / O.hitsPerPoint);
      // 原子点数は 点×出目^pipPow なので、ボーダーも同じ単位に直す（盤面の平均出目を基準に ×平均^(pipPow−1)）
      B *= Math.pow(Math.max(1, avgPips(b)), O.pipPow - 1);
      const nb = obs.nextBoss && obs.nextBoss.type;
      if (nb && O.bossBorder[nb] && obs.phase !== 'boss') B *= O.bossBorder[nb];
      if (O.earlyBorder[w]) B = Math.max(O.borderMin, B * O.earlyBorder[w]);
      return B;
    }

    // ---------- 盤面の評価 U ----------
    // 原子：ボーダーまでの点は1、超えた分は kappa。吹雪：1回の減速の合計が目標まで。火力枠：原子を抜けた残りHPを処理できる分まで
    // 成長：1個ごとに（原子点数が足りないほど重い）。出目の合計に少し。ハッキングされた火力枠・出目7は罰点
    function U(obs, b, B, ex) {
      const S0 = atomEff(obs, b), short = Math.max(0, (B - S0) / B);
      let u = O.wAtom * (Math.min(S0, B) + O.kappa * Math.max(0, S0 - B)) / B;
      const bz = blizVal(obs, b), knightNext = obs.nextBoss && obs.nextBoss.type === 'knight' && obs.phase !== 'boss';
      // 吹雪：blizAtomFrom ウェーブより前は減速の目標までの項。以降は原子点数への掛け算（atomEff）で数え、ナイト前だけこの項も足す
      if (obs.wave < O.blizAtomFrom || knightNext)
        u += O.wBliz * (knightNext ? O.knightBliz : 1) * (Math.min(bz, O.blizGoal) + 0.1 * Math.max(0, bz - O.blizGoal)) / O.blizGoal;
      const hp = lastHP(Math.max(1, obs.wave));
      const resid = hp * Math.exp(-O.hitsPerPoint * S0 * L5);
      const need = Math.max(1, resid / Math.max(1, afterTime(obs, b)));
      const fc = fireCap(obs, b);
      u += O.wFire * (Math.min(fc, need) + 0.1 * Math.max(0, fc - need)) / need;
      const top = topFire(b);
      b.forEach((d, i) => {
        if (!d) return;
        if (d.type === 'growth' && d.pips < 7) u += O.wGrowth * (1 + O.growthShort * short) * (7 - d.pips) / 6;
        if (d.type === 'joker') u += O.wJoker * d.pips;
        if (d.type === FIRE && d.hacked) u -= O.hackPen;
        // 火力枠：価値なし（fireIgnoreFrom 以降の低い出目）は出目の分も数えない。外周は fireOuterMul 倍
        const m = d.type === FIRE && !d.hacked ? fireW(obs, b, i, top) : 1;
        u += O.wPips * d.pips * m;
      });
      if (ex && ex.pip7) u -= O.pip7Pen;
      return u;
    }
    // 合成の期待値：to にランダムな種類の出目+1、from は空く（召喚で出目1のランダムな種類が入る見込み）
    function mergeValue(obs, b, a, B) {
      const p = b[a.to].pips + 1, sumOk = obs.sp >= obs.summonCost;
      let tot = 0;
      for (const t of DECK) {
        const nb = clone(b); nb[a.to] = { type: t, pips: p }; nb[a.from] = null;
        let v = U(obs, nb, B, { pip7: p >= 7 }), e = 0;
        for (const t2 of DECK) { const nb2 = clone(nb); nb2[a.from] = { type: t2, pips: 1 }; e += U(obs, nb2, B, { pip7: p >= 7 }); }
        e /= DECK.length;
        tot += v + (e - v) * (sumOk ? 1 : O.emptyDiscount);
      }
      tot /= DECK.length;
      if (['joker', 'growth'].includes(b[a.to].type)) tot -= O.jgMergePen;
      tot -= critPen(obs, b, a);
      return tot;
    }
    // クリティカルマス（楽園の会心マス）の罰点：
    //   ・クリティカルマスの上の出目 critComboMin 以上のコンボを合成に使う（from でも to でも、そのコンボがなくなる）
    //   ・合成先がクリティカルマスで、合成後の出目が critPipFrom 以上（出目が高いほど強く）
    function critCells(obs) { const s = new Set(); for (const p of (obs.field && obs.field.paradise) || []) s.add(p.cell); return s; }
    function critPen(obs, b, a) {
      const C = critCells(obs);
      if (!C.size) return 0;
      let pen = 0;
      for (const i of [a.from, a.to]) if (C.has(i) && b[i] && b[i].type === COMBO && b[i].pips >= O.critComboMin) pen += O.critComboPen;
      const p = b[a.to].pips + 1;
      if (C.has(a.to) && p >= O.critPipFrom) pen += O.critPipPen * (p - O.critPipFrom + 1);
      return pen;
    }
    // 1・2ウェーブのジョーカーのコピー：コンボ（重み）と成長（評価の上がり分−ためらい）を比べて、いちばん高い手
    function earlyJokerCopy(obs, B, tag) {
      const b = obs.board, u0 = U(obs, b, B);
      let best = null;
      for (const a of copies(obs)) {
        const p = b[a.from].pips, t = b[a.to].type;
        if (t !== COMBO && t !== 'growth') continue;
        const v = t === COMBO ? comboW(p) + critBonus(obs, a) : copyValue(obs, b, a, B) - u0 - otherPen(p);
        if (!best || v > best.v) best = { a, v };
      }
      if (!best || best.v <= O.mergeMin) return null;
      const a = best.a;
      return opAct(a, obs, `${tag}：ジョーカー${b[a.from].pips}で${b[a.to].type === COMBO ? 'コンボ' : '成長'}をコピー（${best.v.toFixed(1)}）`);
    }
    const comboW = p => O.comboCopyBase * Math.pow(2, 7 - p);
    const critBonus = (obs, a) => (O.critJokerBonus && critCells(obs).has(a.from) ? O.critJokerBonus : 0);
    const otherPen = p => O.otherCopyBase * Math.pow(2, 7 - p);
    // 3ウェーブ以降のジョーカーのコピー：コンボは重み、コンボ以外は評価の上がり分−ためらいの罰点。いちばん高い手
    function bestJokerCopy(obs, b, B, u0) {
      let best = null;
      for (const a of copies(obs)) {
        const p = b[a.from].pips, t = b[a.to].type;
        const v = t === COMBO ? comboW(p) + critBonus(obs, a) : copyValue(obs, b, a, B) - u0 - otherPen(p);
        if (!best || v > best.v) best = { a, v, combo: t === COMBO };
      }
      return best;
    }
    function copyValue(obs, b, a, B) {
      const nb = clone(b); nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips };
      return U(obs, nb, B);
    }
    // 合成の向き：外周7マスと内側の組は、出目が 盤面平均＋1以下なら外周へ、平均＋2以上なら内側へ
    let CRITSET = new Set();
    function dirOk(b, a) {
      if (O.critRule && (CRITSET.has(a.from) !== CRITSET.has(a.to))) return true; // 楽園マスを含む合成は向きを決まりで決める
      const fo = OUTER7.has(a.from), to = OUTER7.has(a.to);
      if (fo === to) return true;
      const n = b[a.to].pips, av = avgPips(b);
      if (n <= av + 1) return to;
      if (n >= av + 2) return !to;
      return true;
    }
    // 同じ組は向きの良いほう（評価の高いほう）だけ
    function bestMerges(obs, list, B) {
      const b = obs.board, m = new Map();
      for (const a of list) {
        if (!dirOk(b, a)) continue;
        const key = Math.min(a.from, a.to) * 15 + Math.max(a.from, a.to);
        const v = mergeValue(obs, b, a, B), cur = m.get(key);
        if (!cur || v > cur.v) m.set(key, { a, v });
      }
      return [...m.values()];
    }
    // ジョーカーでコピーした組を合成
    function pairMerge(obs) {
      if (!S.pair) return null;
      const P = S.pair; S.pair = null;
      const b = obs.board;
      if (!b[P.to] || b[P.to].id !== P.toId) return null;
      const a = merges(obs).filter(x => (x.from === P.from && x.to === P.to) || (x.from === P.to && x.to === P.from))
        .sort((x, y) => (dirOk(b, y) ? 1 : 0) - (dirOk(b, x) ? 1 : 0))[0];
      return a ? opAct(a, obs, `作った組を合成（${dn(b[a.to])}）`) : null;
    }
    // 要求（原子点数・吹雪・火力枠）をすべて満たしているか
    function satisfied(obs, b, B) {
      const S0 = atomEff(obs, b);
      if (S0 < B) return false;
      if (CLS.blizzard && blizSum(obs, b) < O.blizGoal) return false;
      const hp = lastHP(Math.max(1, obs.wave)), resid = hp * Math.exp(-O.hitsPerPoint * S0 * L5);
      return fireCap(obs, b) * afterTime(obs, b) >= resid;
    }

    // ---------- 共通の手 ----------
    // ハッキングされた火力枠を合成して消す（相手がいなければジョーカーでコピーして組を作る）
    function killHacked(obs) {
      const b = obs.board;
      const m = merges(obs).find(a => b[a.from].type === FIRE && b[a.from].hacked);
      if (m) return opAct(m, obs, `ハッキングされた${dn(b[m.from])}を合成して消す`);
      const c = copies(obs).find(a => b[a.to].type === FIRE && b[a.to].hacked);
      if (c) { S.pair = { from: c.from, to: c.to, toId: b[c.to].id }; return opAct(c, obs, `ハッキングされた${dn(b[c.to])}をジョーカーでコピーして消す組を作る`); }
      return null;
    }
    // ジョーカーで成長をコピー（出目の高いジョーカーから）
    function copyGrowth(obs, tag) {
      const b = obs.board;
      const a = copies(obs).filter(x => b[x.to].type === 'growth').sort((x, y) => b[y.from].pips - b[x.from].pips)[0];
      return a ? opAct(a, obs, `${tag}：ジョーカー${b[a.from].pips}で成長をコピー`) : null;
    }
    // ナイト戦：ジョーカーで原子をコピー。ボスのHPが残っていれば、ボスがこれから通る位置を射程に入れるマスのジョーカーから
    function knightFight(obs) {
      const B = obs.boss, b = obs.board;
      const e = obs.enemies.find(x => x.id === B.id) || obs.enemies[0];
      const cs = copies(obs).filter(a => b[a.to].type === 'atom');
      if (!cs.length) return null;
      let pick = null;
      if (e && B.hp >= B.maxHp * O.knightHpRatio) {
        const lo = e.pos, hi = Math.min(TRACK, e.pos + Math.max(0.3, e.speed || 0.6) * O.knightLook);
        let best = 0;
        for (const a of cs) {
          const ov = rangeOf(a.from, e.size || 1.12).reduce((s, r) => s + Math.max(0, Math.min(hi, r[1]) - Math.max(lo, r[0])), 0) * b[a.from].pips;
          if (ov > best) { best = ov; pick = a; }
        }
      }
      if (!pick) pick = cs.sort((x, y) => b[y.from].pips - b[x.from].pips)[0];
      return opAct(pick, obs, `ナイト戦：ジョーカー${b[pick.from].pips}（${pick.from}）で原子をコピー`);
    }

    // ジョーカーの役割（3ウェーブ以降。成長の強制コピーの後）
    //   ① 外周（点のあるマス）のジョーカーで原子をコピーして増やす
    //   ② 吹雪の減速が目標に足りなければ、ジョーカーで吹雪をコピーして増やす
    //   ③ 適応のように、ほかのダイスをコピーしてそのダイスと合成する（合成の期待値が最も高い組）
    function jokerRole(obs, B, u0) {
      const b = obs.board, cs = copies(obs);
      if (!cs.length) return null;
      // コンボ以外のコピーのためらい：評価の上がり分がためらいの罰点を超える手だけ
      const okCopy = a => copyValue(obs, b, a, B) - u0 - otherPen(b[a.from].pips) > O.mergeMin;
      const outerAtom = cs.filter(a => pt(a.from) && b[a.to].type === 'atom' && okCopy(a)).sort((x, y) => pt(y.from) - pt(x.from) || b[y.from].pips - b[x.from].pips)[0];
      if (outerAtom) return opAct(outerAtom, obs, `ジョーカー：外周（${outerAtom.from}）のジョーカー${b[outerAtom.from].pips}で原子をコピー`);
      if (CLS.blizzard && blizSum(obs, b) < O.blizGoal) {
        const bz = cs.filter(a => b[a.to].type === 'blizzard' && okCopy(a)).sort((x, y) => pt(x.from) - pt(y.from) || b[y.from].pips - b[x.from].pips)[0];
        if (bz) return opAct(bz, obs, `ジョーカー：吹雪が足りないのでジョーカー${b[bz.from].pips}で吹雪をコピー`);
      }
      if (!full(b)) return null; // 合成の組を作るのは盤面が埋まってから
      let best = null;
      for (const a of cs) {
        if (b[a.to].type === 'growth') continue;
        const nb = copyBoard(b, a);
        const pair = { from: a.from, to: a.to };
        const back = { from: a.to, to: a.from };
        const ob = Object.assign({}, obs, { board: nb });
        let v = -Infinity, dir = null;
        for (const m of [pair, back]) { if (!dirOk(nb, m)) continue; const x = mergeValue(ob, nb, m, B); if (x > v) { v = x; dir = m; } }
        if (dir) v -= b[a.to].type === COMBO ? 0 : otherPen(b[a.from].pips);
        if (dir && (!best || v > best.v)) best = { a, v };
      }
      if (best && best.v - u0 >= O.jokerMergeMin) {
        S.pair = { from: best.a.from, to: best.a.to, toId: b[best.a.to].id };
        return opAct(best.a, obs, `ジョーカー：${dn(b[best.a.to])}をコピーして合成の組を作る（${(best.v - u0).toFixed(1)}）`);
      }
      return null;
    }
    function copyBoard(b, a) { const nb = clone(b); nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips }; return nb; }

    // ---------- 1・2ウェーブの合成順 ----------
    // 0点原子（出目1・2）→ 吹雪どうし（出目1）→ 火力枠どうし（出目1）→ 吹雪どうし（出目2）→ 火力枠どうし（出目2）
    function earlyOrder(obs, B, tag) {
      const b = obs.board, ms = merges(obs);
      const pick = f => {
        const list = ms.filter(a => f(b[a.from], b[a.to], a));
        const best = bestMerges(obs, list, B).sort((x, y) => y.v - x.v)[0];
        return best ? best.a : null;
      };
      const steps = [
        ['0点原子', (x, y, a) => x.type === 'atom' && y.type === 'atom' && x.pips <= 2 && !pt(a.from) && !pt(a.to)],
        ['吹雪1', (x, y) => x.type === 'blizzard' && y.type === 'blizzard' && x.pips === 1],
        ['火力枠1', (x, y) => x.type === FIRE && y.type === FIRE && x.pips === 1],
        ['吹雪2', (x, y) => x.type === 'blizzard' && y.type === 'blizzard' && x.pips === 2],
        ['火力枠2', (x, y) => x.type === FIRE && y.type === FIRE && x.pips === 2],
      ];
      for (const [label, f] of steps) { const a = pick(f); if (a) return opAct(a, obs, `${tag}：${label}どうしを合成（${a.from}→${a.to}）`); }
      return null;
    }
    // 2ウェーブ：ジョーカー（出目 p）で 0点原子→火力枠→吹雪 の順にコピーして、そのダイスと合成する組を作る
    function jokerPair(obs, p, tag, skipLeft) {
      const b = obs.board;
      const cs = copies(obs).filter(a => b[a.from].pips === p && !(skipLeft && a.from % 5 === 0));
      const order = [
        a => b[a.to].type === 'atom' && !pt(a.to),
        a => b[a.to].type === FIRE,
        a => b[a.to].type === 'blizzard',
      ];
      for (const f of order) {
        const a = cs.find(f);
        if (a) { S.pair = { from: a.from, to: a.to, toId: b[a.to].id }; return opAct(a, obs, `${tag}：ジョーカー${p}で${dn(b[a.to])}をコピーして合成の組を作る`); }
      }
      return null;
    }
    // 成長（出目 g）があるとき：出目 g−1 の合成できる組を合成（ジョーカーどうし・成長どうし、exclude に当たる組は除く）
    function growthMerge(obs, B, maxG, tag, exclude) {
      const b = obs.board;
      const gs = [...new Set(b.filter(d => d && d.type === 'growth' && d.pips >= 2 && d.pips <= maxG).map(d => d.pips))].sort((x, y) => x - y);
      for (const g of gs) {
        const list = merges(obs).filter(a => b[a.to].pips === g - 1 && !['joker', 'growth'].includes(b[a.to].type) && !(exclude && exclude(a)));
        const best = bestMerges(obs, list, B).sort((x, y) => y.v - x.v)[0];
        if (best) return opAct(best.a, obs, `${tag}：成長${g}があるので出目${g - 1}の${dn(b[best.a.to])}どうしを合成`);
      }
      return null;
    }
    function stuckPu(obs, tag) {
      for (const [r, L] of O.stuckPu) {
        const t = typeOf(r);
        if (t && lv(obs, t) < L && canPu(obs, t)) return opPu(t, `${tag}：詰まったので${nm[r]}をLv${lv(obs, t) + 1}に`);
      }
      return null;
    }

    function wave1(obs, B) {
      const b = obs.board;
      const r = earlyJokerCopy(obs, B, 'W1'); if (r) return r;
      const r2 = growthMerge(obs, B, 2, 'W1'); if (r2) return r2;
      if (!full(b)) return summonReady(obs) && obs.sp >= obs.summonCost ? opSummon('W1：並べる') : null;
      if (satisfied(obs, b, B) && !keepMerging(obs)) return idle('W1：規定値を満たしているので合成しない');
      return earlyOrder(obs, B, 'W1');
    }
    function wave2(obs, B) {
      const b = obs.board;
      if (FIRE && lv(obs, FIRE) < O.w2FireLv && canPu(obs, FIRE)) return opPu(FIRE, `W2：火力枠をLv${lv(obs, FIRE) + 1}に`);
      const r0 = pairMerge(obs); if (r0) return r0;
      const r = earlyJokerCopy(obs, B, 'W2'); if (r) return r;
      // 出目3以下の成長があるタイミング：出目−1の組（左列の出目2原子は除く）
      const r2 = growthMerge(obs, B, 3, 'W2', a => b[a.to].type === 'atom' && b[a.to].pips === 2 && a.from % 5 === 0 && a.to % 5 === 0);
      if (r2) return r2;
      if (!full(b)) return summonReady(obs) && obs.sp >= obs.summonCost ? opSummon('W2：召喚') : null;
      if (!satisfied(obs, b, B) || keepMerging(obs)) {
        const r3 = earlyOrder(obs, B, 'W2') || jokerPair(obs, 1, 'W2', false) || jokerPair(obs, 2, 'W2', true);
        if (r3) return r3;
      }
      return stuckPu(obs, 'W2');
    }
    function wave3(obs, B) {
      const b = obs.board;
      if (lv(obs, 'atom') < 5 && canPu(obs, 'atom')) return opPu('atom', `W${obs.wave}：原子をLv${lv(obs, 'atom') + 1}に`);
      const r0 = pairMerge(obs); if (r0) return r0;
      const u0 = U(obs, b, B);
      // ジョーカーのコピー：コンボの重みと、コンボ以外（成長など）の評価−ためらいを比べて、いちばん高い手
      const jc = bestJokerCopy(obs, b, B, u0);
      if (jc && jc.combo && jc.v > O.mergeMin) return opAct(jc.a, obs, `W${obs.wave}：ジョーカー${b[jc.a.from].pips}でコンボをコピー（重み${jc.v}）`);
      if (obs.wave <= O.forceGrowthUntil) { const g = copyGrowth(obs, `W${obs.wave}`); if (g) return g; }
      let best = null;
      if (jc && !jc.combo && b[jc.a.to].type === 'growth' && jc.v > O.mergeMin) return opAct(jc.a, obs, `W${obs.wave}：ジョーカー${b[jc.a.from].pips}で成長をコピー（+${jc.v.toFixed(1)}）`);
      const jr = jokerRole(obs, B, u0); if (jr) return jr;
      if (!full(b)) return summonReady(obs) && obs.sp >= obs.summonCost ? opSummon(`W${obs.wave}：召喚`) : null;
      const BM = bestMerges(obs, merges(obs), B);
      if (O.debug && obs.wave >= O.debug) ctx.log(`DBG W${obs.wave} u0=${u0.toFixed(1)} S=${atomScore(obs,b).toFixed(0)} B=${B.toFixed(0)} bz=${blizSum(obs,b).toFixed(2)} fc=${fireCap(obs,b).toFixed(0)} T=${afterTime(obs,b).toFixed(1)} ` + BM.map(m => `${dn(b[m.a.to])}${m.a.from}>${m.a.to}:${(m.v-u0).toFixed(1)}`).join(' '));
      // 成長どうし・ジョーカーどうしは、ほかに評価の上がる合成がないときだけ（罰点込みで評価する）
      const isJG = m => ['joker', 'growth'].includes(b[m.a.to].type);
      for (const pass of [false, true]) {
        for (const m of BM) {
          if (isJG(m) !== pass) continue;
          const v = m.v - u0;
          if (v > (pass ? O.jgMergeMin : O.mergeMin) && (!best || v > best.v)) best = { a: m.a, v };
        }
        if (best) break;
      }
      if (best) {
        const a = best.a;
        return opAct(a, obs, best.copy
          ? `W${obs.wave}：ジョーカー${b[a.from].pips}で${dn(b[a.to])}をコピー（+${best.v.toFixed(1)}）`
          : `W${obs.wave}：${dn(b[a.to])}どうしを合成 ${a.from}→${a.to}（+${best.v.toFixed(1)}、原子点数${atomScore(obs, b).toFixed(0)}/${B.toFixed(0)}）`);
      }
      // 4ウェーブまでは合成を止めない：評価の上がる手がなくても、召喚できるなら評価の下がり方が最も小さい組を合成
      if (keepMerging(obs)) {
        const k = BM.filter(m => !isJG(m)).sort((x, y) => y.v - x.v)[0];
        if (k) return opAct(k.a, obs, `W${obs.wave}：合成を止めない（${dn(b[k.a.to])}どうし ${(k.v - u0).toFixed(1)}）`);
      }
      return stuckPu(obs, `W${obs.wave}`) || richSink(obs, BM, u0) || spSink(obs, B, BM, u0);
    }
    // SPの使い道がない（盤面が埋まり、評価の上がる手もPUもない）のにSPが余っているとき：
    //   出目 sinkMaxPips 以下の組を、評価の下がり方が小さいものから合成して召喚に回す
    function richSink(obs, BM, u0) {
      if (!O.richSummons || obs.sp < obs.summonCost * O.richSummons) return null;
      const b = obs.board, C = critCells(obs);
      const ok = m => !(C.has(m.a.from) && b[m.a.from].type === COMBO) && !(C.has(m.a.to) && b[m.a.to].type === COMBO) && b[m.a.to].pips < 6;
      if (O.richComboFirst) {
        const c = BM.filter(m => ok(m) && b[m.a.to].type === COMBO).sort((x, y) => b[x.a.to].pips - b[y.a.to].pips || y.v - x.v)[0];
        if (c) return opAct(c.a, obs, `W${obs.wave}：SPが余っているのでコンボ${b[c.a.to].pips}どうしを合成してコンボ数を稼ぐ`);
      }
      const k = BM.filter(m => ok(m) && !['joker', 'growth'].includes(b[m.a.to].type)).sort((x, y) => y.v - x.v)[0];
      return k ? opAct(k.a, obs, `W${obs.wave}：SPが余っているので${dn(b[k.a.to])}どうしを合成（${(k.v - u0).toFixed(1)}）`) : null;
    }
    function spSink(obs, B, BM, u0) {
      if (obs.sp < obs.summonCost * O.sinkSummons) return null;
      const b = obs.board;
      const c = BM.filter(m => b[m.a.to].pips <= O.sinkMaxPips && !['joker', 'growth'].includes(b[m.a.to].type))
        .sort((x, y) => y.v - x.v)[0];
      if (!c || c.v - u0 < -O.sinkTol) return null;
      return opAct(c.a, obs, `W${obs.wave}：SPが余っているので${dn(b[c.a.to])}どうしを合成して召喚に回す（${(c.v - u0).toFixed(1)}）`);
    }

    // ---------- 判断 ----------
    function decideInner(obs) {
      if (obs.over) return null;
      POINTS = obs.wave >= O.lateFrom ? O.pointsLate : O.points;
      LEFT_BONUS = obs.nextBoss && obs.nextBoss.type === 'basilisk' && obs.phase !== 'boss' ? O.basiliskLeftBonus : 0;
      if (obs.wave !== S.wave) { S.wave = obs.wave; S.pair = null; ctx.log(`W${obs.wave}：ボーダー ${border(obs, obs.board).toFixed(0)}・原子点数 ${atomScore(obs, obs.board).toFixed(0)}`); }
      POINTS = obs.wave >= O.lateFrom ? O.pointsLate : O.points;
      LEFT_BONUS = obs.nextBoss && obs.nextBoss.type === 'basilisk' && obs.phase !== 'boss' ? O.basiliskLeftBonus : 0;
      CRITSET = new Set(((obs.field && obs.field.paradise) || []).map(p => p.cell));
      const B = border(obs, obs.board);
      const r1 = killHacked(obs); if (r1) return r1;
      if (obs.phase === 'boss' && obs.boss && obs.boss.type === 'knight') { const r = knightFight(obs); if (r) return r; }
      if (obs.wave <= 1) return wave1(obs, B) || idle('W1：待つ');
      if (obs.wave === 2) return wave2(obs, B) || idle('W2：待つ');
      return wave3(obs, B) || idle(`W${obs.wave}：待つ`);
    }

    return {
      decide(obs) {
        const saved = S.pair;
        const r = decideInner(obs);
        if (r && r.ops && r.ops.length && r.ops[0].op === 'act' && obs.control && obs.control.actReadyIn > 1e-9) { S.pair = saved; return null; }
        if (r && r.ops && r.ops.length) S.idle = null;
        return r;
      },
    };
  },
});

})();
