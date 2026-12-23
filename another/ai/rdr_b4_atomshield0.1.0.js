// 帯4 原子盾太陽（R15）のAI（AI API v1）  rdr_b4_atomshield 0.1.0
// リリース版対戦AI作成プロジェクト（2026-12-11）。対戦トロフィークラス15〜18の新しいラインナップの相手用。
// エンジン：AnotherRD 0.19.0（変えない）。乱数は使わない。
//
// AIのID：rdr_b4_r15 ＝ R15 原子盾太陽（原子・盾・太陽・成長・ジョーカー。スキンはパープルクラブEXだけ。盾 9〜13）
// 系統は 2 原子・吹雪（rdr_b4_atom）。別のチャットが rdr_b4_atom を直しているので、ぶつからないよう別ファイルにした。
//
// ユーザーと決めた基本の動き（2026-12-11。帯4_AI作業計画 §B.2）
//   ・原子が主な火力。左の列と上の段（7マス）が原子の場所。原子は外側に向けて合成する。
//     原子の場所にある出目4以上の原子は合成に使わない。原子の場所のジョーカーで出目4以上の原子をコピーしてもよい。
//   ・太陽はトドメ役。4個（または7個）で活性させ、パープルクラブのバフマスに出目4以上の太陽を置く
//     （バフマスに向けて合成し、乗ったら残す。バフマスのジョーカーで出目4以上の太陽をコピーしてもよい）。
//     バフマスが原子の場所にあっても、そこは太陽の場所にする。
//   ・盤面でいちばん火力の高い太陽以外は合成の材料にしてよい。盾は数を増やしたいので残す（評価で残る）。
//   ・成長どうし・ジョーカーどうしは合成しない（成長は放っておけば変わる。手がなければ待つ）。
//   ・序盤はジョーカーで成長をどんどんコピーする。
//   ・太陽が活性したら動きを止めてSPを貯める（PUはする）。活性が切れたら動く。完成形でも動かない。
//     止めている間も、太陽の数を変えないジョーカーのコピー（成長・原子の場所の原子）はする。
//   ・PU：原子 → 太陽 → 盾。ボスごとに変える動きはなし。
// 測ってから足した決まり（練習モードの到達ウェーブで決めた。対応表と測定 0.1.0 §3）
//   ・活性で止めるのは盤面が埋まってから（holdNeedFull）。空きがあるうちは召喚する。
//     決まりのまま（空きがあっても止める）だと、W1の出目1の太陽4個で止まったまま負ける（平均W7）。
//   ・SPが召喚6回分以上たまり、PUも済んだら、完成形でなければ止めるのをやめて出目を上げる（richSummons）。
//     そのとき太陽の個数を軽く見て、合成できる組がなければジョーカーで組を作る（richPair）。
//     それでも組がなければ、原子の場所の出目4以上の原子どうしを合成する（deadlockAtom。行き先は原子の場所）。
// 判断の間隔 0.5秒（limits.interval）。ほかの操作の間隔はエンジンの既定のまま。
// 手加減の包みで合成が置き換わっても、毎回盤面を読み直すので壊れない。
'use strict';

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

RD.defineAgent('rdr_b4_r15', { name: '帯4 R15 原子盾太陽', desc: '原子・盾・太陽・成長・ジョーカー（パープルクラブEX）。原子は左の列と上の段、太陽はバフマスで4個活性。活性したら止めてSPを貯める',
  options: OPTIONS, limits: { interval: 0.5 }, create });
})();
