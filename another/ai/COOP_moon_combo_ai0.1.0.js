// 協力月コンボAI 0.1.0（協力モード用・AI API v1／AI_AGENT_GUIDE 1.18.0・AIRandomDicesim 8.1.0 で確認）
// 登録ID：coop_moon_combo
// 想定デッキ：月・コンボ・適応・成長・ジョーカー（月12・コンボ11・適応15・成長10・ジョーカー11、CD2500%）
// フィールド：五番目の航海日記（撃破・ボスのSPが確率で2倍。AIの判断には使わない）、本家 6.0.5
// 練習・対戦でもそのまま動く（協力でないときは楽園月コンAI 1.0.0 と同じ判断）
//
// 土台：楽園月コンAI 1.0.0（moon_combo_paradise_ai1.0.0.js）。手すべてに点数を付けて最も高い手を打つ。
//   月の活性を本当の個数で数える・活性の保険・成長の予測・星の月・PU・盤面を回す、はそのまま（土台のコメントを参照）
//
// 0.1.0（2026-12-04）協力対応（coopAware。false で土台のまま）
//   ・敵は「自分が狙える敵」（reachable）だけで見る（先頭・残りのHP・危ない判定）
//   ・必要な火力を協力の湧き方で数える（土台は練習・対戦のHP表と残り秒〔協力では null〕で数えていた）
//       雑魚1のHP：協力の式（インコマン氏 v5.2.4。シミュレータの hpStd と同じ）
//       雑魚：自分の入口に spawnGap 秒ごとに1体 → 必要＝HP／spawnGap×inflowMul ＋ 残っている敵のHP／先頭の到着までの秒
//       ボス：次のボスのHP（雑魚1×(10＋1.5×(何体目−1))）／（通路9.5をボスの速さ0.38で進む秒×bossKillFrac）
//       ボスの重み：次のウェーブがボスなら、このウェーブの湧きが進むほど1に近づく（湧き終わり・待ちで1）
//       ボス戦：狙えるボス（相方の入口から合流したボス・ボスラッシュの裏のボスを含む）のHP／到着までの秒
//   ・次のボス（レオン・ナイト）は obs.coop で見る（obs.nextBoss は協力では当てにならない）
//   ・レオン前の動き（出目1コンボの合成）は、次のウェーブがレオンで、湧きが coopLeonToSpawn 体以下になってから（と、その前の待ち）
//   ・ウェーブの間の待ち（obs.coop.phase 'gap'）は次のウェーブの値で数える
//   試験（協力・相方は組み込み「標準」で同じデッキ・クラス・CD・航海日記Lv20、本家6.0.5、シード1〜）：到達ウェーブの平均／中央値／下位10%
//     自分側も組み込み「標準」（40試合）               53.3 / 53 / 39
//     楽園月コンAI 1.0.0 のまま（coopAware:false・60試合） 54.7 / 49 / 33
//     協力対応（既定・100試合）                        87.7 / 87 / 69
//     参考：相方も協力月コンボAI（40試合）             96.4 / 97 / 81
//     次の変更は同じシードの差が誤差の範囲か悪くなったので既定は変えていない（100試合）
//       kDead7 0.5：−2.7±2.2／coopPartnerBoss 1：+0.1±1.9／同＋coopBossPredMul 1.5：−2.6±2.3
//       summonTol 1.0：−2.3±0.8（召喚しすぎは悪い）／summonTol 0.1：−0.6±1.6／0：−0.2±2.0／coopInflowMul 2：−0.8±2.1
//       （60試合）bossNeedMul.leon 1：+0.9／coopPartnerMul 0.5：+0.6／bossKillFrac 0.6：−0.9（平均の差）
//   ゲームオーバーの約3/4は相方の入口の敵（相方＝標準が先に崩れる）。ほとんどがボスラッシュ（36W〜）のボスで、最も多いのはレオン
//   AIのエラー0、同じシードで結果が一致、練習モードでもエラーなく動く
'use strict';
(() => {

RD.defineAgent('coop_moon_combo', {
  name: '協力月コンボ',
  desc: '協力モード用の月コンボAI（月・コンボ・適応・成長・ジョーカー）。楽園月コンAI 1.0.0 を土台に、狙える敵だけを見て、協力の湧き方とボスで必要な火力を数える。',
  options: {
    eff: {
      'joker>combo': 1.00, 'adaptive+combo': 0.90, 'combo+combo': 0.70, 'moon+moon': 0.45, 'joker>growth': 0.40,
      'growth+growth': 0.30, 'adaptive+growth': 0.30, 'adaptive+moon': 0.30,
      'adaptive+adaptive': 0.15, 'joker>adaptive': 0.10, 'joker+joker': 0.10, 'adaptive+joker': 0.05,
    },
    moonCopy: { splitPips: 4, lo: 0.275, hi: 0.325 },
    lowFirst: 0.01, minScoreNotFull: 0,
    Lref: 30, emptyW: 3,
    kL: 1.0, kSeed: 0.8, seedMaxPips: 4, kJoker: 0.3, kW: 0.5,
    kCrit: 1.0, critPen: [0, 0, 0, 0.05, 0.1, 0.2, 1.5, 3.0], critRelaxW: 64, critOpsOffWave: 10, critMaxPips: 7,
    kTok: 1.0, tokJoker: 1.5, tokAdaptive: 0.7,
    kFire: 4.0, kShort: 2.0, marginHi: 2.5, bossWeightMin: 0.3,
    bossHpMul: 8, bossKillFrac: 0.8,
    bossNeedMul: { leon: 0.5 },
    sendFactor: 1.0, inflowMul: 1.2, lookAhead: 20,
    leonLead: 15, leonStopFromWave: 5, kLeon1: 1.5, combo1UseAdaptive: true, leonForceToWave: 2, seed1Mul: 1.5,
    knightBossMul: 2.0, knightActual: 0.1, knightPierce: 1.0,
    joker1Pen: 0.4, jokerToAdaptivePen: 5.0,
    critComboMinPips: 3, critComboPen: 0.8,
    repairCopy: 0.95, repairMerge: 0.9,
    growH: 2.0,
    kGrow: 0.15,
    kStar: 1.5, b2Cell: 6, b2Mul: 1.3,
    summonTol: 0.3,
    kDead7: 0,
    puMode: 'free',
    dangerProg: 0.75, bossDangerProg: 0.5, stuckS: 0,
    bossFreezeStar: false,
    stagT: 60, stagMaxLoss: 2.0,
    notFullShort: 1.0, notFullShortBoss: 0,
    notFullKeys: ['joker>combo'],
    notFullKeysEarly: ['joker>combo', 'adaptive+combo'], fullOnlyFromWave: 2,
    // ---- 0.1.0 追加（協力） ----
    coopAware: true,        // 協力の観測で判断する（false＝楽園月コンAI 1.0.0 のまま。比較用）
    coopInflowMul: 1.2,     // 協力：雑魚の湧きの火力の余裕（自分の入口の湧き×この値）
    coopPartnerMul: 0,      // 協力：相方の入口の湧きもこの割合で数える（相方が取りこぼした分を合流後に倒す備え。0で数えない）
    coopLeonToSpawn: 4,     // 協力：次のウェーブがレオンのとき、このウェーブの残りの湧きがこの数以下で「レオン前」
    coopBossRampFrom: 10,   // 協力：次がボスのウェーブのとき、ボスの重みを上げ始める残りの湧きの数（2つの入口の合計）
    coopPartnerBoss: 0,     // 協力：相方の入口のボス（まだ狙えない）もこの割合で必要な火力に数える（合流後に助ける備え）
    coopBossPredMul: 1,     // 協力：ボスの前に見込むボスのHPの倍率（相方の入口のボスを助ける分を足すなら1より大きく）
  },
  limits: { interval: 0.5, actInterval: 0.2, dragTime: 0.2 },
  create(ctx) {
    if (ctx.info.v !== 1) ctx.log(`想定していない版 v${ctx.info.v}`);
    const o = ctx.options, info = ctx.info, nb = info.board.neighbors, CD = info.cfg.cd / 100;
    const TRACK = info.trackLength || 12;
    const COOP = info.mode === 'coop' && o.coopAware;
    const moonInfo = info.deck.find(d => d.type === 'moon');
    const MOON_CLS = moonInfo ? moonInfo.cls : 12;
    const AC = (moonInfo && moonInfo.activeCounts) || [3, 5, 7];
    const C0 = info.baseCrit != null ? info.baseCrit : 0.05;

    // ---- HP表（練習・対戦。シミュレータと同じ式） ----
    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = info.hpSpec !== '6.0.5' ? (w => w === 1 ? 100 : 20 * (w - 1) * (w + 4) * (w + 6))
                                        : (w => w === 1 ? 100 : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const spawnSteps = w => Math.ceil(waveT(w) / waveDt(w));
    const bc = [0, 0];
    const baseHP = w => { while (bc.length <= w) { const pw = bc.length - 1; bc.push(bc[pw] + waveK(pw) * dHP(pw)); } return bc[w]; };
    const tableHP = (w, k) => baseHP(w) + k * dHP(w);
    const deathOn = w => info.cfg.deathWave != null && info.version !== '6.0.5' && w >= info.cfg.deathWave;
    const bossTravel = w => TRACK / (0.6 * (deathOn(w) ? 1 + (info.cfg.deathSpeedUp || 0) : 1));

    // ---- 協力のHP（シミュレータの CoopMatch.hpStd・mobHP・bossHP と同じ式。既定の COOP_DEFAULTS） ----
    const CP = { spawnGap: 1.0, midCoef: 5, midStep: 1.5, bossCoef: 10, bossStep: 1.5, bossSpeed: 0.38 };
    const coopChg = w => (w <= 59 ? 10 * Math.ceil(w / 10) : w === 60 ? 480 : 560 + 80 * Math.floor((w - 61) / 10));
    const CH = { w: 0, inc: 0, last: 100, m1: [], incs: [] };
    const mob = (w, k) => {
      w = Math.max(1, w | 0);
      while (CH.w < w) { const v = ++CH.w; CH.inc += coopChg(v); const m1 = CH.last + CH.inc; CH.m1[v] = m1; CH.incs[v] = CH.inc; CH.last = v % 5 === 0 ? m1 : m1 + 9 * CH.inc; }
      return CH.m1[w] + ((k || 1) - 1) * CH.incs[w];
    };
    const coopBossIdx = (w, nB) => { const W0 = 5 * nB; return w <= W0 ? w / 5 : nB + (w - W0) / 2; };
    const coopBossHP = (w, nB) => mob(w, 1) * (CP.bossCoef + CP.bossStep * (coopBossIdx(w, nB) - 1));
    const coopKind = (w, nB) => { const W0 = 5 * nB; if (w <= W0) return w % 5 === 0 ? 'boss' : (w % 10 === 3 || w % 10 === 8) ? 'mid' : 'normal'; return (w - W0) % 2 === 0 ? 'rushBoss' : 'rushFast'; };
    const coopBossTravel = TRACK / CP.bossSpeed;

    const pairKey = (x, y) => [x, y].sort().join('+');
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const ST = { hadStar: false, combo: -1, comboT: 0 };

    // 協力：観測を「自分が狙える敵」だけにした写しを作る（先頭・次のボスも協力の値で）
    function coopView(obs) {
      const c = obs.coop;
      const RE = obs.enemies.filter(e => e.reachable !== false && e.kind !== 'spmon');
      const curW = c.phase === 'gap' ? obs.wave + 1 : obs.wave;     // 待ちのときは次のウェーブ
      const nB = c.bossCount || 7;
      const nextBW = c.nextBossWave;
      // 次のボス：次のウェーブ（待ちなら、これから始まるウェーブ）がボスのウェーブのときだけ
      const bossSoon = nextBW != null && (c.phase === 'gap' ? nextBW === obs.wave + 1 : nextBW === obs.wave + 1);
      const nextType = bossSoon ? c.nextBoss : null;
      const F0 = RE[0] || null;
      return { RE, curW, nB, nextType, front: F0, bossSoon };
    }

    return { decide(obs) {
      if (obs.call > 0 && obs.results.some(r => r.reason === 'limit')) return null;
      const CV = COOP && obs.coop ? coopView(obs) : null;
      const EN = CV ? CV.RE : obs.enemies;          // 狙える敵
      const FRONT = CV ? CV.front : obs.front;
      const ctl = obs.control || {};
      const deckTypes = obs.deck.map(d => d.type);
      const deckW = deckTypes.map(() => 1 / deckTypes.length);
      const st = t => obs.deck.find(d => d.type === t);
      const cb = st('combo'), mn = st('moon');
      const cfire = (cbLv, moonLv) => ({
        B: cb ? 10 + 10 * (cb.cls - 7) + 10 * (cbLv - 1) : 0,
        D: cb ? 8 + 2 * (cb.cls - 7) + (cbLv - 1) : 0, L: moonLv });
      const OTH = {};
      for (const [t, a0, ac, ap, sp] of [['joker', 20, 5, 10, 1.0], ['adaptive', 20, 5, 10, 1.0], ['growth', 10, 5, 10, 2.0]]) {
        const d = st(t), di = info.deck.find(x => x.type === t); if (!d) continue;
        OTH[t] = { atk: a0 + ac * (d.cls - (di && di.rar === 'H' ? 5 : 7)) + ap * (d.lv - 1), spd: sp };
      }
      const K0 = cfire(cb ? cb.lv : 1, mn ? mn.lv : 1);
      const critOps = obs.wave < o.critOpsOffWave;
      const critCell = {};
      for (const q of (obs.field && obs.field.paradise) || []) critCell[q.cell] = q.crit;
      const isCrit = i => critOps && critCell[i] != null;
      const drag = ctl.dragTime || 0;
      const tSlow = obs.board.reduce((m, d) => Math.max(m, d && d.timeSlow ? d.timeSlow : 0), 0);

      // ---- 必要な火力と重み ----
      const sumHp = es => es.reduce((s, e) => s + Math.max(0, e.hp), 0);
      const etaOf = e => Math.max(0, TRACK - e.pos) / Math.max(e.speed, 0.01);
      const bossMul = t => (o.bossNeedMul && t && o.bossNeedMul[t] != null) ? o.bossNeedMul[t] : 1;
      const bossPred = (w, absorbed) => tableHP(w, spawnSteps(w)) * o.bossHpMul + absorbed;
      const inflow = (w, H) => o.inflowMul * (1 + o.sendFactor) / waveDt(w) * H;
      const Hahead = (w, el) => {
        const t = el + o.lookAhead;
        if (t < waveT(w)) return tableHP(w, clamp(Math.floor(t / waveDt(w)) + 1, 1, spawnSteps(w)));
        return tableHP(w + 1, 1);
      };
      let w = obs.wave, H, needZ, needB, wz, wb;
      const nextType = CV ? CV.nextType : (obs.nextBoss ? obs.nextBoss.type : null);
      const bossNow = obs.phase === 'boss' && obs.boss;
      let coopBossPred = 0;   // 協力：次のボスのHP（ナイトの判定用）
      if (CV) {
        // 協力：湧き方（入口ごとに spawnGap 秒ごと1体）とボスのHPで数える
        const c = obs.coop, cw = CV.curW, nB = CV.nB;
        const kind = coopKind(cw, nB);
        const zakoW = kind === 'boss' || kind === 'rushBoss' ? cw + 1 : cw;   // ボスのウェーブなら次のウェーブの雑魚
        H = mob(zakoW, 5) * (kind === 'rushFast' ? 0.5 : 1);
        const zin = o.coopInflowMul * (1 + o.coopPartnerMul) / CP.spawnGap * mob(zakoW, 10) * (kind === 'rushFast' ? 0.5 : 1);
        const bossesR = EN.filter(e => e.bossLike || e.kind === 'boss');
        const bossesP = o.coopPartnerBoss ? obs.enemies.filter(e => e.reachable === false && (e.bossLike || e.kind === 'boss')) : [];
        const others = EN.filter(e => !(e.bossLike || e.kind === 'boss'));
        const backlog = others.length ? sumHp(others) / Math.max(Math.min(...others.map(etaOf)), 2) : 0;
        needZ = zin + backlog;
        const bw = c.nextBossWave != null ? c.nextBossWave : cw;
        coopBossPred = coopBossHP(bw, nB);
        if (bossesR.length || bossesP.length) {
          // ボス戦（狙えるボスがいる）：そのボスのHP／到着までの秒
          const bt = (bossesR[0] || bossesP[0]).bossType || (obs.boss && obs.boss.type);
          needB = (bossesR.reduce((s, e) => s + Math.max(0, e.hp) / Math.max(etaOf(e), 1), 0)
            + o.coopPartnerBoss * bossesP.reduce((s, e) => s + Math.max(0, e.hp) / Math.max(etaOf(e), 1), 0)) * bossMul(bt);
          wb = 1; wz = others.length ? 1 : 0.5;
        } else {
          needB = o.coopBossPredMul * coopBossPred / (coopBossTravel * o.bossKillFrac) * bossMul(c.nextBoss);
          wz = 1;
          if (kind === 'boss' || kind === 'rushBoss') wb = 1;                    // ボスのウェーブ（の前の待ち・ボスが狙える前）
          else if (CV.bossSoon) {
            const left = c.phase === 'gap' ? 0 : (c.toSpawn || 0);
            wb = o.bossWeightMin + (1 - o.bossWeightMin) * clamp(1 - left / o.coopBossRampFrom, 0, 1);
          } else wb = o.bossWeightMin;
        }
      } else if (obs.phase === 'wave') {
        const T = waveT(w), el = T - (obs.timeLeft || 0);
        H = Hahead(w, el);
        const backlog = sumHp(obs.enemies) / Math.max(obs.front && obs.front.eta != null ? obs.front.eta : 10, 2);
        needZ = inflow(w, H) + backlog;
        needB = bossPred(w, sumHp(obs.enemies)) / (bossTravel(w) * o.bossKillFrac) * bossMul(nextType);
        wz = 1; wb = o.bossWeightMin + (1 - o.bossWeightMin) * clamp(el / T, 0, 1);
      } else if (bossNow) {
        const be = obs.enemies.find(e => e.id === obs.boss.id) || obs.enemies.find(e => e.bossLike);
        const others = obs.enemies.filter(e => !e.bossLike);
        H = tableHP(w + 1, 1);
        needB = Math.max(0, obs.boss.hp) / Math.max(be ? etaOf(be) : 10, 1) * bossMul(obs.boss.type);
        needZ = inflow(w + 1, H) + (others.length ? sumHp(others) / Math.max(Math.min(...others.map(etaOf)), 2) : 0);
        wb = 1; wz = 0.5;
      } else if (obs.phase === 'cleanup') {
        H = tableHP(w + 1, 1);
        needZ = inflow(w + 1, H) + sumHp(obs.enemies) / Math.max(obs.front && obs.front.eta != null ? obs.front.eta : 10, 2);
        needB = 1; wz = 1; wb = 0;
      } else { // intro・roll・wait
        if (obs.phase !== 'intro') w = obs.wave + 1;
        H = tableHP(w, 1);
        needZ = inflow(w, H);
        needB = bossPred(w, 0) / (bossTravel(w) * o.bossKillFrac) * bossMul(nextType);
        wz = 1; wb = obs.phase === 'intro' ? 1 : o.bossWeightMin;
      }
      needZ = Math.max(needZ, 1); needB = Math.max(needB, 1);

      // レオン前：練習・対戦はウェーブの残り秒。協力は次のウェーブがレオンで、湧きがほぼ終わった（か待ち）
      let leonPre;
      if (CV) leonPre = nextType === 'leon' && (obs.coop.phase === 'gap' || (obs.coop.toSpawn || 0) <= o.coopLeonToSpawn);
      else { const tl = obs.phase === 'wave' ? (obs.timeLeft || 0) : Infinity; leonPre = nextType === 'leon' && tl <= o.leonLead; }
      const leonStop = leonPre && obs.wave >= o.leonStopFromWave;
      let knight = (nextType === 'knight' && !bossNow) || !!(bossNow && obs.boss.type === 'knight' && obs.boss.cast === 0);
      const pc = 1 / deckTypes.length;

      // ---- 盤面の表現と予告スキル ----
      const rep = d => d ? { type: d.type, pips: d.pips, sealed: !!d.sealed, hacked: !!d.hacked,
        grow: d.type === 'growth' && d.state && d.state.growLeft != null ? d.state.growLeft : null } : null;
      const cur = obs.board.map(rep);
      const pend = (obs.pending || []).filter(q => q.kind === 'meteor');
      const early = new Set();
      for (const q of pend) if (q.in <= drag + 0.05) q.cells.forEach(i => early.add(i));
      const future = b => { if (!pend.length) return b; const f = b.slice(); for (const q of pend) for (const i of q.cells) f[i] = null; return f; };
      const mk = (t, p) => ({ type: t, pips: p, sealed: false, hacked: false, grow: t === 'growth' && p < 7 ? 99 : null });

      const canPair = (x, y) => {
        if (x.pips !== y.pips || x.sealed || y.sealed) return false;
        if (x.type === 'joker' && y.type !== 'joker') return true;
        if (y.type === 'joker' && x.type !== 'joker') return true;
        if (x.pips >= 7) return false;
        if (x.type === y.type) return true;
        return x.type === 'adaptive' || y.type === 'adaptive';
      };
      const room = b => {
        let pairs = 0, empty = 0;
        for (let i = 0; i < 15; i++) {
          if (!b[i]) { empty++; continue; }
          for (let j = i + 1; j < 15; j++) if (b[j] && canPair(b[i], b[j])) pairs++;
        }
        return pairs + o.emptyW * empty;
      };
      const base0 = future(cur);
      const tau = clamp(1 - room(base0) / o.Lref, 0, 1);

      // ---- 火力 ----
      const moonCnt = b => { let c = 0; for (const d of b) if (d && d.type === 'moon') c++; return c; };
      const isAct = b => AC.includes(moonCnt(b));
      const fireRaw = (b, n, act, K) => {
        const A = K.B + K.D * n * (n + 1) / 2;
        let fb = 0, fz = 0;
        for (let i = 0; i < 15; i++) {
          const d = b[i];
          if (!d || d.sealed || !(d.type === 'combo' || OTH[d.type])) continue;
          let m = 0; for (const j of nb[i]) if (b[j] && b[j].type === 'moon' && !b[j].sealed) m = Math.max(m, b[j].pips);
          const S = m ? (MOON_CLS * m + 2 * (K.L - 1)) / 100 * (act ? 1.03 : 1) : 0;
          const V = 1 / Math.max(0.05, 1 - Math.min(0.95, S - tSlow));
          const P = act && m ? 1 + 0.1 * m : 1;
          const c = Math.min(1, C0 + Math.max(act ? 0.05 * m : 0, critCell[i] || 0));
          const ot = d.type === 'combo' ? null : OTH[d.type];
          const Ap = (ot ? ot.atk : A) * P, Kc = (1 - c) + c * CD, r = ot ? 1.2 / ot.spd : 1;
          const e = (1 - c) * Math.min(Ap, H) + c * Math.min(Ap * CD, H);
          const sg = d.hacked ? -1 : 1;
          fb += sg * d.pips * Ap * Kc * V * r;
          fz += sg * d.pips * V * e * r;
        }
        return [fb / 1.2, fz / 1.2];
      };
      const fireEff = (b, n, K) => {
        if (isAct(b)) return fireRaw(b, n, true, K);
        let best = fireRaw(b, n, false, K);
        const mc = moonCnt(b);
        const take = (f, r) => { const v = [f[0] * r, f[1] * r]; if (v[0] + v[1] > best[0] + best[1]) best = v; };
        let copyDone = false, adDone = false, mmDone = false;
        for (let i = 0; i < 15 && !(copyDone && adDone && mmDone); i++) {
          const d = b[i]; if (!d || d.sealed) continue;
          if (!copyDone && d.type === 'joker' && AC.includes(mc + 1)) {
            for (let j = 0; j < 15; j++) if (b[j] && b[j].type === 'moon' && b[j].pips === d.pips) {
              const b2 = b.slice(); b2[i] = mk('moon', d.pips); take(fireRaw(b2, n, true, K), o.repairCopy); copyDone = true; break;
            }
          }
          if (d.type === 'adaptive' && d.pips < 7 && !adDone && AC.includes(mc - 1)) {
            for (let j = 0; j < 15; j++) if (b[j] && b[j].type === 'moon' && b[j].pips === d.pips && !b[j].sealed) {
              let f = [0, 0];
              deckTypes.forEach((t, ti) => { const b2 = b.slice(); b2[i] = null; b2[j] = mk(t, d.pips + 1);
                const r = t === 'moon' ? fireRaw(b2, n, false, K) : fireRaw(b2, n, true, K); f[0] += deckW[ti] * r[0]; f[1] += deckW[ti] * r[1]; });
              take(f, o.repairMerge); adDone = true; break;
            }
          }
          if (d.type === 'moon' && d.pips < 7 && !mmDone && (AC.includes(mc - 2) || AC.includes(mc - 1))) {
            for (let j = i + 1; j < 15; j++) if (b[j] && b[j].type === 'moon' && b[j].pips === d.pips && !b[j].sealed) {
              let f = [0, 0];
              deckTypes.forEach((t, ti) => { const b2 = b.slice(); b2[i] = null; b2[j] = mk(t, d.pips + 1);
                const r = fireRaw(b2, n, isAct(b2), K); f[0] += deckW[ti] * r[0]; f[1] += deckW[ti] * r[1]; });
              take(f, o.repairMerge); mmDone = true; break;
            }
          }
        }
        return best;
      };
      const fireG = (b, n, K) => {
        let gi = -1, gl = Infinity;
        for (let i = 0; i < 15; i++) { const d = b[i]; if (d && d.type === 'growth' && !d.sealed && d.grow != null && d.grow <= o.growH && d.grow < gl) { gl = d.grow; gi = i; } }
        if (gi < 0) return fireEff(b, n, K);
        const f = [0, 0];
        deckTypes.forEach((t, ti) => { const b2 = b.slice(); b2[gi] = mk(t, b[gi].pips + 1); const r = fireEff(b2, n, K); f[0] += deckW[ti] * r[0]; f[1] += deckW[ti] * r[1]; });
        return f;
      };
      const fire = (b, n, K) => {
        let [fb, fz] = fireG(b, n, K);
        if (knight) {
          const A = K.B + K.D * n * (n + 1) / 2;
          let fr = 0;
          for (let i = 0; i < 15; i++) { const d = b[i]; if (!d || d.sealed) continue; const c = C0 + (critCell[i] || 0); fr += pc * d.pips * A * ((1 - c) + c * CD); }
          fb = o.knightActual * fb + (1 - o.knightActual) * fr / 1.2;
        }
        return [fb, fz];
      };

      // ---- 盤面の値 Φ ----
      const phi = (b, n, K) => {
        K = K || K0;
        let v = o.kL * tau * room(b) / o.Lref;
        const combos = {}, jokers = {};
        let W = 0, critP = 0, tok = 0, star = 0, grow = 0, dead7 = 0;
        for (let i = 0; i < 15; i++) {
          const d = b[i]; if (!d) continue;
          W += Math.pow(2, d.pips - 1);
          if (isCrit(i)) critP += o.critPen[d.pips] || 0;
          if (d.type === 'combo' && !d.sealed && !d.hacked) combos[d.pips] = (combos[d.pips] || 0) + 1;
          if (d.type === 'joker') jokers[d.pips] = (jokers[d.pips] || 0) + 1;
          if (d.type === 'moon' && d.pips === 7) star = Math.max(star, i === o.b2Cell ? o.b2Mul : 1);
          if (d.type === 'growth' && d.pips < 7) grow += d.pips / 6;
          if (d.pips === 7 && (d.type === 'adaptive' || d.type === 'growth' || d.type === 'joker')) dead7++;
          if (!d.sealed && (d.type === 'joker' || d.type === 'adaptive'))
            tok += (d.type === 'joker' ? o.tokJoker : o.tokAdaptive) * (0.5 + 0.5 * Math.pow(2, -(d.pips - 1)));
        }
        let seed = 0;
        for (const k in combos) if (+k <= o.seedMaxPips) { let h = 0; for (let j = 1; j <= combos[k]; j++) h += 1 / j; seed += Math.pow(2, -(k - 1)) * (+k === 1 && nextType !== 'leon' ? o.seed1Mul : 1) * h; }
        v += o.kSeed * (1 - tau) * seed;
        let wait = 0; for (const k in jokers) if (!combos[k]) wait += jokers[k];
        v -= o.kJoker * tau * wait;
        if (critOps) v -= o.kCrit * critP * o.critRelaxW / (o.critRelaxW + W);
        v -= o.kW * (0.5 + tau) * W / 64;
        v += o.kTok * (1 - 0.5 * tau) * tok;
        v += o.kStar * star + o.kGrow * grow - o.kDead7 * dead7;
        const [fb, fz] = fire(b, n, K);
        const u = r => o.marginHi * (1 - Math.exp(-Math.max(r, 0) / o.marginHi));
        v += o.kFire * (wz * u(fz / needZ) + wb * u(fb / needB));
        v += o.kShort * (wz * Math.min(0, fz / needZ - 1) + wb * Math.min(0, fb / needB - 1));
        return v;
      };

      const n0 = obs.combo;
      let [fb0, fz0] = fire(base0, n0, K0);
      if (knight) {
        const kOff = knight; knight = false; const fbr = fire(base0, n0, K0)[0]; knight = kOff;
        const hp = bossNow ? obs.boss.hp : CV ? coopBossPred : bossPred(obs.wave, sumHp(obs.enemies));
        const pierceT = bossNow ? Math.max(0.5, obs.boss.skillIn || 0) : 2 + (CV ? 0 : (info.cfg.bossIntro || 0));
        if (fbr * pierceT >= hp * o.knightPierce) { knight = false; [fb0, fz0] = fire(base0, n0, K0); }
      }
      if (knight) wb *= o.knightBossMul;
      const phiNow = phi(base0, n0);
      const act0 = isAct(base0);
      const hasStar = cur.some(d => d && d.type === 'moon' && d.pips === 7);
      if (hasStar) ST.hadStar = true;
      if (ST.combo !== obs.combo) { ST.combo = obs.combo; ST.comboT = obs.t; }

      // ---- 1) PU（準備） ----
      const fe = FRONT;
      const bossE = EN.find(e => e.bossLike);
      const danger = bossNow ? (bossE || { progress: 0 }).progress >= o.bossDangerProg
                             : !!(fe && fe.progress >= o.dangerProg);
      const tryPu = why => {
        let bestT = null, bestF = fb0 * wb + fz0 * wz;
        for (const t of ['combo', 'moon']) {
          const d = st(t); if (!d || d.puCost == null || obs.sp < d.puCost) continue;
          const K = cfire(t === 'combo' ? d.lv + 1 : (cb ? cb.lv : 1), t === 'moon' ? d.lv + 1 : (mn ? mn.lv : 1));
          const [b1, z1] = fire(base0, n0, K);
          const f = b1 * wb + z1 * wz;
          if (f > bestF * 1.001) { bestF = f; bestT = t; }
        }
        if (bestT) { const d = st(bestT); return { ops: [{ op: 'powerUp', type: bestT }], more: true, note: `PU（${why}）${d.name} Lv${d.lv}→${d.lv + 1}` }; }
        return null;
      };
      const full = obs.board.every(Boolean);

      const frozen = o.bossFreezeStar && bossNow && hasStar && act0;

      // ---- 2) 召喚 ----
      const leonForce = leonPre && obs.wave <= o.leonForceToWave;
      const toAdaptive = a => {
        const X = obs.board[a.from], Y = obs.board[a.to];
        if (a.result !== 'merge' || X.type !== 'combo' || Y.type !== 'combo' || X.pips !== 1 || !o.combo1UseAdaptive) return a;
        const alt = obs.legal.acts.filter(q => q.result === 'merge' && obs.board[q.from].pips === 1 && !early.has(q.from) && !early.has(q.to)
          && ((obs.board[q.from].type === 'adaptive' && obs.board[q.to].type === 'combo') || (obs.board[q.from].type === 'combo' && obs.board[q.to].type === 'adaptive')));
        if (!alt.length) return a;
        const rank = q => (q.to === a.to ? 0 : [q.from, q.to].includes(a.to) || [q.from, q.to].includes(a.from) ? 1 : 2) * 2 + (isCrit(q.to) ? 1 : 0);
        return alt.reduce((p, q) => rank(q) < rank(p) ? q : p);
      };
      if (!frozen && leonForce && !ctl.dragging && !(ctl.actReadyIn > 0)) {
        const f = obs.legal.acts.filter(a => a.result === 'merge' && obs.board[a.from].pips === 1
          && (obs.board[a.from].type === 'combo' || obs.board[a.to].type === 'combo') && !early.has(a.from) && !early.has(a.to));
        if (f.length) {
          const a = toAdaptive(f[0]);
          return { ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: 'merge' }], more: true, note: 'レオン前（2Wまで）：出目1コンボを合成' };
        }
      }
      if (!frozen && obs.legal.summon && !(ctl.summonReadyIn > 0) && !leonStop) {
        const empt = []; for (let i = 0; i < 15; i++) if (!cur[i]) empt.push(i);
        let ev = 0;
        for (const i of empt) deckTypes.forEach((t, ti) => { const b = cur.slice(); b[i] = mk(t, 1); ev += deckW[ti] * phi(future(b), n0) / empt.length; });
        if (ev - phiNow > -o.summonTol || !act0 || fz0 / needZ < 1) return { ops: [{ op: 'summon' }], more: true, note: `召喚 ΔΦ=${(ev - phiNow).toFixed(2)}` };
      }

      // ---- 3) 重ねる操作 ----
      if (frozen) { if (o.puMode !== 'never' && danger) return tryPu('ボス戦'); return null; }
      if (ctl.dragging || ctl.actReadyIn > 0) return null;
      const acts = obs.legal.acts.filter(a => a.result === 'merge' || a.result === 'copy');
      let best = null;
      const okKeys = obs.wave >= o.fullOnlyFromWave ? o.notFullKeys : o.notFullKeysEarly;
      const pendCells = new Set(pend.flatMap(q => q.cells));
      const shortNow = fz0 / needZ < o.notFullShort || fb0 / needB < o.notFullShortBoss * (bossNow ? 1 : 0);
      const dbg = [];
      for (const a of acts) {
        if (early.has(a.from) || early.has(a.to)) continue;
        const x = cur[a.from], y = cur[a.to];
        if (!x || !y) continue;
        if (critOps && a.result === 'merge' && critCell[a.to] != null && critCell[a.from] == null && !pendCells.has(a.to) && x.pips + 1 > o.critMaxPips
          && acts.some(q => q.from === a.to && q.to === a.from)) continue;
        const isMerge = a.result === 'merge';
        const combo1 = leonStop && isMerge && x.pips === 1 && (x.type === 'combo' || y.type === 'combo');
        let bonus = 0;
        if (combo1) bonus += o.kLeon1;
        const j1 = d => d.type === 'joker' && d.pips === 1;
        if ((j1(x) && !(a.result === 'copy' && y.type === 'combo')) || (isMerge && j1(y))) bonus -= o.joker1Pen;
        if (a.result === 'copy' && y.type === 'adaptive') bonus -= o.jokerToAdaptivePen;
        if (isMerge && critOps) for (const i of [a.from, a.to]) {
          const d = cur[i];
          if (critCell[i] == null || d.type !== 'combo' || d.pips < o.critComboMinPips) continue;
          bonus -= o.critComboPen;
        }
        let key, ev = 0, E, actAfter = 0;
        if (a.result === 'copy') {
          key = 'joker>' + y.type;
          const b = cur.slice(); b[a.from] = mk(y.type, x.pips);
          ev = phi(future(b), n0); actAfter = isAct(b) ? 1 : 0;
          E = key === 'joker>moon' ? (x.pips <= o.moonCopy.splitPips ? o.moonCopy.lo : o.moonCopy.hi) : ((o.eff && o.eff[key]) || 0);
        } else {
          key = pairKey(x.type, y.type);
          const dn = (x.type === 'combo' || y.type === 'combo') ? 1 : 0;
          deckTypes.forEach((t, ti) => {
            const b = cur.slice(); b[a.from] = null; b[a.to] = mk(t, x.pips + 1);
            ev += deckW[ti] * phi(future(b), n0 + dn); actAfter += deckW[ti] * (isAct(b) ? 1 : 0);
          });
          E = (o.eff && o.eff[key]) || 0;
        }
        const repair = !act0 && actAfter >= 0.79;
        if (!full && !repair && !shortNow && !pendCells.has(a.from) && !pendCells.has(a.to) && !x.hacked && !y.hacked && !combo1
          && !(okKeys || []).includes(a.result === 'copy' ? 'joker>' + y.type : key)) continue;
        const S = E - o.lowFirst * x.pips + ev - phiNow + bonus;
        if (o.debugActs) dbg.push(`${key}${x.pips} ${a.from}→${a.to} E${E.toFixed(2)} Δ${(ev - phiNow).toFixed(2)} b${bonus.toFixed(2)} S${S.toFixed(2)}`);
        if (!best || S > best.S) best = { a, S, key, repair };
      }
      if (o.puMode !== 'never') {
        const stuck = full && (!best || best.S <= o.stuckS) && !obs.legal.summon;
        const starLost = ST.hadStar && !hasStar;
        if (danger && (stuck || starLost)) { const r = tryPu(stuck ? '詰み' : '星の月を失った'); if (r) return r; }
        if (o.puMode === 'free' && full && !obs.legal.summon) { const r = tryPu('空きなし'); if (r) return r; }
      }
      if (o.debugActs && dbg.length) ctx.log(`候補 ${dbg.join(' | ')}`);
      if (!best) return null;
      if (!full && !(best.S > o.minScoreNotFull)) return null;
      const stagPhase = CV ? !bossE : obs.phase === 'wave';
      const stag = obs.t - ST.comboT >= o.stagT && !bossNow && !danger && stagPhase;
      if (full && best.S <= o.stuckS && !best.repair && act0 && hasStar && !(stag && best.S > -o.stagMaxLoss)) return null;
      const a = toAdaptive(best.a);
      return {
        ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }],
        more: true,
        note: `${best.key} 出目${obs.board[a.from].pips} ${a.from}→${a.to} S=${best.S.toFixed(2)} 雑魚${(fz0 / needZ).toFixed(2)} ボス${(fb0 / needB).toFixed(2)}${act0 ? '' : ' 非活性'}${best.repair ? ' 活性に戻す' : ''}${hasStar ? ' 星' : ''}${knight ? ' ナイト' : ''}`,
      };
    } };
  },
});

})();
