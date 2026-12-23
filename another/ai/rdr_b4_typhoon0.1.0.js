// 帯4 台風の系統のAI（AI API v1）  rdr_b4_typhoon 0.1.0
// リリース版対戦AI作成プロジェクト（2026-12-11）。対戦トロフィークラス15〜18の新しいラインナップの相手用。
// エンジン：AnotherRD 0.17.1（変えない）。乱数は使わない（判断はすべて決まった順）。
//
// AIのID（1デッキに1つ）
//   rdr_b4_r6 ：R6 台風・テレポート・核・成長・ジョーカー
//   rdr_b4_r5 ：R5 台風・テレポート・フロー・成長・ジョーカー
//   （X1・X11 は自由枠が決まってから、この核で足す）
//
// 強さの方針（帯4_AI作業計画 §A.0）：アマレベルの基本の動き。わざと弱くはしないが、細かいところは詰めない。
//
// 基本の動き（2026-12-11 ユーザーと決めたこと＋測定で決めたこと。詳しくは「帯4台風AI_対応表と測定0.1.0」）
//   役割：台風がアタッカー、テレポートはSPを絞って敵を送る係、核はボスと漏れの係、成長は盤面を育てる係、ジョーカーはコピー係。
//   SP：召喚を先にする。召喚より先にするPUは 1Wの台風Lv2・2W以降の台風Lv3 だけ。ほかのPUは盤面が埋まってSPが余ったとき
//       （台風Lv5 → テレポートLv3 → Lv5 → 4つ目 → 成長 → ジョーカー）。
//   送り（ユーザーと決めた形）：盤面のテレポート全体の埋まり具合（格納の合計÷上限の合計）が sendFill（8割）以上なら、
//       ボスの sendLead（3）秒前から、格納のあるテレポートを全部まとめて送る（格納のあるものどうし → ジョーカーでコピーした相方
//       → 空のテレポート）。ナイト・レオンの前は、埋まり具合に関係なく格納が knightMin（5）体以上なら送る。
//       テレポートが tpMax（4）個を超えたら、格納の少ないものからペアを合成して減らす（盤面がテレポートで埋まるのを防ぐ。測定）。
//   台風（測定で変えた）：台風は合成しない（出目1のペアだけ、ほかに手がないとき）。ジョーカーは成長（2Wまで）→ 台風をコピー。
//   合成（盤面が埋まったとき）：1Wは出目2以下の 台風 → 4つ目 → テレポート → ジョーカー。2W以降は
//       テレポートの整理 → フロー（出目2以下）→ 空のテレポート → ジョーカー（出目3以下）→ 成長 → 出目1の台風。
//   R6 核：貯めておき、漏れそうなとき（敵が2角を越えた）・3W以降で中ボスが1角を越えて先頭・ボス戦（最高出目をボスに撃ち込む）
//       に核どうしを合成して撃つ。相方がいなければジョーカーで核をコピーする。余った核を撃って盤面を空けることはしない（測定で弱くなった）。
//   R5 フロー：ふつうのダイスとして置く。3W以降で送りきったら仕上げ（ジョーカーでフローをコピー → フロー以外のペアを合成 →
//       フローをLv5まで）。測定では差が出なかったが、ユーザーと決めた形として残す。
//   止まり対策：SPを使える状態（A.2 の数え方）が noStallSec 秒続いたら、召喚 → PU → 合成 → 安いPU の順に必ず何かする。
//   手加減の包みで合成が置き換わっても、毎回いまの盤面から選び直すので壊れない（ジョーカーで作った組はIDで確かめる）。
'use strict';

(function () {
const TY = 'typhoon', TP = 'teleport', NK = 'nuke', FL = 'flow', GR = 'growth', JK = 'joker';
const C1 = 3.5, C2 = 8.5; // 1角・2角（通路の位置）

const BASE_OPTIONS = {
  fourth: NK,          // 4つ目のダイス（'nuke' か 'flow'）
  // 送り
  sendFill: 0.8,       // テレポート全体の埋まり具合がこれ以上なら送る
  sendLead: 3,         // ボスの何秒前から送るか
  knightMin: 5,        // ナイト・レオンの前：格納の合計がこれ以上なら送る
  knightBosses: ['knight', 'leon'],
  sendFrom: 2,         // このウェーブから送る
  // 台風
  tyKeep2: 5, tyKeep3: 8, // tyMerge のとき：台風の総出目をこれだけ残す（2W・3W以降）
  // 核（R6）
  nukeHold: 1.6,       // 核を撃ってから次に撃たない秒
  nukeMidFrom: 3,      // このウェーブから、1角を越えた中ボスに撃つ
  nukeBossHp: 0.01,    // >0：ボス戦でボスのHPがこの割合以上のとき、最高出目の核を撃ち込む（攻めの使い方。0で使わない）
  // フロー（R5）
  flowMergeMax: 2,     // 盤面が埋まったとき、フローはこの出目以下のペアだけ合成
  finishFrom: 3,       // このウェーブ以降、送りきったら仕上げ（0で仕上げなし）
  // ジョーカー
  growthCopyUntil: 2,  // このウェーブまでは、ジョーカーで成長をコピー
  // PU
  puLate: [[TY, 5], [TP, 3], [TP, 5], ['fourth', 5], [GR, 5], [JK, 5]], // 盤面が埋まってSPが余ったときのPUの順
  // 合成
  lowMax: 2,           // 1W：盤面が埋まったら、この出目以下のペアを合成
  noStallSec: 5,       // SPを使える状態がこの秒数続いたら、必ず何かする（止まり対策）
  tpMax: 4,            // テレポートはこの数まで（超えたらペアを合成して減らす）
  nkMax: 99,           // 核はこの数まで（超えたら低い出目のペアを撃つ。99＝しない）
  tyLvFirst: 3,        // 2W以降、台風をこのLvまでは召喚より先にPU
  tyMerge: false,      // true：台風の総出目を tyKeep2・tyKeep3 だけ残して、多い分を合成する（測定で弱かったので既定は false）
  mGrowth: true,       // 成長どうしを合成してよい
  jkMergeMax: 3,       // ジョーカーどうしはこの出目以下だけ合成
  tyCopyFrom: 1,       // このウェーブから、ジョーカーで台風をコピー（成長のコピーが先）
  mNukeLow: false,     // true：盤面が埋まったら出目 lowMax 以下の核を撃って空ける（測定で弱かった）
  mJoker: true, w1Extra: true, // ジョーカーどうしの合成／1Wに核・ジョーカーも合成する
};

function createTyphoon(ctx) {
  const O = ctx.options;
  const DECK = ctx.info.deck.map(d => d.type);
  const F4 = O.fourth;
  const S = { wave: 0, pair: null, sendOn: false, sent: false, nukeAt: -9, spendSince: null, finish: false };

  // ---------- 道具 ----------
  const full = b => !b.some(d => !d);
  const ok = d => d && !d.sealed && !d.hacked;
  const deckD = (obs, t) => obs.deck.find(x => x.type === t);
  const lv = (obs, t) => { const d = deckD(obs, t); return d ? d.lv : 1; };
  const puCost = (obs, t) => { const d = deckD(obs, t); return d && d.puCost != null ? d.puCost : Infinity; };
  const canPu = (obs, t) => (obs.legal.powerUp || []).includes(t) && obs.sp >= puCost(obs, t);
  const merges = obs => obs.legal.acts.filter(a => a.result === 'merge');
  const copies = obs => obs.legal.acts.filter(a => a.result === 'copy');
  const stored = d => (d && d.type === TP && d.state ? d.state.stored || 0 : 0);
  const cap = d => (d && d.type === TP ? (d.state && d.state.cap) || d.pips * 5 : 0);
  const act = (obs, a, note) => ({ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result, note });
  const tyPips = b => b.reduce((s, d) => s + (d && d.type === TY && !d.hacked ? d.pips : 0), 0);
  const tpInfo = b => { let s = 0, c = 0; for (const d of b) if (d && d.type === TP) { s += stored(d); c += cap(d); } return { s, c, fill: c ? s / c : 0 }; };
  const nm = { typhoon: '台風', teleport: 'テレポート', nuke: '核', flow: 'フロー', growth: '成長', joker: 'ジョーカー' };
  const dn = d => `${nm[d.type] || d.type}${d.pips}`;
  // 同じ種類・同じ出目の組（低い出目から）。f(from,to) で絞る
  const pairs = (obs, f) => merges(obs).filter(a => f(obs.board[a.from], obs.board[a.to], a))
    .sort((x, y) => obs.board[x.to].pips - obs.board[y.to].pips);

  // ---------- 核（R6） ----------
  function fireNuke(obs, why, high) {
    const b = obs.board;
    const ps = pairs(obs, (x, y) => x.type === NK && y.type === NK && ok(x) && ok(y));
    if (ps.length) {
      // 合成先は先頭の敵に近いほう（発射元）。high：最高出目から
      const a = high ? ps[ps.length - 1] : ps[0];
      S.nukeAt = obs.t;
      return act(obs, a, `核を撃つ（${why}・出目${b[a.to].pips}）`);
    }
    // 相方がいなければジョーカーで核をコピー
    const c = copies(obs).filter(a => b[a.to].type === NK && ok(b[a.from])).sort((x, y) => b[x.from].pips - b[y.from].pips)[0];
    if (c) { S.pair = { from: c.from, to: c.to, toId: b[c.to].id }; return act(obs, c, `核の相方をジョーカー${b[c.from].pips}で作る（${why}）`); }
    return null;
  }
  function nukeStep(obs) {
    if (F4 !== NK || obs.t - S.nukeAt < O.nukeHold) return null;
    const E = obs.enemies; if (!E.length) return null;
    const f = E[0];
    if (f.pos > C2) return fireNuke(obs, f.bossLike ? 'ボスが2角を越えた' : '敵が2角を越えた');
    if (obs.wave >= O.nukeMidFrom && f.kind === 'mid' && f.pos > C1) return fireNuke(obs, '中ボスが1角を越えた');
    if (O.nukeBossHp > 0 && obs.phase === 'boss' && obs.boss && f.bossLike && f.kind !== 'mid' && f.hp >= f.maxHp * O.nukeBossHp)
      return fireNuke(obs, 'ボスに撃ち込む', true);
    return null;
  }

  // ---------- 送り ----------
  function sendCheck(obs) {
    if (S.sendOn || obs.wave < O.sendFrom) return;
    if (obs.phase !== 'wave' || obs.timeLeft == null || obs.timeLeft > O.sendLead) return;
    const I = tpInfo(obs.board);
    const nb = obs.nextBoss && obs.nextBoss.type;
    const kn = O.knightBosses.includes(nb);
    if (I.s > 0 && (I.fill >= O.sendFill || (kn && I.s >= O.knightMin))) {
      S.sendOn = true;
      ctx.log(`W${obs.wave}：送り（格納${I.s}/${I.c}${kn ? '・' + nb : ''}）`);
    }
  }
  function sendStep(obs) {
    if (!S.sendOn) return null;
    const b = obs.board;
    // a) 格納のあるテレポートどうし（格納の合計が多い組から）
    const ab = merges(obs).filter(a => b[a.from].type === TP && b[a.to].type === TP && (stored(b[a.from]) || stored(b[a.to])) && ok(b[a.from]) && ok(b[a.to]));
    const both = ab.filter(a => stored(b[a.from]) && stored(b[a.to])).sort((x, y) => stored(b[y.from]) + stored(b[y.to]) - stored(b[x.from]) - stored(b[x.to]));
    if (both.length) return act(obs, both[0], `送る（${stored(b[both[0].from]) + stored(b[both[0].to])}体）`);
    // b) ジョーカーで相方を作る（格納の多いテレポートから）
    const cs = copies(obs).filter(a => b[a.to].type === TP && stored(b[a.to]) > 0 && ok(b[a.from])).sort((x, y) => stored(b[y.to]) - stored(b[x.to]));
    if (cs.length) { const c = cs[0]; S.pair = { from: c.from, to: c.to, toId: b[c.to].id }; return act(obs, c, `送りの相方をジョーカー${b[c.from].pips}で作る`); }
    // c) 空のテレポートと（空のほうを動かす）
    const one = ab.sort((x, y) => stored(b[y.to]) - stored(b[x.to]))[0];
    if (one) return act(obs, one, `送る（空のテレポートと・${stored(b[one.from]) + stored(b[one.to])}体）`);
    if (!b.some(d => stored(d) > 0)) { S.sendOn = false; S.sent = true; }
    return null;
  }

  // ---------- ジョーカーで作った組を合成 ----------
  function pairMerge(obs) {
    if (!S.pair) return null;
    const P = S.pair; S.pair = null;
    const b = obs.board;
    if (!b[P.to] || b[P.to].id !== P.toId || !b[P.from]) return null;
    const a = merges(obs).find(x => (x.from === P.from && x.to === P.to) || (x.from === P.to && x.to === P.from));
    if (!a) return null;
    if (b[a.to].type === NK) S.nukeAt = obs.t;
    return act(obs, a, `作った組を合成（${dn(b[a.to])}）`);
  }

  // ---------- ふつうの合成 ----------
  // 使ってよいか：格納のあるテレポート・核（R6は撃つときだけ）は使わない
  const free = (x, y) => ok(x) && ok(y) && !stored(x) && !stored(y) && x.type !== NK;
  function tyKeep(obs) { return obs.wave <= 1 ? 0 : obs.wave === 2 ? O.tyKeep2 : O.tyKeep3; }
  function usefulMerge(obs) {
    const b = obs.board;
    if (!full(b)) return null;
    const keep = tyKeep(obs), tp = tyPips(b);
    if (obs.wave <= 1) {
      for (const t of (O.w1Extra ? [TY, F4, TP, JK] : [TY, F4 === NK ? null : F4, TP])) { if (!t) continue;
        const a = pairs(obs, (x, y) => x.type === t && y.pips <= O.lowMax && ok(x) && ok(y) && !stored(x) && !stored(y))[0];
        if (a) return act(obs, a, `W1：${dn(b[a.to])}のペアを合成`);
      }
      return null;
    }
    // テレポートが多すぎる（tpMax 個を超える）：テレポートのペアを合成して減らす（空のもの → 格納の少ないものから）
    const nTp = b.filter(d => d && d.type === TP).length;
    if (nTp > O.tpMax) {
      const tps = merges(obs).filter(a => b[a.from].type === TP && b[a.to].type === TP && ok(b[a.from]) && ok(b[a.to]))
        .sort((x, y) => (stored(b[x.from]) + stored(b[x.to])) - (stored(b[y.from]) + stored(b[y.to])) || b[x.to].pips - b[y.to].pips);
      if (tps.length) return act(obs, tps[0], `テレポートが${nTp}個で多いのでペアを合成（${stored(b[tps[0].from]) + stored(b[tps[0].to])}体）`);
    }
    // 核が多すぎる（nkMax 個を超える）：低い出目のペアを撃つ
    if (F4 === NK && obs.enemies.length && obs.t - S.nukeAt >= O.nukeHold && b.filter(d => d && d.type === NK).length > O.nkMax) {
      const nk = pairs(obs, (x, y) => x.type === NK && ok(x) && ok(y))[0];
      if (nk) { S.nukeAt = obs.t; return act(obs, nk, `核が多いので${b[nk.to].pips}のペアを撃つ`); }
    }
    // 台風：総出目を残して、多い分だけ（tyMerge のときだけ。既定では台風は合成しない）
    if (O.tyMerge) {
      const ty = pairs(obs, (x, y) => x.type === TY && free(x, y) && tp - 2 * y.pips >= keep)[0];
      if (ty) return act(obs, ty, `台風のペアを合成（総出目${tp}）`);
    }
    // フロー：出目 flowMergeMax 以下
    if (F4 === FL && !S.finish) {
      const fl = pairs(obs, (x, y) => x.type === FL && free(x, y) && y.pips <= O.flowMergeMax)[0];
      if (fl) return act(obs, fl, `フロー${b[fl.to].pips}のペアを合成`);
    }
    // 核（R6）：出目 lowMax 以下のペアは撃ってよい（盤面を空ける）
    if (O.mNukeLow && F4 === NK && obs.t - S.nukeAt >= O.nukeHold && obs.enemies.length) {
      const nk = pairs(obs, (x, y) => x.type === NK && ok(x) && ok(y) && y.pips <= O.lowMax)[0];
      if (nk) { S.nukeAt = obs.t; return act(obs, nk, `核${b[nk.to].pips}のペアを撃って盤面を空ける`); }
    }
    // 空のテレポート（低い出目から。上限を増やす）
    const tpm = pairs(obs, (x, y) => x.type === TP && free(x, y))[0];
    if (tpm) return act(obs, tpm, `空のテレポート${b[tpm.to].pips}のペアを合成`);
    // ジョーカーどうし（低い出目から）
    const jj = O.mJoker && pairs(obs, (x, y) => x.type === JK && free(x, y) && y.pips <= O.jkMergeMax)[0];
    if (jj) return act(obs, jj, `ジョーカー${b[jj.to].pips}のペアを合成`);
    // 成長どうし（低い出目から）
    const gg = O.mGrowth && pairs(obs, (x, y) => x.type === GR && free(x, y))[0];
    if (gg) return act(obs, gg, `成長${b[gg.to].pips}のペアを合成`);
    // 出目1の台風（低すぎて役に立たない）
    const lo = pairs(obs, (x, y) => (x.type === TY || x.type === GR) && free(x, y) && y.pips <= 1)[0];
    if (lo) return act(obs, lo, `${dn(b[lo.to])}のペアを合成`);
    return null;
  }
  // 仕上げ（R5）：フロー以外のペアを低い出目から（ジョーカーどうしは最後）
  function finishMerge(obs) {
    const b = obs.board;
    const a = pairs(obs, (x, y) => x.type !== FL && x.type !== JK && free(x, y))[0]
      || pairs(obs, (x, y) => x.type === JK && free(x, y))[0];
    return a ? act(obs, a, `仕上げ：${dn(b[a.to])}のペアを合成`) : null;
  }
  // 詰まったとき：低い出目のペアから（格納のあるテレポート・核は使わない。成長・ジョーカーは最後）
  function anyMerge(obs, allowNuke) {
    const b = obs.board;
    const f = (x, y) => ok(x) && ok(y) && !stored(x) && (allowNuke || x.type !== NK);
    return pairs(obs, (x, y) => f(x, y) && ![GR, JK].includes(x.type))[0] || pairs(obs, f)[0];
  }

  // ---------- ジョーカー ----------
  function jokerStep(obs) {
    const b = obs.board, cs = copies(obs).filter(a => ok(b[a.from]));
    if (!cs.length) return null;
    const pick = t => cs.filter(a => b[a.to].type === t).sort((x, y) => b[y.from].pips - b[x.from].pips)[0];
    if (obs.wave <= O.growthCopyUntil) { const g = pick(GR); if (g) return act(obs, g, `ジョーカー${b[g.from].pips}で成長をコピー`); }
    if (S.finish) { const f = pick(FL); if (f) return act(obs, f, `仕上げ：ジョーカー${b[f.from].pips}でフローをコピー`); }
    if (obs.wave >= O.tyCopyFrom) {
      // 台風をコピー（アタッカーを増やす）。成長があれば成長を先に（growthCopyUntil まで）
      const t = pick(TY); if (t) return act(obs, t, `ジョーカー${b[t.from].pips}で台風をコピー`);
    }
    return null;
  }

  // ---------- PU ----------
  function puFirst(obs) {
    const b = obs.board;
    if (obs.wave <= 1 && b.some(d => d && d.type === TY) && lv(obs, TY) < 2) return TY;
    if (obs.wave >= 2 && lv(obs, TY) < O.tyLvFirst) return TY;
    return null;
  }
  function puLate(obs) {
    if (S.finish && lv(obs, FL) < 5) return FL;
    for (const [t0, L] of O.puLate) {
      const t = t0 === 'fourth' ? F4 : t0;
      if (DECK.includes(t) || obs.deck.some(d => d.type === t)) if (lv(obs, t) < L && deckD(obs, t) && deckD(obs, t).puCost != null) return t;
    }
    return null;
  }

  // ---------- 判断 ----------
  function decide(obs) {
    if (obs.over) return null;
    const b = obs.board, ctl = obs.control || {};
    if (obs.wave !== S.wave) { S.wave = obs.wave; S.sendOn = false; S.sent = false; S.pair = null; }
    S.finish = F4 === FL && O.finishFrom > 0 && obs.wave >= O.finishFrom && (S.sent || (!S.sendOn && !b.some(d => stored(d) > 0) && obs.phase !== 'wave'));
    sendCheck(obs);
    const ops = [];
    const actReady = !(ctl.actReadyIn > 1e-9) && !ctl.dragging;
    let a = null;
    if (actReady) {
      a = pairMerge(obs) || nukeStep(obs) || sendStep(obs) || jokerStep(obs) || usefulMerge(obs) || (S.finish ? finishMerge(obs) : null);
    }
    let sp = obs.sp;
    const pf = puFirst(obs);
    if (pf && canPu(obs, pf)) { ops.push({ op: 'powerUp', type: pf }); sp -= puCost(obs, pf); }
    const hole = !full(b) || (a && a.expect === 'merge');
    const sumReady = obs.legal.summon && !(ctl.summonReadyIn > 1e-9);
    if (a) ops.unshift(a);
    if (!pf && sumReady && !full(b) && sp >= obs.summonCost) { ops.push({ op: 'summon' }); sp -= obs.summonCost; }
    else if (!pf && full(b) && !a) {
      const t = puLate(obs);
      if (t && sp >= puCost(obs, t) && (obs.legal.powerUp || []).includes(t)) { ops.push({ op: 'powerUp', type: t }); sp -= puCost(obs, t); }
    }
    // 止まり対策：SPを使える状態が続いたら、必ず何かする
    if (!ops.length) {
      // 止まりの数え方（A.2）に合わせる：埋まっていれば「召喚コスト以上のSPがあって合成できる」か「どれかのPUができる」
      const spendable = !full(b) ? obs.sp >= obs.summonCost
        : (obs.sp >= obs.summonCost && merges(obs).length > 0) || (obs.legal.powerUp || []).some(t => deckD(obs, t) && deckD(obs, t).puCost != null);
      if (!spendable) S.spendSince = null;
      else if (S.spendSince == null) S.spendSince = obs.t;
      else if (obs.t - S.spendSince >= O.noStallSec) {
        if (!full(b) && sumReady) ops.push({ op: 'summon' });
        else {
          const pu = puLate(obs);
          let m = null;
          if (pu && canPu(obs, pu)) ops.push({ op: 'powerUp', type: pu });
          else if (actReady && (m = anyMerge(obs, false) || anyMerge(obs, true)
              || pairs(obs, (x, y) => x.type === TP && ok(x) && ok(y))[0])) // 格納のあるテレポートしかなければ送る
            ops.push(act(obs, m, `止まり対策：${dn(b[m.to])}のペアを合成`));
          else { // 合成もできなければ、できるPUを（安いものから）
            const cheap = (obs.legal.powerUp || []).filter(t => deckD(obs, t) && deckD(obs, t).puCost != null).sort((x, y) => puCost(obs, x) - puCost(obs, y))[0];
            if (cheap) ops.push({ op: 'powerUp', type: cheap });
          }
        }
      }
    } else S.spendSince = null;
    // 盤面が埋まっていて合成も召喚もできず、SPがあるなら低い出目を合成して召喚に回す（召喚優先）
    if (!ops.length && actReady && full(b) && obs.sp >= obs.summonCost && !puLate(obs)) {
      const m = anyMerge(obs, false); if (m && b[m.to].pips <= 2) ops.push(act(obs, m, `SPが余っているので${dn(b[m.to])}のペアを合成`));
    }
    if (!ops.length) return null;
    return { ops, note: ops.map(o => o.note || o.op + (o.type ? ':' + o.type : '')).join(' / ') };
  }
  return { decide };
}

const DECKS = {
  rdr_b4_r6: { name: '帯4 R6 台風テレポ核', desc: '台風・テレポート・核・成長・ジョーカー。台風で倒し、テレポートで貯めてまとめて送る。核は貯めて、漏れそうなとき・中ボス・ボス戦で撃つ',
    options: { fourth: NK } },
  rdr_b4_r5: { name: '帯4 R5 台風テレポフロー', desc: '台風・テレポート・フロー・成長・ジョーカー。テレポートで貯めてまとめて送る。送りきったらフローに寄せて仕上げる',
    options: { fourth: FL } },
};
for (const id of Object.keys(DECKS)) {
  const D = DECKS[id];
  RD.defineAgent(id, { name: D.name, desc: D.desc,
    options: Object.assign({}, BASE_OPTIONS, JSON.parse(JSON.stringify(D.options))),
    limits: { interval: 0.5, maxOps: 3 },
    create: createTyphoon });
}
})();
