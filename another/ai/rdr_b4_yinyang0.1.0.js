// rdr_b4_yinyang 0.1.0 — 帯4（トロフィークラス15〜18）陰陽系のデッキ別AI
//   rdr_b4_r1：R1 陰陽・成長・養分・ジョーカー・スイッチ
//
// 動き（ユーザーと決めたこと）
//   段階1 極の調和を目指す：陰陽の多い行と列で十字（7個）を作る。スイッチで陰陽を線へ引き込み、ジョーカーで線の上の陰陽をコピー。
//   段階2 出目上げ：交わるマスの陰陽を、養分で出目5まで上げる（養分は線の外で合成して出目をそろえる）。
//   段階3 全面を目指す：陰陽の多い縦の列から埋めていき、全面をそろえる。全面がそろったら出目上げはしない。
//   崩れたら（ナイト・ロイヤル・レオンなど）、そのときの盤面で十字を選び直して段階1から。
//   暗殺：予告されたダイスをスイッチで入れ替えてかわす。マジシャン・ハッキングには何もしない。
//   SP：空きがあれば召喚。陰陽のPUを優先し、陰陽がPU5になったらほかのPU。
//   止まり：空きがあってSPがあれば必ず召喚、PUできればPU。盤面が埋まってSPが召喚コスト以上あり、役に立つ操作がないときは、
//          十字（段階3は陰陽すべて）に触れない合成をして空きを作る。「穴がない・PUできない・得になる合成がない」ときは何もしない。
// 判断の間隔 0.5秒（limits.interval。相手が暗殺を持つときだけ0.1秒）。1回の判断で操作を1つ返し、more:true で続ける（maxOps 3）。重ねる・召喚の間隔とドラッグ時間はエンジンの既定のまま。
(function () {
  const YY = 'yinyang', JK = 'joker', NU = 'nutrient', SW = 'switch';
  const GROW = new Set(['growth', 'brokengrowth']); // 時間で別のダイスに変わる成長
  const SAC = 'sacrifice'; // 生贄：合成・消滅で 80×出目 のSP
  const RY = 'royal'; // ロイヤル：合成すると相手のダイス n〜2n 個の種類を変える
  const NEG = -1e9;
  const rowOf = c => Math.floor(c / 5), colOf = c => c % 5;
  const crossCells = (r, c) => { const s = []; for (let k = 0; k < 5; k++) s.push(r * 5 + k); for (let k = 0; k < 3; k++) if (k !== r) s.push(k * 5 + c); return s; };

  function makeYinyangAgent(conf) {
    return {
      name: conf.name, desc: conf.desc,
      options: Object.assign({ targetPips: 5, growthOnLine: 'clear', unstick: true, puEager: true, earlyFeed: false, nutMerge: false, earlyMerge: false, puBeforeSummon: 0, sacMerge: 'full', sacFeed: false, sacFeedUntil: 99, fullBoard: true, purpleW: 0.3, extraHarm: false, royal: false, royalMargin: 0.05, royalFromWave: 4, royalEntry: 0.15, royalStrongFrom: 1, royalStock: 2, fireType: 'royal', keepType: null, nukeType: null, nukeLine: 0.5, bubbleType: null, puAfterHarm: null, starCopy: ['yinyang'] }, conf.options || {}),
      // 判断の間隔は0.5秒。相手のデッキに暗殺があるときだけ0.1秒（予告を早く見つけて、スイッチの入れ替え〔ドラッグ1秒〕を着弾〔1.2秒〕に間に合わせる）
      limits: (o, info) => ({ interval: info && (info.opponentDeck || []).some(d => d.type === 'assassin') ? 0.1 : 0.5, maxOps: 3 }),
      create(ctx) {
        const S = { cross: null }; // 選んだ十字 {r, c}
        const opt = Object.assign({ targetPips: 5, growthOnLine: 'clear', unstick: true, puEager: true }, conf.options || {}, ctx.options || {});
        const TL = (ctx.info && ctx.info.trackLength) || 12;
        return { decide(obs) { return decide(obs, S, opt, conf, TL); } };
      },
    };
  }

  // ---------- 十字の選び方 ----------
  function chooseCross(obs, S, opt) {
    const B = obs.board, purple = ((obs.field && obs.field.purple) || []).map(p => p.cell);
    let best = null, bs = -Infinity;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
      const I = r * 5 + c; let s = 0;
      for (const k of crossCells(r, c)) if (B[k] && B[k].type === YY) s += 1;
      if (B[I] && B[I].type === YY) s += 3 * (B[I].pips - 1) + 0.5;
      if (S.cross && S.cross.r === r && S.cross.c === c) s += 0.6;
      // パープルクラブ（EX）：交わるマスをバフマスに。もう1つのバフマスが十字の上にあれば少し足す
      if (purple.includes(I)) s += opt.purpleW;
      if (opt.purpleW > 1 && purple.some(q => q !== I && (rowOf(q) === r || colOf(q) === c))) s += 1;
      if (s > bs) { bs = s; best = { r, c }; }
    }
    S.cross = best;
    return best;
  }

  // ---------- 1回の判断 ----------
  function decide(obs, S, opt, conf, TL) {
    if (obs.over) return null;
    const B = obs.board, ops = [];
    const isYY = i => !!(B[i] && B[i].type === YY);
    const { r, c } = chooseCross(obs, S, opt);
    const I = r * 5 + c, cross = crossCells(r, c), inCross = new Set(cross);
    const crossDone = cross.every(isYY);
    const Ipips = isYY(I) ? B[I].pips : 0;
    // fullBoard false（陰陽ロイヤル）：全面は目指さず、十字ができたら段階2のまま（交わるマスを targetPips まで上げる）
    const stage = !crossDone ? 1 : (!opt.fullBoard || Ipips < opt.targetPips ? 2 : 3);
    const raising = stage === 2 && Ipips < opt.targetPips;
    const full = B.every(d => d);
    const allYY = B.every((d, i) => isYY(i));

    // マスの大事さ：段階1・2は十字（交わるマス120）。段階3は十字100、ほかは陰陽の多い縦の列から
    const val = new Array(15).fill(0);
    for (const k of cross) val[k] = 100; val[I] = 120;
    if (stage === 3) for (let k = 0; k < 15; k++) if (!inCross.has(k)) {
      let n = 0; for (let rr = 0; rr < 3; rr++) if (isYY(rr * 5 + colOf(k))) n++;
      val[k] = 50 + 10 * n;
    }
    // extraHarm：もう1つのバフマスが十字の行か列にあれば、その縦（横）の列も陰陽で埋めて、そこも極の調和にする
    const purpleCells = ((obs.field && obs.field.purple) || []).map(p => p.cell);
    if (opt.extraHarm && crossDone) for (const q of purpleCells) {
      if (q === I || inCross.has(q) === false) continue;
      const line = rowOf(q) === r ? [0, 1, 2].map(rr => rr * 5 + colOf(q)) : [0, 1, 2, 3, 4].map(cc => rowOf(q) * 5 + cc);
      for (const k of line) if (!val[k]) val[k] = 90;
    }
    const sealed = i => !B[i] || B[i].sealed;

    // ロイヤルを打つときか（相手が自分より強い：相手の先頭が自分の先頭より手前。4ウェーブ以降は、相手が入口付近で全部倒しているときも）
    let fireRoyal = false;
    const O = obs.opponent;
    if (opt.royal && O && !O.over) { // royal：ロイヤル・ix10・沈黙（fireType）を相手を見て打つ
      let my = 0; for (const e of obs.enemies || []) if (e.pos / TL > my) my = e.pos / TL;
      const fighting = ph => ph === 'wave' || ph === 'boss';
      const op = O.front ? O.front.progress : null;
      if (obs.wave >= opt.royalStrongFrom && op != null && my > 0 && op < my - opt.royalMargin) fireRoyal = true;
      if (obs.wave >= opt.royalFromWave && fighting(obs.phase) && fighting(O.phase) && (op == null ? O.enemies === 0 : op < opt.royalEntry)) fireRoyal = true;
    }

    // 自分の先頭の敵の進み（核を打つ目安）
    let myFront = 0; for (const e of obs.enemies || []) if (e.pos / TL > myFront) myFront = e.pos / TL;

    // ---------- 暗殺をスイッチでかわす ----------
    const ctl = obs.control || {};
    const actReady = !(ctl.actReadyIn > 0) && !ctl.dragging;
    let act = null;
    if (actReady) {
      const asn = (obs.pending || []).filter(p => p.kind === 'assassin' && p.from !== 'boss');
      for (const p of asn) {
        for (const t of p.cells || []) {
          const d = B[t]; if (!d || d.sealed) continue;
          const a = (obs.legal.acts || []).find(x => x.result === 'swap' && !sealed(x.from) && !sealed(x.to) &&
            ((x.to === t && B[x.from].type === SW) || (x.from === t && d.type === SW)));
          if (a) { act = { a, s: 1000 }; break; }
        }
        if (act) break;
      }
    }

    // ---------- 重ねる操作の点数 ----------
    function score(a) {
      const f = a.from, t = a.to, A = B[f], T = B[t];
      if (!A || !T || A.sealed || T.sealed) return NEG;
      const p = A.pips;
      // growthOnLine 'wait'：十字の線（段階3は全マス）の上の成長は、変わるのを待つ（どかさない・組を作らない）
      if (opt.growthOnLine === 'wait' && a.result !== 'swap' && ((GROW.has(A.type) && val[f] > 0) || (GROW.has(T.type) && val[t] > 0))) return NEG;
      if (a.result === 'copy') { // ジョーカー f が T の種類になる
        // 星（出目7）のジョーカーは、一覧（starCopy）のダイスしかコピーしない。例外なし（作業計画 0.10。ユーザーの決め）
        if (p === 7 && !(opt.starCopy || []).includes(T.type)) return NEG;
        if (T.type === YY) return val[f] > 0 ? val[f] : (stage < 3 ? 8 : NEG);
        if (T.type === NU && raising && p < Ipips) return 15;
        if (opt.keepType && T.type === opt.keepType && crossDone && val[f] === 0) return 10.5; // 十字ができたら、8マスのジョーカーでフロー・吹雪をコピー
        if (val[f] > 0) return 20; // 線の上のジョーカー：外のダイスと同じ種類にして、合成でどかせる組を作る
        if (val[t] > 0) return 20; // 外のジョーカー：線の上のじゃまなダイスと組を作る
        if (full) return 0.5; // ほかに手がないとき：陰陽でないダイスをコピーして合成の組を作る（陰陽には触らない）
        return NEG;
      }
      if (a.result === 'swap') { // f と t の中身が入れ替わる（どちらかがスイッチ）
        const yf = A.type === YY, yt = T.type === YY;
        let gain = 0;
        if (yf) gain += val[t] - val[f];
        if (yt) gain += val[f] - val[t];
        if (gain < 0) return NEG;
        if (gain > 0) return 0.9 * gain;
        // 陰陽が動かない入れ替え：スイッチを大事なマス（陰陽でないもの）へ出して、次の入れ替えにつなげる
        const swCell = A.type === SW ? f : t, other = A.type === SW ? t : f;
        if (val[other] > val[swCell] && B[other].type !== YY) {
          const hasYY = B.some((d, i) => d && d.type === YY && d.pips === p && val[i] < val[other] && !d.sealed);
          if (hasYY) return 30;
        }
        return NEG;
      }
      if (a.result === 'feed') { // 養分 f → t（t の出目+1、f は空く）
        if (T.type === YY) {
          if (stage === 2 && t === I && raising) return 95;
          if (stage === 3) return 40 + (T.state && T.state.row && T.state.col ? 10 : 0);
          if (opt.earlyFeed && stage === 1) return 12 + (val[t] > 0 ? 3 : 0); // 段階1：養分は陰陽に食べさせて火力を上げ、空いたマスに召喚する
          if (val[t] > 0) return NEG; // 十字の線の出目1は上げない（作り直しやすさ）
          return full ? Math.max(1, 0.4 * val[f]) : NEG; // 盤面が埋まっているとき、外の陰陽に食べさせて空きを作る
        }
        if (opt.keepType && T.type === opt.keepType && (!raising || p > Ipips)) return 12; // フロー・吹雪：交わるマスの出目上げに使わない養分を食べさせる
        if (opt.sacFeed && T.type === SAC && obs.wave <= opt.sacFeedUntil) return 25; // 養分を生贄に食べさせる（生贄が消えてSP、養分のマスが空く）
        if (full && stage === 3) return 30; // 段階3：じゃまなダイスどうしをまとめて空きを作る
        if (full && val[t] === 0) return 0.4 * val[f] + 1; // 盤面が埋まっているとき、養分を外のダイスに食べさせて空きを作る
        if (full) return 1; // ほかに手がないとき：線の上のじゃまなダイスに食べさせてでも空きを作る
        return NEG;
      }
      if (a.result === 'merge') { // f が空き、t が出目+1のランダム
        // 合成は盤面が埋まってから（空きがあるうちはダイスを減らさない）。段階2の養分づくりだけは別
        const stockT = opt.royal ? opt.fireType : opt.nukeType; // ためておいて打つダイス（ロイヤル・ix10・沈黙・核）
        if (stockT && A.type === stockT) {
          if (opt.royal && fireRoyal) return 200 + p;          // 相手が強い：出目の高い組から打つ
          if (opt.nukeType && (myFront >= opt.nukeLine || obs.phase === 'boss')) return 200 + p; // 核：自分の先頭が通路の半分を越えた・ボス戦
          if (val[f] > 0 || val[t] > 0) return 30;            // 十字の線の上（スイッチでどかせなかったとき）
          const nR = B.filter(d => d && d.type === stockT).length;
          if (full && (stage === 1 || raising) && nR >= opt.royalStock) return 11 - 0.1 * p; // ためすぎて（royalStock 個以上）十字づくり・出目上げが止まらないように、出目の低い組から打つ
          return NEG;                                          // ふだんはためておく
        }
        if (opt.keepType && A.type === opt.keepType) return (val[f] > 0 || val[t] > 0) ? 30 : NEG; // フロー・吹雪：合成すると合計が減るので、十字の線の上のときだけ
        if (opt.bubbleType && A.type === opt.bubbleType && obs.nextBoss && obs.nextBoss.type === 'knight' && obs.phase === 'wave') return 50; // バブル：次がナイトなら先に合成して十字を守る
        const em = opt.earlyMerge && obs.wave <= 2 && obs.sp < obs.summonCost && A.type !== YY && val[f] === 0 && val[t] === 0; // 2ウェーブまで：召喚できないときは十字の外の組を合成して出目を上げる
        const sacNow = A.type === SAC && (opt.sacMerge === 'always' || full); // 生贄の組：合成してSPに変える
        if (!full && !em && !sacNow && !(A.type === NU && raising && p < Ipips) && !(opt.nutMerge && A.type === NU && stage === 1)) return NEG;
        if (A.type === YY || T.type === YY) {
          // 段階3：陰陽どうしは合成しない。じゃまなダイス（スイッチなど）が残って手がなければ、そのまま置いておく（ユーザーの決め）
          if (stage === 3 || val[f] > 0 || val[t] > 0) return NEG;
          return 3; // 十字の外の陰陽どうし（盤面が詰まったときだけ使う）
        }
        let s = 5 + 0.4 * val[f] + 0.25 * val[t] + (em ? 6 : 0) + (sacNow ? 25 : 0);
        if (A.type === NU && raising && p < Ipips) s += 45;
        if (opt.nutMerge && A.type === NU && stage === 1) s += 6; // 段階1：養分どうしを合成して、ランダムなダイス（陰陽が出ることも）に変える
        if (A.type === JK && val[f] === 0 && val[t] === 0) s -= 4;
        if (GROW.has(A.type) && val[f] === 0 && val[t] === 0) s -= 3;
        return s;
      }
      return NEG;
    }

    if (!act && actReady) {
      let best = null, bs = NEG;
      for (const a of obs.legal.acts || []) { const s = score(a); if (s > bs) { bs = s; best = a; } }
      const need = full && obs.sp >= obs.summonCost; // 盤面が詰まってSPが余っている：空きを作る
      if (best && (bs >= 10 || (opt.unstick && need && bs > NEG / 2))) act = { a: best, s: bs };
    }
    // ---------- 1回に1つの操作を、大事な順に選ぶ ----------
    // 手加減の包みは「1回の判断で1つだけ操作」（maxOps 1）にするので、1つずつ返して more:true で続ける。
    // 順：暗殺をかわす → 召喚 → 陰陽のPU → 重ねる操作 → ほかのPU
    const actOp = act && { op: 'act', from: act.a.from, to: act.a.to, fromId: B[act.a.from].id, toId: B[act.a.to].id, expect: act.a.result };
    const canSummon = obs.legal.summon && !(ctl.summonReadyIn > 0);
    const deck = obs.deck || [];
    const yyD = deck.find(d => d.type === YY);
    const puOK = type => { const d = deck.find(x => x.type === type); return d && d.puCost != null && d.lv < d.puMax && obs.sp >= d.puCost; };
    let pu = null;
    const hole = B.some(d => !d);
    if (yyD && yyD.lv < yyD.puMax) {
      // puEager：召喚できないときはすぐ陰陽のPU。false：空きがあるうちは召喚のSPを残してからPU
      if (puOK(YY) && (opt.puEager || !hole || obs.sp >= yyD.puCost + obs.summonCost)) pu = YY;
    } else if (opt.puAfterHarm && crossDone && puOK(opt.puAfterHarm)) pu = opt.puAfterHarm; // PUは陰陽だけ。フローだけは極の調和ができたら上げる（ユーザーの決め）
    if (act && act.s >= 1000) ops.push(actOp);
    else if (pu === YY && opt.puBeforeSummon && B.filter(d => d).length >= opt.puBeforeSummon) ops.push({ op: 'powerUp', type: YY }); // ダイスがこの数以上あれば、召喚より陰陽のPUを先に
    else if (canSummon) ops.push({ op: 'summon' });
    else if (pu === YY) ops.push({ op: 'powerUp', type: YY });
    else if (actOp) ops.push(actOp);
    else if (pu) ops.push({ op: 'powerUp', type: pu });
    return { ops, more: ops.length > 0, note: `段階${stage} 十字${r + 1}行${c + 1}列 交${Ipips}${allYY ? ' 全面' : ''}` };
  }

  RD.defineAgent('rdr_b4_r1', makeYinyangAgent({
    name: '帯4 R1 スイッチ陰陽', desc: '陰陽・成長・養分・ジョーカー・スイッチ。十字の極の調和→交わるマスを出目5→全面。暗殺はスイッチでかわす。',
    puOrder: [], // PUは陰陽だけ（ユーザーの決め）
    options: { purpleW: 8 }, // パープルクラブEX：交わるマスをバフマスに（練習モードで平均 6.4→9.1）
  }));

  RD.defineAgent('rdr_b4_r3', makeYinyangAgent({
    name: '帯4 陰陽壊れた成長（R3）', desc: '陰陽・ジョーカー・養分・成長・壊れた成長。十字の極の調和→交わるマスを出目5→全面。',
    puOrder: [], // PUは陰陽だけ（ユーザーの決め）
    options: { earlyFeed: true }, // 段階1で養分を陰陽に食べさせる（練習モードで少し伸びた）
  }));

  RD.defineAgent('rdr_b4_r7', makeYinyangAgent({
    name: '帯4 陰陽生贄（R7）', desc: '生贄・陰陽・成長・ジョーカー・養分。十字の極の調和→交わるマスを出目5→全面。生贄の組は合成してSPに変える。',
    puOrder: [], // PUは陰陽だけ（ユーザーの決め）
    options: { sacFeed: true, sacFeedUntil: 3 }, // 序盤（3ウェーブまで）は養分を生贄に食べさせる（ユーザーの決め。練習モードで平均+1〜1.5ウェーブ）
  }));

  RD.defineAgent('rdr_b4_r12', makeYinyangAgent({
    name: '帯4 陰陽ロイヤル（R12）', desc: '陰陽・ロイヤル・スイッチ・養分・ジョーカー。十字の極の調和（交わるマスはバフマス）を出目6まで。ほかの8マスでロイヤルをため、相手が強いときに打つ。',
    puOrder: [], // PUは陰陽だけ（ユーザーの決め）
    options: { fullBoard: false, targetPips: 6, purpleW: 8, extraHarm: false, royal: true, royalStrongFrom: 2, royalStock: 4 },
  }));

  // ---------- 陰陽自由枠（環境外）：陰陽・自由枠・スイッチ・養分・ジョーカー ----------
  // 陰陽ロイヤルと同じ形（全面は目指さず十字7マス、交わるマスはバフマスで出目6まで、ほかの8マスを自由枠に）
  const FREE = { fullBoard: false, targetPips: 6, purpleW: 8 };
  const freeDeck = (id, name, desc, o) => RD.defineAgent(id, makeYinyangAgent({ name, desc, puOrder: [], options: Object.assign({}, FREE, o) }));
  freeDeck('rdr_b4_x10', '帯4 陰陽スイッチ生贄（X10）', '陰陽・生贄・スイッチ・養分・ジョーカー。3ウェーブまで養分を生贄に食べさせる。',
    { sacFeed: true, sacFeedUntil: 3 });
  freeDeck('rdr_b4_x32', '帯4 陰陽ix10（X32）', '陰陽・ix10・スイッチ・養分・ジョーカー。ix10は陰陽ロイヤルのロイヤルと同じ決まりで打つ。',
    { royal: true, fireType: 'ix10', royalStrongFrom: 2, royalStock: 4 });
  freeDeck('rdr_b4_x33', '帯4 陰陽沈黙（X33）', '陰陽・沈黙・スイッチ・養分・ジョーカー。沈黙は陰陽ロイヤルのロイヤルと同じ決まりで打つ。',
    { royal: true, fireType: 'silence', royalStrongFrom: 2, royalStock: 4 });
  freeDeck('rdr_b4_x34', '帯4 陰陽フロー（X34）', '陰陽・フロー・スイッチ・養分・ジョーカー。フローは合成せず、養分を食べさせ、ジョーカーでコピーして増やす。極の調和ができたらフローもPU。',
    { keepType: 'flow_672', puAfterHarm: 'flow_672', starCopy: ['yinyang', 'flow_672'] });
  freeDeck('rdr_b4_x35', '帯4 陰陽核（X35）', '陰陽・核・スイッチ・養分・ジョーカー。核はためて、先頭が通路の半分を越えたときとボス戦で打つ。',
    { nukeType: 'nuke', royalStock: 4 });
  freeDeck('rdr_b4_x36', '帯4 陰陽バブル（X36）', '陰陽・バブル・スイッチ・養分・ジョーカー。バブルは盤面が埋まったら合成。次がナイトなら先に合成する。',
    { bubbleType: 'bubble' });
  freeDeck('rdr_b4_x37', '帯4 陰陽吹雪（X37）', '陰陽・吹雪・スイッチ・養分・ジョーカー。吹雪はほかのダイスと同じく、盤面が埋まったら合成して出目を上げる。',
    {}); // 吹雪を合成しない形（keepType）は練習モードで低かった（15：4.8→合成する 6.0、18：4.7→5.2）
})();
