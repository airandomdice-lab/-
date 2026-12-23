// 帯2のプールAI（rdr_pool2）1.0.1
// 1.0.1（2026-12-09。仕様書 0.45 の 2.8.4）：止まりの見張りを足した。
//   陰陽（d09）は「最初の合成は各段1回まで」を使い切ると、出目2の組ができるまで合成しない。そのまま SP がたまるのを待つだけになり、
//   合成・PUができるのに10秒以上何もしないことがあった（シードを変えて再現：tc5 で30試合中11試合、tc8 で30試合中30試合）。
//   どのデッキでも、最後に操作が通ってから（次の判断までの間隔を足して）止まり時間 IDLE に届きそうで、何かできるときは、
//   そのデッキのふつうの動き（陰陽は「諦め」に切り替え。ほかは召喚 → 低い目からの合成 → PU）を1回する。
//   ユーザーの指示の決まり（歯車どうし・陰陽・守護者・いちばん高い出目の太陽は合成しない）はふつうの動きでも守る
// リリース版（AnotherRD 0.15.0〜）の対戦で、帯2（トロフィークラス5〜8）のプールの15デッキを動かすAI。
//   試合の最初に自分のデッキ（ctx.info.deck）を見て、15通りの動かし方から選ぶ。どれにも当たらなければ「ふつう」の動かし方。
//   手加減の包み（rdr_handicap）の中で使う：options: { tc, inner: 'rdr_pool2' }
//   1回の判断で操作を1つだけ返す（手加減の包みの maxOps 1 と合う）。乱数は ctx.rng だけ。
//
// 共通の流れ（各デッキの決まりで上書きする）
//   1. 予告マス（ボスのメテオ・ハッキング、相手の暗殺）のダイスを、そのデッキで許した合成で逃がす。空いた予告マスがあれば召喚しない
//   2. 召喚（盤面が埋まるまで）
//   3. 合成（デッキの決まりで、点の低い組から）
//   4. PU（盤面が埋まって合成もできないとき。デッキの順。上限つきのデッキあり）
//
// ユーザーの指示（2026-12-09）
//   歯車：歯車はB段（真ん中の横の段）に集め、合成はA段・C段で進める。歯車どうしは合成しない
//   陰陽：陰陽は合成しない。最初の合成はA・B・C段で各1回まで（出目2の陰陽を引くため）。出目2以上の陰陽が出たらそこを中心に、
//         中心を除く十字の6マスの出目を上げない（そこを合成先にしない）。スイッチで陰陽を十字へ。十字の外で合成して陰陽を増やす。
//         出なければ出目2どうしを合成（出目3の陰陽が出れば中心に。空いた段でもう一度）。どれも無理なら諦め（陰陽を合成しないふつうの動き）
//   太陽：出目がいちばん高い太陽は合成しない。1〜3個：太陽は合成に使わない／4個：SPが召喚5回分たまるまで召喚も合成もしない／
//         5個：適応と太陽、なければ太陽どうし／6個：太陽以外の合成と召喚で7個へ／7個：何もしない（PUだけLv5まで）／8個以上：5個と同じ。PUはLv3まで
//   コンボ：生贄どうし・召喚どうし・コンボと適応だけ合成。コンボどうしはしない。適応は、盤面が埋まって打つ手がないときだけ召喚と合成してよい
(() => {
'use strict';
const ROW = c => Math.floor(c / 5), COL = c => c % 5;
const near8 = (a, b) => a !== b && Math.abs(ROW(a) - ROW(b)) <= 1 && Math.abs(COL(a) - COL(b)) <= 1;
const B_ROW = [5, 6, 7, 8, 9];

// ---------- デッキの見分け（AIに見える種類IDの組） ----------
const DECKS = {
  d01: ['sacrifice', 'thorn', 'iron', 'lock', 'poison'],
  d02: ['typhoon', 'snowball', 'assassin', 'adaptive', 'summon'],
  d03: ['cog', 'randomgrowth', 'brokengrowth', 'adaptive', 'switch'],
  d04: ['cog', 'critical', 'switch', 'sacrifice', 'adaptive'],
  d05: ['cog', 'nutrient', 'summon', 'adaptive', 'sacrifice'],
  d06: ['cog', 'critical', 'switch', 'nutrient', 'joker'],
  d07: ['cog', 'light', 'switch', 'nutrient', 'joker'],
  d08: ['cog', 'adaptive', 'switch', 'summon', 'sacrifice'],
  d09: ['yinyang', 'adaptive', 'switch', 'summon', 'sacrifice'],
  d10: ['sun', 'ice', 'adaptive', 'summon', 'randomgrowth'],
  d11: ['combo', 'adaptive', 'summon', 'sacrifice', 'brokengrowth'],
  d12: ['guardian', 'randomgrowth', 'brokengrowth', 'adaptive', 'summon'],
  d13: ['bow', 'laser', 'berserker', 'typhoon', 'randomgrowth'],
  d14: ['berserker', 'iron', 'snowball', 'crack', 'randomgrowth'],
  d15: ['thorn', 'iron', 'lock', 'randomgrowth', 'joker'],
};
const keyOf = types => types.slice().sort().join(',');
const DECK_BY_KEY = Object.fromEntries(Object.entries(DECKS).map(([k, v]) => [keyOf(v), k]));

// ---------- 合成の点（小さいほど先）：種類ごとの順。null は合成しない ----------
// order：先に合成する種類から並べる。書いていない種類は最後（主力）。never：合成しない種類
function byOrder(order, never) {
  return (x, y) => {
    if (never && (never.includes(x.type) || never.includes(y.type))) return null;
    const i = t => { const k = order.indexOf(t); return k < 0 ? order.length : k; };
    return Math.min(i(x.type), i(y.type)) * 10 + x.pips;
  };
}

// ---------- 15通りの動かし方 ----------
// mergeScore(a, x, y, S)：a は legal.acts の組、x・y は from・to のダイス。点か null
// pu：PUの順。puCap(S)：PUの上限（なければ5）
// special(S)：共通の流れより先に試す操作（あれば返す）
const PLANS = {
  d01: { pu: ['thorn', 'iron'], score: byOrder(['sacrifice', 'lock', 'poison']) },
  d02: { pu: ['typhoon', 'snowball'],
    score: (x, y) => {
      const has = t => x.type === t || y.type === t;
      if (has('assassin')) return 0 + x.pips;                    // 暗殺はすぐ（適応と重ねても暗殺の効果）
      if (has('summon')) return 10 + x.pips;
      if (has('snowball')) return 20 + x.pips;
      return 30 + x.pips;                                         // 台風は最後
    } },
  d03: cogPlan({ never: ['randomgrowth', 'brokengrowth'], order: ['adaptive', 'switch'], pu: ['cog'] }),
  d04: cogPlan({ order: ['sacrifice', 'adaptive', 'switch', 'critical'], pu: ['cog', 'critical'] }),
  d05: cogPlan({ order: ['summon', 'sacrifice', 'adaptive', 'nutrient'], pu: ['cog'] }),
  d06: cogPlan({ order: ['nutrient', 'switch', 'joker', 'critical'], pu: ['cog', 'critical'] }),
  d07: cogPlan({ order: ['nutrient', 'switch', 'joker', 'light'], pu: ['cog', 'light'] }),
  d08: cogPlan({ order: ['sacrifice', 'summon', 'adaptive', 'switch'], pu: ['cog'] }),
  d09: { yinyang: true, pu: ['yinyang'] },
  d10: { sun: true, pu: ['sun', 'ice'] },
  d11: { pu: ['combo'],
    score: (x, y, a) => {
      if (x.type === y.type && x.type === 'sacrifice') return 0 + x.pips;
      if (x.type === y.type && x.type === 'summon') return 10 + x.pips;
      if ((x.type === 'combo' && y.type === 'adaptive') || (x.type === 'adaptive' && y.type === 'combo')) return 20 + x.pips;
      return null;
    },
    // 盤面が埋まって打つ手がないときだけ：適応と召喚
    lastResort: (x, y) => ((x.type === 'adaptive' && y.type === 'summon') || (x.type === 'summon' && y.type === 'adaptive')) ? x.pips : null },
  d12: { pu: ['guardian'],
    score: (x, y, a, S) => {
      if (x.type === 'guardian' || y.type === 'guardian') return null;   // 守護者は合成しない
      const gs = S.cells.filter(c => S.obs.board[c] && S.obs.board[c].type === 'guardian');
      const nearG = gs.some(g => near8(g, a.to));                      // 守護者の周り8マスで合成すると強化
      const k = ['adaptive', 'summon', 'randomgrowth', 'brokengrowth'];
      const i = t => { const n = k.indexOf(t); return n < 0 ? k.length : n; };
      return (nearG ? 0 : 100) + Math.min(i(x.type), i(y.type)) * 10 + x.pips;
    } },
  d13: { pu: ['typhoon', 'berserker'], score: byOrder(['bow', 'laser', 'randomgrowth']) },
  d14: { pu: ['berserker', 'iron'], score: byOrder(['snowball', 'crack', 'randomgrowth']) },
  d15: { pu: ['thorn', 'iron'], results: ['merge', 'copy'],
    score: (x, y) => {
      if (x.type === 'joker' && (y.type === 'thorn' || y.type === 'iron')) return 0 + x.pips;   // ジョーカーでトゲ・鉄をコピー
      if (x.type === 'joker' && y.type === 'joker') return 30 + x.pips;   // ジョーカーどうしは合成してよい（盤面を詰まらせない）
      if (x.type === 'joker' || y.type === 'joker') return null;          // ほかへのコピーはしない
      const o = ['lock', 'randomgrowth'], i = t => { const k = o.indexOf(t); return k < 0 ? o.length : k; };
      return 10 + Math.min(i(x.type), i(y.type)) * 10 + x.pips;
    } },
  generic: { pu: null, score: (x) => x.pips },
};

// 歯車のデッキ：歯車はB段、合成はA・C段
function cogPlan(o) {
  return {
    cog: true, pu: o.pu,
    score: (x, y, a) => {
      if (x.type === 'cog' && y.type === 'cog') return null;            // 歯車どうしは合成しない
      if (o.never && (o.never.includes(x.type) || o.never.includes(y.type))) return null;
      // 歯車を増やす・強くする操作は特別な手（special）で先にやる。ここでは歯車が関わる合成（適応と歯車など）は最後
      const cogInvolved = x.type === 'cog' || y.type === 'cog';
      if (cogInvolved && a.result !== 'merge') return null;
      const inB = c => ROW(c) === 1;
      const place = !inB(a.to) && !inB(a.from) ? 0 : !inB(a.to) ? 1 : 3;   // A・C段どうしが先。B段へ向かう合成は最後
      const i = t => { const k = o.order.indexOf(t); return k < 0 ? o.order.length : k; };
      return (cogInvolved ? 500 : 0) + place * 100 + Math.min(i(x.type), i(y.type)) * 10 + x.pips;
    },
    // 歯車を増やす・B段に寄せる・強くする
    special(S) {
      const { obs, acts } = S, b = obs.board;
      const isCog = c => b[c] && b[c].type === 'cog';
      // ジョーカー：歯車をコピー（B段のジョーカーが先）
      const copies = acts.filter(a => a.result === 'copy' && b[a.from].type === 'joker' && isCog(a.to))
        .sort((p, q) => (ROW(q.from) === 1) - (ROW(p.from) === 1) || b[p.from].pips - b[q.from].pips);
      if (copies.length) return act(obs, copies[0], 'ジョーカーで歯車をコピー');
      // スイッチ：B段のスイッチ（歯車以外）とB段の外の歯車を入れ替え → 歯車がB段へ
      const sw = acts.filter(a => a.result === 'swap' && ROW(a.from) === 1 && b[a.from].type === 'switch' && isCog(a.to) && ROW(a.to) !== 1);
      if (sw.length) return act(obs, sw[0], '歯車をB段へ');
      // スイッチ：B段の外のスイッチを、B段の（歯車でない）ダイスと入れ替えて、B段にスイッチを入れる（次に歯車を呼ぶため）
      const hasCogOut = S.cells.some(c => isCog(c) && ROW(c) !== 1);
      if (hasCogOut && !B_ROW.some(c => b[c] && b[c].type === 'switch')) {
        const sw2 = acts.filter(a => a.result === 'swap' && b[a.from].type === 'switch' && ROW(a.from) !== 1 && ROW(a.to) === 1 && !isCog(a.to));
        if (sw2.length) return act(obs, sw2[0], 'スイッチをB段へ');
      }
      // 養分：歯車の出目を上げる（B段の歯車が先）
      const feeds = acts.filter(a => a.result === 'feed' && b[a.from].type === 'nutrient' && isCog(a.to))
        .sort((p, q) => (ROW(q.to) === 1) - (ROW(p.to) === 1) || b[p.to].pips - b[q.to].pips);
      if (feeds.length) return act(obs, feeds[0], '養分で歯車の出目+1');
      return null;
    },
  };
}

// ---------- 道具 ----------
function act(obs, a, note) {
  const x = obs.board[a.from], y = obs.board[a.to];
  return { ops: [{ op: 'act', from: a.from, to: a.to, fromId: x && x.id, toId: y && y.id, expect: a.result }], note };
}
const summonOp = note => ({ ops: [{ op: 'summon' }], note: note || '召喚' });
function puOp(obs, order, cap) {
  const can = new Set(obs.legal.powerUp || []);
  const lv = t => (obs.deck.find(d => d.type === t) || {}).lv || 1;
  const list = (order || obs.deck.map(d => d.type)).filter(t => can.has(t) && lv(t) < cap);
  if (!list.length) return null;
  return { ops: [{ op: 'powerUp', type: list[0] }], note: `PU ${list[0]}` };
}
// 合成の候補から点の小さい組（同点は前のもの）
function pickBest(S, scoreFn) {
  let best = null, bs = Infinity;
  for (const a of S.acts) {
    const x = S.obs.board[a.from], y = S.obs.board[a.to];
    if (!x || !y || x.sealed || y.sealed) continue;
    const s = scoreFn(x, y, a, S);
    if (s == null || !(s < bs)) continue;
    best = a; bs = s;
  }
  return best;
}

RD.defineAgent('rdr_pool2', {
  name: '帯2のプールAI',
  desc: 'リリース版の帯2（トロフィークラス5〜8）のプールの15デッキ用。デッキを見て動かし方を選ぶ（歯車はB段、陰陽は十字、太陽は個数で動く、など）。手加減の包みの中で使う。',
  options: {},
  DECKS, PLANS,
  create(ctx) {
    const types = (ctx.info.deck || []).map(d => d.type);
    const deckId = DECK_BY_KEY[keyOf(types)] || 'generic';
    const P = PLANS[deckId];
    // 陰陽の状態
    const YY = { quota: { 0: 1, 1: 1, 2: 1 }, center: null, giveUp: false };
    // 太陽：PUの上限
    ctx.log && ctx.log(`デッキ ${deckId}`);

    function commonEscape(S, allow) {
      const { obs } = S, doomedSet = new Set();
      for (const p of obs.pending || []) if (p.from !== 'partner') for (const c of p.cells || []) doomedSet.add(c);
      if (!doomedSet.size) return { act: null, emptyDoomed: false };
      const emptyDoomed = [...doomedSet].some(c => !obs.board[c]);
      if (!S.canAct) return { act: null, emptyDoomed };
      const esc = S.acts.filter(a => doomedSet.has(a.from) && !doomedSet.has(a.to) && (a.result === 'merge' || a.result === 'feed') && allow(a));
      return { act: esc.length ? act(obs, esc[0], '予告マスから逃がす') : null, emptyDoomed };
    }

    // ---------- 陰陽（9） ----------
    function yinyang(S) {
      const { obs } = S, b = obs.board;
      const isYY = c => b[c] && b[c].type === 'yinyang';
      if (YY.center != null && !isYY(YY.center)) YY.center = null;           // 中心が消えた（スキルなど）
      if (YY.center == null && !YY.giveUp) {
        const cs = S.cells.filter(c => isYY(c) && b[c].pips >= 2).sort((p, q) => b[p].pips - b[q].pips || p - q);
        if (cs.length) YY.center = cs[0];
      }
      const cross = new Set();
      if (YY.center != null) for (let c = 0; c < 15; c++) if (c !== YY.center && (ROW(c) === ROW(YY.center) || COL(c) === COL(YY.center))) cross.add(c);
      const allow = a => !isYY(a.from) && !isYY(a.to) && a.result !== 'swap' && a.result !== 'copy' && !cross.has(a.to);
      const e = commonEscape(S, allow); if (e.act) return e.act;
      if (YY.center != null) {
        // スイッチで陰陽を十字へ：十字の中のスイッチ（同じ出目）と、十字の外の陰陽を入れ替える
        if (S.canAct) {
          const sw = S.acts.filter(a => a.result === 'swap' && cross.has(a.from) && b[a.from].type === 'switch' && isYY(a.to) && !cross.has(a.to) && a.to !== YY.center);
          if (sw.length) return act(obs, sw[0], '陰陽を十字へ');
        }
        if (S.canSummon && !e.emptyDoomed) return summonOp();
        if (S.canAct) {
          // 十字の外で合成（十字の中へ向かう合成はしない）。十字の中のスイッチは残す
          const a = pickBest(S, (x, y, a) => {
            if (!allow(a)) return null;
            if (cross.has(a.from) && x.type === 'switch') return null;
            return (x.type === 'sacrifice' || y.type === 'sacrifice' ? 0 : x.type === 'summon' || y.type === 'summon' ? 10 : 20) + x.pips;
          });
          if (a) return act(obs, a, '十字の外で合成');
        }
        return puOp(obs, P.pu, 5);
      }
      if (YY.giveUp) {
        if (S.canSummon && !e.emptyDoomed) return summonOp();
        if (S.canAct) { const a = pickBest(S, (x, y, a) => (isYY(a.from) || isYY(a.to) || a.result === 'swap') ? null : x.pips); if (a) return act(obs, a, '合成（陰陽は諦め）'); }
        return puOp(obs, P.pu, 5);
      }
      // 中心がまだない：召喚 → 各段1回までの出目1の合成 → 出目2どうしの合成
      if (S.canSummon && !e.emptyDoomed) return summonOp();
      if (S.canAct) {
        const base = a => !isYY(a.from) && !isYY(a.to) && a.result === 'merge';
        const first = pickBest(S, (x, y, a) => base(a) && x.pips === 1 && YY.quota[ROW(a.to)] > 0 ? x.pips : null);
        if (first) { YY.quota[ROW(first.to)]--; return act(obs, first, `最初の合成（${'ABC'[ROW(first.to)]}段）`); }
        const two = pickBest(S, (x, y, a) => base(a) && x.pips === 2 ? x.pips : null);
        if (two) { YY.quota[ROW(two.from)]++; return act(obs, two, '出目2どうしの合成（陰陽を狙う）'); }
      }
      if (!S.canSummon && S.full && S.canAct) { YY.giveUp = true; S.note = '陰陽をそろえられないので諦め'; }
      return puOp(obs, P.pu, 5);
    }

    // ---------- 太陽（10） ----------
    function sun(S) {
      const { obs } = S, b = obs.board;
      const suns = S.cells.filter(c => b[c] && b[c].type === 'sun');
      const n = suns.length;
      let top = null; for (const c of suns) if (top == null || b[c].pips > b[top].pips) top = c;   // 合成しない太陽（いちばん高い出目の1つ）
      const isSun = c => b[c] && b[c].type === 'sun';
      const nonSun = a => !isSun(a.from) && !isSun(a.to) && a.result === 'merge';
      const sunAdapt = a => a.from !== top && a.to !== top && a.result === 'merge' &&
        ((isSun(a.from) && b[a.to].type === 'adaptive') || (isSun(a.to) && b[a.from].type === 'adaptive'));
      const sunSun = a => a.from !== top && a.to !== top && isSun(a.from) && isSun(a.to) && a.result === 'merge';
      const e = commonEscape(S, a => (a.from !== top && a.to !== top)); if (e.act) return e.act;
      const lowFirst = f => pickBest(S, (x, y, a) => f(a) ? x.pips : null);
      if (n === 7) return puOp(obs, P.pu, 5);                                   // 7個：何もしない（PUだけLv5まで）
      if (n === 5 || n >= 8) {
        if (S.canAct) { const a = lowFirst(sunAdapt) || lowFirst(sunSun); if (a) return act(obs, a, `太陽${n}個 → 減らす`); }
        return null;
      }
      if (n === 4) {
        const need = 5 * obs.summonCost + 10 * (0 + 1 + 2 + 3 + 4);            // この先5回分の召喚のSP
        if (obs.sp < need) return null;                                         // ためる（召喚・合成・PUもしない）
      }
      // 1〜3個・6個・4個（たまったあと）：召喚と太陽以外の合成
      if (S.canSummon && !e.emptyDoomed) return summonOp(n === 6 ? '太陽6個 → 7個を狙って召喚' : '召喚');
      if (S.canAct) { const a = lowFirst(nonSun); if (a) return act(obs, a, '太陽以外を合成'); }
      return puOp(obs, P.pu, 3);
    }

    // ---------- ふつうの流れ（陰陽・太陽以外） ----------
    function normal(S) {
      const { obs } = S;
      const R = P.results || ['merge'];
      const sc = (x, y, a, S2) => R.includes(a.result) ? P.score(x, y, a, S2) : null;   // 入れ替え・養分・コピーは決めた手だけ
      const ok = a => sc(obs.board[a.from], obs.board[a.to], a, S) != null;
      const e = commonEscape(S, ok); if (e.act) return e.act;
      if (P.special && S.canAct) { const r = P.special(S); if (r) return r; }
      if (S.canSummon && !e.emptyDoomed) return summonOp();
      if (S.canAct) {
        const a = pickBest(S, sc);
        if (a) return act(obs, a, '合成');
      }
      if (S.full) { const r = puOp(obs, P.pu, 5); if (r) return r; }
      if (S.full && S.canAct && P.lastResort) { const a = pickBest(S, P.lastResort); if (a) return act(obs, a, '打つ手がないので合成'); }
      return null;
    }

    // ---------- 止まりの見張り（1.0.1〜） ----------
    const W = { lastOk: 0, prevT: null, prevOps: false, rescues: 0 };
    const IDLE = (ctx.options && ctx.options.idleLimit) || 9;      // 秒。これを超えて止まりそうなら動く（判定は「10秒以上何もしない」を出さないため）
    // ふつうの動きでも守る決まり（ユーザーの指示）：陰陽・守護者は合成しない、歯車どうしは合成しない、いちばん高い出目の太陽は合成しない
    const forbidden = (x, y) => x.type === 'yinyang' || y.type === 'yinyang' || x.type === 'guardian' || y.type === 'guardian' || (x.type === 'cog' && y.type === 'cog');
    function rescue(S) {
      const { obs } = S, b = obs.board;
      if (P.yinyang && !YY.giveUp) { YY.giveUp = true; YY.center = null; S.note = '止まりそうなので陰陽は諦め'; const r = yinyang(S); if (r) return r; }
      if (S.canSummon) return summonOp('止まりそうなので召喚');
      if (S.canAct) {
        let top = null; if (P.sun) for (const c of S.cells) if (b[c].type === 'sun' && (top == null || b[c].pips > b[top].pips)) top = c;
        const a = pickBest(S, (x, y, a) => a.result !== 'merge' || forbidden(x, y) || a.from === top || a.to === top ? null : x.pips);
        if (a) return act(obs, a, '止まりそうなので合成');
      }
      return puOp(obs, null, 6);                                   // PUの上限は見張りのときだけ外す（デッキの全種類から）
    }
    return {
      deckId, yy: YY, watch: W,              // テスト・画面用（陰陽の中心・見張り）
      decide(obs) {
        if (obs.over) return null;
        // 前の判断の操作が通ったら、その時刻を「最後に動いた時刻」にする
        if (W.prevT != null && (obs.results || []).some(x => x && x.ok)) W.lastOk = W.prevT;
        const r0 = decide0(obs);
        let r = r0;
        const iv = (obs.control && obs.control.interval) || 1;
        if (!(r && r.ops && r.ops.length) && obs.t - W.lastOk + iv >= IDLE) {
          const L = obs.legal || {};
          if ((L.summon && obs.sp >= obs.summonCost) || (L.acts || []).length || (L.powerUp || []).length) {
            const S = mk(obs); const x = rescue(S);
            if (x) { W.rescues++; if (S.note) x.note = S.note + (x.note ? '・' + x.note : ''); r = x; }
          }
        }
        W.prevT = obs.t;
        return r;
      },
    };
    function mk(obs) {
      const C = obs.control || {};
      const cells = []; for (let c = 0; c < 15; c++) if (obs.board[c]) cells.push(c);
      return { obs, cells, acts: obs.legal.acts || [], canAct: !(C.actReadyIn > 0) && !C.dragging, canSummon: !!obs.legal.summon && !(C.summonReadyIn > 0), full: cells.length >= 15 };
    }
    function decide0(obs) {
      {
        const C = obs.control || {};
        const cells = []; for (let c = 0; c < 15; c++) if (obs.board[c]) cells.push(c);
        const S = {
          obs, cells, acts: obs.legal.acts || [],
          canAct: !(C.actReadyIn > 0) && !C.dragging,
          canSummon: !!obs.legal.summon && !(C.summonReadyIn > 0),
          full: cells.length >= 15,
        };
        const r = P.yinyang ? yinyang(S) : P.sun ? sun(S) : normal(S);
        if (r && S.note) r.note = S.note + (r.note ? '・' + r.note : '');
        return r;
      }
    }
  },
});
})();
