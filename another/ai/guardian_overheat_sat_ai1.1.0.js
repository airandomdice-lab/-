// 守護者・過熱＋衛星 汎用デッキAI 1.1.0（AI API v1）  RD.defineAgent('gdheat_sat', ...)
// エンジン：AnotherRD 1.8.1（本筋 9.x を取り込んだ版）で作成・測定。複合（version:'mix'）前提（ブラッドムーン・彗星はEX）。
//
// デッキ（汎用。デッキの中身から動きを決める）：
//   火力役：守護者（guardian）または過熱（overheat）。両方入っていても動く
//   衛星  ：月（moon）・ブラッドムーン（bloodmoon）・彗星（ax_comet）のどれか（複数でも動く。月の裏などの特性は activeCounts で読む）
//   補助  ：適応（adaptive）・成長（growth）・ジョーカー（joker）
//   例：守護者・月・適応・成長・ジョーカー／過熱・彗星・適応・成長・ジョーカー
//   ほかのダイスが入っていても止まらない（知らない攻撃ダイスは登録の攻撃力から火力を出す）
//   自由枠（1.1.0〜）：火力役・衛星・成長・ジョーカー＋自由枠1つの形も想定（適応も自由枠の1つとして扱う）。ロイヤルは7.1.0版（royal_710）で測った
//
// 自由枠の扱い（1.1.0〜。資料「自由枠ダイス_理解資料」の型ごと）：
//   合成で撃つ（ロイヤル・沈黙・転移・咲夜・砂嵐の砂）：ふだんは攻撃ダイス・合成の材料として数える。
//       撃ちどきの上乗せ（fireW）と、撃ってよいときにペアを作って撃つ手順（fireMode）を入れたが、測った範囲で効果がなかったので fireMode は既定で切る。
//       撃ってよいとき：対戦・自分の通路が安全・盤面が埋まっている・召喚 fireKeep 回分のSPが残る（ロイヤル・沈黙は相手の盤面が8個以上）。
//       咲夜は自分が危ないとき・ボス、砂は相手のボス戦、転移は相手のボス戦で大きく見る。
//   祝福のダイス：合成するたびにゲージの分（出目^1.25×blessW）を上乗せ。
//   置いて効く：死は即死のぶん攻撃力×2.5、光の剣×3、雪玉×1.4（どれも衛星の隣ほど高く見る）。盾は個数（出目は関係ない）、吹雪は出目の減速、フローは出目の加速（対戦のみ）。
//   亀裂：盤面でいちばん高い亀裂の出目で、全体の火力を ×(1＋0.6×3段×段ごとの割合×出目)（PUで割合が上がるのでPUも選ばれる）。
//   盤面をいじる・時間で変わる（スイッチ・養分・適応・ランダム成長・壊れた成長）：合成・コピーと同じく、入れ替え・養分の手も U で比べる。
//       予告（ボスのスキル・相手の暗殺）が出たマスのダイスは、スイッチ・合成で逃がす。沈黙中のダイスは合成の候補から外す。
//   エンチャントはAI対応なし（ゲーム側にAIの操作がない）。
//
// 考え方（核）：rdr_ce_heatcharge（協力 月過熱）と同じ「盤面の価値 U＝1秒あたりの火力の見積もり」を使い、
//   重ねる操作（合成・コピー）は、結果の種類の抽選まで期待値で比べて U が最も上がる手を選ぶ。
//   ・守護者：攻撃力×(1＋段階別攻撃力強化)^段階。段階はダイスごと（観測の state.stage）。
//       合成先（ドラッグしない側）の周囲8マスの守護者が2段階上がる（上限は出目）→ 合成先が守護者の隣になる手が自然に選ばれる。
//       守護者を合成の材料にする・ジョーカーで新しく作ると段階0から。価値は「いまの段階」と「出目の上限の段階」の間（options.gdPot）で見る。
//   ・過熱：段階 s で攻撃力×(1＋r)^s・会心ダメージ×(1＋q)^s。段階は7秒ごとに1つ下がるので、価値は最近の段階の平均で見る。
//       狙える敵がいるあいだ、SPがあれば段階を上げる（召喚より先。options.ohRes で召喚の分を残せる）。
//   ・月：隣の攻撃速度。3・5・7個（裏は2・4・6）で活性：速度×1.03・会心率＋5%×出目・攻撃力＋10%×出目。
//   ・ブラッドムーン：隣の攻撃回数×出目（月・彗星の速度とは大きいほう）。2・3・5個で活性：×(1＋クラス÷20)×出目、隣の攻撃力×出目、スプラッシュ。
//   ・彗星：隣の攻撃速度（クラス−3で月と同じ式。活性は×(1＋0.035×出目)）。隣の基本攻撃ごとに出目×10%で先頭へ出目の数の追加弾
//       （活性は会心率が出目²＋PU %以上）、別に出目×10%で先頭以外へ1発ずつ。1・3・5・6個で活性。
//   ・活性は盤面の個数で決まるので、U を出すたびに数え直す（合成・コピーで活性が切れる・入る手も比べられる）。
//   ・成長・ジョーカー・適応：成長は「そのマスで出目+1の何かに変わる」見込み。ジョーカーはコピーできるいちばん良いダイスの見込み。
//       適応は自分の攻撃（小さい）だけで数える（同じ出目ならどれとも合成できるので、合成の材料として使われやすい）。
// 判断の順（1回の decide で操作1つ、more:true で続ける）：
//   1. 過熱の段階上げ（デッキに過熱があり、盤面に過熱があり、狙える敵がいて、SPが足りる）
//   2. ボスの予告マスのダイスを逃がす（相方の暗殺の出目上げの予告からは逃がさない）
//   （序盤：ウェーブ options.open までは、盤面が埋まるまで召喚だけ）
//   3. ジョーカーでコピーした組の合成（前の手の続き）
//   4. 決まった得のある手（コピー）で U が上がるもの
//   5. 召喚（空きがありSPがあれば。とても良い合成があれば先に合成）
//   6. 合成（期待値で U が上がるもの。盤面が埋まってSPが余っていれば、損の小さい手も）
//   7. PU（U の増え方÷コストが大きいものから。過熱はPUしない＝1で扱う）
//   8. 止まり防止：召喚・合成・PUのどれかができるのに options.stallSec 秒操作していなければ、召喚 → PU → 損の最も小さい合成 → 過熱
//
// options：
//   interval  判断・召喚・重ねる操作・ドラッグの間隔の秒（既定 0.5）
//   stallSec  止まり防止の秒（既定 9）
//   gdPot     守護者の伸びしろの重み（0＝いまの段階だけ、1＝出目の上限の段階。既定 0.5）
//   ohRes     盤面が埋まっていないとき、過熱の段階上げで残す召喚の回数（既定 0）
//   open      序盤のウェーブ（このウェーブまでは盤面が埋まるまで召喚だけ。既定 1）
//   splashW   ブラッドムーンのスプラッシュの重み（既定 0.4）
//   ohMode    過熱の段階上げ：1＝盤面が埋まるまでは危ないとき（先頭が ohLine を越えた・ボス戦）だけ、0＝いつでも（既定 1。0は試験で悪化）
//   ohLine    上の「危ない」の線（通路の進み具合 0〜1。既定 0.5）
//   ohKeep    盤面が埋まった後、過熱の段階上げで残す召喚の回数（既定 0。2・4は差なし）
//   nfMerge   盤面が埋まっていなくて召喚できないとき、この値×召喚1回ぶんより得な合成だけする（既定 99＝しない。0.15で 153→181勝/432）
//   fullLoss  盤面が埋まっているとき、この値×召喚1回ぶんまでの損の合成はする（既定 0.3。0・1は差なし）
//   refillPlus 合成の見込みで、いまのSPに足す召喚の回数（既定 0。1は差なし）
//   pk        出目の重み（火力∝出目^pk。既定 1.25。1.6・2は悪化）
//   fireMode  合成で撃つ妨害を、撃ってよいときにペアを作って撃つ（既定 0。1は 306→290勝/540 で効果なし）
//   fireW     撃ってよいときの、妨害の合成への上乗せの重み（既定 1。0と差なし）／fireKeep 撃つときに残す召喚の回数（既定 3）／fireLoss 撃つ手順で許す損（既定 1.5）
//   blessW    祝福のダイスの合成のゲージの重み（既定 0.5）
//   shieldW・blizW・flowW  盾1個・吹雪の減速・フローの加速の価値（基準の火力×これ。既定 4・6・3）
//   debug     1でエラーを投げる（試験用）
// 乱数は使わない（ctx.rng も引かない。同じシードで同じ動き）。
// 変更履歴：
//   1.0.0（2026-12-20）：初版。AnotherRD 1.8.1 で作成・測定。
//   1.1.0（2026-12-20）：自由枠の対応（上の「自由枠の扱い」）。自由枠のないデッキでは 1.0.0 と同じ動き。
//
// 測定（1.0.0）：対戦、複合（HP 6.5.0）、こちら 衛星クラス12・火力役11・成長11・ジョーカー11・適応15・CD3000・フィールドなし・判断0.5秒。
//   相手：シーズン1ランクマのプール（s1rank.js）から9デッキ、プールのAI・設定のまま（判断1秒）。各12試合（シード 500＋7919k）
//   デッキ                     このAI      組み込み「標準」
//   守護者・月                  41/108      16/108
//   守護者・ブラッドムーン       53/108      23/108
//   守護者・彗星                44/108      15/108
//   過熱・月                    25/108       5/108
//   過熱・ブラッドムーン         48/108      17/108
//   過熱・彗星                  50/108      10/108
//   合計                       261/648     86/648
//   弱いところ：過熱・月（盤面が出目2の過熱と月で止まり、合成が進まない）。月太陽ロイヤル・月太陽盾に負け越し。
//   12試合ずつなので1組の差（±3勝ほど）は誤差の範囲。
(() => {
'use strict';

const ID = 'gdheat_sat';
// 登録が読めないダイスの重み（出目1あたりの火力の目安）
const W0 = { adaptive: 1.2, growth: 1, joker: 1, guardian: 4, overheat: 5, moon: 0, bloodmoon: 0, ax_comet: 0, scope: 0 };
// 自由枠（1.1.0〜）：攻撃力だけでは見えない強さ（登録の攻撃力×これ）
const XM = { death: 2.5, lightsword: 3, snowball: 1.4 };
// 合成で撃つ妨害（対戦のみ）：合成前の出目1あたりの上乗せ（基準の火力×これ）。祝福のダイスはゲージ（練習でも）
const FIRE = { royal: 1.2, silence: 1.2, transfer: 1.0, ax_sakuya: 0.8, sand: 0.6 };
const GROWTHS = new Set(['growth', 'brokengrowth', 'randomgrowth']);
const SATS = new Set(['moon', 'bloodmoon', 'ax_comet']);
const NOPU = new Set(['charge', 'overheat']);
const INIT = { N: 1, R: 3, H: 5, L: 7 };
const REF = 30;
const N8 = []; for (let i = 0; i < 15; i++) { N8[i] = []; const r = Math.floor(i / 5), c = i % 5;
  for (let j = 0; j < 15; j++) { if (i === j) continue; const r2 = Math.floor(j / 5), c2 = j % 5; if (Math.abs(r - r2) <= 1 && Math.abs(c - c2) <= 1) N8[i].push(j); } }

RD.defineAgent(ID, {
  name: '守護者・過熱＋衛星 汎用',
  desc: '守護者か過熱を火力役に、月・ブラッドムーン・彗星を衛星に、適応・成長・ジョーカーで盤面を作る汎用AI。盤面の火力の期待値が最も上がる手を選ぶ（守護者は隣で合成して段階を上げ、過熱はSPで段階を上げる）',
  options: { interval: 0.5, stallSec: 9, gdPot: 0.5, ohRes: 0, ohMode: 1, ohLine: 0.5, fullLoss: 0.3, nfMerge: 99, open: 1, splashW: 0.4, debug: 0 },
  limits: o => {
    const v = o && o.interval != null ? +o.interval : 0.5;
    const s = isFinite(v) && v > 0 ? v : 0.5;
    return { interval: s, summonInterval: s, actInterval: s, dragTime: s };
  },
  create(ctx) { return guard(ctx, core(ctx)); },
});

// ---------- 止まり防止の包み ----------
function guard(ctx, inner) {
  const O = ctx.options || {};
  const SEC = O.stallSec != null ? +O.stallSec : 9;
  let lastOp = 0;
  const actReady = obs => !(obs.control && (obs.control.actReadyIn > 1e-9 || obs.control.dragging));
  return {
    decide(obs) {
      let r;
      try { r = inner.decide(obs); } catch (e) { if (O.debug) throw e; r = null; }
      if (r && r.ops && r.ops.length) { lastOp = obs.t; return r; }
      if (obs.over) return r;
      if (obs.t - lastOp >= SEC) {
        let f = null;
        try { f = inner.fallback(obs); } catch (e) { if (O.debug) throw e; f = null; }
        if (f && f.ops && f.ops.length) {
          if (f.ops[0].op === 'act' && !actReady(obs)) return r;
          lastOp = obs.t;
          f.note = `止まり防止：${f.note || ''}`;
          return f;
        }
      }
      return r;
    },
  };
}

// =====================================================================
function core(ctx) {
  const O = ctx.options || {};
  const INFO = ctx.info;
  const DECK = INFO.deck.map(d => d.type);
  const DI = {}; for (const d of INFO.deck) DI[d.type] = d;
  const HAS = t => DECK.includes(t);
  const NB = INFO.board.neighbors;
  const coop = INFO.mode === 'coop';
  const CDX = Math.max(1.01, ((INFO.cfg && INFO.cfg.cd) || 2000) / 100);
  const BC = INFO.baseCrit != null ? INFO.baseCrit : 0.05;
  const E0 = 1 + BC * (CDX - 1);
  const PK = O.pk != null ? +O.pk : 1.25;
  const GD_POT = O.gdPot != null ? +O.gdPot : 0.5;
  const OH_RES = O.ohRes != null ? +O.ohRes : 0;
  const OH_LINE = O.ohLine != null ? +O.ohLine : 0.5;
  const OH_MODE = O.ohMode != null ? +O.ohMode : 1;
  const FULL_LOSS = O.fullLoss != null ? +O.fullLoss : 0.3;
  const NF_MERGE = O.nfMerge != null ? +O.nfMerge : 99;
  const OH_KEEP = O.ohKeep != null ? +O.ohKeep : 0;
  const REFILL_PLUS = O.refillPlus != null ? +O.refillPlus : 0;
  const BATTLE = INFO.mode === 'battle';
  const FLOW_W = O.flowW != null ? +O.flowW : 3;
  const SHIELD_W = O.shieldW != null ? +O.shieldW : 4;
  const BLIZ_W = O.blizW != null ? +O.blizW : 6;
  const FIRE_W = O.fireW != null ? +O.fireW : 1;
  const BLESS_W = O.blessW != null ? +O.blessW : 0.5;
  const FIRE_KEEP = O.fireKeep != null ? +O.fireKeep : 3;
  const SAND_STORM = !!(DI.sand && DI.sand.trait && DI.sand.trait.id === 'storm');
  const FIRE_MODE = O.fireMode != null ? +O.fireMode : 0;
  const FIRE_LOSS = O.fireLoss != null ? +O.fireLoss : 1.5;
  const OPEN = O.open != null ? +O.open : 1;
  const SPLASH_W = O.splashW != null ? +O.splashW : 0.4;
  const NM = {}; for (const d of INFO.deck) NM[d.type] = d.name;
  const dn = d => `${NM[d.type] || d.type}${d.pips}`;
  const S = { pair: null, idle: null, wave: 0, sBar: 2, sT: 0 };
  // 衛星の活性になる個数（特性込み。デッキの activeCounts）
  const AC = {};
  for (const t of SATS) if (HAS(t)) AC[t] = (DI[t].activeCounts && DI[t].activeCounts.length) ? DI[t].activeCounts
    : { moon: [3, 5, 7], bloodmoon: [2, 3, 5], ax_comet: [1, 3, 5, 6] }[t];
  const SAT_LIST = Object.keys(AC);

  // ---------- 登録の値（読むだけ） ----------
  const DEF = t => { const d = DI[t]; return d && typeof RD !== 'undefined' && RD.DICE ? RD.DICE[d.id] : null; };
  const clsOf = t => (DI[t] && DI[t].cls) || 7;
  const svOf = (t, key, lv) => { const D = DEF(t), a = D && D[key]; if (!Array.isArray(a)) return null; const r = DI[t].rar;
    return a[0] + (a[1] || 0) * (clsOf(t) - (INIT[r] || 1)) + (a[2] || 0) * ((lv || 1) - 1); };
  const ATTACKS = {}; for (const d of INFO.deck) { const D = DEF(d.type); ATTACKS[d.type] = D ? !D.buff : !!d.attacks; }
  for (const t of SATS) if (HAS(t)) ATTACKS[t] = false;

  // ---------- 道具 ----------
  const lvOf = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };
  const deckOf = (obs, t) => obs.deck.find(x => x.type === t);
  const sumCost = (obs, n) => n * obs.summonCost + 5 * n * (n - 1);
  const summonReady = obs => obs.legal.summon && !(obs.control && obs.control.summonReadyIn > 1e-9);
  const actReady = obs => !(obs.control && (obs.control.actReadyIn > 1e-9 || obs.control.dragging));
  const opAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
  const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });
  const opPu = (t, note) => ({ ops: [{ op: 'powerUp', type: t }], more: true, note });
  function idle(r) { if (S.idle === r) return null; S.idle = r; return { ops: [], note: r }; }
  const stOf = d => (d && d.type === 'guardian' && d.state && d.state.stage) || 0;
  const clone = b => b.map(d => (d ? { type: d.type, pips: d.pips, st: d.st != null ? d.st : stOf(d), sealed: d.sealed, hacked: d.hacked } : null));
  const pw = p => Math.pow(p, PK);

  function typeProbs(obs) {
    const bl = obs.field && obs.field.blessing;
    if (bl && Array.isArray(bl.weights) && bl.weights.length === DECK.length) {
      const s = bl.weights.reduce((a, b) => a + b, 0) || 1;
      return DECK.map((t, k) => [t, bl.weights[k] / s]);
    }
    return DECK.map(t => [t, 1 / DECK.length]);
  }

  // ---------- 価値の文脈（判断1回ごとに作る） ----------
  function mkCtx(obs, lvs) {
    const lv = t => (lvs && lvs[t] != null) ? lvs[t] : lvOf(obs, t);
    const W = {}, CDT = {};
    for (const t of DECK) {
      CDT[t] = CDX;
      if (!ATTACKS[t]) { W[t] = 0; continue; }
      const D = DEF(t);
      if (t === 'overheat') {
        const r = svOf(t, 'r', 1) || 0.3, q = svOf(t, 'q', 1) || 0.4, s = S.sBar;
        W[t] = 400 * Math.pow(1 + r, s) / 1.7 / REF; CDT[t] = CDX * Math.pow(1 + q, s); continue;
      }
      const atk = svOf(t, 'atk', lv(t)), spd = D && Array.isArray(D.spd) ? D.spd[0] + (D.spd[1] || 0) * (clsOf(t) - (INIT[DI[t].rar] || 1)) : null;
      if (atk != null && spd > 0) W[t] = atk / spd / REF * (XM[t] || 1);
      else W[t] = W0[t] != null ? W0[t] : ({ N: 1.5, R: 2, H: 2.5, L: 3.5 }[DI[t].rar] || 2);
    }
    const gdStep = HAS('guardian') ? (svOf('guardian', 'step', 1) || 1.25) : 0;
    const moonK = HAS('moon') ? { a: 0.07 + 0.01 * (clsOf('moon') - 7), b: 0.02 * (lv('moon') - 1) } : null;
    const cometK = HAS('ax_comet') ? { a: 0.07 + 0.01 * (clsOf('ax_comet') - 3 - 7), b: 0.02 * (lv('ax_comet') - 1), L: lv('ax_comet'),
      fp: svOf('ax_comet', 'frontP', 1) || 0.1, op: svOf('ax_comet', 'otherP', 1) || 0.1 } : null;
    const bmK = HAS('bloodmoon') ? { cls: clsOf('bloodmoon'), spdK: svOf('bloodmoon', 'spdK', 1) || 1, atkK: svOf('bloodmoon', 'atkK', 1) || 1,
      r: 1.5 / Math.pow(2, 5 - Math.min(5, lv('bloodmoon'))) } : null;
    const scopeP = HAS('scope') ? Math.min(1, svOf('scope', 'prob', lv('scope')) || 0.2) : 0;
    const crackPct = HAS('crack') ? (svOf('crack', 'pct', lv('crack')) || 0.044) : 0;
    let ref = 0; for (const t of DECK) if (W[t] > ref) ref = W[t];
    const nAll = (obs.enemies || []).filter(e => e.reachable !== false).length;
    const nEn = Math.max(1, Math.min(3, nAll - 1));
    const crowd = Math.max(0, Math.min(1, (nAll - 1) / 3));
    const cc = new Array(15).fill(0);
    if (obs.field && Array.isArray(obs.field.paradise)) for (const x of obs.field.paradise) if (x && x.cell >= 0 && x.cell < 15) cc[x.cell] = +x.crit || 0;
    return { W, CDT, gdStep, moonK, cometK, bmK, scopeP, crackPct, ref: ref || 1, nEn, crowd, cc, fresh: null };
  }

  // 守護者の見込みの段階
  const gdEff = (p, st) => (st || 0) + GD_POT * Math.max(0, p - (st || 0));

  // マス i の攻撃ダイス（種類 t・出目 p・段階 st）の価値。act：衛星の活性 {moon, bloodmoon, ax_comet}
  function attVal(C, b, i, t, p, act, st) {
    const w = C.W[t]; if (!w) return 0;
    let spd = 0, mp = 0, sc = 0, bmA = 1, bmS = null, cp = 0;
    for (const j of NB[i]) {
      const n = b[j]; if (!n || n.sealed) continue;
      if (n.type === 'moon' && C.moonK) { let r = C.moonK.a * n.pips + C.moonK.b; if (act.moon) r *= 1.03; if (r > spd) spd = r; if (n.pips > mp) mp = n.pips; }
      else if (n.type === 'ax_comet' && C.cometK) { let r = C.cometK.a * n.pips + C.cometK.b; if (act.ax_comet) r *= 1 + 0.035 * n.pips; if (r > spd) spd = r; if (n.pips > cp) cp = n.pips; }
      else if (n.type === 'bloodmoon' && C.bmK) {
        const m = (act.bloodmoon ? 1 + C.bmK.cls / 20 : 1) * (1 + (n.pips - 1) * C.bmK.spdK);
        const r = m > 1 ? 1 - 1 / m : 0; if (r > spd) spd = r;
        if (act.bloodmoon) { const am = 1 + (n.pips - 1) * C.bmK.atkK; if (am > bmA) bmA = am; const sm = 1 + 0.1 * n.pips; if (!bmS || sm > bmS) bmS = sm; }
      }
      else if (n.type === 'scope' && n.pips > sc) sc = n.pips;
    }
    const mSpd = 1 / Math.max(0.05, 1 - Math.min(0.95, spd));
    const cdt = C.CDT[t];
    const crit = BC + Math.max(act.moon && mp ? 0.05 * mp : 0, C.cc[i] || 0);
    const E = 1 + Math.min(1, crit) * (cdt - 1);
    const atkB = act.moon && mp ? 0.10 * mp : 0;
    const gm = t === 'guardian' ? Math.pow(1 + C.gdStep, gdEff(p, st)) : 1;
    let v = w * pw(p) * gm * mSpd * (1 + atkB) * bmA * E / E0;
    if (cp && C.cometK) {
      const cf = act.ax_comet ? Math.max(crit, 0.01 * cp * cp + 0.01 * C.cometK.L) : crit;
      const Ef = 1 + Math.min(1, cf) * (cdt - 1);
      v *= 1 + C.cometK.fp * cp * cp * Ef / E + C.cometK.op * cp * Math.min(cp, C.nEn) * 0.7;
    }
    if (bmS && C.bmK) v *= 1 + SPLASH_W * (C.bmK.r / 1.5) * bmS * C.crowd;
    if (sc && C.scopeP) { const ex = 1 + Math.max(0.5, Math.min(1, crit)) * (cdt - 1); v *= 1 + C.scopeP * Math.min(sc, C.nEn) * ex / E; }
    return v;
  }
  const isAtt = d => d && ATTACKS[d.type] && !GROWTHS.has(d.type) && d.type !== 'joker';
  // マス i にバフ（衛星・スコープ）を置いたときの、隣のダイスの価値の増え方（活性は変えない）
  function buffVal(C, b, i, t, p, act) {
    let s = 0;
    const old = b[i]; b[i] = null;
    const nbs = NB[i];
    const base = nbs.map(j => isAtt(b[j]) ? attVal(C, b, j, b[j].type, b[j].pips, act, b[j].st) : 0);
    b[i] = { type: t, pips: p, st: 0 };
    for (let k = 0; k < nbs.length; k++) { const j = nbs[k]; if (base[k]) s += attVal(C, b, j, b[j].type, b[j].pips, act, b[j].st) - base[k]; }
    b[i] = old;
    return s + 0.05 * p;
  }
  // 新しいダイス（出目 p）の平均の価値（そのマスの隣を見て）。成長・ジョーカーは攻撃ダイスの平均の6割
  function cellAvg(C, b, i, p, probs, act) {
    let s = 0, att = 0, na = 0;
    for (const [t, q] of probs) {
      let v;
      if (GROWTHS.has(t) || t === 'joker') v = null;
      else if (!ATTACKS[t]) v = buffVal(C, b, i, t, p, act);
      else { v = attVal(C, b, i, t, p, act, 0); att += v; na++; }
      if (v != null) s += q * v;
    }
    const avgAtt = na ? att / na : 0;
    for (const [t, q] of probs) if (GROWTHS.has(t) || t === 'joker') s += q * 0.6 * avgAtt;
    return s;
  }
  function actOf(b) {
    const act = {};
    for (const t of SAT_LIST) { let n = 0; for (const d of b) if (d && d.type === t) n++; act[t] = AC[t].includes(n); }
    return act;
  }

  function U(C, b, probs) {
    const act = actOf(b);
    let u = 0, ub = 0;
    for (let i = 0; i < 15; i++) {
      const d = b[i]; if (!d) continue;
      const t = d.type, p = d.pips;
      let v;
      if (t === 'growth') v = attVal(C, b, i, t, p, act, 0) + (p >= 7 ? 0 : 0.85 * cellAvg(C, b, i, Math.min(7, p + 1), probs, act));
      else if (t === 'brokengrowth') v = attVal(C, b, i, t, p, act, 0) + (p >= 7 ? 0 : 0.75 * (0.6 * cellAvg(C, b, i, Math.min(7, p + 1), probs, act) + 0.4 * (p > 1 ? cellAvg(C, b, i, p - 1, probs, act) : 0)));
      else if (t === 'randomgrowth') { let s = 0; for (let q = 1; q <= 7; q++) s += cellAvg(C, b, i, q, probs, act); v = attVal(C, b, i, t, p, act, 0) + 0.7 * s / 7; }
      else if (t === 'joker') {
        let best = 0;
        for (let j = 0; j < 15; j++) { const e = b[j]; if (!e || j === i || e.pips !== p || e.type === 'joker' || GROWTHS.has(e.type)) continue;
          const x = ATTACKS[e.type] ? attVal(C, b, i, e.type, p, act, 0) : buffVal(C, b, i, e.type, p, act); if (x > best) best = x; }
        v = Math.max(attVal(C, b, i, t, p, act, 0), 0.6 * best, 0.45 * cellAvg(C, b, i, p, probs, act));
      }
      else if (t === 'flow') { v = 0; if (BATTLE) ub += FLOW_W * C.ref * (0.0925 * p + 0.1); }   // 相手の敵を加速（対戦のみ）
      else if (!ATTACKS[t]) { v = 0; ub += 0.05 * p; }   // 衛星・スコープは隣のダイスの価値に入っている
      else v = attVal(C, b, i, t, p, act, d.st);
      // 置いて効く自由枠：盾は個数（出目は関係ない）、吹雪は出目の減速
      if (t === 'shield') ub += SHIELD_W * C.ref;
      else if (t === 'blizzard') ub += BLIZ_W * C.ref * Math.min(0.5, 0.065 * p + 0.04);
      if (d.hacked) v = -Math.abs(v) * 0.5;
      if (d.sealed) v *= 0.5;
      u += v;
    }
    if (C.crackPct) { let cp = 0; for (const d of b) if (d && d.type === 'crack' && !d.sealed && d.pips > cp) cp = d.pips; u *= 1 + 0.6 * 3 * C.crackPct * cp; }
    return u + ub;
  }

  function refillV(C, b, spAfter, obs, probs) {
    const em = []; for (let i = 0; i < 15; i++) if (!b[i]) em.push(i);
    if (!em.length) return 0;
    let n = 0, sp = spAfter + REFILL_PLUS * obs.summonCost, c = obs.summonCost;
    while (n < em.length && sp >= c) { sp -= c; c += 10; n++; }
    if (!n) return 0;
    const act = actOf(b);
    let s = 0; for (const i of em) s += cellAvg(C, b, i, 1, probs, act);
    return n * 0.85 * s / em.length;
  }
  function freshVal(C, b, probs) {
    if (C.fresh != null) return C.fresh;
    const act = actOf(b);
    let s = 0; for (let i = 0; i < 15; i++) s += cellAvg(C, b, i, 1, probs, act);
    return (C.fresh = Math.max(0.05, s / 15));
  }

  // 合成先 to の周囲8マスの守護者を2段階上げる（合成される側。エンジンの anyMerge と同じ）
  function gdBoost(b, to) {
    for (const j of N8[to]) { const g = b[j]; if (g && g.type === 'guardian') b[j] = Object.assign({}, g, { st: Math.min(g.pips, (g.st || 0) + 2) }); }
  }
  // ---------- 合成で撃つ自由枠（1.1.0〜） ----------
  // 撃ってよいか：対戦・相手がいる・自分の通路が安全・盤面が埋まっている・召喚 fireKeep 回分のSPが残る（ロイヤル・沈黙は相手の盤面が8個以上）
  function fireGate(obs, t) {
    if (!BATTLE || !obs.opponent || obs.opponent.over) return 0;
    const dg = ownDanger(obs);
    if (t === 'ax_sakuya') return dg >= 0.5 ? 2 : (obs.phase === 'intro' || obs.phase === 'boss') ? 1 : 0.3;  // 咲夜は自分の守り（レーン停止）が本筋
    if (t === 'sand') { const ob = obs.opponent.boss; return ob || obs.phase === 'intro' ? 1.5 : 0.3; }       // 砂は相手のボスに砂埃
    if (dg >= 0.5) return 0;
    if (obs.board.some(d => !d)) return 0;
    if (obs.sp < sumCost(obs, FIRE_KEEP)) return 0;
    if (t === 'royal' || t === 'silence') { const n = (obs.opponent.board || []).filter(Boolean).length; if (n < 8) return 0; }
    if (t === 'transfer' && obs.opponent.boss) return 1.5;  // 相手のボス戦に重ねる
    return 1;
  }
  function fireBonus(C, obs, x, y) {
    let s = 0;
    for (const d of [x, y]) {
      if (!d) continue;
      if (d.type === 'blessdice') s += BLESS_W * C.ref * pw(d.pips);
      else if (FIRE[d.type] && !(d.type === 'sand' && !SAND_STORM)) { const g = fireGate(obs, d.type); if (g) s += FIRE_W * FIRE[d.type] * g * C.ref * pw(d.pips); }
      if (x.type === y.type) break;   // 同じ種類どうしは1回だけ数える
    }
    return s;
  }
  function ownDanger(obs) {
    let f = 0; for (const e of obs.enemies || []) { if (e.reachable === false) continue; if ((e.progress || 0) > f) f = e.progress; }
    return Math.max(0, Math.min(1, (f - 0.4) / 0.4));
  }

  function evalAct(C, obs, a, probs) {
    const b0 = obs._cb || clone(obs.board), x = b0[a.from], y = b0[a.to];
    let b = b0.slice(), sp = obs.sp;
    if (a.result === 'copy') b[a.from] = { type: y.type, pips: x.pips, st: 0 };
    else if (a.result === 'swap') { b[a.from] = y; b[a.to] = x; }
    else if (a.result === 'feed') { b[a.from] = null; b[a.to] = { type: y.type, pips: Math.min(7, y.pips + 1), st: 0 }; if (HAS('guardian')) gdBoost(b, a.to); }
    else if (a.result === 'merge') {
      const bonus = fireBonus(C, obs, x, y);
      b[a.from] = null;
      const p = Math.min(7, y.pips + 1);
      if (HAS('guardian')) gdBoost(b, a.to);
      let s = 0;
      for (const [t, q] of probs) { const bb = b.slice(); bb[a.to] = { type: t, pips: p, st: 0 }; s += q * (U(C, bb, probs) + refillV(C, bb, sp, obs, probs)); }
      return s + bonus;
    }
    return U(C, b, probs) + refillV(C, b, sp, obs, probs);
  }
  function baseVal(C, obs, probs) {
    const b = clone(obs.board);
    return U(C, b, probs) + refillV(C, b, obs.sp, obs, probs);
  }

  // ---------- 予告スキルからの退避 ----------
  function escape(C, obs, probs, u0) {
    const doomed = new Set(); let soon = Infinity;
    for (const p of obs.pending || []) { if (p.from === 'partner') continue; for (const c of p.cells || []) doomed.add(c); soon = Math.min(soon, p.in == null ? 9 : p.in); }
    if (!doomed.size) return null;
    const b = obs.board, cb = clone(b), act = actOf(cb);
    let best = null;
    for (const a of obs.legal.acts) {
      if (!doomed.has(a.from)) continue;
      if (doomed.has(a.to) && a.result !== 'merge') continue;
      if (!['merge', 'feed', 'swap', 'copy'].includes(a.result)) continue;
      if (soon < (obs.control ? obs.control.dragTime : 1) + 0.05) continue;
      const d = cb[a.from];
      // 守護者は受けると段階0に戻るだけ（ほかの守護者は上がる）。逃がす得は段階のぶん
      const own = d.type === 'guardian' ? attVal(C, cb, a.from, d.type, d.pips, act, d.st) - attVal(C, cb, a.from, d.type, d.pips, act, 0)
        : ATTACKS[d.type] ? attVal(C, cb, a.from, d.type, d.pips, act, 0) : 0;
      const v = evalAct(C, obs, a, probs) - u0 + 0.8 * own;
      if (!best || v > best.v) best = { a, v };
    }
    return best && best.v > 0 ? opAct(best.a, obs, `予告のマスから${dn(b[best.a.from])}を逃がす`) : null;
  }
  function upCells(obs) { const s = new Set(); for (const p of obs.pending || []) if (p.from === 'partner') for (const c of p.cells || []) s.add(c); return s; }

  // ---------- 過熱の段階上げ ----------
  function special(obs) {
    const oh = deckOf(obs, 'overheat'); if (!oh) return null;
    const b = obs.board, full = !b.some(d => !d), empties = b.filter(d => !d).length;
    const reach = (obs.enemies || []).some(e => e.reachable !== false);
    const st = Math.max(0, (oh.lv || 1) - 1);
    if (reach) { const dt = Math.max(0, Math.min(2, obs.t - S.sT)); S.sBar += (st - S.sBar) * Math.min(1, dt / 20); }
    S.sT = obs.t;
    const has = b.some(d => d && d.type === 'overheat' && !d.sealed);
    if (has && reach && oh.puCost != null && (obs.legal.powerUp || []).includes('overheat')) {
      // 盤面が埋まるまでは、危ないとき（先頭が OH_LINE を越えた・ボス戦）だけ段階を上げる
      const fr = Math.max(0, ...(obs.enemies || []).filter(e => e.reachable !== false).map(e => e.progress || 0));
      const urgent = fr >= OH_LINE || obs.phase === 'boss';
      if (!full && !urgent && OH_MODE >= 1) return null;
      const res = urgent ? 0 : full ? (OH_KEEP > 0 ? sumCost(obs, OH_KEEP) : 0) : sumCost(obs, Math.min(empties, OH_RES));
      if (obs.sp >= oh.puCost + res) return opPu('overheat', `過熱：段階を上げる（段階${st + 1}）`);
    }
    return null;
  }

  // ---------- PU（U の増え方 ÷ コスト） ----------
  function puPick(C0, obs, probs) {
    let best = null;
    const cb = clone(obs.board), u0 = U(C0, cb, probs);
    for (const t of obs.legal.powerUp || []) {
      if (NOPU.has(t)) continue;
      const d = deckOf(obs, t); if (!d || d.puCost == null || obs.sp < d.puCost) continue;
      const lvs = {}; lvs[t] = (d.lv || 1) + 1;
      const C1 = mkCtx(obs, lvs);
      const g = U(C1, cb, probs) - u0;
      const score = g / (d.puCost / 100);
      if (score > 0 && (!best || score > best.s)) best = { t, s: score, cost: d.puCost, g };
    }
    return best;
  }

  function decideInner(obs0) {
    let obs = obs0;
    if (obs.over) return null;
    const up = upCells(obs);
    let acts = obs0.legal.acts;
    if (up.size) acts = acts.filter(a => !up.has(a.from) && !(up.has(a.to) && a.result === 'merge'));
    if (acts !== obs0.legal.acts) obs = Object.assign({}, obs0, { legal: Object.assign({}, obs0.legal, { acts }) });
    if (obs.wave !== S.wave) { S.wave = obs.wave; S.pair = null; }
    const sp1 = special(obs); if (sp1) return sp1;
    const probs = typeProbs(obs);
    const C = mkCtx(obs);
    const b = obs.board;
    const cb = clone(b);
    obs = Object.assign({}, obs, { _cb: cb });
    const u0 = baseVal(C, obs, probs);
    const ready = actReady(obs);
    const full = !b.some(d => !d);
    const unit = freshVal(C, cb, probs);

    if (ready) { const r = escape(C, obs, probs, u0); if (r) return r; }
    if (!full && obs.wave <= OPEN) {
      S.pair = null;
      if (summonReady(obs) && obs.sp >= obs.summonCost) return opSummon('召喚（序盤）');
      return idle('待つ（序盤は盤面が埋まるまで召喚）');
    }

    if (S.pair && ready) {
      const P = S.pair; S.pair = null;
      if (b[P.to] && b[P.to].id === P.toId && b[P.from] && b[P.from].type === b[P.to].type) {
        const a = obs.legal.acts.find(x => x.result === 'merge' && ((x.from === P.from && x.to === P.to) || (x.from === P.to && x.to === P.from)));
        if (a) { const v = evalAct(C, obs, a, probs) - u0; if (v > -0.5 * unit) return opAct(a, obs, `コピーした組を合成（${dn(b[a.to])}）`); }
      }
    }

    // 合成で撃つ妨害（1.1.0〜）：撃ってよいときは、妨害のペアの合成 → ジョーカーで妨害をコピー の順で、損が fireLoss までなら撃つ
    if (ready && FIRE_MODE && BATTLE) {
      let best = null;
      for (const a of obs.legal.acts) {
        const x = b[a.from], y = b[a.to]; if (!x || !y || x.sealed || y.sealed) continue;
        const t = FIRE[x.type] ? x.type : FIRE[y.type] ? y.type : null; if (!t) continue;
        if (t === 'sand' && !SAND_STORM) continue;
        if (!fireGate(obs, t)) continue;
        let v;
        if (a.result === 'merge') v = evalAct(C, obs, a, probs) - u0;
        else if (a.result === 'copy' && y.type === t) {
          const nb = cb.slice(); nb[a.from] = { type: t, pips: x.pips, st: 0 };
          const ob = Object.assign({}, obs, { _cb: nb });
          v = evalAct(C, ob, { from: a.from, to: a.to, result: 'merge' }, probs) - u0 - 0.3 * unit; a._pair = true;
        } else continue;
        v += (a.result === 'merge' ? 0.5 : 0) * unit;   // ペアがもうあるほうを先に
        if (v > -FIRE_LOSS * unit && (!best || v > best.v)) best = { a, v, t };
      }
      if (best) {
        const a = best.a;
        if (a.result === 'copy') { S.pair = { from: a.from, to: a.to, toId: b[a.to].id }; return opAct(a, obs, `撃つ準備：ジョーカーで${NM[best.t] || best.t}をコピー`); }
        return opAct(a, obs, `撃つ：${dn(b[a.from])}→${dn(b[a.to])}`);
      }
    }
    let bestDet = null, bestMerge = null;
    if (ready) {
      for (const a of obs.legal.acts) {
        const x = b[a.from], y = b[a.to];
        if (!x || !y || x.sealed) continue;
        if (a.result === 'merge') {
          const v = evalAct(C, obs, a, probs) - u0;
          if (!bestMerge || v > bestMerge.v) bestMerge = { a, v };
        } else if (a.result === 'copy') {
          let v = evalAct(C, obs, a, probs) - u0;
          if (!GROWTHS.has(y.type) && y.type !== 'joker' && ATTACKS[y.type]) {
            // コピーしてから同じ種類どうしで合成する見込み
            const nb = cb.slice(); nb[a.from] = { type: y.type, pips: x.pips, st: 0 };
            const ob = Object.assign({}, obs, { _cb: nb });
            const v2 = evalAct(C, ob, { from: a.from, to: a.to, result: 'merge' }, probs) - u0 - 0.3 * unit;
            const v3 = evalAct(C, ob, { from: a.to, to: a.from, result: 'merge' }, probs) - u0 - 0.3 * unit;
            if (Math.max(v2, v3) > v) { v = Math.max(v2, v3); a._pair = true; }
          }
          if (!bestDet || v > bestDet.v) bestDet = { a, v };
        } else if (a.result === 'feed' || a.result === 'swap') {
          const v = evalAct(C, obs, a, probs) - u0;
          if (!bestDet || v > bestDet.v) bestDet = { a, v };
        }
      }
    }
    const thr = 0.15 * unit;
    if (bestDet && bestDet.v > thr) {
      const a = bestDet.a;
      if (a.result === 'copy' && a._pair) S.pair = { from: a.from, to: a.to, toId: b[a.to].id };
      return opAct(a, obs, `${a.result === 'copy' ? 'コピー' : a.result === 'feed' ? '養分' : 'スイッチ'}：${dn(b[a.from])}→${dn(b[a.to])}`);
    }

    const pu = puPick(C, obs, probs);
    if (!full && summonReady(obs) && obs.sp >= obs.summonCost) {
      if (bestMerge && bestMerge.v > 2 * thr + 1.2 * unit) return opAct(bestMerge.a, obs, `合成：${dn(b[bestMerge.a.to])}`);
      return opSummon('召喚');
    }
    // 盤面が埋まっていなくて召喚できないときは、とても良い合成だけ（ダイスの数を減らしすぎない）
    if (bestMerge && !full && bestMerge.v <= NF_MERGE * unit) bestMerge = null;
    if (bestMerge) {
      const spare = obs.sp >= obs.summonCost;
      const sink = obs.sp >= sumCost(obs, 3) && !(pu && obs.sp >= pu.cost);
      if (bestMerge.v > thr || (full && spare && bestMerge.v > -1.2 * unit) || (full && sink) || (full && bestMerge.v > -FULL_LOSS * unit)) {
        return opAct(bestMerge.a, obs, `合成：${dn(b[bestMerge.a.from])}→${dn(b[bestMerge.a.to])}（${bestMerge.v >= 0 ? '+' : ''}${(bestMerge.v / unit).toFixed(2)}）`);
      }
    }
    if (pu && (full || obs.sp >= pu.cost + sumCost(obs, 2))) return opPu(pu.t, `PU：${NM[pu.t]}をLv${lvOf(obs, pu.t) + 1}に`);
    return idle('待つ');
  }

  function fallback(obs) {
    if (summonReady(obs) && obs.sp >= obs.summonCost) return opSummon('召喚');
    const probs = typeProbs(obs), C = mkCtx(obs);
    const pu = puPick(C, obs, probs);
    let best = pu ? pu.t : null;
    if (!best) for (const t of obs.legal.powerUp || []) { if (NOPU.has(t)) continue; const d = deckOf(obs, t); if (d && d.puCost != null && obs.sp >= d.puCost) { best = t; break; } }
    const saving = obs.board.some(d => !d) && obs.legal.acts.length && actReady(obs);
    if (best && !saving) return opPu(best, `PU：${NM[best]}をLv${lvOf(obs, best) + 1}に`);
    if (!actReady(obs)) return best ? opPu(best, `PU：${NM[best]}をLv${lvOf(obs, best) + 1}に`) : null;
    const u0 = baseVal(C, obs, probs), b = obs.board;
    let bm = null;
    for (const a of obs.legal.acts) {
      const x = b[a.from], y = b[a.to]; if (!x || !y || x.sealed) continue;
      if (!['merge', 'feed', 'copy', 'swap'].includes(a.result)) continue;
      const v = evalAct(C, obs, a, probs) - u0;
      if (!bm || v > bm.v) bm = { a, v };
    }
    if (bm) return opAct(bm.a, obs, `${dn(b[bm.a.from])}→${dn(b[bm.a.to])}`);
    if ((obs.legal.powerUp || []).includes('overheat')) return opPu('overheat', '過熱：段階を上げる（ほかに手がない）');
    return null;
  }

  return {
    decide(obs) {
      const saved = S.pair;
      const r = decideInner(obs);
      if (r && r.ops && r.ops.length && r.ops[0].op === 'act' && !actReady(obs)) { S.pair = saved; return null; }
      if (r && r.ops && r.ops.length) S.idle = null;
      return r;
    },
    fallback,
  };
}
})();
