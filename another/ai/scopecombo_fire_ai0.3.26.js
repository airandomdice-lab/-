// スココン火力段階AI 0.1.0（試験用）  登録ID：scopecombo_fire
// コンボAIプロジェクトの「判断材料づくり」第2段階（火力）の到達点。楽園マスなし・ボスのスキルなしで検証。
// 土台：盤面・出目制限版1.0（claude/スココン合成ルール_盤面出目制限版1.0.md）＋スコープ基準の守り＋序盤の3つの手＋2段階の選び方
//
// 1回の判断
//   1) PU（puPlan の順）  2) 召喚できれば召喚
//   3) 盤面が12マス未満（fillMin）なら freeKeys の手だけ（召喚同士・ジョーカー→コンボ・出目1の適応＋コンボ）
//   4) 打てる手に点数を付ける。手を「種類と出目が同じ手」の組にまとめ、組の最高点で組を選び、
//      その組の中で向きの項（火力の変化）が最もよい手を打つ。打てる手がなければ待つ
// 点数＝土台（損×出目の補正−0.01×出目−種の減点）＋被せる項（G×M×w×ルール3の加点）−守りの罰点
// 守り（guardMode 'scope'）
//   火力＝A(コンボ数)×p×会心期待(50%)÷1.2×V、V＝Σ(コンボの出目×隣のスコープの最高出目)。スコープの出目は敵の数で頭打ちにしない。
//     コンボ本体の弾は数えない。複数のスコープに隣接するコンボは最も高いスコープの分だけ
//   手ごとの火力の変化＝合成後の期待（結果5種の平均）−今。スコープが関わる合成は「スコープが出る1/5」を数えない
//   損＝下がった火力×(1＋使うダイスが火力に占める割合)。余剰（火力−必要×1.2）を食いつぶす手は打たない（余剰0以下なら下がる手は全部）
//   それ以外の下がる手は 罰点＝kG×(損/余剰)^gPow
//   必要＝(1秒2体＋自然湧き)×10秒先の雑魚HP＋通路の敵のHP÷先頭が着くまでの秒
// 置き場所の項（kPos。出来上がるダイスが出目5以上で 2^出目＞総数/15 のとき 4角＞中央3つ以外＞中央3つ）は、
//   ボスのスキルなしの検証では下がったので切ってある（kPos:0）。ナイトを入れた段階で測り直す
//
// 検証（AIRandomDicesim 7.1.0、本家6.0.5、練習・即処理、スコープ・コンボ・召喚・ジョーカー11・適応15、CD2300%、
//   フィールドなし、ボスのスキルなし・ボスHP×0.001、開始SP100、96試合）：平均24.1W 中央24 最高42 コンボ/召喚0.527
//   1段階（向きの項を点数に足す）22.9W／前の守り（余剰基準）13.8W（48試合）
// スココン火力段階AI（試験用）  登録ID：sc_fire
// 盤面・出目制限版1.0 の式（土台＋被せる項）に、雑魚火力の「守り」を加えたもの
(() => {
RD.defineAgent('scopecombo_fire_0_3_26', {
  name: 'スココン火力段階AI 0.3.26（試験・ボス対策＋復帰最優先・W8以降のSP残し）',
  options: {
    guard: true,        // 守りを使う
    gPow: 1,            // 守りの曲線：罰点＝kG×(損/余剰)^gPow（scope モード）
    kG: 1.0,            // 守りの罰点の重み（手に使うダイスの g の和×kG）
    guardSub: 0.5,      // 盤面の広さ E から引く量（g×guardSub）
    safety: 0.2,        // 必要火力の安全幅
    dirEps: 1,          // 向きの項：火力の変化（割合）×dirEps
    fillMin: 12,        // 盤面が埋まっていなくても、これ以上埋まっていてSPがなければ合成する
    eAssume: 6,         // 敵の数の下限（追加弾の数）
    lookAhead: 10,      // 必要火力に使う雑魚HPを、何秒先の湧きで見るか
    puPlan: [[2, 'scope', 2], [3, 'scope', 3], [4, 'scope', 4], [4, 'combo', 2], [5, 'scope', 5], [5, 'combo', 5]], // 楽園なしでボス火力を取るための早いPU（楽園の本番向けではない）
    blend: true,        // 被せる項
    lowMode: 'none', lowK: 3, ssBonus: true,
    earlyMode: true, earlyScope1: true, ownLoss: true, densB: 0.5, ownKeep: 0.5, modFromWave: 3, pipTie: 'w', firePen: 2, penAvg: 4.145, penLog: null, seed1: 0.6, seedMode2: 'A', densShare: true, densGam: 0.791, sameFull: true, keepDiff: 0, keepMode: 'pow', keepBase: 0.5, keepHub: false, keepHubK: 1, keepCap: 0, keepSpread: true, keepLo: 0.6, keepHi: 1.2, lowCombo: null, lowComboW: 150, lowSmooth: 0, minC1: 0.75, minC2: 0.9, minS1: 0.8, seedBoost: 0, mainEta: 0, paraCrush: true, paraRule: true, noStar: false, knightRule: true, knLog: null, hackRule: true, basiRule: false, leonRule: true, magRule: true, lmTight: 1.25, magBan: true, mag30: true, magRes: 7, magRules: true, magMeteor: true, w1Copy: true, recEnd: 1.2, genRes: true, asLate: true, posS: 0, noMarginCut: 0.2, useCast: true, capH: true, bossFire: true, bossWMin: 0.3, kBoss: 1, potOn: true, potNew: false, potTop: true, potScope: true, potD3: true, potHi2: true, asLo: 1.2, asHi: 2.0, bLog: null, earlyKeys: ['J>combo', 'A+combo', 'summon+summon', 'scope+scope'],
    guardMode: 'scope', conc: 1.0, a1Only: true, kPos: 0, twoStage: true, posExp: false, posMinPips: 5,
    freeKeys: ['summon+summon', 'J>combo', 'A+combo'], // 盤面が埋まっていなくても打つ手（適応＋コンボは出目1だけ：a1Only）
  },
  limits: { interval: 0.5, actInterval: 0.2, dragTime: 0.2 },
  create(ctx) {
    const o = ctx.options, info = ctx.info, NB = info.board.neighbors, CD = info.cfg.cd / 100;
    const T = ['scope', 'combo', 'summon', 'adaptive', 'joker'];
    const TRACKL = (ctx.info && ctx.info.trackLength) || 12;
    // ---- HP表（6.0.5） ----
    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = info.hpSpec === '6.5.0' ? (w => w === 1 ? 100 : 20 * (w - 1) * (w + 4) * (w + 6)) : (w => w === 1 ? 100 : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const bc = [0, 0];
    const baseHP = w => { while (bc.length <= w) { const pw = bc.length - 1; bc.push(bc[pw] + waveK(pw) * dHP(pw)); } return bc[w]; };
    const tableHP = (w, k) => baseHP(w) + k * dHP(w);
    // ---- 損の表（盤面・出目制限版1.0） ----
    const L0 = { 'J>combo': 0, 'A+combo': 0, 'summon+summon': 0, 'scope+scope': 0, 'combo+combo': 0.1, 'J>summon': 0.2, 'A+summon': 0.2,
      'J>scope': 0.5, 'A+scope': 0.5, 'J>adaptive': 1.3, 'A+A': 1.0, 'J+J': 1.2, 'A+J': 1.1 };
    const LS = Object.assign({}, L0, { 'J>summon': 0.5, 'A+summon': 0.5, 'J>scope': 0.2, 'A+scope': 0.2 });
    const PA = [0, .71, .66, .61, .51, .40, .35, 0], PJ = [0, .94, .81, .67, .60, .51, .40, 0];
    const PIPPEN = [0, 0, 0.05, 0.1, 0.2, 0.25, 0.5, 1.0];
    const key = (copy, x, y) => {
      if (copy) return 'J>' + y;
      if (x === y) return x === 'adaptive' ? 'A+A' : x === 'joker' ? 'J+J' : x + '+' + y;
      const s = [x, y];
      if (s.includes('adaptive') && s.includes('joker')) return 'A+J';
      return 'A+' + (x === 'adaptive' ? y : x);
    };
    const lossOf = (copy, x, y, p) => (p >= 3 ? LS : L0)[key(copy, x.type, y.type)];
    // ---- 盤面の道具 ----
    const st = obs => { const cb = obs.deck.find(d => d.type === 'combo'), sc = obs.deck.find(d => d.type === 'scope');
      return { B: 10 + 10 * (cb.cls - 7) + 10 * (cb.lv - 1), D: 8 + 2 * (cb.cls - 7) + (cb.lv - 1), p: 0.20 + 0.03 * (sc.cls - 7) + 0.03 * (sc.lv - 1) }; };
    const fire = (b, n, S, H, nE) => {
      const A = S.B + S.D * n * (n + 1) / 2;
      const e = x => (1 - x) * Math.min(A, H) + x * Math.min(A * CD, H);
      const e0 = e(0.05), e5 = e(0.5);
      let f = 0;
      for (let i = 0; i < 15; i++) {
        const d = b[i]; if (!d || d.type !== 'combo' || d.sealed) continue;
        let s = 0; for (const j of NB[i]) { const q = b[j]; if (q && q.type === 'scope' && !q.sealed) s = Math.max(s, q.pips); }
        f += (d.hacked ? -1 : 1) * d.pips / 1.2 * (e0 + (s ? S.p * Math.min(s, nE - 1) * e5 : 0));
      }
      return f;
    };
    // スコープ基準の火力 V＝Σ_コンボ 出目×隣のスコープの最高出目（スコープ同士の取り合いは、高いスコープが取る）
    let cwk = [0, 1, 1, 1, 1, 1, 1, 1];
    const cw = d => cwk[d.pips] * d.pips; // 火力計算に使うコンボの出目
    let swk = [0, 1, 1, 1, 1, 1, 1, 1], lowT = 0, mainM = 0; // mainM：コンボ本体の弾（前の敵）を、スコープ出目何個ぶんとして数えるか
    const sw = q => swk[q.pips] * q.pips; // 火力計算に使うスコープの出目
    const valV = b => { let v = 0; for (let i = 0; i < 15; i++) { const d = b[i]; if (!d || d.type !== 'combo' || d.sealed) continue;
      let s = 0; for (const j of NB[i]) { const q = b[j]; if (q && q.type === 'scope' && !q.sealed) s = Math.max(s, sw(q)); }
      v += (d.hacked ? -1 : 1) * cw(d) * (s + mainM); } return v; };
    const Aof = (n, S) => S.B + S.D * n * (n + 1) / 2;
    const ownerOf = (b, i) => { let s = 0, c = -1; for (const j of NB[i]) { const q = b[j]; if (q && q.type === 'scope' && !q.sealed && q.pips > s) { s = q.pips; c = j; } } return c; };
    // 合成後の V。消えたスコープが受け持っていたコンボは、ほかのスコープに乗り換えない（0点）
    let ownShare = null;
    const valVown = (b0, bb, gone, keepArg) => { let v = 0; for (let i = 0; i < 15; i++) { const d = bb[i]; if (!d || d.type !== 'combo' || d.sealed) continue;
      const ow = b0[i] && b0[i].type === 'combo' ? ownerOf(b0, i) : -1;
      let s = 0, sj = -1; for (const j of NB[i]) { const q = bb[j]; if (q && q.type === 'scope' && !q.sealed && q.pips > s) { s = q.pips; sj = j; } }
      const sv = sj >= 0 ? sw(bb[sj]) : 0;
      let keep = !(ow >= 0 && gone.includes(ow)) || (o.sameFull && s >= b0[ow].pips) ? 1 // sameFull：同じ出目への乗り換えは全額
        : o.keepMode === 'pow' ? (s > 0 ? Math.pow(o.keepBase, b0[ow].pips - s) : 0)          // 基本の割合^出目の差
        : o.keepMode === 'half' ? (s > 0 ? o.keepBase * Math.pow(0.5, b0[ow].pips - s - 1) : 0) // 差1で基本の割合、以後1段ごとに半分
        : o.keepDiff ? (s > 0 ? Math.min(1, o.keepDiff / (b0[ow].pips - s)) : 0)
        : (keepArg != null ? keepArg : o.ownKeep);
      if (keep < 1 && s > 0 && o.keepSpread && ownShare) keep = Math.min(1, keep * (o.keepLo + (o.keepHi - o.keepLo) * Math.pow(ownShare[sj] || 0, o.densGam))); // 乗り換え先の比重で 下限×keepLo〜上限×keepHi に散らす
      else if (keep < 1 && s > 0 && o.keepHub && ownShare) { const k0 = keep; keep += (1 - keep) * o.keepHubK * Math.pow(ownShare[sj] || 0, o.densGam); if (o.keepCap) keep = Math.min(keep, k0 * o.keepCap); } // 乗り換え先が大きなまとまりなら、より認める // 消えたスコープの受け持ち：乗り換え分は ownKeep 倍だけ残す
      v += (d.hacked ? -1 : 1) * cw(d) * (sv * keep + mainM); } return v; };
    const NOFIRE = { type: '-', pips: 0 };
    const POSR = [2, 1, 1, 1, 2, 1, 0, 0, 0, 1, 2, 1, 1, 1, 2];
    // ---- スコープに隣接していないコンボの存在価値（合成から守るときだけ使う。雑魚処理火力の見積もりには入れない）----
    const D2 = Array.from({ length: 15 }, (_, i) => { const r = Math.floor(i / 5), c = i % 5, out = [];
      for (let j = 0; j < 15; j++) { const rr = Math.floor(j / 5), cc = j % 5; if (Math.abs(rr - r) + Math.abs(cc - c) === 2) out.push(j); } return out; }); // 縦横に2歩
    const D3 = Array.from({ length: 15 }, (_, i) => { const r = Math.floor(i / 5), c = i % 5, out = [];
      for (let j = 0; j < 15; j++) { const rr = Math.floor(j / 5), cc = j % 5; if (Math.abs(rr - r) + Math.abs(cc - c) === 3) out.push(j); } return out; }); // 横に3つ先・ナイトの位置
    const BLK = { summon: [0, 0, 0, 0, 0.4, 0.6, 0.9, 0.95], adaptive: [0, 0, 0, 0, 0.4, 0.5, 0.8, 0.94] }; // 隣の高出目ダイスは壁（動きにくい）
    const potV = (bb, skip = -1) => { /* skip：合成でできたダイスのマス（存在価値を付けない） */ let sm = 0; bb.forEach(d => { if (d && d.type === 'scope' && !d.sealed && d.pips > sm) sm = d.pips; });
      const tops = []; bb.forEach((d, i) => { if (d && d.type === 'scope' && !d.sealed && d.pips === sm) tops.push(i); }); // 盤面の最高出目のスコープ
      if (!sm) sm = 0.5;
      const wall = j => { const q = bb[j]; return !!(q && BLK[q.type] && BLK[q.type][q.pips] >= 0.8); }; // 表で0.8以上のダイスがあるマスは通れない
      let topP = 0, topV = -Infinity; // 出目2以上のスコープと隣接していない、出目6以下のコンボの中で、最も出目が高いものだけに付ける（同じ出目なら値の大きいほう）
      if (o.potTop) bb.forEach((d, i) => { if (i === skip || !d || d.type !== 'combo' || d.sealed || d.pips > 6) return; if (NB[i].some(j => bb[j] && bb[j].type === 'scope' && !bb[j].sealed && bb[j].pips >= 2)) return; if (d.pips > topP) topP = d.pips; });
      let v = 0; for (let i = 0; i < 15; i++) { const d = bb[i]; if (i === skip || !d || d.type !== 'combo' || d.sealed) continue;
        if (NB[i].some(j => bb[j] && bb[j].type === 'scope' && !bb[j].sealed && (!o.potTop || bb[j].pips >= 2))) continue;
        if (o.potTop && (d.pips > 6 || d.pips < topP)) continue;
        let sa = 0; for (const t of tops) { let a = 0; for (const j of NB[t]) { const q = bb[j]; if (q && q.type === 'combo' && !q.sealed && q.pips >= d.pips) a += q.pips; } if (a > sa) sa = a; } // そのスコープの隣にある、このコンボの出目以上のコンボの総出目
        let ev = POSR[i]; for (const j of NB[i]) { const q = bb[j]; if (q && BLK[q.type]) ev += BLK[q.type][q.pips]; } // 端の数＋隣の壁
        let pc = 0; for (const j of D2[i]) { if (!NB[i].some(m => NB[m].includes(j) && !wall(m))) continue; // 距離2：壁を通らずに2歩で届くマスだけ
          const q = bb[j]; if (!q || q.sealed) continue; if (q.type === 'combo' && q.pips >= 4) pc += q.pips; else if (q.type === 'scope') pc -= q.pips; }
        ev -= pc / 20; // 距離2：出目4以上のコンボは同時に火力を出せる、スコープは隣接可能マスを塞ぐ
        const qp = Math.pow(Math.max(0, d.pips - 2), 1.3) / Math.pow(sm + sa / 4, 0.69); /* 仮のスコープの出目＝(コンボの出目−2)^1.3 ÷（最高スコープの出目＋その隣のこのコンボの出目以上のコンボの総出目÷4）^0.69 */
        const vi = (d.hacked ? -1 : 1) * d.pips * qp * Math.max(0, 4 - ev) / 4; // ÷4：空いている隣接マスの割合
        if (o.potTop) { if (vi > topV) topV = vi; } else v += vi; }
      let vs = 0; if (o.potScope) { // ---- スコープの存在価値（出目1〜6、守るときだけ）----
        const SBLK = Object.assign({ scope: [0, 0, 0, 0.2, 0.6, 0.7, 0.9, 0.95] }, BLK); // 隣の強いスコープも壁
        const swall = j => { const q = bb[j]; return !!(q && SBLK[q.type] && SBLK[q.type][q.pips] >= 0.8); };
        let smx = 0, best = 0; bb.forEach((d, i) => { if (!d || d.type !== 'scope' || d.sealed || d.pips > 6) return; if (d.pips > smx) smx = d.pips;
          let a = 0; for (const j of NB[i]) { const q = bb[j]; if (q && q.type === 'combo' && !q.sealed) a += q.pips; } if (a > best) best = a; });
        const own = {}; let Vt = 0; bb.forEach((d, i) => { if (!d || d.type !== 'combo' || d.sealed) return; const ow = ownerOf(bb, i); if (ow < 0) return; const v = d.pips * bb[ow].pips; own[ow] = (own[ow] || 0) + v; Vt += v; }); // 存在価値を含めない受け持ち
        const openOf = i => { let e = POSR[i]; for (const j of NB[i]) { const q = bb[j]; if (!q) continue; if (q.type === 'combo' && !q.sealed) e += 1; else if (SBLK[q.type]) e += SBLK[q.type][q.pips]; } return Math.max(0, 4 - e); };
        const cref = best / 4; // 仮のコンボの出目＝盤面で隣接コンボの総出目が最も高いスコープの、隣接コンボの総出目÷4
        bb.forEach((d, i) => { if (i === skip || !d || d.type !== 'scope' || d.sealed || d.pips > 6) return;
          const wgt = Math.max(0, 1 - (smx - d.pips) / 2); if (wgt <= 0) return; // B案：最高出目との差で下げる
          let ev = POSR[i]; for (const j of NB[i]) { const q = bb[j]; if (!q) continue; if (q.type === 'combo' && !q.sealed) ev += 1; else if (SBLK[q.type]) ev += SBLK[q.type][q.pips]; } // 端＋壁＋隣のコンボ（今の火力で数えている）
          let pc = 0; for (const j of D2[i]) { if (!NB[i].some(m => NB[m].includes(j) && !swall(m))) continue; const q = bb[j]; if (!q || q.sealed) continue;
            if (q.type === 'combo' && q.pips >= 4) pc += q.pips; else if (q.type === 'scope') pc -= q.pips; }
          ev -= pc / 20;
          if (o.potHi2) for (const j of D2[i]) { const q = bb[j]; if (!q || q.type !== 'scope' || q.sealed || q.pips <= d.pips) continue; // 距離2の、自分より出目の高いスコープ：共有する隣のマスに来るコンボは、相手の受け持ちになる
            for (const m of NB[i]) { if (!NB[j].includes(m)) continue; const r = bb[m];
              if (r && r.type === 'combo' && !r.sealed) continue; if (r && SBLK[r.type] && SBLK[r.type][r.pips] >= 0.8) continue; ev += 1; } } // まだ塞がっていない共有マスを1マス塞がれたとみなす
          if (o.potD3) for (const j of D3[i]) { const q = bb[j]; // 距離3：よい位置関係のスコープが強いほど、こちらの価値も上がる
            if (q && q.type === 'scope' && !q.sealed) ev -= (Math.max(0, q.pips - 2) / 20 + 0.2 * (Vt > 0 ? (own[j] || 0) / Vt : 0)) * (0.5 + 0.5 * openOf(j) / 4); // 足切り(出目−2)・受け持ちの比重・相手の空き
            if (q && BLK[q.type] && BLK[q.type][q.pips] >= 0.8) continue; // その位置に壁（スコープ以外）があればコンボは無視
            let cs = 0; for (const m of NB[j]) { const r = bb[m]; if (r && r.type === 'combo' && !r.sealed) cs += Math.max(0, r.pips - 2); } ev -= cs / 40; } // その位置にスコープがあれば隣になるコンボ（微弱）
          vs += d.pips * cref * Math.max(0, 4 - ev) / 4 * wgt; }); }
      return (o.potTop ? Math.max(0, topV) : v) + vs; }; // 4角2・中央3つ0・それ以外1 // スコープの合成で「スコープが出る1/5」を数えないときの置き換え
    let pi = 0, filledOnce = false;
    // ---- ナイト対策の道具 ----
    const PCr = obs => { const m = {}; for (const x of ((obs.field && obs.field.paradise) || [])) m[x.cell] = x.crit; return m; };
    const stF = (obs, exclPara) => { const S = st(obs), A = Aof(obs.combo, S), cr = PCr(obs); let F = 0; // 単体火力（ボス1体へのコンボ本体の弾）
      obs.board.forEach((d, i) => { if (!d || d.type !== 'combo' || d.sealed || (exclPara && i in cr)) return; const c = 0.05 + (cr[i] || 0); F += (d.hacked ? -1 : 1) * d.pips / 1.2 * A * ((1 - c) + c * CD); }); return F; };
    const canN = obs => { let s = 0, m = 0; const c0 = obs.summonCost; while (m < 60 && s + c0 + 10 * m <= obs.sp) { s += c0 + 10 * m; m++; } return m; }; // 今のSPで召喚できる回数
    const costN = (obs, k, N) => { let s = 0; for (let j = 0; j < N; j++) s += obs.summonCost + 10 * (k + j); return s; }; // k回後からN回分のSP
    let zakoOk = true, zakoR = 0, mgSeen = false, mgPend = false, mgLanded = false, knLogged = false, knId = null, knCast = 0, knPrev = 0, knSeen = false, postKn = false, lastAbs = 0, knIntro = false;
    return { decide(obs) {
      if (obs.call > 0 && obs.results.some(r => r.reason === 'limit')) return null;
      const ctl = obs.control || {};
      // ---- ナイト ----
      let knMode = null, knRec = 0, knReserve = 0;
      if (o.knightRule) {
        const ph = obs.phase, nb = obs.nextBoss;
        const bossE = obs.enemies.find(e => e.kind === 'boss' && !e.minion && e.bossType === 'knight');
        if (bossE) { if (knId !== bossE.id) { knId = bossE.id; knCast = 0; } else if (bossE.skillIn > knPrev + 0.5) knCast++; knPrev = bossE.skillIn; knSeen = true;
          if (o.useCast && obs.boss && obs.boss.type === 'knight' && obs.boss.cast != null) knCast = obs.boss.cast; } // ナイトのスキル回数はエンジンの obs.boss.cast を使う
        else if (knSeen) { knSeen = false; knIntro = false; postKn = true; } // ナイトがいなくなった：復帰の動き
        if (nb && nb.type === 'knight' && (ph === 'wave' || ph === 'intro') && obs.wave >= 8) {
          const S = st(obs), A = Aof(obs.combo, S), cr = PCr(obs), pcl = Object.keys(cr).map(Number);
          const c = 0.05 + (pcl.length ? cr[pcl[0]] : 0), Kp = (1 - c) + c * CD;
          if (ph === 'wave') lastAbs = obs.enemies.reduce((t, e) => t + Math.max(0, e.hp), 0);
          const H = tableHP(obs.wave, waveK(obs.wave)) * (info.cfg.bossHpMul || 8) + (ph === 'intro' ? lastAbs : 0); // 演出時は吸収した分も
          if (stF(obs) * 2 >= H) knMode = 'pen';
          else { const pcs = pcl.map(i => obs.board[i]).filter(d => d && d.type === 'combo' && !d.sealed);
            const tot = pcs.some(d => d.pips >= 4) ? 7 : 6;
            knMode = stF(obs, true) + tot / 1.2 * A * Kp >= H / 2 ? 'aim' : 'nopen'; }
          if (ph === 'intro' && knMode === 'nopen') knIntro = true;
          if (o.knLog && ph === 'intro' && !knLogged) { knLogged = true; o.knLog.push({ w: obs.wave, mode: knMode, r: stF(obs) * 2 / H }); }
          if (ph === 'wave') knLogged = false;
          if (knMode === 'nopen') knReserve = 5;
        }
        if (bossE && knCast >= 1) { const cr = PCr(obs), S = st(obs), A = Aof(obs.combo, S); let Fc = stF(obs);
          obs.board.forEach((d, i) => { if (d && d.type === 'joker' && obs.board.some(q => q && q.type === 'combo' && q.pips === d.pips)) { const c = 0.05 + (cr[i] || 0); Fc += d.pips / 1.2 * A * ((1 - c) + c * CD); } });
          knRec = knCast === 1 ? (bossE.hp - Fc * bossE.skillIn > 0.1 * bossE.maxHp ? 1 : 0) : (bossE.hp > 0.3 * bossE.maxHp ? 2 : 0); }
        if (knIntro && (!bossE ? obs.phase !== 'intro' : knCast >= 1)) knIntro = false;
      }
      // ---- アイテン・バジリスク ----
      let hbMode = null, hackOnly = false, saveSP = false;
      { const ph = obs.phase, nb = obs.nextBoss;
        if (nb && (ph === 'wave' || ph === 'intro') && obs.wave >= 8 && ((nb.type === 'hacker' && o.hackRule) || (nb.type === 'basilisk' && o.basiRule))) {
          if (ph === 'wave') lastAbs = obs.enemies.reduce((t, e) => t + Math.max(0, e.hp), 0);
          const H = tableHP(obs.wave, waveK(obs.wave)) * (info.cfg.bossHpMul || 8) + (ph === 'intro' ? lastAbs : 0);
          const T = nb.type === 'hacker' ? 5 : 10; // ハッキングが効くまで5秒／バジリスクは10秒で倒せれば気にしない
          const PC = Object.keys(PCr(obs)).map(Number), both3 = PC.length && PC.every(c => obs.board[c] && obs.board[c].type === 'combo' && !obs.board[c].sealed && obs.board[c].pips >= 3);
          if (stF(obs) * T >= H) hbMode = nb.type + ':pen';
          else hbMode = nb.type + (both3 ? ':full' : ':aim');
          if (nb.type === 'hacker') knReserve = Math.max(knReserve, 4); // SPを召喚4回分残す
          if (hbMode === 'basilisk:full') saveSP = true; // 両方のクリマスに3以上が乗っても10秒で倒せない：動きを止めてSPを溜める
        }
        // アイテン戦：ハッキングされたコンボのハッキング時火力の合計が、ほかの盤面の火力を超えたら、そのコンボを合成する手を打つ
        if (o.hackRule && obs.enemies.some(e => e.kind === 'boss' && e.bossType === 'hacker')) {
          const S = st(obs), A = Aof(obs.combo, S), cr = PCr(obs); let Fh = 0, Fo = 0;
          obs.board.forEach((d, i) => { if (!d || d.type !== 'combo' || d.sealed) return; const c = 0.05 + (cr[i] || 0), f = d.pips / 1.2 * A * ((1 - c) + c * CD); if (d.hacked) Fh += f; else Fo += f; });
          if (Fh > Fo) hackOnly = true;
          hbMode = hbMode || 'hacker:boss';
        } }
      if (postKn) { hbMode = null; hackOnly = false; saveSP = false; knMode = null; knReserve = 0; } // ナイト・マジシャンの復帰中は、ほかのボス対策を止める（復帰が最優先）
      if (saveSP) return null;
      // ---- レオン・マジシャン ----
      let lm = null; // { type, r（単体火力×T÷HP）, H, T, tl（ボスまでの秒）}
      { const ph = obs.phase, nb = obs.nextBoss;
        if (nb && (ph === 'wave' || ph === 'intro') && obs.wave >= 8 && ((nb.type === 'leon' && o.leonRule) || (nb.type === 'magician' && o.magRule))) {
          if (ph === 'wave') lastAbs = obs.enemies.reduce((t, e) => t + Math.max(0, e.hp), 0);
          const H = tableHP(obs.wave, waveK(obs.wave)) * (info.cfg.bossHpMul || 8) + (ph === 'intro' ? lastAbs : 0);
          const T = nb.type === 'leon' ? 2 : 4; // レオンは咆哮まで2秒、マジシャンはメテオ着弾まで4秒
          lm = { type: nb.type, H, T, r: stF(obs) * T / H, tl: ph === 'wave' ? obs.timeLeft : 0 };
          knReserve = Math.max(knReserve, nb.type === 'leon' ? 5 : o.magRes); // レオン：召喚5回分／マジシャン：7回分を残す
          lm.tight = lm.r >= 1 && lm.r < o.lmTight; // 今ギリギリ貫通火力（実際のHPは吸収で約1.12倍になる）
          lm.mg30 = o.mag30 && nb.type === 'magician' && lm.tl <= 30 && zakoOk; // マジシャン：残り30秒からの動き
        }
        const mgE = obs.enemies.find(e => e.kind === 'boss' && e.bossType === 'magician' && !e.minion);
        if (mgE && o.magRule && obs.wave >= 8) { if (!mgSeen) { mgPend = false; mgLanded = false; } mgSeen = true;
          const pd = (obs.pending || []).some(q => q.kind === 'meteor'); if (pd) mgPend = true; else if (mgPend) mgLanded = true; // メテオの落下完了
          lm = { type: 'magician', boss: true, mg30: o.mag30 && !mgLanded, ban: !mgLanded }; }
        else if (mgSeen && !mgE) { mgSeen = false; postKn = true; } // マジシャンを倒した：ナイトの後と同じ動き
      }
      if (postKn) { lm = null; knReserve = 0; }
      // W8以降：雑魚処理火力が飽和点の1.2倍以上ある間は、SPを残す（W8で1回分、1ウェーブごとに1回ずつ増やし最大5回）。復帰の時は解除
      if (o.genRes && obs.wave >= 8 && !postKn && zakoR >= 1.2) knReserve = Math.max(knReserve, Math.min(5, obs.wave - 7));
      // レオン：ボス10秒前から召喚と合成を止め、出目1コンボを合成できる手だけ打つ（咆哮で出目1は消える）
      if (lm && lm.type === 'leon' && (lm.tl <= 10)) {
        if (ctl.dragging || ctl.actReadyIn > 0 || lm.tight) return null;
        const pk = obs.legal.acts.find(a => a.result === 'merge' && [a.from, a.to].some(i => obs.board[i].type === 'combo' && obs.board[i].pips === 1));
        return pk ? { ops: [{ op: 'act', from: pk.from, to: pk.to, fromId: obs.board[pk.from].id, toId: obs.board[pk.to].id, expect: 'merge' }], more: true, note: 'レオン前：出目1コンボを合成' } : null;
      }
      // マジシャン：メテオの予告マスに向かって合成する
      if (lm && lm.boss && o.magMeteor && (obs.pending || []).some(q => q.kind === 'meteor')) {
        if (!(ctl.dragging || ctl.actReadyIn > 0)) {
          const mc = obs.pending.filter(q => q.kind === 'meteor').flatMap(q => q.cells).find(c => obs.board[c]);
          if (mc != null) { const td = obs.board[mc];
            let hs = -1, hp = 0, hf = -1; obs.board.forEach((d, i) => { if (!d || d.type !== 'scope' || d.sealed || i === mc) return; // 0：盤面の最高出目のスコープは使わない（狙われているスコープを除いて見る。同じ出目なら火力の高い方）
              let f = 0; for (const j of NB[i]) { const q = obs.board[j]; if (q && q.type === 'combo' && !q.sealed) f += q.pips * d.pips; }
              if (d.pips > hp || (d.pips === hp && f > hf)) { hp = d.pips; hf = f; hs = i; } });
            const L = obs.legal.acts.filter(x => x.from !== hs && x.to !== hs);
            const go = (a, nt) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note: nt });
            let a = L.find(x => x.result === 'merge' && x.to === mc); if (a) return go(a, 'メテオの予告マスへ合成');
            a = L.find(x => x.result === 'copy' && x.to === mc); if (a) return go(a, 'メテオの予告マス：ジョーカーで相手を作る'); // ジョーカーは2手かかる適応
            if (td.pips <= 5) for (let q = td.pips - 1; q >= 1; q--) { a = L.find(x => x.result === 'merge' && x.from !== mc && x.to !== mc && obs.board[x.from].pips === q); if (a) return go(a, `メテオの予告マス：出目${q}同士を合成`); }
            if (obs.legal.summon && !(ctl.summonReadyIn > 0)) return { ops: [{ op: 'summon' }], more: true, note: 'メテオの予告マス：召喚してから' }; } } }
      // マジシャン残り30秒〜：出目1に召喚がなく、適応とジョーカーを使えば出目1が全て合成できるなら、召喚をやめる
      let mgNoSummon = false;
      if (lm && lm.mg30) { const c1 = {}; let y = 0, sum1 = false;
        for (const d of obs.board) { if (!d || d.pips !== 1) continue; if (d.type === 'summon') sum1 = true; if (d.type === 'adaptive' || d.type === 'joker') y++; else c1[d.type] = (c1[d.type] || 0) + 1; }
        const odd = Object.values(c1).reduce((t, v) => t + v % 2, 0);
        if (!sum1 && y >= odd && (y - odd) % 2 === 0) mgNoSummon = true; }
      // ナイトの演出時（貫通不可）：出目4以下のコンボを全て合成。合成するたびに召喚する
      if (knIntro) {
        if (obs.legal.summon && !(ctl.summonReadyIn > 0)) return { ops: [{ op: 'summon' }], more: true };
        if (ctl.dragging || ctl.actReadyIn > 0) return null;
        let pk = null, pr = -1; const cr0 = PCr(obs), pcs0 = Object.keys(cr0).map(Number).filter(c => obs.board[c] && obs.board[c].type === 'combo' && !obs.board[c].sealed && obs.board[c].pips >= 2);
        const mx0 = pcs0.length ? Math.max(...pcs0.map(c => obs.board[c].pips)) : 0, lk = c => pcs0.includes(c) && obs.board[c].pips === mx0; // クリマスの守り（一番高いコンボ）は外さない
        for (const a of obs.legal.acts) { if (a.result !== 'merge' || lk(a.from) || lk(a.to)) continue; const x = obs.board[a.from], y = obs.board[a.to];
          if (!((x.type === 'combo' && x.pips <= 4) || (y.type === 'combo' && y.pips <= 4))) continue;
          const r = (x.type === 'combo' && y.type === 'combo' ? 2 : 1) + (7 - x.pips) * 0.01; if (r > pr) { pr = r; pk = a; } }
        if (pk) return { ops: [{ op: 'act', from: pk.from, to: pk.to, fromId: obs.board[pk.from].id, toId: obs.board[pk.to].id, expect: 'merge' }], more: true, note: 'ナイト演出：出目4以下のコンボを合成' };
        return null;
      }
      // 1) PU
      while (pi < o.puPlan.length) {
        const [pw, type, lv] = o.puPlan[pi]; const d = obs.deck.find(x => x.type === type);
        if (!d || d.lv >= lv || d.puCost == null) { pi++; continue; }
        if (obs.wave < pw) break;
        if (obs.sp - d.puCost >= (knReserve ? costN(obs, 0, knReserve) : 0)) return { ops: [{ op: 'powerUp', type }], more: true, note: `PU ${type}→${d.lv + 1}` };
        break;
      }
      // 2) 召喚
      if (obs.legal.summon && !(ctl.summonReadyIn > 0) && !mgNoSummon) return { ops: [{ op: 'summon' }], more: true };
      if (ctl.dragging || ctl.actReadyIn > 0) return null;
      if (o.w1Copy && obs.wave <= 1) { const a = obs.legal.acts.find(x => x.result === 'copy' && obs.board[x.from].type === 'joker' && obs.board[x.to].type === 'combo'); // W1：ジョーカーはすぐコンボをコピー
        if (a) return { ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: 'copy' }], more: true, note: 'W1：ジョーカーでコンボをコピー' }; }
      const b = obs.board.map(d => d ? { type: d.type, pips: d.pips, sealed: !!d.sealed, hacked: !!d.hacked } : null);
      const occ = b.filter(Boolean).length;
      if (occ === 15) filledOnce = true;
      const early = o.earlyMode && !filledOnce;               // 盤面が一度も埋まっていない：効率最大の手だけ
      if (o.earlyMode && filledOnce && occ < 15) return null; // 一度埋まった後は、埋まっていなければ何も打たない
      const notFull = !o.earlyMode && occ < 15 && occ < o.fillMin; // 埋まっていない：freeKeys の手だけ打つ
      const lowWait = o.lowMode === 'share' && occ < 15; // 仮：余剰がないなら、埋まるまで合成しない（下で判定）
      const c1 = obs.board.filter(d => d && d.type === 'combo' && d.pips === 1 && !d.sealed).length;
      const acts = obs.legal.acts.filter(a => (a.result === 'merge' || a.result === 'copy')
        && (!early || (o.earlyKeys.includes(key(a.result === 'copy', obs.board[a.from].type, obs.board[a.to].type))
          && !(a.result === 'merge' && obs.board[a.from].pips === 1 && c1 - [obs.board[a.from], obs.board[a.to]].filter(d => d.type === 'combo').length <= 0)
          && !(o.earlyScope1 && a.result === 'merge' && obs.board[a.from].pips >= 2 && (obs.board[a.from].type === 'scope' || obs.board[a.to].type === 'scope'))))
        && (!notFull || (o.freeKeys.includes(key(a.result === 'copy', obs.board[a.from].type, obs.board[a.to].type))
          && !(o.a1Only && key(a.result === 'copy', obs.board[a.from].type, obs.board[a.to].type) === 'A+combo' && obs.board[a.from].pips > 1))));
      // 出目星（出目7）を作る合成は、一旦禁止（あとで条件付きの禁止に作り直す）
      if (o.noStar) for (let k = acts.length - 1; k >= 0; k--) if (acts[k].result === 'merge' && obs.board[acts[k].from].pips >= 6) acts.splice(k, 1);
      // 楽園マスの規則（ユーザー指定）
      if (o.paraRule) { const PC = ((obs.field && obs.field.paradise) || []).map(x => x.cell), w0 = obs.wave;
        const pc = PC.map(c => b[c]).filter(d => d && d.type === 'combo' && !d.sealed && d.pips >= 2);
        const mx = pc.length ? Math.max(...pc.map(d => d.pips)) : 0;
        const locked = c => mx > 0 && b[c] && b[c].type === 'combo' && !b[c].sealed && b[c].pips === mx; // 楽園マスで出目が最も高いコンボ（2以上）は動かさない
        const thr = knRec === 2 ? 4 : w0 <= 4 ? 2 : 3; // W2〜4：2以下は楽園マス側へ・3以上は外す側へ ／ W5〜：3以下は楽園マス側へ・4以上は外す側へ
        const okEnd = (a, c, isFrom) => { const d = obs.board[c]; if (!d) return true;
          const isCopy = a.result === 'copy', tgt = obs.board[a.to];
          if (locked(c)) return isCopy && !isFrom;
          if (w0 <= 1) { if (d.type !== 'scope' && d.pips <= 2) return isCopy && isFrom && tgt.type === 'combo'; return true; } // W1：スコープ以外の出目1・2は残す（ジョーカーのコンボコピーだけ）
          if (isCopy) return !isFrom || tgt.type === 'combo';
          return d.pips <= thr ? !isFrom : isFrom; };
        for (let k = acts.length - 1; k >= 0; k--) { const a = acts[k];
          if ((PC.includes(a.from) && !okEnd(a, a.from, true)) || (PC.includes(a.to) && !okEnd(a, a.to, false))) acts.splice(k, 1); } }
      if (lm && lm.type === 'magician' && o.magBan && lm.ban !== false) { // 出目5以上を合成しない。出目4以上の適応・ジョーカーは使わない
        for (let k = acts.length - 1; k >= 0; k--) { const a = acts[k], x = obs.board[a.from], y = obs.board[a.to];
          if (x.pips >= 5 || (x.pips >= 4 && (['adaptive', 'joker'].includes(x.type) || (a.result === 'merge' && ['adaptive', 'joker'].includes(y.type))))) acts.splice(k, 1); }
      } if (lm && lm.type === 'magician' && lm.mg30) { { const cnt = (t, p) => obs.board.filter(d => d && d.type === t && d.pips === p).length; // 召喚は合成しない。出目3以下はお互いで合成し、余りにジョーカーと適応
          for (let k = acts.length - 1; k >= 0; k--) { const a = acts[k], x = obs.board[a.from], y = obs.board[a.to], AJ = d => d.type === 'adaptive' || d.type === 'joker';
            const ok = x.pips <= 3 && x.type !== 'summon' && y.type !== 'summon' && (a.result === 'merge' && x.type === y.type && !AJ(x) ? true
              : (AJ(x) !== AJ(y) || a.result === 'copy') && (() => { const t = a.result === 'copy' ? y : (AJ(x) ? y : x); return !AJ(t) && cnt(t.type, t.pips) % 2 === 1; })());
            if (!ok) acts.splice(k, 1); } } }
      if (hbMode && hbMode.startsWith('hacker')) for (let k = acts.length - 1; k >= 0; k--) if (acts[k].result === 'merge' && obs.board[acts[k].from].pips >= 6) acts.splice(k, 1); // アイテン：出目星を作らない
      if (hbMode === 'hacker:aim' || hbMode === 'basilisk:aim') { const PC = Object.keys(PCr(obs)).map(Number); // 貫通火力が足りない：効率最大の手以外は楽園マスが関わる合成を優先
        const inv = acts.filter(a => PC.includes(a.from) || PC.includes(a.to));
        if (inv.length) { const keep = acts.filter(a => inv.includes(a) || o.earlyKeys.includes(key(a.result === 'copy', obs.board[a.from].type, obs.board[a.to].type))); acts.length = 0; acts.push(...keep); } }
      if (hackOnly) { const hk = acts.filter(a => a.result === 'merge' && [a.from, a.to].some(i => obs.board[i].type === 'combo' && obs.board[i].hacked)); if (hk.length) { acts.length = 0; acts.push(...hk); } }
      if (knMode) { const PC = Object.keys(PCr(obs)).map(Number), nS = canN(obs);
        for (let k = acts.length - 1; k >= 0; k--) { const a = acts[k], x = obs.board[a.from], y = obs.board[a.to];
          if (a.result !== 'merge') continue;
          if (x.pips >= 6) { acts.splice(k, 1); continue; } // 出目6同士の合成はしない
          if (knMode === 'nopen' && ((x.type === 'summon' && x.pips >= 3) || (y.type === 'summon' && y.pips >= 3))) { acts.splice(k, 1); continue; } // 出目3以上の召喚を合成しない
          if (knMode === 'nopen' && x.type === 'scope' && y.type === 'scope' && nS <= 7) { acts.splice(k, 1); continue; } } // 召喚可能回数7回を上回るまでスコープ同士もしない
        if (knMode === 'aim' && !PC.every(c => obs.board[c] && obs.board[c].type === 'combo' && obs.board[c].pips >= 3)) {
          const inv = acts.filter(a => PC.includes(a.from) || PC.includes(a.to));
          if (inv.length) { const keep = acts.filter(a => inv.includes(a) || o.earlyKeys.includes(key(a.result === 'copy', obs.board[a.from].type, obs.board[a.to].type)));
            acts.length = 0; acts.push(...keep); } } }
      // ナイトを1・2回受けた：クリマスを含む合成を最優先（出目3以上のコンボを乗せる）
      if (knRec) { const PC = Object.keys(PCr(obs)).map(Number); let pk = null, pr = -Infinity;
        for (const a of acts) { if (a.result !== 'merge' || !(PC.includes(a.from) || PC.includes(a.to))) continue;
          const x = obs.board[a.from], r = (PC.includes(a.to) ? 10 : 0) + x.pips - 0.1 * lossOf(false, x, obs.board[a.to], x.pips); if (r > pr) { pr = r; pk = a; } }
        if (pk) return { ops: [{ op: 'act', from: pk.from, to: pk.to, fromId: obs.board[pk.from].id, toId: obs.board[pk.to].id, expect: 'merge' }], more: true, note: `ナイト${knCast}回目の後：クリマスを含む合成` }; }
      if (knReserve && obs.sp < costN(obs, 0, knReserve + 1)) for (let k = acts.length - 1; k >= 0; k--) if (acts[k].result === 'merge') acts.splice(k, 1); // SPを残す：止めるのは合成（召喚は止めない。盤面を欠けさせない）
      if (!acts.length) return null;
      // W1：楽園マスの出目1スコープに向かって、ほかの出目1スコープを合成して潰す（楽園マスに別のダイスが出る）
      if ((o.paraRule ? obs.wave <= 1 : early) && o.paraCrush) { const PC = ((obs.field && obs.field.paradise) || []).map(x => x.cell);
        let bestA = null, bl = Infinity;
        for (const a of acts) { if (a.result !== 'merge' || !PC.includes(a.to) || PC.includes(a.from)) continue; // ほかの出目1スコープを、楽園マスの出目1スコープに向かって合成
          const f = obs.board[a.from], t = obs.board[a.to]; if (f.type !== 'scope' || t.type !== 'scope' || f.pips !== 1) continue;
          let l = 0; for (const j of NB[a.from]) { const q = b[j]; if (q && q.type === 'combo') l += q.pips; } // 動かすスコープが受け持つコンボが少ないほうを選ぶ
          if (l < bl) { bl = l; bestA = a; } }
        if (bestA) return { ops: [{ op: 'act', from: bestA.from, to: bestA.to, fromId: obs.board[bestA.from].id, toId: obs.board[bestA.to].id, expect: 'merge' }], more: true, note: '楽園マスの出目1スコープを潰す' }; }
      // ---- 火力と余裕 ----
      const S = st(obs), n0 = obs.combo, w = obs.wave;
      { const Wt = b.reduce((t, d) => t + (d ? Math.pow(2, d.pips - 1) : 0), 0);
        lowT = o.lowSmooth ? Math.min(1, Wt / o.lowSmooth) : 0;
        if (o.lowSmooth) { const t = lowT; // 総数0で従来どおり、100で半分、200で最小値
          cwk = [0, 1 - (1 - o.minC1) * t, 1 - (1 - o.minC2) * t, 1, 1, 1, 1, 1]; swk = [0, 1 - (1 - o.minS1) * t, 1, 1, 1, 1, 1, 1]; }
        else { cwk = o.lowCombo && Wt > o.lowComboW ? [0, o.lowCombo[0], o.lowCombo[1], 1, 1, 1, 1, 1] : [0, 1, 1, 1, 1, 1, 1, 1]; swk = [0, 1, 1, 1, 1, 1, 1, 1]; } }
      const nE = Math.max(obs.enemies.length, o.eAssume);
      let H;
      if (obs.phase === 'wave') { const el = waveT(w) - (obs.timeLeft || 0) + o.lookAhead; H = el < waveT(w) ? tableHP(w, Math.floor(el / waveDt(w)) + 1) : tableHP(w + 1, 1); }
      else H = tableHP(w + 1, 1);
      const lam = 2 + 1 / waveDt(w);
      const backlog = obs.enemies.filter(e => !e.bossLike).reduce((s, e) => s + Math.max(0, e.hp), 0) / Math.max(obs.front && obs.front.eta != null ? obs.front.eta : 10, 2);
      const need = lam * H + backlog;
      const SM = o.guardMode === 'scope';
      const K5 = (1 - 0.5) + 0.5 * CD;
      mainM = o.mainEta ? o.mainEta * ((1 - 0.05) + 0.05 * CD) / (S.p * K5) : 0; // 本体の弾：会心5%・効率η ÷ 追加弾1発（確率p・会心50%）
      const hitV = n => { const A = Aof(n, S); return o.capH ? 0.5 * Math.min(A, H) + 0.5 * Math.min(A * CD, H) : A * K5; }; // 追加弾1発（会心50%）。capH：1発は雑魚1体のHPで頭打ち
      const Freal = (bb, n) => hitV(n) * S.p / 1.2 * valV(bb);
      const F0 = SM ? Freal(b, n0) : fire(b, n0, S, H, nE);
      const FP = (bb, n, sk) => o.potOn ? hitV(n) * S.p / 1.2 * potV(bb, sk) : 0, F0p = F0 + FP(b, n0); // 存在価値を足した火力（守りの判断用）
      const X = F0 - need * (1 + o.safety);
      zakoOk = F0 >= need; zakoR = need > 0 ? F0 / need : 99;
      // ナイトの後：雑魚処理火力が飽和点（必要火力）を下回っている間、召喚と適応を合成して、高いスコープ（なければ高いコンボ）の隣を狙う
      if (postKn) { if (F0 >= need * o.recEnd) postKn = false; else {
        let pk = null, pr = 16;
        for (const a of acts) { if (a.result !== 'copy') continue; const y = obs.board[a.to], i = a.from; let m = 0; // ジョーカーで スコープ×コンボ＞16 の隣接
          for (const j of NB[i]) { const q = obs.board[j]; if (!q || q.sealed) continue;
            if (y.type === 'combo' && q.type === 'scope') m = Math.max(m, q.pips * y.pips); if (y.type === 'scope' && q.type === 'combo') m = Math.max(m, q.pips * y.pips); }
          if (m > pr) { pr = m; pk = a; } }
        if (!pk) { let anc = -1, ap = 0; obs.board.forEach((d, i) => { if (d && d.type === 'scope' && !d.sealed && d.pips >= 4 && d.pips > ap) { ap = d.pips; anc = i; } });
          if (anc < 0) obs.board.forEach((d, i) => { if (d && d.type === 'combo' && !d.sealed && d.pips > ap) { ap = d.pips; anc = i; } });
          let best = -Infinity;
          for (const a of acts) { if (a.result !== 'merge') continue; const t = [obs.board[a.from].type, obs.board[a.to].type];
            if (!t.includes('summon') || !t.every(x => x === 'summon' || x === 'adaptive')) continue;
            const r = (anc >= 0 && NB[anc].includes(a.to) ? 10 : 0) - obs.board[a.from].pips * 0.01; if (r > best) { best = r; pk = a; } } }
        if (pk) return { ops: [{ op: 'act', from: pk.from, to: pk.to, fromId: obs.board[pk.from].id, toId: obs.board[pk.to].id, expect: pk.result }], more: true, note: 'ナイトの後：雑魚処理火力を戻す' }; } }
      if (lm && !lm.boss && !lm.mg30 && (lm.type === 'leon' || o.magRules)) {
        const go = (a, nt) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note: nt });
        const Wtot = b.reduce((t, d) => t + (d ? Math.pow(2, d.pips - 1) : 0), 0);
        if (lm.type === 'magician' && X > 0 && lm.r >= 0.9 && lm.r <= 1.0) return null; // マジシャン：単体火力×4秒÷HPが0.9〜1.0なら合成しない
        const rules = lm.type === 'leon' ? lm.r >= 1 : (X > 0 && lm.r > 1);
        if (lm.type === 'magician' && X <= 0 && lm.r < 1 && Wtot <= 350) { const PC = Object.keys(PCr(obs)).map(Number); // 余裕がない：貫通を目指す
          if (!PC.every(c => obs.board[c] && obs.board[c].type === 'combo' && obs.board[c].pips >= 3)) { const inv = acts.filter(a => PC.includes(a.from) || PC.includes(a.to));
            if (inv.length) { const keep = acts.filter(a => inv.includes(a) || o.earlyKeys.includes(key(a.result === 'copy', obs.board[a.from].type, obs.board[a.to].type))); acts.length = 0; acts.push(...keep); } } }
        if (rules) {
          if (lm.type === 'leon' && lm.tight) return null; // 1：ギリギリ貫通火力なら、動きを止めてコンボ数を増やさない
          const S2 = st(obs), A2 = Aof(obs.combo, S2), cr = PCr(obs), Fs = stF(obs);
          for (const c of Object.keys(cr).map(Number)) { const d = obs.board[c]; if (!d || d.type !== 'combo' || d.sealed || d.pips > 3) continue; // 2：クリマスの出目3以下のコンボをどかすと貫通を下回るなら、どかす
            const cc = 0.05 + cr[c], fc = d.pips / 1.2 * A2 * ((1 - cc) + cc * CD);
            if ((Fs - fc) * lm.T < lm.H) { const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === c); if (a) return go(a, `${lm.type === 'leon' ? 'レオン' : 'マジシャン'}：クリマスのコンボをどかして受ける`); } }
          if (lm.tl <= 15 && F0 >= need) { let pk = null, low = Infinity; // 3：雑魚処理の出目3以下のコンボを合成して、飽和点を下回らせる（雑魚を溢れさせてボスのHPを増やす）
            for (const a of obs.legal.acts) { if (a.result !== 'merge') continue; const x = b[a.from], y = b[a.to]; if (![x, y].some(d => d.type === 'combo' && d.pips <= 3)) continue;
              const bb = b.slice(); bb[a.from] = null; bb[a.to] = null; const f = Freal(bb, n0 + 1); if (f < need && f < low) { low = f; pk = a; } }
            if (pk) return go(pk, `${lm.type === 'leon' ? 'レオン' : 'マジシャン'}：雑魚を溢れさせてボスのHPを増やす`); } } }
      if (lowWait && X <= 0) return null;
      const g = new Array(15).fill(0);
      const cI = new Array(15).fill(0);
      if (SM) for (let i = 0; i < 15; i++) { if (!b[i]) continue; const bb = b.slice(); bb[i] = null; cI[i] = Math.max(0, F0 - Freal(bb, n0)); }
      if (o.keepHub || o.keepSpread) { ownShare = {}; const mm = mainM; mainM = 0; const Vb = valV(b); mainM = mm; if (Vb > 0) for (let i = 0; i < 15; i++) { const d = b[i]; if (!d || d.type !== 'combo' || d.sealed) continue; const ow = ownerOf(b, i); if (ow >= 0) ownShare[ow] = (ownShare[ow] || 0) + cw(d) * sw(b[ow]) / Vb; } }
      const dens = new Array(15).fill(1);
      const modOn = obs.wave >= o.modFromWave;
      if (SM && o.densB && modOn) {
        const P = {}, N = {}; let Vt = 0, Nt = 0;
        for (let i = 0; i < 15; i++) { const d = b[i]; if (!d || d.type !== 'combo' || d.sealed) continue; const ow = ownerOf(b, i); if (ow < 0) continue;
          const pt = cw(d) * sw(b[ow]); P[ow] = (P[ow] || 0) + pt; N[ow] = (N[ow] || 1) + 1; Vt += pt; }
        for (const k in N) Nt += N[k];
        for (const k in P) { const de = (P[k] / Vt) / (N[k] / Nt), bk = o.densShare ? o.densB * Math.pow(P[k] / Vt, o.densGam) : o.densB, _l = o.bLog && o.bLog.push(P[k] / Vt), f = 1 + bk * Math.max(0, de - 1); // densShare：β＝最大値×(まとまりの点÷全体) dens[+k] = f;
          for (let i = 0; i < 15; i++) if (b[i] && b[i].type === 'combo' && ownerOf(b, i) === +k) dens[i] = f; }
      }
      if (o.guard && !SM) for (let i = 0; i < 15; i++) {
        if (!b[i]) continue;
        const bb = b.slice(); bb[i] = null; const c = F0 - fire(bb, n0, S, H, nE);
        if (c <= 0) continue;
        if (X > 0) g[i] = Math.min(1, Math.pow(c / X, o.gPow));
        else if (o.lowMode === 'share') g[i] = Math.min(0.99, Math.pow(c / Math.max(F0, 1e-9), 1) * o.lowK); // 仮：余剰がないときは火力の割合で罰点（禁止はしない）
        else g[i] = 0;
      }
      // ---- 被せる項の材料 ----
      let wP = {}, Gc = 0, Mw = 0;
      if (o.blend) {
        const f = {};
        for (let k = 2; k <= 6; k++) {
          const cnt = {}; let any = false;
          for (const d of b) if (d && d.pips === k) { cnt[d.type] = (cnt[d.type] || 0) + 1; any = true; }
          if (!any) continue;
          f[k] = ['scope', 'combo', 'summon'].reduce((s, t) => s + ((cnt[t] || 0) % 2), 0) * Math.pow(2, k - 1);
        }
        const vals = [...new Set(Object.values(f).filter(v => v > 0))].sort((a, c) => c - a);
        for (const k in f) wP[k] = f[k] > 0 ? Math.pow(0.5, vals.indexOf(f[k])) : 0;
        // 広さ E
        const best = new Array(15).fill(null);
        for (const a of acts) { const x = b[a.from], y = b[a.to]; const l = lossOf(a.result === 'copy', x, y, x.pips);
          for (const i of [a.from, a.to]) if (best[i] == null || l < best[i]) best[i] = l; }
        let E = 15 - occ;
        for (let i = 0; i < 15; i++) if (b[i]) E += 1 - (best[i] == null ? 0.1 : Math.min(best[i], 0.1)) - PIPPEN[b[i].pips] - o.guardSub * g[i];
        if (o.firePen) { // 火力を受け持つマスを実質使えないマスとして E から引く
          const V0 = valV(b);
          if (V0 > 0) {
            const fr = [];
            for (let i = 0; i < 15; i++) { if (!b[i] || (b[i].type !== 'combo' && b[i].type !== 'scope')) continue;
              const bb = b.slice(); bb[i] = null; const l = Math.max(0, V0 - valVown(b, bb, b[i].type === 'scope' ? [i] : [], 0.5)); if (l > 0) fr.push(l / V0); }
            const tot = fr.reduce((t, x) => t + x, 0);
            let pen = 0;
            if (o.firePen === 2) { const mean = tot / fr.length; for (const x of fr) pen += Math.min(1, Math.pow(x / mean, 2)); } // 平均より多く受け持つマスほど1マス丸ごと使えない扱い
            else for (const x of fr) { const v = 10 * x / tot; pen += v * v / 100; }
            E -= pen - 0.8 * o.penAvg;
            if (o.penLog) o.penLog.push(pen);
          }
        }
        Gc = E <= 5 ? 1 : E >= 10 ? 0 : Math.pow(0.5, E - 5);
        const W = b.reduce((s, d) => s + (d ? Math.pow(2, d.pips - 1) : 0), 0);
        Mw = W >= 350 ? 1 : Math.pow(W / 350, 7);
      }
      const cntOf = (t, p) => b.filter(d => d && d.type === t && d.pips === p).length;
      const bonus3 = (copy, x, y, p) => {
        if (!copy && x.type === y.type && (x.type === 'summon' || (x.type === 'scope' && o.ssBonus))) return 2.0 + (p >= 3 && x.type === 'scope' ? 0.005 : 0);
        let tok = null, other = null;
        if (copy) { tok = x; other = y; }
        else if ((x.type === 'adaptive') !== (y.type === 'adaptive') && x.type !== 'joker' && y.type !== 'joker') { tok = x.type === 'adaptive' ? x : y; other = tok === x ? y : x; }
        if (tok && ['combo', 'summon', 'scope'].includes(other.type) && cntOf(other.type, p) % 2 === 1) {
          const pri = p <= 2 ? { combo: 3, summon: 2, scope: 1 } : { combo: 3, scope: 2, summon: 1 };
          return 1.5 + pri[other.type] * 0.01 + (tok.type === 'adaptive' ? 0.005 : 0);
        }
        return 0;
      };
      // ---- ボス火力（ふだんの評価。ナイト以外のボス）----
      let bw = 0, Fb0 = 0, needBo = 1, XB = 0; const crB = PCr(obs);
      const FbOf = (bb, n) => { const A = Aof(n, S); let F = 0; for (let i = 0; i < 15; i++) { const d = bb[i]; if (!d || d.type !== 'combo' || d.sealed) continue; const c = 0.05 + (crB[i] || 0); F += (d.hacked ? -1 : 1) * d.pips / 1.2 * A * ((1 - c) + c * CD); } return F; };
      if (o.bossFire && obs.phase === 'wave' && obs.nextBoss && obs.nextBoss.type !== 'knight' && !postKn) {
        const T = waveT(w), el = T - (obs.timeLeft || 0);
        bw = o.bossWMin + (1 - o.bossWMin) * Math.max(0, Math.min(1, el / T)); // ウェーブの始めは0.3、ボス出現で1
        const HB = tableHP(w, waveK(w)) * (info.cfg.bossHpMul || 8) + obs.enemies.reduce((t, e) => t + Math.max(0, e.hp), 0);
        needBo = HB / (TRACKL / 0.6 * 0.8) * ((obs.nextBoss.type === 'leon' || obs.nextBoss.type === 'magician') ? 0.5 : 1); // ゴールまでの秒×0.8で倒す。レオン・マジシャンは受けたいので半分
        Fb0 = FbOf(b, n0); XB = Fb0 - needBo; }
      // ---- 点数 ----
      let bestA = null, bestS = -Infinity, s0pen = 0; const cand = [];
      for (const a of acts) {
        const copy = a.result === 'copy', x = b[a.from], y = b[a.to], p = x.pips;
        const used = copy ? [a.from] : [a.from, a.to];
        if (!SM && used.some(i => g[i] >= 1)) continue; // 使うと必要火力を割る：打たない
        let dF = 0;
        if (SM) {
          let ev = 0;
          if (copy) { const bb = b.slice(); bb[a.from] = { type: y.type, pips: x.pips }; ev = Freal(bb, n0) + FP(bb, n0, o.potNew ? -1 : a.from); }
          else {
            const dn = (x.type === 'combo' || y.type === 'combo') ? 1 : 0, sc = x.type === 'scope' || y.type === 'scope';
            for (const t of T) { const bb = b.slice(); bb[a.from] = null; bb[a.to] = (sc && t === 'scope') ? NOFIRE : { type: t, pips: x.pips + 1 };
              ev += (o.ownLoss && modOn ? hitV(n0 + dn) * S.p / 1.2 * valVown(b, bb, [a.from, a.to].filter(i => b[i].type === 'scope')) : Freal(bb, n0 + dn)) + FP(bb, n0, o.potNew ? -1 : a.to); }
            ev /= 5;
          }
          dF = ev - F0p;
          if (dF < 0 && o.guard) {
            const share = used.reduce((t, i) => t + cI[i], 0) / Math.max(F0, 1e-9);
            const Lm = -dF * (o.densB && modOn ? Math.max(...used.map(i => dens[i])) : (1 + o.conc * share));
            if (X <= 0) { if (-dF >= o.noMarginCut * F0p) continue; s0pen = o.kG * Math.pow(Lm / (o.noMarginCut * F0p), o.gPow); } // 余裕がない：火力が2割以上減る手は打たない（打開策は打てるように）
            else { if (Lm >= X) continue; s0pen = o.kG * Math.pow(Lm / X, o.gPow); } // 余裕を超えて減る手は打たない
          } else s0pen = 0;
        }
        let l = lossOf(copy, x, y, p);
        if (o.asLate && obs.wave >= 8 && p >= 3 && ['A+summon', 'J>summon'].includes(key(copy, x.type, y.type))) { // W8以降・盤面の総数を抑えるため：火力に余裕があるほど、出目3以上の 適応＋召喚・ジョーカー→召喚 の効率を下げる
          const m = need > 0 ? F0 / need : 99, t = Math.max(0, Math.min(1, (m - o.asLo) / (o.asHi - o.asLo)));      // 雑魚処理火力÷飽和点：1.2で0、2.0でいっぱい
          const tgt = L0['A+A'] + 0.05 * (p - 4) + (copy ? 0.1 : 0);                                             // 満タンで、出目4の適応＋召喚が適応＋適応に追いつく（出目3は若干上、5以上はさらに下）。ジョーカー→召喚は適応＋召喚より下
          l += (tgt - l) * t; }
        const k = key(copy, x.type, y.type);
        if (l > 0 && k !== 'combo+combo') {
          if (k === 'A+A') l *= PA[p]; else if (k === 'J+J') l *= PJ[p]; else if (k === 'A+J') l *= (PA[p] + PJ[p]) / 2;
          else if (copy) l *= PJ[p]; else l *= PA[p];
        }
        const lam = o.pipTie === 'wOnly' ? (wP[p] || 0) : o.pipTie === 'w' ? Math.min(1, Gc * Mw * (wP[p] || 0)) : o.pipTie === 'board' ? Math.min(1, Gc * Mw) : 0;
        const tie = (o.pipTie && l > 0) ? 0.01 * p * (2 * lam - 1) : -0.01 * p; // 効率最高の手は低い出目から。効率が下がる手は、w が大きいほど高い出目が上がる
        let s = -l + tie - (SM ? s0pen : 0);
        if (bw > 0) { let fb = 0; // 合成・コピーの後のボス火力（合成でできる種類は5通りの平均）
          if (copy) { const bb = b.slice(); bb[a.from] = { type: y.type, pips: x.pips }; fb = FbOf(bb, n0); }
          else { const dn = (x.type === 'combo' || y.type === 'combo') ? 1 : 0; for (const t of T) { const bb = b.slice(); bb[a.from] = null; bb[a.to] = { type: t, pips: x.pips + 1 }; fb += FbOf(bb, n0 + dn); } fb /= 5; }
          const LB = Fb0 - fb; if (LB > 0) s -= bw * o.kBoss * (XB > 0 ? LB / XB : LB / (o.noMarginCut * Math.max(Fb0, 1e-9))); } // ボス火力の罰点（禁止はしない）
        if (!copy) {
          const usedC = [x, y].filter(d => d.type === 'combo').length;
          if (usedC && cntOf('combo', p) - usedC <= 0) s -= (o.seedMode2 === 'B' ? (p === 1 ? o.seed1 : 0.6 * Math.pow(2, -(p - 1)) / 2) : o.seed1 * Math.pow(2, -(p - 1))) * (p <= 2 ? 1 + o.seedBoost * lowT : 1) * (lm && lm.type === 'leon' && p === 2 ? 1.5 : 1); // レオン：出目2コンボの種の価値を微上昇
        }
        if (o.blend) s += Gc * Mw * (wP[p] || 0) * bonus3(copy, x, y, p);
        if (!SM) s -= o.kG * used.reduce((t, i) => t + g[i], 0);
        let dsc = 0;
        if (SM && F0 > 0) dsc += o.dirEps * dF / F0;
        // 置き場所：合成でできるダイスの総数（2^出目）が 盤面の総数÷15 より大きければ、4角＞中央3つ以外＞中央3つ
        if (!copy && o.kPos) {
          const Wb = b.reduce((t, d) => t + (d ? Math.pow(2, d.pips - 1) : 0), 0);
          if (p + 1 >= o.posMinPips && Math.pow(2, p) > Wb / 15) dsc += o.kPos * POSR[a.to] * (o.posExp ? Math.pow(2, p + 1) / 128 : (p + 1) / 7);
        }
        if (!copy && o.posS) { const Wb = b.reduce((t, d) => t + (d ? Math.pow(2, d.pips - 1) : 0), 0); // 置き場所を組の選びにも効かせる（4角＋、中央3つ−）
          if (p + 1 >= o.posMinPips && Math.pow(2, p) > Wb / 15) s += o.posS * (POSR[a.to] - 1) * (p + 1) / 7; }
        // 向き：合成の結果を出すマスの期待火力
        if (!SM && !copy && o.dirEps && F0 > 0) {
          const dn = (x.type === 'combo' || y.type === 'combo') ? 1 : 0;
          let ev = 0;
          for (const t of T) { const bb = b.slice(); bb[a.from] = null; bb[a.to] = { type: t, pips: p + 1 }; ev += fire(bb, n0 + dn, S, H, nE); }
          s += o.dirEps * (ev / 5 - F0) / F0;
        }
        if (lm && lm.type === 'leon' && !copy && p >= 6) { let adj = 0; for (const j of NB[a.to]) if (b[j] && j !== a.from && (b[j].type === 'combo' || b[j].type === 'scope')) adj++; dsc += 10 * POSR[a.to] - adj; } // 出目星は 4角＞中央以外＞中央、なるべく隣接が少ない場所へ
        if (!o.twoStage) s += dsc;
        cand.push({ a, s, dsc, cls: (copy ? 'c' : 'm') + k + p });
        if (s > bestS) { bestS = s; bestA = a; }
      }
      if (!bestA) return null; // 打てる手がない：待つ
      if (o.twoStage) { // 組（同じ種類の手）をこれまでの式で選び、その中で向き・置き場所の点が最もよい手
        const best = {}; for (const c of cand) if (!(c.cls in best) || c.s > best[c.cls]) best[c.cls] = c.s;
        let bc = null; for (const k in best) if (bc == null || best[k] > best[bc]) bc = k;
        let pick = null; for (const c of cand) if (c.cls === bc && (!pick || c.dsc > pick.dsc || (c.dsc === pick.dsc && c.s > pick.s))) pick = c;
        bestA = pick.a;
      }
      return { ops: [{ op: 'act', from: bestA.from, to: bestA.to, fromId: obs.board[bestA.from].id, toId: obs.board[bestA.to].id, expect: bestA.result }], more: true };
    } };
  },
});
})();
