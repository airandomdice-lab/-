// rdr_b4_guardian 0.1.0 — 帯4（トロフィークラス15〜18）守護者のデッキ別AI（系統7 スコープ・その他。rdr_b4_misc に足す分を別ファイルで作った）
//   守護者・スコープ・ランダム成長・ジョーカー＋自由枠（ユーザーの指定：ロイヤル・吹雪・月・スイッチ・バブル）
//   rdr_b4_x12：守護者ロイヤル（X12）／rdr_b4_x40：守護者吹雪／rdr_b4_x41：守護者月／rdr_b4_x42：守護者スイッチ／rdr_b4_x43：守護者バブル
//   （X40〜X43 の番号は仮。ラインナップに足すときに決める）
//
// 考え方（基本の動き）
//   ・空きがあってSPがあれば召喚する。PUは 守護者 → スコープ（Lv5まで）。PUの費用が召喚の費用以下になったら召喚より先にPU。
//   ・重ねる操作（合成・ジョーカーのコピー・スイッチの入れ替え）は、盤面の点数がいちばん上がる手を選ぶ。
//     点数＝いまの火力×2＋伸びしろ。
//       いまの火力：守護者ごとに 攻撃力強化^段階 × 出目 × 速度（パープルクラブのバフマス・隣の月）× 会心とスコープの追加弾。
//       伸びしろ：守護者が出目の上限の段階までいったときの火力。ランダム成長は、変わったあとの期待値。
//     合成：合成先の周囲8マスの守護者が2段階上がる。できるダイスの種類はデッキからランダムなので、期待値で数える。
//       出目7の合成で守護者・ランダム成長以外ができると、マスをずっとふさぐので減点する。
//   ・点数が上がる手は、いつでも打つ。盤面が埋まっていれば、点数の減りが3割までの手も打つ（盤面を回す）。
//   ・ボスのメテオ・ハッキングの予告マスのダイスは、失うものとして数える（予告されたダイスを合成で逃がす手が選ばれやすくなる）。
//   ・自由枠：月はバフ（速度。3個以上で活性の会心・攻撃力）、吹雪は出目の合計で減速（上限50%）、バブルは守護者の会心。ロイヤル・スイッチは材料。
//   ・星（出目7）のジョーカーがコピーしてよいダイス：守護者・スコープ（守護者月は月も）。仮。ユーザーの確認待ち。
// 判断の間隔 0.5秒、1回の判断の操作は最大3つ（重ねる・PU・召喚）。
(function () {
  const GD = 'guardian', SC = 'scope', RG = 'randomgrowth', JK = 'joker', MO = 'moon', SW = 'switch';
  const RC = i => [Math.floor(i / 5), i % 5];
  const N4 = [], N8 = [];
  for (let i = 0; i < 15; i++) {
    const [r, c] = RC(i); N4[i] = []; N8[i] = [];
    for (let j = 0; j < 15; j++) { if (i === j) continue; const [r2, c2] = RC(j); const dr = Math.abs(r - r2), dc = Math.abs(c - c2);
      if (dr <= 1 && dc <= 1) N8[i].push(j); if (dr + dc === 1) N4[i].push(j); }
  }
  const DEF = {
    jokerGdMin: 4,    // この出目以上のジョーカーは守護者をコピー（未満はランダム成長）
    scopeW: 1, cdMul: 1,
    moonW: 0.09,      // 月の出目1あたりの速度
    swapGain: 0.15,
    puSpare: 2,
    puOrder: [GD, SC],
    puMax: 5, puVsSummon: 1,
    cycleLoss: 0.3, dodge: true, blizW: 1, bubbleEV: true, clogW: 1, nowW: 2, rgW: 1, minGain: 0,
  };
  function makeAgent(conf) {
    return {
      name: conf.name, desc: conf.desc, options: {},
      limits: () => ({ interval: 0.5, maxOps: 3 }),
      create(ctx) {
        const O = Object.assign({}, DEF, ctx.options || {});
        return { decide(obs) { return decide(obs, conf, O); } };
      },
    };
  }

  function decide(obs, conf, O) {
    if (obs.over) return null;
    const B = obs.board, deck = obs.deck || [], ctl = obs.control || {}, ops = [];
    const full = B.every(Boolean);
    const starOk = O.starRG ? conf.starOk.concat(RG) : conf.starOk;
    const acts = ((obs.legal && obs.legal.acts) || []).filter(a => !(a.result === 'copy' && B[a.from] && B[a.from].type === JK && B[a.from].pips >= 7 && B[a.to] && !starOk.includes(B[a.to].type)));
    // パープルクラブ（EX）のバフマス
    const pm = new Array(15).fill(1);
    for (const q of (obs.field && obs.field.purple) || []) pm[q.cell] = 1 / Math.max(0.05, 1 - (q.spd || 0));
    let stepM = 2.27;
    for (const d of B) if (d && d.type === GD && d.state && d.state.step) { stepM = 1 + d.state.step; break; }
    // 盤面を {type, pips, st} にする
    const S0 = B.map(d => d ? { type: d.type, pips: d.pips, st: d.type === GD ? ((d.state && d.state.stage) || 0) : 0, sealed: d.sealed, dead: !!d.hacked, bubble: !!d.bubble } : null);
    // ボスのメテオ・ハッキングの予告マス：そこにあるダイスは失う（ハッキングは攻撃が回復になる）ものとして数える
    const doom = new Set();
    if (O.dodge) for (const p of obs.pending || []) if (p.from === 'boss' && (p.kind === 'meteor' || p.kind === 'hack')) for (const c of p.cells || []) doom.add(c);
    // 火力の目安の材料：会心ダメージ（クリダメ）はトロフィークラス×80%として見る。スコープの確率はクラスとPUから
    const dk = t => deck.find(x => x.type === t) || { cls: 9, lv: 1 };
    const CD = O.cdMul * (O.tc || 15) * 0.8, scP = Math.min(1, 0.20 + 0.03 * ((dk(SC).cls || 9) - 7) + 0.03 * ((dk(SC).lv || 1) - 1));
    const buC = 0.10 + 0.03 * ((dk('bubble').cls || 10) - 10) + 0.03 * ((dk('bubble').lv || 1) - 1);
    const moR = p => (0.07 + 0.01 * ((dk(MO).cls || 9) - 7)) * p + 0.02 * ((dk(MO).lv || 1) - 1);
    function gp(b, i, moonAct) { // 守護者1個の火力の目安
      const d = b[i]; if (!d || d.type !== GD || d.sealed || d.dead || doom.has(i)) return 0;
      let sc = 0, mo = 0;
      for (const j of N4[i]) { const n = b[j]; if (!n || n.sealed || n.dead || doom.has(j)) continue; if (n.type === SC && n.pips > sc) sc = n.pips; if (n.type === MO && n.pips > mo) mo = n.pips; }
      let r = mo ? moR(mo) : 0, c = 0.05, atk = 1;
      if (mo && moonAct) { r *= 1.03; c += 0.05 * mo; atk += 0.10 * mo; }
      if (d.bubble) c = Math.max(c, 0.05 + buC);
      if (O.simpleGp) return Math.pow(stepM, d.st) * d.pips * Math.max(pm[i], 1 / Math.max(0.05, 1 - O.moonW * mo)) * (1 + 0.25 * sc);
      const spd = Math.max(pm[i], 1 / Math.max(0.05, 1 - Math.min(0.95, r)));
      const hit = 1 + Math.min(1, c) * (CD - 1), ex = sc ? scP * sc * (1 + Math.max(0.5, Math.min(1, c)) * (CD - 1)) : 0;
      return Math.pow(stepM, d.st) * atk * d.pips * spd * (hit + O.scopeW * ex);
    }
    // 吹雪：盤面の吹雪の出目の合計で、敵の減速（上限50%）。敵が通路にいる時間が延びるぶん、火力に掛ける
    const blizM = b => { if (!O.blizW) return 1; let n = 0; for (let i = 0; i < 15; i++) { const d = b[i]; if (d && d.type === 'blizzard' && !d.sealed && !doom.has(i)) n += d.pips; } return 1 / (1 - O.blizW * Math.min(0.5, 0.065 * n)); };
    const moonOn = b => { let n = 0; for (const d of b) if (d && d.type === MO && !d.sealed) n++; return n >= 3; };
    const V = b => { const ma = moonOn(b); let v = 0; for (let i = 0; i < 15; i++) v += gp(b, i, ma); return v * blizM(b); };
    // 伸びしろ：守護者がその出目の上限の段階までいったときの火力。ランダム成長は、変わったあとの期待値
    const DT = conf.deck;
    function gpot(b, i, ma) { const d = b[i]; if (!d) return 0;
      if (d.type === GD) { const st = d.st; d.st = d.pips; const v = gp(b, i, ma); d.st = st; return v; }
      if (d.type === RG && !d.sealed && !d.dead && !doom.has(i)) { let s = 0; for (let q = 1; q <= 7; q++) { b[i] = { type: GD, pips: q, st: q }; s += gp(b, i, ma); } b[i] = d; return O.rgW * s / 7 / DT.length; }
      return 0; }
    const VP = b => { const ma = moonOn(b); let v = 0; for (let i = 0; i < 15; i++) v += gpot(b, i, ma); return v * blizM(b); };
    const score = b => O.nowW * V(b) + VP(b);
    const s0 = score(S0);
    function afterMerge(a) {
      const b = S0.slice(), p = b[a.from].pips;
      b[a.from] = null; b[a.to] = { type: 'x', pips: p + 1, st: 0 };
      for (const j of N8[a.to]) { const d = b[j]; if (d && d.type === GD) b[j] = Object.assign({}, d, { st: Math.min(d.pips, d.st + 2) }); }
      return b;
    }
    // 合成でできるダイス（種類はデッキからランダム）の期待値を入れた点数
    function mergeScore(a) {
      const b = afterMerge(a), p = S0[a.from].pips + 1; let s = 0;
      // バブル：合成した出目の数だけ、バブルのないダイスにランダムにバブル（バブルどうしなら合成先の上下左右にも）
      const x = S0[a.from], y = S0[a.to];
      let bub = null;
      if (O.bubbleEV && (x.type === 'bubble' || y.type === 'bubble' || (x.bubble && y.bubble))) {
        bub = new Array(15).fill(0);
        if (x.type === 'bubble' || y.type === 'bubble') { const free = []; for (let i = 0; i < 15; i++) if (b[i] && !b[i].bubble && i !== a.to) free.push(i); const q = Math.min(1, (p - 1) / Math.max(1, free.length)); for (const i of free) bub[i] = q; }
        if (x.bubble && y.bubble) for (const j of N4[a.to]) if (b[j] && !b[j].bubble) bub[j] = 1;
      }
      const clog = p >= 7 ? O.clogW * VP(S0) / 15 : 0; // 出目7のダイス（守護者・ランダム成長以外）は合成できず、マスをずっとふさぐ
      for (const T of DT) { b[a.to] = { type: T, pips: p, st: 0 }; let v = score(b); if (clog && T !== GD && T !== RG) v -= clog;
        if (bub) { const ma = moonOn(b); for (let i = 0; i < 15; i++) if (bub[i] > 0 && b[i] && b[i].type === GD) { const d0 = b[i]; const g0 = O.nowW * gp(b, i, ma) + gpot(b, i, ma); b[i] = Object.assign({}, d0, { bubble: true }); v += bub[i] * (O.nowW * gp(b, i, ma) + gpot(b, i, ma) - g0) * blizM(b); b[i] = d0; } }
        s += v; }
      return s / DT.length - s0;
    }
    const opAct = (a, why) => ({ op: 'act', from: a.from, to: a.to, fromId: B[a.from].id, toId: B[a.to].id, expect: a.result, why });

    let act = null;
    const actReady = !(ctl.actReadyIn > 0) && !ctl.dragging;
    if (actReady && acts.length) {
      let best = null, bs = -Infinity;
      for (const a of acts) {
        let sc;
        if (a.result === 'merge') sc = mergeScore(a);
        else if (a.result === 'copy' || a.result === 'swap') {
          const b = S0.slice();
          if (a.result === 'copy') b[a.from] = { type: B[a.to].type, pips: B[a.from].pips, st: 0 };
          else { b[a.from] = S0[a.to]; b[a.to] = S0[a.from]; }
          sc = score(b) - s0;
          if (a.result === 'swap' && sc < s0 * O.swapGain) continue;
        } else continue;
        sc -= B[a.from].pips * 1e-3;
        if (sc > bs) { bs = sc; best = a; }
      }
      if (best && (bs > O.minGain || (full && bs > -O.cycleLoss * Math.max(1, s0)))) { act = opAct(best, `${best.result} ${B[best.from].type}${B[best.from].pips}→${B[best.to].type} ${bs.toFixed(1)}`); ops.push(act); }
    }
    // PU（守護者 → スコープ）：PUの費用が召喚の費用×puVsSummon 以下なら、召喚より先に
    let sp = obs.sp;
    const pu = new Set(obs.legal.powerUp || []);
    const puNext = () => { for (const t of O.puOrder) { const d = deck.find(x => x.type === t); if (d && d.lv < O.puMax && d.puCost != null) return d; } return null; };
    let pd = puNext();
    if (pd && pu.has(pd.type) && pd.puCost <= obs.summonCost * O.puVsSummon && sp >= pd.puCost) { ops.push({ op: 'powerUp', type: pd.type }); sp -= pd.puCost; pd = null; }
    // 召喚
    const canSummon = obs.legal.summon && !(ctl.summonReadyIn > 0) && sp >= obs.summonCost;
    if (canSummon) { ops.push({ op: 'summon' }); sp -= obs.summonCost; }
    // 余ったSPでPU
    if (pd && !canSummon && (full || sp >= obs.summonCost * 3) && pu.has(pd.type) && sp - pd.puCost >= obs.summonCost * O.puSpare) ops.push({ op: 'powerUp', type: pd.type });
    return { ops, note: act ? act.why : '' };
  }

  const base = [GD, SC];
  RD.defineAgent('rdr_b4_x12', makeAgent({ name: '帯4 X12 守護者ロイヤル', desc: '守護者・スコープ・ランダム成長・ジョーカー・ロイヤル', deck: ['guardian','scope','randomgrowth','joker','X'], starOk: base }));
  RD.defineAgent('rdr_b4_x40', makeAgent({ name: '帯4 X12 守護者吹雪', desc: '守護者・スコープ・ランダム成長・ジョーカー・吹雪', deck: ['guardian','scope','randomgrowth','joker','X'], starOk: base }));
  RD.defineAgent('rdr_b4_x41', makeAgent({ name: '帯4 X12 守護者月', desc: '守護者・スコープ・ランダム成長・ジョーカー・月', deck: ['guardian','scope','randomgrowth','joker','moon'], starOk: base.concat(MO) }));
  RD.defineAgent('rdr_b4_x42', makeAgent({ name: '帯4 X12 守護者スイッチ', desc: '守護者・スコープ・ランダム成長・ジョーカー・スイッチ', deck: ['guardian','scope','randomgrowth','joker','X'], starOk: base }));
  RD.defineAgent('rdr_b4_x43', makeAgent({ name: '帯4 X12 守護者バブル', desc: '守護者・スコープ・ランダム成長・ジョーカー・バブル', deck: ['guardian','scope','randomgrowth','joker','X'], starOk: base }));
})();
