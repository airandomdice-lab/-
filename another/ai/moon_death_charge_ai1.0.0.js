// 月死充電AI 1.0.0（AI API v1）  RD.defineAgent('moon_death_charge', ...)
// デッキ：月・死・充電・成長・ジョーカー。フィールド：神々の楽園想定。本家 7.1.0（充電は 7.1.0〜）
// 月死加熱AI（moondeathheat）をもとに、加熱を充電に置き換えたもの
//
// コンセプト：雑魚は月で速くした死の即死に任せ、充電はふだん［充電］でレベルを貯め、ボス・危ない場面だけ［放出］で倒す
//
// 充電の性質（エンジン 5.0.1 の式）
//   ・SPあたりのゲージ＝f(出目)÷(3.45×出目)。出目7が0.49、出目6が0.40、出目4以下は0.29。敵の種類やレベルには関係ない
//   ・SPが足りないダイスは、SPを使わずに0.3倍の速さで充電する（仮定）。充電中は、盤面の充電がSPをほぼ全部吸う
//   ・ボスは4倍・中ボスは2倍の速さ（SPも同じ倍率）。放出の攻撃力は 300＋50×(クラス−7)＋5×L×(L−1)
//
// モードの切り替え（判断の最初。切り替えも操作1回）
//   ・放出：危ない場面（先頭が fireLine を越えた。戻るのは先頭が chargeLine より手前）、中ボスが midFireLine を越えた、
//           SPを使いたいとき（盤面に空き・死のPUの目標に届いていない）、ボス戦で「いま放出に切り替えないとスキルまでに倒せない」とき
//   ・充電：それ以外（ボス出現の演出中、ボス戦の始め、受けるナイトのスキル前、ふだんの通常ウェーブ）
//
// 判断の順番（最初に当てはまったものを行う。1回の判断で操作は1つ、more:true で続ける）
//   0. 充電／放出の切り替え（上）
//   1. ボス戦：受けるボス（月の星のないナイト）はスキルを待つ。それ以外は、スキル（スライムは2つ目の角）までに倒せなければ危ない場面の手順
//   2. 通常ウェーブで先頭が2つ目の角を越えた：危ない場面の手順（月を活性）
//   4. 死のPU（W2以降：死の総出目 3・5・7・9 で Lv2・3・4・5／W4以降：SPがあればLv5まで）
//   5. 詰み（出目7のダイスが5個以上）なら盤面づくりはしない
//   5.4 W3まで：出目2以下の月どうしを、合成できるならすぐ合成
//   5.5 ジョーカーで成長をコピー
//   6. ウェーブごとの盤面づくり（W1・W2・W3・W4以降）
//
// 盤面づくり・月の活性の手順・守るダイス・合成先の向きは月死加熱AIと同じ（加熱を充電に読み替え）。
//   手の良し悪しは「盤面の充電の放出DPS（月のバフ・活性・楽園込み）」で比べる
// 月死加熱AIから足したもの
//   ・守るダイスに「盤面で最高出目の充電（出目4以上）」
//   ・盤面が埋まって合成できる組がないとき（ジョーカー・成長だらけ）：ジョーカーで充電・死・月をコピーして組を作る → ジョーカーどうし → 成長どうし
//   ・即死効率が killNeed より低ければ、ジョーカーで死をコピー（既定1.0体/秒。試した範囲では到達ウェーブはほぼ変わらない）
//
// 検証（AIRandomDicesim 6.0.0ε・本家7.1.0・練習・楽園Lv20・月12・充電/成長/ジョーカー11・死15・CD3000%・ボスはランダム・判断1秒）
//   300試合：平均14.7W・中央値12W・下位10% 4W・上位10% 28W・最高43W。エラー0・同じシードで再現
//   ・通常ウェーブで充電しない（ボス戦だけ充電）と平均10.0W → ふだんの充電が効いている
//   ・ボスをスキルまでに倒せないときにゴールまで充電を続ける（goalMargin）と悪くなった（12.2〜12.9W）ので既定はしない
//   ・ライフが減ったのはほとんど放出中（309回中301回）。切り替えの遅れではなく、火力そのものが足りずに漏れている
//   ・ゴールした敵は通常ウェーブの雑魚が最多（約半分）、次にボス・中ボス
//   ・判断0.5秒（speed:0.5）は 15.6W、fireLine・midFireLine・crowdFire などの違いは±1W以内（誤差の範囲）
(() => {
'use strict';

RD.defineAgent('moon_death_charge', {
  name: '月死充電',
  desc: '月・死・充電・成長・ジョーカー（楽園・7.1.0）。雑魚は月で速くした死、充電はふだん充電してレベルを貯め、ボスと危ない場面だけ放出する',
  options: {
    speed: null,          // 判断・操作の間隔（秒）。null＝画面の値のまま
    dangerLine: 8.5,      // 危ない場面：先頭（ボス戦はボス）がこの位置（2つ目の角）を越えた
    fireLine: 6,          // 通常ウェーブ：先頭がこの位置を越えたら放出
    chargeLine: 4,        // 通常ウェーブ：放出にした後、先頭がこの位置より手前に戻ったら充電に戻す
    crowdFire: 99,        // 通常ウェーブ：通路の敵がこの数以上なら放出
    crowdCharge: 99,      // 通常ウェーブ：放出にした後、通路の敵がこの数以下になるまでは充電に戻さない
    killNeed: 1.0,        // 盤面の即死効率（体/秒）がこれより低ければ、ジョーカーで死をコピーする
    killNeedFrom: 2,      // このウェーブから
    midFireLine: 3,       // 通常ウェーブ：中ボスがこの位置を越えたら放出
    bossMargin: 1.5,      // ボス戦：倒すのに要る秒＋この秒が、スキルまでの秒を超えたら放出
    goalMargin: null,     // ボス戦（スキルまでに倒せないとき）：倒すのに要る秒＋この秒がゴールまでの秒を超えるまで充電を続ける。null＝しない（すぐ放出。試した範囲ではこちらが強い）
    bossFireLine: 8.5,    // ボス戦：ボスがこの位置（2つ目の角）を越えたら必ず放出
    waveCharge: true,     // 通常ウェーブでも充電する（false＝ボスの演出・ボス戦だけ充電）
    hpMargin: 1.3,        // ボス戦：残りHPに掛ける余裕
    travel: 0.3,          // 弾が届くまでの秒
    saveSpForSummon: true, // 盤面に空きがあるときは放出にしてSPを貯める（充電中はSPを吸うため）
    knightNoStarEat: true, // 月の星がなければナイトは受ける（スキルまでは充電）
    magicianHeal: 0.15,   // マジシャン：1回目の回復の分だけHPに上乗せ
    tsumiStars: 5,        // 出目7のダイスがこの数以上で詰み（盤面づくりをやめる）
    dpsLate: 0.3,         // 盤面の充電の放出DPSがこの割合以上減る手は後回し（どの手順でも）
    dpsBan: 0.5,          // 盤面の充電の放出DPSがこの割合以上減る手は禁止（どの手順でも）
    killLate: 0.5,        // W4以降：盤面の即死効率がこの割合以上下がる手は後回し
    deathKeepPips: 2,     // W3まで：この出目以上の死どうしは合成しない
    deathMaxLv: 5,        // W4以降：SPがあれば死をこのLvまで
    starMaxDrop: 0.3,     // 月の星があるとき：星の隣の充電を増やす手は、DPSがこの割合まで下がってもよい
    freePu: { moon: 5 },  // W4以降：SPが余っていれば（召喚5回分を残して）このLvまで
    deathLvPips: [3, 5, 7, 9], // W2以降：盤面の死の総出目がこの値以上で Lv2・3・4・5
    ignoreDeath1Moon: 6,  // W4以降：この出目以上の月の隣にいない出目1の死は、即死効率に数えない
    noJGMergeUntil: 2,    // このウェーブまでは、ジョーカーどうし・成長どうしの合成を禁止（どの手順でも）
    moonJokerDangerOnly: true, // 月の活性の手順でジョーカーを使う段（月をコピー・コピーして合成）は危ない場面だけ
    lowMoonMergeUntil: 3, // このウェーブまでは、出目2以下の月どうしを合成できるならすぐ合成
    moonCareFrom: 4,      // この出目以上の月が一度出るまでは、月の活性を気にしない（月の活性の手順を使わない）
  },

  // 判断の間隔などは画面の値（既定はすべて1秒）。speed を数で書くと、判断・重ねる操作・ドラッグ・召喚の間隔をその秒にする
  limits: o => (o.speed ? { interval: o.speed, actInterval: o.speed, dragTime: o.speed, summonInterval: o.speed } : null),

  create(ctx) {
    const O = ctx.options;
    const NB = ctx.info.board.neighbors;
    const CFG = ctx.info.cfg || {};
    const CD = CFG.cd || 2000;
    const BASE_CRIT = ctx.info.baseCrit != null ? ctx.info.baseCrit : 0.05;
    const DECK = ctx.info.deck.map(d => d.type);
    const CLS = {}; for (const d of ctx.info.deck) CLS[d.type] = d.cls;
    const MOON_OK = (ctx.info.deck.find(d => d.type === 'moon') || {}).activeCounts || [3, 5, 7];
    const CHG = 'charge';

    const S = { wave: 0, pair: null, rpair: null, idle: null, moon4: false, fireHold: false };
    const moon4Seen = obs => S.moon4 || (S.moon4 = obs.board.some(d => d && d.type === 'moon' && d.pips >= O.moonCareFrom));

    // ---------- 道具 ----------
    const count = (b, t) => b.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
    const md = n => Math.min(...MOON_OK.map(x => Math.abs(n - x)));
    const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };
    const puCost = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d && d.puCost != null ? d.puCost : Infinity; };
    const canPu = (obs, t, reserve = 0) => (obs.legal.powerUp || []).includes(t) && obs.sp - puCost(obs, t) >= reserve;
    const costN = (c, n) => n * c + 5 * n * (n - 1);
    const clone = b => b.map(d => (d ? Object.assign({}, d) : null));
    const moonActive = b => MOON_OK.includes(count(b, 'moon'));
    const moonStarCells = b => b.map((d, i) => (d && d.type === 'moon' && d.pips === 7 ? i : -1)).filter(i => i >= 0);
    const chgDeck = obs => obs.deck.find(x => x.type === CHG);
    const chgMode = obs => { const d = chgDeck(obs); return d && d.mode ? d.mode : 'fire'; };
    const chgLv = obs => lv(obs, CHG);

    // ---------- 火力の式（月と充電の放出だけ） ----------
    // 充電1個（放出）：A(L)×(1＋0.1×月の出目×活性)×{(1−c)＋c×CD/100}÷I、I＝1.3÷出目×(1−R)
    function paradiseOf(obs) { const m = {}; for (const p of (obs.field && obs.field.paradise) || []) m[p.cell] = p.crit; return m; }
    function moonAt(b, i) { let m = 0; for (const j of NB[i]) { const n = b[j]; if (n && n.type === 'moon' && !n.sealed) m = Math.max(m, n.pips); } return m; }
    function moonR(obs, m, A) {
      if (!m) return 0;
      return Math.min(0.95, (0.01 * CLS.moon * m + 0.02 * (lv(obs, 'moon') - 1)) * (1 + 0.03 * A));
    }
    const chgAtk = L => 300 + 50 * ((CLS[CHG] || 7) - 7) + 5 * L * (L - 1);
    function chgDps(obs, b, L, forceA) {
      if (!CLS[CHG]) return 0;
      const A = forceA != null ? forceA : (moonActive(b) ? 1 : 0);
      const base = chgAtk(L != null ? L : chgLv(obs)), par = paradiseOf(obs);
      let sum = 0;
      b.forEach((d, i) => {
        if (!d || d.type !== CHG || d.sealed || d.hacked) return;
        const m = moonAt(b, i);
        const I = 1.3 / d.pips * (1 - moonR(obs, m, A));
        const c = Math.min(1, BASE_CRIT + Math.max(0.05 * m * A, par[i] || 0));
        const dust = 1 - (d.dust || 0);
        sum += base * (1 + 0.10 * m * A) * ((1 - c) + c * CD / 100) * dust / I;
      });
      return sum;
    }
    // 即死効率（体/秒）：Σ k×出目÷{1.2×(1−R)}、k＝5%＋0.2%×(クラス−5)＋0.5%×(Lv−1)
    function killEff(obs, b, forceA) {
      if (!CLS.death) return 0;
      const A = forceA != null ? forceA : (moonActive(b) ? 1 : 0);
      const k = 0.05 + 0.002 * (CLS.death - 5) + 0.005 * (lv(obs, 'death') - 1);
      let sum = 0;
      b.forEach((d, i) => {
        if (!d || d.type !== 'death' || d.sealed || d.hacked) return;
        const m = moonAt(b, i);
        if (obs.wave >= 4 && d.pips === 1 && m < O.ignoreDeath1Moon) return;
        sum += k * d.pips / (1.2 * (1 - moonR(obs, m, A)));
      });
      return sum;
    }
    function mergeBoards(b, a) {
      return DECK.map(t => { const nb = clone(b); nb[a.from] = null; nb[a.to] = { type: t, pips: b[a.to].pips + 1 }; return nb; });
    }
    function copyBoard(b, a) { const nb = clone(b); nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips }; return nb; }
    const avg = (bs, f) => bs.reduce((s, x) => s + f(x), 0) / bs.length;
    function killOk(obs, boards, before) {
      if (obs.wave < 4) return true;
      if (before == null) before = killEff(obs, obs.board);
      if (!(before > 0)) return true;
      return avg(boards, nb => killEff(obs, nb)) > before * (1 - O.killLate) + 1e-9;
    }
    // 盤面の充電の放出DPSの判定（レベルは共通なので比はレベルによらない）
    function dpsJudge(obs, boards) {
      const now = chgDps(obs, obs.board, 1);
      if (!(now > 0)) return 'ok';
      const r = avg(boards, nb => chgDps(obs, nb, 1)) / now;
      return r <= 1 - O.dpsBan + 1e-9 ? 'ban' : r <= 1 - O.dpsLate + 1e-9 ? 'late' : 'ok';
    }
    const judgeMerge = (obs, a) => dpsJudge(obs, mergeBoards(obs.board, a));
    const dpsAfter = (obs, boards) => avg(boards, nb => chgDps(obs, nb, 1));
    const deathLocked = (obs, b, a) => obs.wave <= 3 && b[a.from].type === 'death' && b[a.to].type === 'death' && b[a.to].pips >= O.deathKeepPips;

    // ---------- 守るダイス ----------
    function topMoon(b) {
      let best = -1, bs = -1;
      b.forEach((d, i) => {
        if (!d || d.type !== 'moon') return;
        const adj = NB[i].reduce((a, j) => a + (b[j] && b[j].type === CHG ? b[j].pips : 0), 0);
        const sc = d.pips * 100 + adj;
        if (sc > bs) { bs = sc; best = i; }
      });
      return best;
    }
    function topStarChg(b) {
      let best = -1;
      for (const s of moonStarCells(b)) for (const j of NB[s]) if (b[j] && b[j].type === CHG && (best < 0 || b[j].pips > b[best].pips)) best = j;
      return best;
    }
    // 守る：最高出目の月、月の星の隣の最高出目の充電、盤面で最高出目の充電（充電の速さと放出の速さは出目で大きく変わる）
    function topChg(b) { let best = -1; b.forEach((d, i) => { if (d && d.type === CHG && (best < 0 || d.pips > b[best].pips)) best = i; }); return best; }
    function guard(b) {
      const g = new Set();
      const m = topMoon(b); if (m >= 0) g.add(m);
      const h = topStarChg(b); if (h >= 0) g.add(h);
      const c = topChg(b); if (c >= 0 && b[c].pips >= 4) g.add(c);
      return g;
    }

    // ---------- 操作 ----------
    const opAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
    const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });
    const opPu = (t, note) => ({ ops: [{ op: 'powerUp', type: t }], more: true, note });
    const jgLocked = (obs, a) => obs.wave <= O.noJGMergeUntil && obs.board[a.from] && obs.board[a.to]
      && obs.board[a.from].type === obs.board[a.to].type && ['joker', 'growth'].includes(obs.board[a.to].type);
    const CORNERS = [0, 4, 10, 14], CENTER3 = [6, 7, 8];
    function destRank(b, c, pair) {
      const ex = new Set(pair);
      const lonely = (type, other) => {
        let best = 0, cells = [];
        b.forEach((d, i) => {
          if (!d || ex.has(i) || d.type !== type || d.pips < 4) return;
          if (NB[i].some(j => b[j] && !ex.has(j) && b[j].type === other && b[j].pips >= 4)) return;
          if (d.pips > best) { best = d.pips; cells = [i]; } else if (d.pips === best) cells.push(i);
        });
        return cells;
      };
      if (lonely(CHG, 'moon').some(i => NB[i].includes(c))) return 0;
      if (lonely('moon', CHG).some(i => NB[i].includes(c))) return 1;
      if (CENTER3.includes(c)) return 2;
      return CORNERS.includes(c) ? 4 : 3;
    }
    function merges(obs) {
      const b = obs.board, best = new Map();
      for (const a of obs.legal.acts) {
        if (a.result !== 'merge' || jgLocked(obs, a)) continue;
        const key = Math.min(a.from, a.to) * 15 + Math.max(a.from, a.to);
        const r = destRank(b, a.to, [a.from, a.to]);
        const cur = best.get(key);
        const left = cur && r === cur.r && (a.to % 5 < cur.a.to % 5 || (a.to % 5 === cur.a.to % 5 && a.to < cur.a.to));
        if (!cur || r < cur.r || left) best.set(key, { a, r });
      }
      return [...best.values()].map(x => x.a);
    }
    const pairMerge = (obs, P) => merges(obs).find(x => ((x.from === P.from && x.to === P.to) || (x.from === P.to && x.to === P.from)) && obs.board[P.to] && obs.board[P.to].id === P.toId);
    const copies = obs => obs.legal.acts.filter(a => a.result === 'copy');
    const summonReady = obs => obs.legal.summon && !(obs.control && obs.control.summonReadyIn > 1e-9);
    const canSummon = (obs, reserve) => summonReady(obs) && obs.sp - obs.summonCost >= reserve;
    const full = b => !b.some(d => !d);
    function idle(reason) { if (S.idle === reason) return null; S.idle = reason; return { ops: [], note: reason }; }

    // ---------- 月の活性の手順（月死加熱AIと同じ。加熱→充電） ----------
    function repairMoon(obs, useJoker, tag, reserve = 0) {
      if (!CLS.moon) return null;
      if (!moon4Seen(obs)) return null;
      const b = obs.board, mc = count(b, 'moon'), cur = md(mc);
      if (cur === 0) { S.rpair = null; return null; }
      const jokerOk = useJoker || !O.moonJokerDangerOnly;
      if (S.rpair) {
        const P = S.rpair; S.rpair = null;
        const a = pairMerge(obs, P);
        if (a) return opAct(a, obs, `${tag}：作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
      }
      const pMoon = DECK.includes('moon') ? 1 / DECK.length : 0;
      const mergeOk = a => {
        const n0 = mc - (b[a.from].type === 'moon' ? 1 : 0) - (b[a.to].type === 'moon' ? 1 : 0);
        const e = pMoon * md(n0 + 1) + (1 - pMoon) * md(n0);
        const p0 = (md(n0 + 1) === 0 ? pMoon : 0) + (md(n0) === 0 ? 1 - pMoon : 0);
        return e < cur - 1e-9 || (e <= cur + 1e-9 && p0 > 0);
      };
      if (!full(b) && canSummon(obs, reserve)) {
        const e = pMoon * md(mc + 1) + (1 - pMoon) * cur;
        if (e < cur - 1e-9 || md(mc + 1) === 0) return opSummon(`${tag}：召喚（月${mc}個）`);
      }
      const g = guard(b), k0 = killEff(obs, b);
      const late = [];
      const sortOut = (a, bs) => {
        const j = dpsJudge(obs, bs);
        if (j === 'ban') return false;
        if (j === 'late' || !killOk(obs, bs, k0)) { late.push({ a, d: dpsAfter(obs, bs), k: avg(bs, nb => killEff(obs, nb)) }); return false; }
        return true;
      };
      const pairs = t => merges(obs).filter(a => b[a.from].type === t && b[a.to].type === t && !g.has(a.from) && !g.has(a.to)
        && !deathLocked(obs, b, a) && mergeOk(a)).sort((x, y) => b[x.to].pips - b[y.to].pips)
        .filter(a => sortOut(a, mergeBoards(b, a)));
      const name = { moon: '月', death: '死', [CHG]: '充電', joker: 'ジョーカー', growth: '成長' };
      for (const t of ['moon', 'death', CHG]) {
        const a = pairs(t)[0];
        if (a) return opAct(a, obs, `${tag}：${name[t]}${b[a.to].pips}どうしを合成（月${mc}個）`);
      }
      const jokerSteps = () => {
        const cm = copies(obs).filter(a => b[a.to].type === 'moon' && md(mc + 1) < cur && dpsJudge(obs, [copyBoard(b, a)]) === 'ok' && killOk(obs, [copyBoard(b, a)], k0)).sort((x, y) => b[x.from].pips - b[y.from].pips)[0];
        if (cm) return opAct(cm, obs, `${tag}：ジョーカー${b[cm.from].pips}で月をコピー（月${mc}個）`);
        const cd = copies(obs).filter(a => !g.has(a.to) && !['moon', 'growth'].includes(b[a.to].type)
          && !(b[a.to].type === 'death' && obs.wave <= 3 && b[a.to].pips >= O.deathKeepPips))
          .sort((x, y) => b[x.from].pips - b[y.from].pips)
          .filter(a => { const bs = mergeBoards(copyBoard(b, a), { from: a.from, to: a.to }), n = late.length;
            const ok = sortOut(a, bs); if (late.length > n) late[late.length - 1].copy = true; return ok; })[0];
        if (cd) { S.rpair = { from: cd.from, to: cd.to, toId: b[cd.to].id };
          return opAct(cd, obs, `${tag}：ジョーカー${b[cd.from].pips}で${name[b[cd.to].type] || b[cd.to].type}をコピーして合成の組を作る`); }
        return null;
      };
      if (jokerOk) { const r = jokerSteps(); if (r) return r; }
      for (const t of ['joker', 'growth']) {
        const a = pairs(t)[0];
        if (a) return opAct(a, obs, `${tag}：${name[t]}${b[a.to].pips}どうしを合成（月${mc}個）`);
      }
      if (!jokerOk && late.length) { const r = jokerSteps(); if (r) return r.note ? Object.assign(r, { note: r.note + '（後回しの手の代わり）' }) : r; }
      if (late.length) {
        late.sort((x, y) => y.d - x.d || y.k - x.k);
        const L = late[0];
        if (L.copy) { S.rpair = { from: L.a.from, to: L.a.to, toId: b[L.a.to].id };
          return opAct(L.a, obs, `${tag}（後回しの手）：ジョーカー${b[L.a.from].pips}でコピーして合成の組を作る`); }
        return opAct(L.a, obs, `${tag}（後回しの手）：${name[b[L.a.to].type] || b[L.a.to].type}${b[L.a.to].pips}どうしを合成（月${mc}個）`);
      }
      return null;
    }

    // ---------- 危ない場面の手順：月を活性（放出は切り替えの判断で行う） ----------
    const danger = (obs, tag) => repairMoon(obs, true, tag);

    // ---------- ボス戦の見積もり ----------
    // 戻り値 {hpRem, deadline, pos, eat}。deadline＝スキル（スライムは2つ目の角）までの秒
    function bossInfo(obs) {
      const B = obs.boss, b = obs.board, star = moonStarCells(b).length > 0;
      const e = obs.enemies.find(x => x.id === B.id) || obs.enemies[0];
      const pos = e ? e.pos : 0;
      let hpRem = B.hp, deadline;
      if (B.type === 'slime') {
        hpRem = B.part ? B.partsHp * ((B.gen || 1) < 2 ? 1.6 : 1) : B.hp + 0.96 * B.maxHp;
        deadline = (O.dangerLine - pos) / Math.max(0.01, e && e.speed ? e.speed : 0.6);
      } else {
        deadline = B.skillIn == null ? Infinity : B.skillIn;
        if (B.type === 'hacker') deadline += 3;
        if (B.type === 'magician') { deadline += B.cast % 2 === 0 ? 8 + 2 : 2; if (B.cast === 0) hpRem *= 1 + O.magicianHeal; }
      }
      const eat = B.type === 'knight' && !star && O.knightNoStarEat && B.cast === 0;
      const goal = ((ctx.info.trackLength || 12) - pos) / Math.max(0.05, e && e.speed ? e.speed : 0.6);
      return { hpRem, deadline, pos, eat, goal };
    }
    // 放出に切り替えたとき、いまのレベルで倒しきる秒
    const killTime = (obs, hp) => hp * O.hpMargin / Math.max(1, chgDps(obs, obs.board)) + O.travel;

    // ---------- SPを使いたいか（充電中は盤面の充電がSPを吸うので、使いたいときは放出にしておく） ----------
    function deathGoal(obs) {
      const w = obs.wave;
      const sum = obs.board.reduce((a, d) => a + (d && d.type === 'death' ? d.pips : 0), 0);
      let goal = 1;
      if (w >= 4) goal = O.deathMaxLv;
      else if (w >= 2) O.deathLvPips.forEach((p, k) => { if (sum >= p) goal = k + 2; });
      return goal;
    }
    function wantSp(obs) {
      if (O.saveSpForSummon && !full(obs.board)) return '盤面に空き';
      if (CLS.death && lv(obs, 'death') < deathGoal(obs)) return `死のPU（Lv${lv(obs, 'death') + 1}）`;
      return null;
    }

    // ---------- 充電／放出のどちらにしたいか ----------
    // 戻り値 {mode, why}
    function wantMode(obs) {
      if (!obs.board.some(d => d && d.type === CHG)) return { mode: chgMode(obs), why: '盤面に充電なし' };
      const front = obs.enemies[0];
      if (obs.phase === 'intro') { S.fireHold = false; return { mode: 'charge', why: 'ボス出現の演出（ボスが出たらすぐ4倍で充電）' }; }
      if (obs.phase === 'boss' && obs.boss) {
        const I = bossInfo(obs);
        if (I.eat) return { mode: 'charge', why: 'ナイトのスキルを受けるまで充電' };
        if (I.pos >= O.bossFireLine) return { mode: 'fire', why: `ボスが${O.bossFireLine}を越えた` };
        // 次の判断（interval 秒後）に放出へ切り替えても間に合うなら充電を続ける。
        //   スキルまでに倒せる見込みがあればスキルが期限。見込みがなければ、ボスがゴールに着くまでが期限（スキルは受ける）
        const step = (obs.control && obs.control.interval) || 1;
        const t = killTime(obs, I.hpRem);
        if (t + O.bossMargin + step <= I.deadline) return { mode: 'charge', why: `ボス：まだ間に合う（放出で${t.toFixed(1)}秒・スキルまで${I.deadline.toFixed(1)}秒）` };
        if (t + O.bossMargin <= I.deadline) return { mode: 'fire', why: `ボス：スキルまでに倒す（放出で${t.toFixed(1)}秒・スキルまで${I.deadline.toFixed(1)}秒）` };
        if (O.goalMargin != null && t + O.goalMargin + step <= I.goal) return { mode: 'charge', why: `ボス：スキルには間に合わないので、ゴールまでに倒せるところまで充電（放出で${t.toFixed(1)}秒・ゴールまで${I.goal.toFixed(1)}秒）` };
        return { mode: 'fire', why: `ボス：放出で${t.toFixed(1)}秒・ゴールまで${I.goal.toFixed(1)}秒` };
      }
      // 通常ウェーブ・ボス後の残り・抽選
      const pos = front ? front.pos : 0;
      const n = obs.enemies.length;
      if (pos >= O.fireLine || n >= O.crowdFire) S.fireHold = true;
      else if (!front || (pos < O.chargeLine && n <= O.crowdCharge)) S.fireHold = false;
      if (S.fireHold) return { mode: 'fire', why: `先頭が前に出ている（${pos.toFixed(1)}）` };
      const mid = obs.enemies.find(e => e.bossLike && !e.bossPart && e.pos >= O.midFireLine);
      if (mid) return { mode: 'fire', why: `${mid.name}が前に出ている（${mid.pos.toFixed(1)}）` };
      if (obs.phase === 'wave') { const w = wantSp(obs); if (w) return { mode: 'fire', why: `SPを使いたい（${w}）` }; }
      if (!O.waveCharge && obs.phase === 'wave') return { mode: 'fire', why: '通常ウェーブは放出' };
      return { mode: 'charge', why: 'ふだんは充電' };
    }

    // ---------- ボス戦（盤面の操作） ----------
    function bossFight(obs) {
      const B = obs.boss, I = bossInfo(obs);
      if (I.eat) return idle('ナイト：月の星がないので受ける（それまで充電）');
      if (chgMode(obs) === 'fire' && (I.pos >= O.dangerLine || killTime(obs, I.hpRem) > Math.max(I.deadline, I.goal) - 0.2))
        return danger(obs, `ボス戦（${B.name}）`) || idle(`ボス戦：打てる手なし`);
      return repairMoon(obs, false, 'ボス戦：月を活性') || idle(`ボス戦：充電Lv${chgLv(obs)}`);
    }

    // ---------- 即死効率が足りないときのジョーカーの死のコピー ----------
    // 盤面の即死効率（体/秒。月の活性込み）が killNeed より低ければ、ジョーカーで死をコピーする（月・守るダイス以外のジョーカー）
    function copyDeath(obs) {
      if (!CLS.death || obs.wave < O.killNeedFrom) return null;
      const b = obs.board, k = killEff(obs, b);
      if (k >= O.killNeed) return null;
      const g = guard(b);
      const a = copies(obs).filter(a => b[a.to].type === 'death' && !g.has(a.from)).sort((x, y) => b[y.from].pips - b[x.from].pips)[0];
      return a ? opAct(a, obs, `即死効率${k.toFixed(2)}体/秒：ジョーカー${b[a.from].pips}で死をコピー`) : null;
    }

    // ---------- W1〜W3 の盤面づくり ----------
    function copyGrowth(obs, minPips, tag) {
      let bg = null;
      for (const a of copies(obs)) if (obs.board[a.to].type === 'growth' && obs.board[a.from].pips >= minPips && (!bg || obs.board[a.from].pips > obs.board[bg.from].pips)) bg = a;
      return bg ? opAct(bg, obs, `${tag}：ジョーカー${obs.board[bg.from].pips}で成長をコピー`) : null;
    }
    const sameTypeMerge = (b, a, types) => b[a.from].type === b[a.to].type && types.includes(b[a.to].type);
    function earlyBuild(obs, reserve) {
      const b = obs.board, w = obs.wave, tag = `W${w}`;
      const late = [];
      const okM = list => list.filter(a => { const j = judgeMerge(obs, a); if (j === 'late') late.push(a); return j === 'ok'; });
      const hasGrowth = p => b.some(d => d && d.type === 'growth' && d.pips >= p);
      if (w === 1) {
        if (hasGrowth(2)) {
          const a = okM(merges(obs).filter(a => b[a.to].pips === 1 && sameTypeMerge(b, a, ['moon', 'death', CHG])))[0];
          if (a) return opAct(a, obs, `${tag}：成長2が出たので出目1の${b[a.to].type}どうしを合成`);
        }
        return canSummon(obs, reserve) ? opSummon(`${tag}：並べる`) : null;
      }
      if (w === 2 && hasGrowth(2)) {
        const a = okM(merges(obs).filter(a => b[a.to].pips === 1 && sameTypeMerge(b, a, ['moon', 'death', CHG])))[0];
        if (a) return opAct(a, obs, `${tag}：成長2があるので出目1の${b[a.to].type}どうしを合成`);
      }
      if (hasGrowth(3)) {
        const a = okM(merges(obs).filter(a => b[a.to].pips === 2 && b[a.to].type !== 'growth' && b[a.to].type !== 'joker' && b[a.from].type === b[a.to].type && !deathLocked(obs, b, a)))[0];
        if (a) return opAct(a, obs, `${tag}：成長3が出たので出目2の組を合成`);
      }
      if (!full(b)) return canSummon(obs, reserve) ? opSummon(`${tag}：召喚`) : null;
      const ms = okM(merges(obs));
      const lowMoon = ms.filter(a => b[a.to].pips <= 2 && sameTypeMerge(b, a, ['moon'])).sort((x, y) => b[x.to].pips - b[y.to].pips)[0];
      if (lowMoon) return opAct(lowMoon, obs, `${tag}：出目2以下の月どうしを合成`);
      const order = [CHG, 'death', 'moon'];
      const rest = ms.filter(a => sameTypeMerge(b, a, order) && !deathLocked(obs, b, a))
        .sort((x, y) => b[x.to].pips - b[y.to].pips || order.indexOf(b[x.to].type) - order.indexOf(b[y.to].type))[0];
      if (rest) return opAct(rest, obs, `${tag}：${b[rest.to].type}${b[rest.to].pips}どうしを合成`);
      const lt = [...new Set(late)].filter(a => sameTypeMerge(b, a, order) && !deathLocked(obs, b, a))
        .sort((x, y) => dpsAfter(obs, mergeBoards(b, y)) - dpsAfter(obs, mergeBoards(b, x)))[0];
      if (lt) return opAct(lt, obs, `${tag}（後回しの手）：${b[lt.to].type}${b[lt.to].pips}どうしを合成`);
      return stuckMove(obs, tag);
    }
    // 盤面が埋まって合成できる組がないとき（ジョーカー・成長だらけ）：
    //   ジョーカーで充電・死・月をコピーして組を作る → ジョーカーどうし → 成長どうし（出目の低い組から。W1・W2の禁止も外す）
    function stuckMove(obs, tag) {
      const b = obs.board;
      if (!full(b)) return null;
      const cs = copies(obs).filter(a => [CHG, 'death', 'moon'].includes(b[a.to].type)
        && b.some((d, i) => i !== a.to && i !== a.from && d && d.type === b[a.to].type && d.pips === b[a.from].pips))
        .sort((x, y) => b[x.from].pips - b[y.from].pips)[0];
      if (cs) return opAct(cs, obs, `${tag}（詰まり）：ジョーカー${b[cs.from].pips}で${b[cs.to].type}をコピーして組を作る`);
      for (const t of ['joker', 'growth']) {
        const a = obs.legal.acts.filter(a => a.result === 'merge' && b[a.from].type === t && b[a.to].type === t).sort((x, y) => b[x.to].pips - b[y.to].pips)[0];
        if (a) return opAct(a, obs, `${tag}（詰まり）：${t}${b[a.to].pips}どうしを合成`);
      }
      return null;
    }

    // ---------- W4以降：火力上げ ----------
    function evalMove(obs, before, boards) {
      return { dps: avg(boards, nb => chgDps(obs, nb, 1)) / Math.max(1e-9, before.dps), kill: avg(boards, nb => killEff(obs, nb)) };
    }
    function starMove(obs, g, before, reserve) {
      const b = obs.board, stars = moonStarCells(b);
      const adj = new Set(); for (const s of stars) for (const j of NB[s]) adj.add(j);
      const top = topStarChg(b);
      const metric = nb => [...adj].reduce((a, j) => a + (nb[j] && nb[j].type === CHG ? nb[j].pips : 0), 0);
      const m0 = metric(b);
      const ok = (boards) => evalMove(obs, before, boards).dps >= 1 - O.starMaxDrop && dpsJudge(obs, boards) !== 'ban' && killOk(obs, boards, before.kill);
      let best = null;
      for (const a of copies(obs)) {
        if (!adj.has(a.from) || b[a.to].type !== CHG || g.has(a.from)) continue;
        const nb = copyBoard(b, a);
        if (ok([nb]) && (!best || b[a.from].pips > b[best.from].pips)) best = a;
      }
      if (best) return opAct(best, obs, `月の星：隣のジョーカー${b[best.from].pips}で充電をコピー`);
      let bm = null;
      for (const a of merges(obs)) {
        if (!adj.has(a.to) || a.to === top || a.from === top || g.has(a.from) || g.has(a.to) || b[a.to].type === 'moon') continue;
        const boards = mergeBoards(b, a);
        const gain = avg(boards, metric) - m0;
        if (gain > 1e-9 && ok(boards) && (!bm || gain > bm.gain)) bm = { a, gain };
      }
      if (bm) return opAct(bm.a, obs, `月の星：隣のマスへ合成（隣の充電の出目 +${bm.gain.toFixed(2)}見込み）`);
      if ([...adj].some(j => !b[j]) && canSummon(obs, reserve)) return opSummon('月の星：隣の空きに召喚');
      for (const a of merges(obs)) {
        if (!adj.has(a.from) || adj.has(a.to) || g.has(a.from) || g.has(a.to)) continue;
        if (b[a.from].type === CHG || b[a.from].type === 'moon') continue;
        if (ok(mergeBoards(b, a))) return opAct(a, obs, '月の星：隣を空ける');
      }
      return null;
    }
    function build4(obs, reserve) {
      const b = obs.board, g = guard(b);
      const before = { dps: chgDps(obs, b, 1), kill: killEff(obs, b) };
      if (S.pair) {
        const P = S.pair; S.pair = null;
        const a = pairMerge(obs, P);
        if (a) return opAct(a, obs, `火力上げ：作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
      }
      if (moonStarCells(b).length) { const r = starMove(obs, g, before, reserve); if (r) return r; }
      if (!full(b)) return canSummon(obs, reserve) ? opSummon('火力上げ：召喚') : null;
      const deferred = [];
      const judge = boards => dpsJudge(obs, boards);
      const killLate = boards => !killOk(obs, boards, before.kill);
      for (const t of ['death', 'moon', CHG]) {
        const ms = merges(obs).filter(a => b[a.from].type === t && b[a.to].type === t && !g.has(a.from) && !g.has(a.to)).sort((x, y) => b[x.to].pips - b[y.to].pips);
        for (const a of ms) {
          const bs = mergeBoards(b, a);
          const j = judge(bs);
          if (j === 'ban') continue;
          if (j === 'late' || killLate(bs)) { deferred.push({ a, d: dpsAfter(obs, bs), k: avg(bs, nb => killEff(obs, nb)) }); continue; }
          return opAct(a, obs, `火力上げ：${t}${b[a.to].pips}どうしを合成`);
        }
      }
      for (const t of ['death', CHG]) {
        const cs = copies(obs).filter(a => b[a.to].type === t && !g.has(a.to)).sort((x, y) => b[x.to].pips - b[y.to].pips);
        for (const a of cs) {
          const nb = copyBoard(b, a);
          const bs = mergeBoards(nb, { from: a.from, to: a.to });
          const j = judge(bs);
          if (j === 'ban') continue;
          if (j === 'late' || killLate(bs)) { deferred.push({ a, d: dpsAfter(obs, bs), k: avg(bs, nb => killEff(obs, nb)), copy: t }); continue; }
          S.pair = { from: a.from, to: a.to, toId: b[a.to].id };
          return opAct(a, obs, `火力上げ：ジョーカー${b[a.from].pips}で${t}をコピーして組を作る`);
        }
      }
      if (deferred.length) {
        deferred.sort((x, y) => y.d - x.d || y.k - x.k);
        const D = deferred[0];
        if (D.copy) { S.pair = { from: D.a.from, to: D.a.to, toId: b[D.a.to].id };
          return opAct(D.a, obs, `火力上げ（後回しの手）：ジョーカー${b[D.a.from].pips}で${D.copy}をコピーして組を作る`); }
        return opAct(D.a, obs, `火力上げ（後回しの手）：${b[D.a.to].type}${b[D.a.to].pips}どうしを合成`);
      }
      return null;
    }

    // ---------- PU ----------
    function deathPu(obs, reserve) {
      if (!CLS.death) return null;
      const L = lv(obs, 'death'), goal = deathGoal(obs);
      if (L < goal && canPu(obs, 'death', reserve)) return opPu('death', `死をLv${L + 1}に${obs.wave >= 4 ? '（SPがあるので最大まで）' : ''}`);
      return null;
    }
    function freePu(obs, reserve) {
      if (obs.wave < 4) return null;
      for (const t of Object.keys(O.freePu || {})) {
        if (!CLS[t] || lv(obs, t) >= O.freePu[t]) continue;
        if (canPu(obs, t, reserve + costN(obs.summonCost, 5))) return opPu(t, `${t}をLv${lv(obs, t) + 1}に（SPに余裕）`);
      }
      return null;
    }

    // ---------- 判断 ----------
    function decideInner(obs) {
      if (obs.over) return null;
      const b = obs.board;
      if (obs.wave !== S.wave) { S.wave = obs.wave; S.pair = null; }
      const tsumi = b.filter(d => d && d.pips === 7).length >= O.tsumiStars;

      // 0. 充電／放出の切り替え
      if (CLS[CHG]) {
        const W = wantMode(obs);
        if (W.mode !== chgMode(obs)) return opPu(CHG, `${W.mode === 'charge' ? '充電' : '放出'}に切り替え：${W.why}（Lv${chgLv(obs)}）`);
      }

      // 1. ボス戦
      if (obs.phase === 'boss' && obs.boss) return bossFight(obs);
      const front = obs.enemies[0];
      if (obs.phase !== 'wave') {
        if (front && front.pos >= O.dangerLine) return danger(obs, '残りの敵が2つ目の角を越えた') || idle('残りの敵：打てる手なし');
        return repairMoon(obs, false, 'ボス後：月を活性') || idle('ボス後・抽選中');
      }

      // 2. 危ない場面
      if (front && front.pos >= O.dangerLine) return danger(obs, '危ない場面') || idle('危ない場面：打てる手なし');

      // 4. 死のPU
      const r4 = deathPu(obs, 0); if (r4) return r4;

      // 5. 詰み
      if (tsumi) return freePu(obs, 0) || idle('詰み（出目7が5個以上）：盤面づくりをやめた');

      // 5.4 W3まで：出目2以下の月どうしはすぐ合成
      if (obs.wave <= O.lowMoonMergeUntil) {
        const a = merges(obs).filter(a => b[a.from].type === 'moon' && b[a.to].type === 'moon' && b[a.to].pips <= 2 && judgeMerge(obs, a) !== 'ban')
          .sort((x, y) => b[x.to].pips - b[y.to].pips)[0];
        if (a) return opAct(a, obs, `W${obs.wave}：出目${b[a.to].pips}の月どうしをすぐ合成`);
      }

      // 5.45 即死効率が足りなければ、ジョーカーで死をコピー（出目の高いジョーカーから）
      const r545 = copyDeath(obs); if (r545) return r545;

      // 5.5 ジョーカーで成長をコピー
      const r55 = copyGrowth(obs, 1, `W${obs.wave}`); if (r55) return r55;

      // 6. 盤面づくり
      if (obs.wave <= 3) return earlyBuild(obs, 0) || idle(`W${obs.wave}：待つ`);
      return build4(obs, 0) || stuckMove(obs, `W${obs.wave}`) || freePu(obs, 0) || idle(`火力上げ：打つ手なし（充電Lv${chgLv(obs)}）`);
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
