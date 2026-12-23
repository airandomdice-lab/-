// 彗星アンドロメダAI（AI API v1）  RD.defineAgent('comet_andromeda', ...)
// エンジン：AnotherRD 0.4.6（version 'mix'）
// デッキ前提：彗星（ax_comet）・アンドロメダ（ax_andromeda）・成長・ジョーカー・自由枠1種（数合わせ。既定は陰陽）
// 土台：月太陽AI（moonsun_ai.js）の判断の流れ。月→彗星、太陽→アンドロメダに読み替えて作り直した
//
// 方針（ユーザー指定 2026-11-28）
//   ・彗星は3個を目標。ただし1・3・5・6個のどれかで活性していればよい
//   ・アンドロメダは個数が多いほど強い。3個か6個で活性を保つ（4・5個は非活性）
//   ・妨害は積まない。出目上げは止めない
//   ・アンドロメダの発射数 m（溜めた回数）は判断に使わない
//
// 判断の順番（最初に当てはまったものを行う）
//   0. W1〜W2：先頭が2つ目の角の手前なら、ジョーカーで成長をコピーできれば全部コピー
//   0.5 ボス出現の演出中：ナイトを受けるなら活性を切る
//   1. ボス戦：ナイト（受ける／変換後の立て直し）、活性していなければ立て直し
//   2. 活性準備（W3〜：先頭がレーンの真ん中／W1〜W2：2つ目の角を越えた）→ 活性したらそのウェーブは止める
//      W5以降は1つ目の角まで押し返したら出目上げを再開
//   3. W1：アンドロメダが出るまで召喚して止める（1個で活性）→ 1つ目の角か残り55秒で盤面を広げる
//   3.5 W2：残り40秒以下で活性していれば止める。SPが召喚3回分なければ動かさない。あれば広げる
//   3.9 W3〜：残り15秒以下は出目上げを始めない。W4〜：残り10秒以下は両活性
//   4. 出目上げ（W3〜）：召喚10回分たまったら5回分を残すところまで使う
//   5. PU：彗星だけ（アンドロメダはPUしても強くならない）
//
// 0.1.0（2026-11-28）初版
// 0.1.3（2026-11-28）彗星の活性はW3から常に求める（cometAdjMin 3→0）／彗星どうしの合成は5個以上のとき／低い出目の彗星の隣もアンドロメダを数える（evalCometMin 1・adjCometMin 2）
// 0.1.2（2026-11-28）SPが余って打つ手がないときに合成して空ける（spChurn）／押し返したら出目上げを再開するのをW3から（resumeWave 5→3）
// 0.1.1（2026-11-28）盤面評価に個数のずれの減点（countPen）／守りを外す立て直しでも星の彗星と隣の出目4以上のアンドロメダは残す／
//   隣接づくりで、星の彗星の隣にいる出目の低い彗星も外へ合成して空ける／出目上げの彗星どうしの合成は、2個減っても活性なときだけ
//
// 試験（2026-11-28。AnotherRD 0.4.6・mix（HP 6.5.0）・彗星12・アンドロメダ10・ほか10・CD2500・スキンなし・速さは既定の1秒・1試合2500秒で打ち切り＝W37〜38が上限）
//   0.1.0・0.1.2・0.1.3 は同じシード180試合でどれも平均W21〜22（中央18〜21）で差は誤差。W8以下で終わる試合が2割弱、上限まで行く試合が3〜4割の二極
//   W8以下でライフを失った83回：彗星が3個未満か最高出目4未満 58%、出目3以上の彗星の隣にアンドロメダがいない 59%、
//     活性させて止めている間 45%、SPが1万以上余っていた 40%、ボス戦 7%
//   試して既定で切ったもの：countPen（個数のずれの減点。W21→12）・spChurn（SPが余れば合成して空ける。W21→12）
//   変えても誤差だったもの：resumeWave・resumeLine・prepLine・earlyLine・startSummons／keepSummons・needCWave・cPen
'use strict';
(() => {
const A = 'ax_andromeda', C = 'ax_comet';

RD.defineAgent('comet_andromeda', {
  name: '彗星アンドロメダ',
  desc: '彗星3個（1・3・5・6で可）とアンドロメダ3か6個の両活性を保ち、高い彗星の隣にアンドロメダを置く',
  options: {
    prepLine: 6.0,       // W3以降の活性準備の位置（レーンの真ん中）
    earlyLine: 8.5,      // W1〜W2の活性準備の位置（2つ目の角）
    corner1: 3.5,        // 1つ目の角
    w1GoLeft: 55,        // W1：残りこの秒数で盤面を広げ始める
    w2Spare: 3,          // W2：召喚この回数分のSPがあれば広げる
    aTargets: [3, 6],    // アンドロメダの目標の個数（立て直しの行き先）
    aOneActive: false,   // W3以降、アンドロメダ1個の活性も活性に数える
    needCWave: 3,        // このウェーブから彗星の活性を求める
    cometAdjMin: 0,      // アンドロメダに隣接する彗星にこの出目以上がなければ、彗星の活性は求めない（0で常に求める）
    keepJokers: 2,       // 調整用に残すジョーカー（出目3以下から）
    highJokerGrowth: 3,  // 星の彗星がなければ、この出目以上のジョーカーで成長をコピー
    reservedGrowth: 3,   // 調整用ジョーカーも、先頭が真ん中の手前ならこの出目以上の成長をコピー
    growthW: 2.5,        // 盤面評価：成長の上乗せ
    tsumiLimit: 4,       // 動かせないダイス（星＋守るアンドロメダ）がこの数を超えたら出目上げをやめる
    startSummons: 10,    // 召喚この回数分たまったら出目上げの召喚を始める
    keepSummons: 5,      // 出目上げの召喚で残すSP（召喚回数分）
    lowSummons: 5,       // 立て直し：SPが召喚この回数分を切ったら、片方が活性していればジョーカーを使う
    noBuildLeft: 15,     // W3以降：残りこの秒数以下では出目上げを始めない
    activateLeft: 10,    // W4以降：残りこの秒数以下では両活性させる
    resumeLine: 3.5,     // W5以降：この位置まで押し返したら出目上げを再開
    resumeWave: 3,
    leonIdleKill: 2.0,   // 直前のボスをこの秒数以内に倒せていればレオン前は放置
    knightEatKill: 3.0,  // 直前のボスをこの秒数以内に倒せていればナイトを受ける（W4以降・星なし）
    growthMergeLine: 8.5,// 活性の手順での成長どうしの合成は、先頭がこの位置を越えてから
    cometPuMin: 4,       // 彗星をLv5まで上げる条件：この出目以上の彗星に出目2以上のアンドロメダが隣接し、両活性
    countPen: 0,         // 盤面評価：活性の個数から1つずれるごとの減点（アンドロメダが7個以上は2倍）
    spChurn: false,      // SPが召喚10回分以上あるのに打つ手がなければ、守りでないダイスどうしを合成して空ける
    churnAMin: 5,        // 上でアンドロメダどうしを合成するのは、アンドロメダがこの個数以上のとき
    evalCometMin: 1,     // 盤面評価：この出目以上の彗星の隣のアンドロメダを火力として数える
    adjCometMin: 2,      // 隣接づくり：最高出目の彗星がこの出目以上なら隣にアンドロメダを作る
    cMergeMin: 5,        // 出目上げの「同じ出目どうし」で彗星どうしを合成するのは、彗星がこの個数以上のとき
    cGoal: 3,            // 彗星の目標の個数
    cPen: 0,             // 盤面評価：彗星が目標の個数より1つ少ないごとの減点
    mergeDir: true,      // 向きに目的がない合成：真ん中の段の中央3マス → 4隅以外 → 4隅
  },

  create(ctx) {
    const O = ctx.options;
    const NB = ctx.info.board.neighbors;
    const INFO = {}; for (const d of ctx.info.deck) INFO[d.type] = d;
    const DECK = ctx.info.deck.map(d => d.type);
    const CD = (ctx.info.cfg && ctx.info.cfg.cd) || 2000;
    const AC = t => (INFO[t] && Array.isArray(INFO[t].activeCounts) && INFO[t].activeCounts.length ? INFO[t].activeCounts.slice() : null);
    const A_ALL = AC(A) || [1, 3, 6];
    const A_OK = A_ALL.filter(n => O.aOneActive || n !== 1);
    const C_OK = AC(C) || [1, 3, 5, 6];
    const CORE = [A, C, 'growth', 'joker'];
    const cCls = (INFO[C] && INFO[C].cls) || 12, aCls = (INFO[A] && INFO[A].cls) || 10;

    const S = { wave: 0, frozenWave: 0, judgedAt: -1, buildWave: 0, spending: false, pair: null,
      lastBossKill: 99, bossSeen: null, bossElapsed: 0, eatKnight: null, introWave: 0, knightPlanWave: 0, knightPlan: null, idleReason: null };
    let leadPos = 0, banPairs = null, evalNeedC = false;

    // ---------- 道具 ----------
    const count = (b, t) => b.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
    const dist = (c, set) => Math.min(...set.map(x => Math.abs(c - x)));
    const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };
    const clone = b => b.map(d => (d ? Object.assign({}, d) : null));
    const costN = (c, n) => n * c + 5 * n * (n - 1);
    const isPair = (b, a, t) => !!(b[a.from] && b[a.to] && b[a.from].type === t && b[a.to].type === t);
    const banned = (b, a) => !!(banPairs && b[a.from] && b[a.to] && b[a.from].type === b[a.to].type && banPairs.has(b[a.from].type));

    // 彗星の攻撃速度バフ（エンジンの式：クラスは彗星のクラス−3、活性で×(1＋0.035×出目)、上限95%）
    function cometRate(obs, p, act) {
      let r = (0.07 + 0.01 * (cCls - 3 - 7)) * p + 0.02 * (lv(obs, C) - 1);
      if (act) r *= 1 + 0.035 * p;
      return Math.min(0.95, r);
    }
    const E = q => (1 - q) + q * CD / 100;
    // 隣の彗星（出目が最大のもの）
    function adjComet(b, i) { let p = 0; for (const j of NB[i]) if (b[j] && b[j].type === C) p = Math.max(p, b[j].pips); return p; }
    // アンドロメダ1個の見込み火力（相対値）：(出目×攻撃回数)²×先頭への追加弾×会心。活性させた後の強さ
    function aPotential(obs, b, i) {
      const p = b[i].pips, cp = adjComet(b, i);
      const V = cp ? 1 / (1 - cometRate(obs, cp, true)) : 1;
      const front = cp ? (E(0.05) + 0.1 * cp * cp * E(Math.max(0.05, 0.01 * cp * cp + 0.01 * lv(obs, C)))) / E(0.05) : 1;
      return (p * V) * (p * V) * front * (35 + 5 * (aCls - 7));
    }
    function topA(obs, b) {
      let best = -1, bp = -1;
      b.forEach((d, i) => { if (d && d.type === A) { const v = aPotential(obs, b, i); if (v > bp) { bp = v; best = i; } } });
      return best;
    }
    function mainComet(b) {
      let best = null;
      b.forEach((d, i) => {
        if (!d || d.type !== C) return;
        const sc = NB[i].reduce((s, j) => s + (b[j] && b[j].type === A ? b[j].pips * b[j].pips : 0), 0);
        if (!best || d.pips > best.pips || (d.pips === best.pips && sc > best.sc)) best = { i, pips: d.pips, sc };
      });
      return best;
    }
    // 守る彗星：最高出目の彗星と、最高火力のアンドロメダを支えている彗星（出目4以上のとき）
    function mainCometCells(obs, b) {
      const m = mainComet(b); if (!m || m.pips < 4) return [];
      const out = new Set([m.i]);
      const t = topA(obs, b);
      if (t >= 0) { let sup = -1; for (const j of NB[t]) if (b[j] && b[j].type === C && (sup < 0 || b[j].pips > b[sup].pips)) sup = j; if (sup >= 0 && b[sup].pips >= 4) out.add(sup); }
      return [...out];
    }
    // 守るアンドロメダ：最高火力の1個＋守る彗星の隣の出目4以上＋星の彗星の隣の出目3以上
    function protectedA(obs, b, forTsumi = false) {
      const s = new Set(); const t = topA(obs, b); if (t >= 0) s.add(t);
      for (const ci of mainCometCells(obs, b)) for (const j of NB[ci]) if (b[j] && b[j].type === A && b[j].pips >= 4) s.add(j);
      if (!forTsumi) b.forEach((d, i) => { if (d && d.type === C && d.pips === 7) for (const j of NB[i]) if (b[j] && b[j].type === A && b[j].pips >= 3) s.add(j); });
      return s;
    }
    function hardGuard(b) {
      const s = new Set();
      b.forEach((d, i) => { if (d && d.type === C && d.pips === 7) { s.add(i); for (const j of NB[i]) if (b[j] && b[j].type === A && b[j].pips >= 4) s.add(j); } });
      return s;
    }
    function reservedJokers(b, n) {
      const js = b.map((d, i) => (d && d.type === 'joker' && d.pips <= 3 ? i : -1)).filter(i => i >= 0);
      js.sort((x, y) => b[x].pips - b[y].pips);
      return new Set(js.slice(0, n));
    }
    function guard(obs, b) {
      const g = protectedA(obs, b);
      for (const i of mainCometCells(obs, b)) g.add(i);
      for (const i of reservedJokers(b, O.keepJokers)) g.add(i);
      return g;
    }
    function tsumi(obs, b) {
      const s = protectedA(obs, b, true);
      b.forEach((d, i) => { if (d && d.pips === 7) s.add(i); });
      return s.size > O.tsumiLimit;
    }

    // ---------- 活性 ----------
    function engineActive(b, t) { const d = b.find(x => x && x.type === t); return d && typeof d.active === 'boolean' ? d.active : null; }
    function aActive(b) { const n = count(b, A), ea = engineActive(b, A); if (ea == null) return A_OK.includes(n); return ea && (O.aOneActive || n !== 1); }
    function cActive(b) { const ea = engineActive(b, C); return ea == null ? C_OK.includes(count(b, C)) : ea; }
    const isActive = (b, needC) => aActive(b) && (!needC || cActive(b));
    function actDist(b, needC) {
      const n = count(b, A);
      const da = A_OK.includes(n) ? 0 : dist(n, O.aTargets);
      return da + (needC ? dist(count(b, C), C_OK) : 0);
    }

    // ---------- 盤面の評価 ----------
    function evalBoard(obs, b) {
      const m = mainComet(b), mp = m ? m.pips : 0;
      let v = 0;
      if (mp >= O.evalCometMin) {
        const Vc = p => 1 / (1 - cometRate(obs, p, true));
        v += 2 * Vc(mp) * Vc(mp);
        b.forEach((d, i) => {   // アンドロメダごとに、隣の彗星（出目4以上）のうち最も強いもの。数が多いほど強いので全部足す
          if (!d || d.type !== A) return;
          const cp = adjComet(b, i);
          if (cp >= O.evalCometMin) { const V = Vc(cp); v += V * V * d.pips * d.pips * (1 + 0.1 * cp * cp) / 2.6 * (d.pips >= 4 ? 1 : 0.3); }
        });
      } else if (mp > 0) v += 1.5 * mp * mp;
      // 個数のずれの減点：アンドロメダは3か6個から、彗星（needC のとき）は1・3・5・6個から離れるほど
      const na = count(b, A);
      v -= O.countPen * (A_OK.includes(na) ? 0 : dist(na, O.aTargets)) * (na > 6 ? 2 : 1);
      if (evalNeedC) { const nc = count(b, C); if (!C_OK.includes(nc)) v -= O.countPen * dist(nc, C_OK); }
      { const nc = count(b, C); v -= O.cPen * Math.max(0, O.cGoal - nc); }   // 彗星が目標の個数より少ないほど減点
      for (const d of b) {
        if (!d) { v += 0.4; continue; }
        v += 0.3 * Math.pow(2, d.pips - 1) * (1 + 0.15 * (d.pips - 1));
        if (d.type === 'growth' && d.pips < 7) v += O.growthW * Math.pow(2, d.pips - 1);
        if (d.type === A && mp < 4) v += 0.5 * d.pips * d.pips;
      }
      return v;
    }

    // ---------- 操作 ----------
    const starJokerOk = (b, a) => !(b[a.from].type === 'joker' && b[a.from].pips === 7 && ![A, C].includes(b[a.to].type));
    const copyCands = obs => obs.legal.acts.filter(a => a.result === 'copy' && starJokerOk(obs.board, a));
    const mergeCands = (obs, g) => obs.legal.acts.filter(a => a.result === 'merge' && !g.has(a.from) && !g.has(a.to));
    const opAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
    const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });
    const fixDir = r => { if (r) r.dirFixed = true; return r; };
    const CORNERS = new Set([0, 4, 10, 14]);
    const cellRank = i => { const r = Math.floor(i / 5), c = i % 5; return (r === 1 && c >= 1 && c <= 3 ? 0 : CORNERS.has(i) ? 2 : 1) * 100 + c * 10 + r; };
    function applyCopy(b, a) { const nb = clone(b); nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips }; return nb; }
    function distMerge(b, a, f) {
      let e = 0, p0 = 0;
      for (const t of DECK) { const nb = clone(b); nb[a.from] = null; nb[a.to] = { type: t, pips: b[a.to].pips + 1 }; const v = f(nb); e += v; if (v === 0) p0++; }
      return { e: e / DECK.length, p0: p0 / DECK.length };
    }
    function expMerge(b, a, f) { let s = 0; for (const t of DECK) { const nb = clone(b); nb[a.from] = null; nb[a.to] = { type: t, pips: b[a.to].pips + 1 }; s += f(nb); } return s / DECK.length; }
    function expSummon(b, f) {
      const em = b.map((d, i) => (d ? -1 : i)).filter(i => i >= 0); if (!em.length) return null;
      let s = 0, n = 0; for (const i of em) for (const t of DECK) { const nb = clone(b); nb[i] = { type: t, pips: 1 }; s += f(nb); n++; }
      return s / n;
    }

    // ---------- 立て直し ----------
    //   目標：アンドロメダ3か6個（すでに活性していれば崩さない）、彗星1・3・5・6個（needC のとき）
    //   1) コピー1回で活性になるなら：危ない場面はいつでも、ふだんはSPが少なく片方が活性しているときだけ
    //   2) アンドロメダ4個：守りでないアンドロメダどうしを合成（3個へ）
    //   3) 空きがあれば召喚
    //   4) 活性までの距離の期待値が下がる合成
    //   5) 埋まっていれば空きを作る合成（自由枠・成長など）
    //   6) ジョーカーを使ってよいとき：コピーして合成の組を作る
    function repair(obs, needC, tag, danger, relax, activation) {
      const b = obs.board, f = nb => actDist(nb, needC), cur = f(b);
      if (cur === 0) return null;
      const na = count(b, A);
      const low = !obs.legal.summon || obs.sp < costN(obs.summonCost, O.lowSummons);
      const jokerOk = danger || (low && (aActive(b) || (needC && cActive(b))));
      const g = new Set();
      if (!relax) { for (const i of protectedA(obs, b)) g.add(i); for (const i of mainCometCells(obs, b)) g.add(i); }
      else for (const i of hardGuard(b)) g.add(i);   // 守りを外しても、星の彗星とその隣の出目4以上のアンドロメダは残す
      const growthOk = !activation || leadPos >= O.growthMergeLine || danger;
      const merges = obs.legal.acts.filter(a => a.result === 'merge' && !g.has(a.from) && !g.has(a.to) && !isPair(b, a, 'joker') && !banned(b, a) && (!isPair(b, a, 'growth') || growthOk));
      if (jokerOk) {
        let bc = null;
        for (const a of copyCands(obs)) {
          if (![A, C].includes(b[a.to].type) || g.has(a.from)) continue;
          const v = f(applyCopy(b, a));
          if (v < cur && (!bc || v < bc.v || (v === bc.v && b[a.from].pips < b[bc.a.from].pips))) bc = { a, v };
        }
        if (bc && (bc.v === 0 || danger)) return opAct(bc.a, obs, `${tag}：ジョーカー${b[bc.a.from].pips}で${b[bc.a.to].type === A ? 'アンドロメダ' : '彗星'}をそろえる`);
      }
      if (!aActive(b) && na === 4) {
        let bs = null;
        for (const a of merges) if (isPair(b, a, A) && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
        if (bs) return opAct(bs, obs, `${tag}：アンドロメダが4個なのでアンドロメダどうしを合成`);
      }
      const full = !b.some(d => !d);
      if (!full && obs.legal.summon) return opSummon(`${tag}：召喚`);
      let bm = null;
      for (const a of merges) {
        if (isPair(b, a, A) && na <= 3) continue;
        const r = distMerge(b, a, f);
        if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
        const sc = r.e - r.p0;
        if (!bm || sc < bm.sc - 1e-9 || (Math.abs(sc - bm.sc) < 1e-9 && b[a.to].pips < b[bm.a.to].pips)) bm = { a, sc };
      }
      if (bm) return opAct(bm.a, obs, `${tag}：合成`);
      if (full && obs.legal.summon) {
        let bz = null;
        for (const a of merges) {
          if ([A, C].includes(b[a.from].type)) continue;
          if (distMerge(b, a, f).e > cur + 1e-9) continue;
          if (!bz || b[a.to].pips < b[bz.to].pips) bz = a;
        }
        if (bz) return opAct(bz, obs, `${tag}：埋まっているので合成して空ける`);
      }
      if (!jokerOk) return null;
      let bf = null;
      for (const a of copyCands(obs)) {
        if (g.has(a.to) || g.has(a.from)) continue;
        if (b[a.to].type === 'growth' && !growthOk) continue;
        const r = distMerge(applyCopy(b, a), { from: a.from, to: a.to }, f);
        if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
        if (!bf || r.e - r.p0 < bf.sc) bf = { a, sc: r.e - r.p0 };
      }
      if (bf) { S.pair = { from: bf.a.from, to: bf.a.to, fromId: b[bf.a.from].id, toId: b[bf.a.to].id }; return opAct(bf.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bf.a.to].type}${b[bf.a.to].pips}）`); }
      return null;
    }
    // 危ない場面：守りを外してもう一度探す
    function repairDanger(obs, needC, tag, activation) {
      return pairMerge(obs, tag) || repair(obs, needC, tag, true, false, activation) || repair(obs, needC, tag + '（守りを外す）', true, true, activation);
    }
    // 前の判断でジョーカーで作った組を合成する
    function pairMerge(obs, tag) {
      if (!S.pair) return null;
      const P = S.pair, b = obs.board; S.pair = null;
      const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === P.from && x.to === P.to && b[x.from] && b[x.from].id === P.fromId && b[x.to] && b[x.to].id === P.toId);
      return a && !banned(b, a) ? opAct(a, obs, `${tag}：作った組を合成（${b[a.to].type}${b[a.to].pips}）`) : null;
    }
    // ナイトを受ける：活性を確実に切る
    function breakActive(obs) {
      const b = obs.board; if (!A_ALL.includes(count(b, A))) return null;
      for (const a of copyCands(obs)) if (!A_ALL.includes(count(applyCopy(b, a), A))) return opAct(a, obs, 'ナイトを受ける：活性を切る（コピー）');
      const ps = protectedA(obs, b);
      const m = obs.legal.acts.find(a => a.result === 'merge' && isPair(b, a, A) && !ps.has(a.from) && !ps.has(a.to));
      if (m) return opAct(m, obs, 'ナイトを受ける：活性を切る（アンドロメダどうしを合成）');
      return obs.legal.summon ? opSummon('ナイトを受ける：活性を切る（召喚）') : null;
    }

    // ---------- 隣接づくり：最高出目の彗星（4以上）の隣に出目4以上のアンドロメダがいなければ作る ----------
    function seekAdjacency(obs, g, tag, inBuild) {
      const b = obs.board, m = mainComet(b); if (!m || m.pips < O.adjCometMin) return null;
      const targets = b.map((d, i) => (d && d.type === C && d.pips === m.pips ? i : -1)).filter(i => i >= 0);
      if (targets.some(i => NB[i].some(j => b[j] && b[j].type === A && b[j].pips >= 4))) return null;
      const t = topA(obs, b);
      if (t >= 0 && adjComet(b, t) >= m.pips) return null;
      const adj = new Set(); for (const i of targets) for (const j of NB[i]) adj.add(j);
      const note = s => `${tag}：彗星${m.pips}の隣にアンドロメダを作る（${s}）`;
      let bc = null;
      for (const a of copyCands(obs)) if (adj.has(a.from) && b[a.to].type === A && (!bc || b[a.from].pips > b[bc.from].pips)) bc = a;
      if (bc) return opAct(bc, obs, note('コピー'));
      if ((inBuild ? canSummonBuild(obs) : obs.legal.summon) && [...adj].some(j => !b[j])) return opSummon(note('召喚'));
      let bm = null;
      for (const a of mergeCands(obs, g)) if (adj.has(a.to) && b[a.to].type !== C && !isPair(b, a, 'growth') && (!bm || b[a.to].pips > b[bm.to].pips)) bm = a;
      if (bm) return fixDir(opAct(bm, obs, note('合成')));
      for (const a of mergeCands(obs, g)) if (adj.has(a.from) && !adj.has(a.to) && b[a.from].type !== A && !(b[a.from].type === C && b[a.from].pips >= m.pips) && !isPair(b, a, 'growth')) return fixDir(opAct(a, obs, note('隣を空ける')));
      return null;
    }

    // ---------- SP ----------
    const reserve5 = obs => obs.wave >= 3 ? costN(obs.summonCost, O.keepSummons) : 0;
    const need10 = obs => costN(obs.summonCost, O.startSummons);
    const canSummon0 = obs => obs.legal.summon && obs.sp - obs.summonCost >= reserve5(Object.assign({}, obs, { summonCost: obs.summonCost + 10 }));
    function canSummonBuild(obs) {
      if (obs.wave < 3) return canSummon0(obs);
      if (!S.spending && obs.sp >= need10(obs)) S.spending = true;
      if (S.spending && !canSummon0(obs)) S.spending = false;
      return S.spending && canSummon0(obs);
    }

    // ---------- 出目上げ ----------
    function build(obs, tag, urgency) {
      const b = obs.board, g = guard(obs, b), early = obs.wave <= 2;
      const ev = nb => evalBoard(obs, nb), base = ev(b), full = !b.some(d => !d);
      if (urgency < 0.5) { const r = seekAdjacency(obs, g, tag, true); if (r) return r; }
      { const r = pairMerge(obs, tag); if (r) return r; }
      // 守り・アンドロメダ以外の同じ出目どうし（成長どうし・ジョーカーどうしは除く）
      let bf = null;
      for (const a of mergeCands(obs, g)) {
        if (b[a.from].type === A || b[a.to].type === A || isPair(b, a, 'growth') || isPair(b, a, 'joker')) continue;
        if (isPair(b, a, C) && count(b, C) < O.cMergeMin) continue;   // 彗星どうしは、彗星がこの個数以上のときだけ
        if (!bf || b[a.to].pips < b[bf.to].pips) bf = a;
      }
      if (bf) return opAct(bf, obs, `${tag}：${b[bf.to].type}${b[bf.to].pips}どうしを合成`);
      if (canSummonBuild(obs)) { const e = expSummon(b, ev); if (e != null && e - base > -0.5) return opSummon(`${tag}：召喚`); }
      let bg = null;
      for (const a of copyCands(obs)) if (!g.has(a.from) && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
      if (bg) return opAct(bg, obs, `${tag}：ジョーカーで成長${b[bg.to].pips}をコピー`);
      let best = null;
      for (const a of mergeCands(obs, g)) {
        if (early && b[a.from].type === A) continue;
        if (isPair(b, a, 'growth') || isPair(b, a, 'joker')) continue;
        const e = expMerge(b, a, ev) - base;
        if (e > 0 && (full || (!early && e >= 5)) && (!best || e > best.e)) best = { a, e };
      }
      const ta = topA(obs, b), supP = ta < 0 ? 0 : adjComet(b, ta);
      let bc = null;
      for (const a of copyCands(obs)) {
        if (g.has(a.from)) continue;
        const tt = b[a.to].type;
        if (![A, C, 'growth'].includes(tt) || (early && tt === A)) continue;
        if (tt === C && !(ta >= 0 && NB[ta].includes(a.from) && b[a.from].pips >= 4 && b[a.from].pips > supP)) continue;
        const e = ev(applyCopy(b, a)) - base;
        if (e > 0 && (!bc || e > bc.e)) bc = { a, e };
      }
      if (bc && (!best || bc.e > 2 * best.e)) return opAct(bc.a, obs, `${tag}：コピー→${b[bc.a.to].type}（評価+${bc.e.toFixed(1)}）`);
      if (best) return opAct(best.a, obs, `${tag}：合成（評価+${best.e.toFixed(1)}）`);
      // SPが余っている（召喚10回分以上）のに埋まっていて良い手がない：守りでないダイスどうしを合成して空ける（次に召喚）
      if (full && O.spChurn && obs.sp >= need10(obs) && urgency < 0.5) {
        const na = count(b, A), res = reservedJokers(b, O.keepJokers);
        let bz = null, rk = 9;
        for (const a of mergeCands(obs, g)) {
          if (isPair(b, a, 'growth') || hardGuard(b).has(a.from) || hardGuard(b).has(a.to)) continue;
          const t = b[a.from].type; let r;
          if (t === A) r = na >= O.churnAMin ? 1 : 9;
          else if (t === 'joker') r = res.has(a.from) || res.has(a.to) || b[a.to].pips >= 5 ? 9 : 2;
          else r = 0;
          if (r < rk || (r === rk && b[a.to].pips < b[bz.to].pips)) { rk = r; bz = a; }
        }
        if (bz && rk < 9) return opAct(bz, obs, `${tag}：SPが余っているので${b[bz.to].type}${b[bz.to].pips}どうしを合成して空ける`);
      }
      // 埋まっていて良い手がない：ジョーカーで組を作る（守りでない彗星を優先）
      if (full && urgency <= 1) {
        let bp = null, bpc = null;
        for (const a of copyCands(obs)) {
          if (g.has(a.to) || g.has(a.from)) continue;
          const tt = b[a.to].type; if (tt === 'growth' || (early && tt === A)) continue;
          const e = expMerge(applyCopy(b, a), { from: a.from, to: a.to }, ev) - base;
          if (tt === C && (!bpc || e > bpc.e)) bpc = { a, e };
          if (e > 0 && (!bp || e > bp.e)) bp = { a, e };
        }
        if (bpc) bp = bpc;
        if (bp) { S.pair = { from: bp.a.from, to: bp.a.to, fromId: b[bp.a.from].id, toId: b[bp.a.to].id }; return opAct(bp.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bp.a.to].type}${b[bp.a.to].pips}）`); }
      }
      return null;
    }
    // W1〜W2：盤面を広げる（埋まるまで召喚、埋まってから出目上げ）
    function expand(obs, tag) {
      let bg = null;
      for (const a of copyCands(obs)) if (obs.board[a.to].type === 'growth' && obs.board[a.to].pips < 7 && (!bg || obs.board[a.from].pips > obs.board[bg.from].pips)) bg = a;
      if (bg) return opAct(bg, obs, `${tag}：ジョーカーで成長をコピー`);
      if (obs.board.some(d => !d)) return obs.legal.summon ? opSummon(`${tag}：召喚`) : null;
      return build(obs, tag, 0);
    }

    // ---------- PU：彗星だけ ----------
    function powerUp(obs, reserve = 0) {
      const b = obs.board, can = new Set(obs.legal.powerUp || []);
      const d = obs.deck.find(x => x.type === C);
      if (!d || !can.has(C) || d.puCost == null || obs.sp - d.puCost < reserve) return null;
      const ok = isActive(b, true) && b.some((x, i) => x && x.type === C && x.pips >= O.cometPuMin && NB[i].some(j => b[j] && b[j].type === A && b[j].pips >= 2));
      return ok && d.lv < 5 ? { ops: [{ op: 'powerUp', type: C }], more: true, note: `PU 彗星Lv${d.lv + 1}` } : null;
    }
    function idle(reason) { if (S.idleReason === reason) return null; S.idleReason = reason; return { ops: [], note: reason }; }
    const pu = (o, r) => powerUp(o, r);

    function growthCopyBy(obs, test, note) {
      const b = obs.board; let bg = null;
      for (const a of copyCands(obs)) if (test(a) && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
      return bg ? opAct(bg, obs, note(bg)) : null;
    }

    function decideInner(obs) {
      if (obs.over) return null;
      const b = obs.board;
      const needC = obs.wave >= O.needCWave && (!O.cometAdjMin || b.some((d, i) => d && d.type === C && d.pips >= O.cometAdjMin && NB[i].some(j => b[j] && b[j].type === A)));
      const front = obs.enemies.find(e => e.kind !== 'boss');
      const frontPos = front ? front.pos : 0;
      const cStar = b.some(d => d && d.type === C && d.pips === 7);
      const starDone = b.some((d, i) => d && d.type === C && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === A && b[j].pips >= 4));
      const otherStar = b.some(d => d && d.type !== C && d.pips === 7);
      leadPos = obs.enemies.length ? obs.enemies[0].pos : 0;
      evalNeedC = needC;

      if (obs.wave !== S.wave) { S.wave = obs.wave; S.frozenWave = 0; S.judgedAt = -1; S.spending = false; }
      if (obs.boss) { if (S.bossSeen !== obs.boss.id) { S.bossSeen = obs.boss.id; S.eatKnight = S.knightPlanWave === obs.wave ? S.knightPlan : null; } S.bossElapsed = obs.boss.elapsed; }
      else if (S.bossSeen != null) { S.lastBossKill = S.bossElapsed; S.bossSeen = null; }

      // 0. W1〜W2：2つ目の角の手前なら成長を全部コピー
      if (obs.wave <= 2 && leadPos < O.earlyLine) { const r = growthCopyBy(obs, a => b[a.from].type === 'joker', a => `W${obs.wave}：ジョーカー${b[a.from].pips}で成長をコピー`); if (r) return r; }

      // 0.5 ボス出現の演出
      const eatJudge = () => obs.wave <= 3 || otherStar || cStar || S.lastBossKill <= O.knightEatKill;
      if (obs.phase === 'intro') {
        S.introWave = obs.wave;
        if (obs.nextBoss && obs.nextBoss.type === 'knight' && !starDone) {
          if (S.knightPlanWave !== obs.wave) { S.knightPlanWave = obs.wave; S.knightPlan = eatJudge(); }
          if (S.knightPlan) return breakActive(obs) || idle('ナイトを受ける：演出中に活性を切った');
        }
        return pu(obs) || idle('ボス出現の演出');
      }
      // 1. ボス戦
      if (obs.phase === 'boss' && obs.boss) {
        const B = obs.boss;
        if (B.type === 'knight' && !starDone) {
          if (S.eatKnight == null) S.eatKnight = eatJudge();
          if (S.eatKnight && B.cast === 0) return (S.introWave === obs.wave && !isActive(b, needC) ? null : breakActive(obs)) || idle('ナイトを受ける：スキルを待つ');
        }
        if (B.type === 'knight' && B.cast >= 1 && !isActive(b, needC)) {
          banPairs = B.cast === 1 && !cStar ? new Set(['growth', 'joker']) : null;
          try { return repairDanger(obs, needC, 'ナイト後の立て直し') || idle('ナイト後：打てる立て直しなし'); } finally { banPairs = null; }
        }
        if (!isActive(b, needC)) return repairDanger(obs, needC, 'ボス戦の立て直し') || idle('ボス戦：打てる立て直しなし');
        return pu(obs) || idle('ボス戦：活性を保って待つ');
      }
      if (obs.phase === 'cleanup') return repairDanger(obs, needC, 'ボス後の残りの立て直し') || pu(obs) || idle('ボス後の残りを待つ');
      if (obs.phase !== 'wave') return pu(obs) || idle('ボス抽選');

      if (frontPos < 8.5 && !cStar && O.highJokerGrowth) { const r = growthCopyBy(obs, a => b[a.from].pips >= O.highJokerGrowth, a => `ジョーカー${b[a.from].pips}で成長をコピー（星の彗星なし）`); if (r) return r; }
      if (frontPos < O.prepLine && O.reservedGrowth) { const res = reservedJokers(b, O.keepJokers); const r = growthCopyBy(obs, a => res.has(a.from) && b[a.from].pips >= O.reservedGrowth, a => `調整用のジョーカー${b[a.from].pips}で成長をコピー`); if (r) return r; }

      // 2. 活性準備
      const line = obs.wave <= 2 ? O.earlyLine : O.prepLine;
      if (frontPos >= line) {
        const tag = obs.wave <= 2 ? '活性準備（2つ目の角）' : '活性準備';
        const r = frontPos >= 8.5 ? repairDanger(obs, needC, tag, true) : (pairMerge(obs, tag) || repair(obs, needC, tag, false, false, true));
        if (r) return r;
        if (isActive(b, needC)) { S.frozenWave = obs.wave; return pu(obs) || idle(`${tag}：活性済み。止めてSPを貯める`); }
        return idle(`${tag}：打てる立て直しなし`);
      }
      if (S.frozenWave === obs.wave && obs.wave >= O.resumeWave && frontPos <= O.resumeLine && S.judgedAt < 0) { S.judgedAt = obs.t; S.frozenWave = 0; S.buildWave = obs.wave; }
      if (S.frozenWave === obs.wave) return repair(obs, needC, '停止中の立て直し', false, false, false) || pu(obs) || idle('停止中：活性を保ってSPを貯める');

      // 3. W1
      if (obs.wave === 1) {
        const na = count(b, A);
        const go = frontPos >= O.corner1 || (obs.timeLeft != null && obs.timeLeft <= O.w1GoLeft);
        if (na === 0 && !go) return obs.legal.summon ? opSummon('W1：アンドロメダが出るまで召喚') : idle('W1：SP待ち');
        if (!go) return idle('W1：アンドロメダ1個で貯める');
        return expand(obs, 'W1：盤面を広げる') || idle('W1：広げて待つ');
      }
      // 3.5 W2
      if (obs.wave === 2) {
        if (obs.timeLeft != null && obs.timeLeft <= 40 && aActive(b)) { S.frozenWave = 2; return idle('W2中盤：活性したので止める'); }
        if (obs.sp < costN(obs.summonCost, O.w2Spare)) return idle('W2：SPに余裕がないので動かさない');
        return expand(obs, 'W2：盤面を広げる') || idle('W2：広げて待つ');
      }
      // 3.9 終盤
      if (obs.timeLeft != null && obs.timeLeft <= O.noBuildLeft) {
        const late = obs.wave >= 4 && obs.timeLeft <= O.activateLeft;
        if (late && !isActive(b, needC)) return pairMerge(obs, '残り10秒') || repair(obs, needC, `残り${O.activateLeft}秒：両活性`, false, false, true) || idle('残り10秒：打てる立て直しなし');
        return pu(obs, reserve5(obs)) || idle(late ? '残り10秒：両活性を保ってボスを待つ' : '残り15秒以下なので出目上げを始めない');
      }
      // 4. 出目上げ
      if (tsumi(obs, b)) return repair(obs, needC, '詰み：活性の立て直し') || pu(obs) || idle('詰み：出目上げをやめた');
      if (starDone && ['leon', 'knight'].includes(obs.bossType)) return repair(obs, needC, '星の彗星：レオン・ナイト前の両活性') || pu(obs) || idle('星の彗星（隣接済み）：レオン・ナイト前は動かさない');
      if (obs.bossType === 'leon' && !(cStar && !starDone) && isActive(b, needC) && S.lastBossKill <= O.leonIdleKill) return pu(obs) || idle('レオン前：火力に余裕があるので放置');
      if (S.buildWave !== obs.wave) {
        if (obs.sp >= need10(obs)) { S.buildWave = obs.wave; S.spending = true; }
        else {
          const r = repair(obs, needC, '活性の立て直し（出目上げ前）'); if (r) return r;
          if (cStar && !starDone) { const a = seekAdjacency(obs, guard(obs, b), '出目上げ前', false); if (a && a.ops[0].op !== 'summon') return a; }
          return pu(obs, need10(obs)) || idle(`出目上げ：召喚${O.startSummons}回分のSPが貯まるまで始めない`);
        }
      }
      const urgency = Math.max(0, Math.min(1, (frontPos - (O.prepLine - 1.5)) / 1.5));
      return build(obs, '出目上げ', urgency)
        || (!aActive(b) ? repair(obs, false, '手がないのでアンドロメダをそろえる') : null)
        || pu(obs, reserve5(obs))
        || idle(obs.legal.summon && !canSummonBuild(obs) ? `出目上げ：召喚${O.startSummons}回分のSPがたまるまで召喚しない` : '出目上げ：良い手なし');
    }

    return {
      decide(obs) {
        const savedPair = S.pair;
        const r = decideInner(obs);
        if (O.mergeDir && r && r.ops && r.ops.length && r.ops[0].op === 'act' && r.ops[0].expect === 'merge' && !r.dirFixed) {
          const op = r.ops[0];
          const rev = obs.legal.acts.find(x => x.result === 'merge' && x.from === op.to && x.to === op.from);
          if (rev && cellRank(op.from) < cellRank(op.to)) {
            const P = S.pair;
            r.ops[0] = Object.assign({}, op, { from: op.to, to: op.from, fromId: op.toId, toId: op.fromId });
            if (P && P.from === op.from && P.to === op.to) S.pair = Object.assign({}, P, { from: op.to, to: op.from, fromId: op.toId, toId: op.fromId });
          }
        }
        if (r && r.ops && r.ops.length && r.ops[0].op === 'act' && obs.control && obs.control.actReadyIn > 1e-9) { S.pair = savedPair; return null; }
        if (r && r.ops && r.ops.length) S.idleReason = null;
        return r;
      },
    };
  },
});
})();
