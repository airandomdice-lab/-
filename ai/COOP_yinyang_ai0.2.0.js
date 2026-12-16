// 協力陰陽AI（協力モード用・AI API v1）  RD.defineAgent('coop_yinyang', ...)
// デッキ前提：陰陽・養分・壊れた成長・成長・ジョーカー（伝説クラス11・壊れた成長は既定15・クリダメ2500%・神々の楽園）
// スイッチがないので、陰陽の位置は「召喚・合成の抽選」と「ジョーカーのコピー（その場で陰陽になる）」で作る。
// 練習モードでもエラーなく動くが、協力向けに調整しているので練習では弱い（序盤の火力が足りずW2で終わることが多い）。
//
// 考え方：盤面の値打ち V を決めて、打てる手（召喚・合成・コピー・養分・PU）ごとに、打ったあとの V の期待値を計算し、
//   いちばん上がる手を打つ（1手先読み。抽選は種類ごとの期待値）。
//   V ＝ 火力（いまの盤面の毎秒ダメージ）
//      ＋ wPot × 見込み（そろえる列の組のうち最良のもの：その組がそろったときの極の調和の火力 × 埋まり具合^potExp）
//      ＋ wFeed × 養分の見込み（同じ出目の陰陽に当てたときの火力の増え分）
//      ＋ 素材（そろえる組の外のダイスの出目。matBase^(出目−1)）
//   ・火力は陰陽（6.0.5：縦で×(1＋縦率)、横で間隔÷(1＋横率)、極の調和で×出目×10。6.5.0〜は×出目×そろった陰陽の数）、
//     会心はマスの会心率（楽園のマス）とクリダメから。ほかのダイスは小さく数える
//   ・列の組：行の組（1〜3行）×列の組（1〜5列）のうち、マスが maxCells 以下のもの（残りを作業場にする）。極の調和はその交点
//   ・埋まり具合：組のマスのうち陰陽の割合（空き・成長・壊れた成長は softW 個分）。出目7の養分・成長・壊れた成長が入る組は使わない（動かせない）
//   ・合成・養分でマスが空くときは、SPがあれば続けて召喚した場合の見込みも見る（sumAfter）
//   ・打つ手がないときは2手先まで読む（変わったマスを含む2手目。例：合成でジョーカーが出たら陰陽をコピー）（search2）
//   ・SPに余裕があり危なくないとき（rich）は、いまの火力の重みを下げ、先の形を重く見る
//   ・ボスの予告（メテオ・ハッキング）：予告されたダイスがそのまま残っていれば、メテオは消えた扱い、ハッキングは火力がマイナス（回復）
//     → 予告されたダイスを養分・合成・コピーで変えて避ける手が自然に選ばれる。ハッキングされたダイスも同じく変える手が選ばれる
//   ・PUは陰陽だけ。空きマスがあるときは召喚 puKeepSummons 回分のSPを残す
//
// 0.1.0（2026-12-04）最初の版
//   試験（協力・シミュレータ 8.1.0・バージョン既定 6.0.5・同じデッキと設定・シード1〜100）：到達ウェーブの平均±標準誤差／中央値
//     組み込み「標準」どうし                       15.8      ／ 18
//     協力陰陽AI＋相方は組み込み「標準」           52.2±2.1 ／ 59（ゲームオーバーの82%は相方の入口の敵）
//     協力陰陽AIどうし                             71.2±1.3 ／ 73（最高83。終わりはレオン・ナイト・スネークのウェーブが多い）
//   わかっている弱点：
//     ・盤面が陰陽で埋まると、SPが数万〜十万余っても打つ手がなくなる（後半の火力が伸びない）。
//       作業場を回す（churn）・rich の重みの変更・素材の重みの変更は、どれも誤差の範囲で効かなかった
//     ・ナイト（全ダイスの種類を変える）のあと、1秒に1手なので組み直しが間に合わない
//
// 0.2.0（2026-12-05）ユーザー指定の4点を入れた（シミュレータ 8.1.1 で試験）
//   ・W30まで（crossWave）：入口に近いクリマスを中心にした十字の7マスだけをそろえる組にし、残り8マスは自由マス。
//     この間は十字の行・列だけを列として数える（crossLines。自由マスの陰陽で列がそろっても火力に数えない）
//     入口に近いクリマス：自分の入口（協力は盤面の左下 (0,−0.8)）からマスの中心までの距離が短いほう
//   ・もう片方のクリマスに置いた陰陽は、そこを中心にした十字がそろっているとみなして極の調和として火力を数える（otherCrit）
//   ・出目4以上の陰陽どうしの合成は、合成後に陰陽になる確率を0として見る（ほかの4種類で割り振る）（yyHighMerge）
//   ・成長どうしの合成はしない（noGrowthMerge。2手読みでも打たない）
//   試験（自分どうし・シード1〜100）：0.1.0 70.3±1.3／中央値73 → 0.2.0 69.5±1.8／中央値77（差は誤差の範囲）
//            （相方「標準」・シード1〜100）：0.1.0 53.7±1.9／59 → 0.2.0 50.0±2.5／59（差は誤差の範囲）
//   途中で分かったこと（自分どうし・60試合の平均）：
//     ・十字の間に素材（自由マスの出目）の重みを残すと、召喚より合成を選んで盤面が空き、序盤に負ける（crossMat 0.3：58.9 → 0：69.7）
//     ・十字の間も自由マスの陰陽の列を火力に数えると、自由マスまで陰陽で埋めて、十字の中心が養分などでふさがったまま止まることがある。
//       十字の行・列だけを数えると良くなる（crossLines 切り 69.7 → 入り 73.6）
//     ・ほかの3点（otherCrit・yyHighMerge・noGrowthMerge）は、1つずつ切っても誤差の範囲（crossMat 0.3 のときに試した）
'use strict';
(() => {

RD.defineAgent('coop_yinyang', {
  name: '協力陰陽',
  desc: '協力モード用の陰陽AI（陰陽・養分・壊れた成長・成長・ジョーカー／神々の楽園）。打った後の盤面の値打ちの期待値で手を選ぶ',
  options: {
    wPot: 0.6,        // 見込みの重み
    potExp: 3,        // 埋まり具合の指数（大きいほど、そろう直前を重く見る）
    softW: 0.2,       // 空き・成長・壊れた成長を陰陽何個分と見るか
    maxCells: 12,     // 見込みで考える列の組のマスの数の上限（残りのマスを作業場にする。15で全面も考える）
    wFeed: 0.5,       // 養分の見込みの重み
    wMat: 0.3,        // 素材（そろえる組の外のダイスの出目）の重み（極の調和の1発あたりの火力が単位）
    matBase: 2.5,     // 素材の値打ち＝matBase^(出目−1)
    otherAtk: 30,     // 陰陽以外のダイスの火力（1発・出目1）
    hackW: 1.0,       // ハッキングされた火力をどれだけマイナスに見るか
    minGain: 0.002,   // 打つ手の最低の上がり幅（いまの V に対する割合）
    summonBias: 1.0,  // 召喚の上がり幅に掛ける値
    puBias: 1.0,      // PUの上がり幅に掛ける値
    puOnlyYinyang: true, // PUは陰陽だけ
    puKeepSummons: 3, // 空きマスがあるときは、PU後に召喚この回数分のSPを残す
    sumAfter: true,   // 合成・養分で空くマスに、続けて召喚する見込みも見る（SPがあるとき）
    sumAfterKeep: 1,  // そのとき残す召喚の回数分のSP
    search2: true,    // 打つ手がないとき2手先まで読む（変わったマスを含む2手目＋空いたマスへの召喚）
    search2Thr: 1,    // 2手読みの手を打つ上がり幅（minGain の何倍）
    // SPに余裕があり危なくないとき（rich）：いまの火力より先の形を重く見る
    richSummons: 10,  // rich になるSP（召喚この回数分）（0で使わない）
    richD: 0.3,       // rich のときのいまの火力の重み
    richExp: 1.5,     // rich のときの埋まり具合の指数
    richSoft: 0.7,    // rich のときの空き・成長系の数え方
    richOther: 0.5,   // rich のときのほかのダイス（ジョーカー・養分。出目7は除く）の数え方
    threatProg: 0.45, // 自分が狙える敵がこの割合より先にいたら危ない（rich にしない）
    threatBoss: true, // ボス（中ボスを除く）が通路にいたら危ない
    churn: false,     // rich で打つ手がないとき、作業場（組の外）の合成で盤面を回す（試験では効かなかったので切り）
    churnLoss: 0.1,   // そのとき許す値打ちの下がり（割合）
    // ---- 0.2.0 追加（ユーザー指定） ----
    crossWave: 30,      // このウェーブまでは、入口に近いクリマス（楽園のマス）を中心にした十字の7マスだけをそろえる組にする（残り8マスは自由マス）（0で使わない）
    otherCrit: true,    // もう片方のクリマスに置いた陰陽は、そこを中心にした十字がそろっているとみなして（極の調和として）火力を数える
    yyHighMerge: 4,     // 出目この値以上の陰陽どうしの合成は、合成後に陰陽になる確率を0として見る（ほかの種類で割り振る）（0で使わない）
    noGrowthMerge: true, // 成長どうしの合成をしない
    crossMat: 0,        // 十字の間（crossWave まで）の素材の重み（wMat の代わり）
    crossLines: true,   // 十字の間は、十字の行・列だけを列として数える（自由マスの陰陽で列がそろっても数えない）
    crossSummonFirst: false, // 十字の間は、空きマスがあれば召喚を先にする
  },

  create(ctx) {
    const O = ctx.options;
    const DECK = ctx.info.deck.map(d => d.type);
    const INFO = {}; for (const d of ctx.info.deck) INFO[d.type] = d;
    const CD = ((ctx.info.cfg && ctx.info.cfg.cd) || 2000) / 100;
    const BASE_CRIT = ctx.info.baseCrit != null ? ctx.info.baseCrit : 0.05;
    const YY = INFO.yinyang || { cls: 10, id: 'yinyang' };
    const V650 = YY.id === 'yinyang_650';
    const ycls = YY.cls || 10;
    const NT = DECK.length;
    // 抽選の種類の分け方：Y＝陰陽、S＝成長・壊れた成長（いずれ別の種類になる）、O＝ほか
    const kindOf = t => (t === 'yinyang' ? 1 : (t === 'growth' || t === 'brokengrowth' || t === 'randomgrowth') ? 2 : 3);

    // 行・列の組（行の組 7 × 列の組 31）。マスはビット（1<<マス番号）
    const ROWM = [0, 1, 2].map(r => 31 << (r * 5));
    const COLM = [0, 1, 2, 3, 4].map(c => (1 << c) | (1 << (c + 5)) | (1 << (c + 10)));
    const POP = new Uint8Array(1 << 15);
    for (let m = 1; m < (1 << 15); m++) POP[m] = POP[m >> 1] + (m & 1);
    const COMBOS = [];
    for (let rm = 1; rm < 8; rm++) for (let cmk = 1; cmk < 32; cmk++) {
      let mask = 0; const harm = [];
      for (let i = 0; i < 15; i++) {
        const r = Math.floor(i / 5), c = i % 5, inR = (rm >> r) & 1, inC = (cmk >> c) & 1;
        if (inR || inC) mask |= 1 << i;
        if (inR && inC) harm.push(i);
      }
      COMBOS.push({ mask, harm, n: POP[mask] });
    }

    // 入口に近いクリマス・もう片方のクリマス（最初に楽園のマスを見たときに決める）
    //   自分の入口：協力は盤面の左下 (0, −0.8)、練習・対戦は (0, 0)。マスの中心は COL_X・ROW_Y（エンジンと同じ値）
    const COL_X = [0.9, 1.7, 2.5, 3.3, 4.1], ROW_Y = [2.42, 1.62, 0.82];
    const ENT = ctx.info.mode === 'coop' ? [0, -0.8] : [0, 0];
    let crossCell = -1, otherCell = -1, crossCombo = null;
    function setCross(obs) {
      if (crossCell >= 0) return;
      const P = ((obs.field && obs.field.paradise) || []).map(x => x.cell);
      if (!P.length) return;
      const d = i => Math.hypot(COL_X[i % 5] - ENT[0], ROW_Y[Math.floor(i / 5)] - ENT[1]);
      P.sort((a, b) => d(a) - d(b));
      crossCell = P[0]; otherCell = P.length > 1 ? P[1] : -1;
      const r = Math.floor(crossCell / 5), c = crossCell % 5;
      crossCombo = COMBOS.find(C => C.harm.length === 1 && C.harm[0] === crossCell && C.n === 7);
      ctx.log(`入口に近いクリマス：${crossCell}（${r + 1}行${c + 1}列）／もう片方：${otherCell}`);
    }
    let crossNow = false; // いまのウェーブが crossWave 以下か
    let cm = new Array(15).fill(1);
    let stat = null;
    const yyStat = lv => ({ A: 50 + 10 * (ycls - 7) + 20 * (lv - 1), R: 2.0 + 0.25 * (ycls - 7) + 0.30 * (lv - 1), S: 1.2 + 0.2 * (ycls - 7) + 0.2 * (lv - 1) });
    const setStats = obs => {
      const lv = (obs.deck.find(d => d.type === 'yinyang') || { lv: 1 }).lv;
      stat = yyStat(lv);
      const crit = new Array(15).fill(BASE_CRIT);
      for (const x of (obs.field && obs.field.paradise) || []) crit[x.cell] = Math.max(BASE_CRIT, x.crit);
      cm = crit.map(c => (1 - c) + c * CD);
    };
    // 動かせなくなったダイス：陰陽以外の出目7（養分・成長・壊れた成長は何もできない。ジョーカー7は出目7のダイスをコピーできるので除く）
    const isDead = d => d.p >= 7 && d.k !== 1 && d.t !== 'joker';

    // ---------- 盤面の写し ----------
    // セル：{ k（1陰陽／2成長系／3ほか）, t, p, hk（ハッキング）, sl（封印）, doom（'meteor'／'hack'／null：予告） } か null
    function snap(obs) {
      const doom = {};
      for (const pd of obs.pending || []) {
        if (pd.from !== 'boss') continue;
        if (pd.kind !== 'meteor' && pd.kind !== 'hack') continue;
        for (const c of pd.cells) doom[c] = pd.kind;
      }
      return obs.board.map((d, i) => d ? { k: kindOf(d.type), t: d.type, p: d.pips, hk: !!(d.hacked || d.ixHack), sl: !!d.sealed, doom: doom[i] || null } : null);
    }

    // ---------- 火力 ----------
    // 1個の陰陽の毎秒ダメージ（会心込み）
    function yyDps(p, rowOk, colOk, n, i, st) {
      let atk = st.A;
      if (colOk) atk *= 1 + st.R;
      if (colOk && rowOk) atk *= p * (V650 ? n : 10);
      const rate = p * (rowOk ? 1 + st.S : 1);
      return atk * rate * cm[i];
    }

    // ---------- 値打ち ----------
    const LAST = { PC: null };
    const MODE = { wD: 1, exp: 3, soft: 0.2, oth: 0, rich: false };
    function value(b0, st = stat, keep) {
      let Ym = 0, Sm = 0, Dm = 0, Om = 0;
      const b = new Array(15);
      for (let i = 0; i < 15; i++) {
        let d = b0[i];
        if (d && d.doom === 'meteor') d = null; // 予告メテオ：そのままなら消える
        b[i] = d;
        if (!d || d.k === 2) Sm |= 1 << i;
        if (d && d.k === 1) Ym |= 1 << i;
        if (d && isDead(d)) Dm |= 1 << i;
        else if (d && d.k === 3) Om |= 1 << i;
      }
      // 火力
      const row = ROWM.map(m => (Ym & m) === m), col = COLM.map(m => (Ym & m) === m);
      // もう片方のクリマスの陰陽は極の調和とみなす
      const oc = O.otherCrit ? otherCell : -1;
      if (crossNow && O.crossLines && crossCell >= 0) { const cr = Math.floor(crossCell / 5), cc = crossCell % 5; for (let r = 0; r < 3; r++) if (r !== cr) row[r] = false; for (let c = 0; c < 5; c++) if (c !== cc) col[c] = false; }
      const rOk = i => i === oc || row[Math.floor(i / 5)], cOk = i => i === oc || col[i % 5];
      let nL = 0;
      if (V650) for (let i = 0; i < 15; i++) if (row[Math.floor(i / 5)] || col[i % 5]) nL++;
      let D = 0;
      for (let i = 0; i < 15; i++) {
        const d = b[i]; if (!d || d.sl) continue;
        const v = d.k === 1 ? yyDps(d.p, rOk(i), cOk(i), nL, i, st) : O.otherAtk * d.p * cm[i];
        D += d.hk || d.doom === 'hack' ? -O.hackW * v : v;
      }
      // 見込み
      const hv1 = st.A * (1 + st.R) * (1 + st.S); // 極の調和の1発あたり（出目の倍率は別）
      let P = 0, PC = null;
      const sw = MODE.soft, ex = MODE.exp;
      const CL = crossNow && crossCombo ? [crossCombo] : COMBOS;
      for (let ci = 0; ci < CL.length; ci++) {
        const C = CL[ci], m = C.mask;
        if ((m & Dm) || (!crossNow && C.n > O.maxCells)) continue;
        const f = (POP[Ym & m] + sw * POP[Sm & m] + MODE.oth * POP[Om & m]) / C.n;
        if (f <= 0) continue;
        let hv = 0;
        const H = C.harm;
        for (let k = 0; k < H.length; k++) { const i = H[k], d = b[i]; const p = d ? (d.k === 2 ? Math.min(7, d.p + 1) : d.p) : 1; hv += p * p * cm[i]; }
        const v = hv * (V650 ? C.n : 10) * (ex === 3 ? f * f * f : Math.pow(f, ex));
        if (v > P) { P = v; PC = C; }
      }
      P *= hv1;
      if (keep) LAST.PC = PC;
      // 素材：最良の組の外のダイス（動かせないダイスは数えない）
      let M = 0;
      const wM = crossNow ? O.crossMat : O.wMat;
      if (wM > 0) {
        const inC = PC ? PC.mask : 0;
        for (let i = 0; i < 15; i++) { const d = b[i]; if (!d || ((inC >> i) & 1) || isDead(d)) continue; M += Math.pow(O.matBase, d.p - 1); }
        M *= hv1 * 10 * wM;
      }
      // 養分の見込み：同じ出目の陰陽に当てたときの増え分（いちばん大きいもの）
      let F = 0;
      if (O.wFeed > 0) {
        let used = 0;
        for (let j = 0; j < 15; j++) {
          const n = b[j]; if (!n || n.t !== 'nutrient' || n.p >= 7 || n.sl) continue;
          let best = 0, bi = -1;
          for (let i = 0; i < 15; i++) {
            const d = b[i]; if (!d || d.k !== 1 || d.p !== n.p || ((used >> i) & 1)) continue;
            const r = rOk(i), c = cOk(i);
            const g = yyDps(d.p + 1, r, c, nL, i, st) - yyDps(d.p, r, c, nL, i, st);
            if (g > best) { best = g; bi = i; }
          }
          if (bi >= 0) { used |= 1 << bi; F += best; }
        }
      }
      return MODE.wD * D + O.wPot * P + O.wFeed * F + M;
    }

    // ---------- 手の結果 ----------
    const cl = b => b.slice();
    const mk = (t, p) => ({ k: kindOf(t), t, p, hk: false, sl: false, doom: null });
    // 抽選の結果：デッキの種類それぞれ 1/種類数
    //   （成長と壊れた成長は値打ちの計算で同じなので、まとめて1回だけ計算する）
    const OUTT = (() => { const m = new Map(); for (const t of DECK) { const k = kindOf(t) === 2 ? 'growth' : t; m.set(k, (m.get(k) || 0) + 1 / NT); } return [...m]; })();
    let canSumAfter = false;
    // 空きマスのある盤面の値打ち：続けて召喚できるなら、召喚した場合とのよいほう
    const valueS = nb => { const v = value(nb); if (!canSumAfter) return v; const e = evSummon(nb); return e != null && e > v ? e : v; };
    // 手の後の盤面（抽選は [盤面, 確率] の配列）
    function outcomes(b, a) {
      const A = b[a.from], T = b[a.to];
      if (a.result === 'merge') {
        const p = A.p + 1, out = [];
        if (A.t === 'nutrient') { const nb = cl(b); nb[a.from] = null; nb[a.to] = mk('nutrient', p); return [[nb, 1, true]]; }
        // 出目 yyHighMerge 以上の陰陽どうし：陰陽になる確率は0として、ほかの種類に割り振る
        const noY = O.yyHighMerge > 0 && A.t === 'yinyang' && A.p >= O.yyHighMerge;
        const OT = noY ? OUTT.filter(x => x[0] !== 'yinyang') : OUTT;
        const ws = OT.reduce((s, x) => s + x[1], 0);
        for (const [t, w] of OT) { const nb = cl(b); nb[a.from] = null; nb[a.to] = mk(t, p); out.push([nb, w / ws, true]); }
        return out;
      }
      if (a.result === 'copy') { const nb = cl(b); nb[a.from] = mk(T.t, A.p); return [[nb, 1, false]]; }
      if (a.result === 'feed') { const nb = cl(b); nb[a.from] = null; nb[a.to] = mk(T.t, T.p + 1); return [[nb, 1, true]]; }
      return null;
    }
    function evAct(b, a) {
      const out = outcomes(b, a); if (!out) return null;
      let e = 0; for (const [nb, w, frees] of out) e += w * (frees ? valueS(nb) : value(nb));
      return e;
    }
    function evSummon(b) {
      const em = []; for (let i = 0; i < 15; i++) if (!b[i]) em.push(i);
      if (!em.length) return null;
      let e = 0;
      for (const i of em) { const nb = cl(b); for (const [t, w] of OUTT) { nb[i] = mk(t, 1); e += w * value(nb); } }
      return e / em.length;
    }
    // 盤面から重ねる手を作る（2手目の探索用。cell を含む手だけ）
    function actsOn(b, cell) {
      const out = [];
      const ok = (i, j) => { const A = b[i], T = b[j]; if (!A || !T || A.sl || T.sl || i === j) return null;
        if (A.p !== T.p) return null;
        if (A.t === T.t) return A.p < 7 && !(O.noGrowthMerge && A.t === 'growth') ? 'merge' : null;
        if (A.t === 'joker') return 'copy';
        if (A.t === 'nutrient' && A.p < 7) return 'feed';
        return null; };
      for (let j = 0; j < 15; j++) {
        if (j === cell) continue;
        let r = ok(cell, j); if (r) out.push({ from: cell, to: j, result: r });
        r = ok(j, cell); if (r) out.push({ from: j, to: cell, result: r });
      }
      return out;
    }
    // 2手の読み：1手目のあと、変わったマスを含む手（＋空いたマスへの召喚）のうち最良を打つとして期待値
    function ev2(b, a) {
      const out = outcomes(b, a); if (!out) return null;
      let e = 0;
      for (const [nb, w, frees] of out) {
        let bv = frees ? valueS(nb) : value(nb);
        for (const a2 of actsOn(nb, a.result === 'copy' ? a.from : a.to)) { const v = evAct(nb, a2); if (v != null && v > bv) bv = v; }
        e += w * bv;
      }
      return e;
    }
    const sig = (b, sp) => b.map(d => (d ? d.t[0] + d.p + (d.sl ? 's' : '') + (d.hk ? 'h' : '') + (d.doom ? 'd' : '') : '.')).join('') + '|' + stat.A;

    const S = { stuck: null, none: null };

    return {
      decide(obs) {
        if (obs.over) return null;
        const ctl0 = obs.control || {};
        const anyAct = !(ctl0.actReadyIn > 1e-9) && !ctl0.dragging && obs.legal.acts.length > 0;
        const anySum = obs.legal.summon && !(ctl0.summonReadyIn > 1e-9);
        if (!anyAct && !anySum && !(obs.legal.powerUp || []).includes('yinyang')) return null;
        setStats(obs);
        setCross(obs);
        crossNow = O.crossWave > 0 && obs.wave <= O.crossWave;
        const b = snap(obs);
        // 成長どうしの合成はしない
        const ACTS = O.noGrowthMerge ? obs.legal.acts.filter(a => !(a.result === 'merge' && obs.board[a.from] && obs.board[a.from].type === 'growth')) : obs.legal.acts;
        { const n = O.sumAfterKeep + 1, c = obs.summonCost; canSumAfter = O.sumAfter && obs.sp >= n * c + 5 * n * (n - 1); }
        {
          const re = obs.enemies.filter(e => e.reachable !== false && e.kind !== 'spmon');
          const threat = re.some(e => e.progress >= O.threatProg) || (O.threatBoss && re.some(e => e.kind === 'boss'));
          const n = O.richSummons, c = obs.summonCost;
          MODE.rich = n > 0 && !threat && obs.sp >= n * c + 5 * n * (n - 1);
          if (MODE.rich) { MODE.wD = O.richD; MODE.exp = O.richExp; MODE.soft = O.richSoft; MODE.oth = O.richOther; }
          else { MODE.wD = 1; MODE.exp = O.potExp; MODE.soft = O.softW; MODE.oth = 0; }
        }
        // 前の判断で打つ手がなく、盤面・できることが同じなら、読み直さない
        const sg0 = sig(b) + '|' + crossNow + MODE.rich + canSumAfter + anyAct + anySum + (obs.legal.powerUp || []).join(',');
        if (S.none === sg0) return null;
        const v0 = value(b);
        const ctl = obs.control || {};
        const actOk = !(ctl.actReadyIn > 1e-9) && !ctl.dragging;
        const sumOk = obs.legal.summon && !(ctl.summonReadyIn > 1e-9);
        let best = null;
        const consider = (gain, op, note) => { if (!best || gain > best.gain) best = { gain, op, note }; };

        if (actOk) {
          for (const a of ACTS) {
            const A = b[a.from], T = b[a.to];
            if (!A || !T) continue;
            const e = evAct(b, a);
            if (e == null) continue;
            consider(e - v0, { op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result },
              `${a.result} ${A.t}${A.p}(${a.from})→${T.t}${T.p}(${a.to})`);
          }
        }
        if (sumOk && crossNow && O.crossSummonFirst && b.some(d => !d)) { S.none = null; return { ops: [{ op: 'summon' }], more: true, note: '十字の間：空きマスに召喚' }; }
        if (sumOk) {
          const e = evSummon(b);
          if (e != null) consider(Math.max(e - v0, O.minGain * 2 * Math.max(1, Math.abs(v0))) * O.summonBias, { op: 'summon' }, '召喚');
        }
        const empties = b.filter(d => !d).length;
        for (const t of obs.legal.powerUp || []) {
          if (O.puOnlyYinyang && t !== 'yinyang') continue;
          if (t !== 'yinyang') continue;
          const D = obs.deck.find(d => d.type === t) || { lv: 1 };
          const lv = D.lv;
          if (empties > 0) { const n = O.puKeepSummons, c = obs.summonCost; if (obs.sp - (D.puCost || 0) < n * c + 5 * n * (n - 1)) continue; }
          const e = value(b, yyStat(lv + 1));
          consider((e - v0) * O.puBias, { op: 'powerUp', type: t }, `PU ${t}`);
        }
        const thr = O.minGain * Math.max(1, Math.abs(v0));
        // 打つ手がない：2手先まで読む（SPがあり、同じ盤面で読み直さない）
        if ((!best || best.gain <= thr) && actOk && O.search2 && canSumAfter) {
          const sg = sig(b);
          if (S.stuck !== sg) {
            let b2 = null;
            for (const a of ACTS) {
              if (!b[a.from] || !b[a.to]) continue;
              const e = ev2(b, a); if (e == null) continue;
              if (!b2 || e - v0 > b2.gain) b2 = { gain: e - v0, a };
            }
            if (b2 && b2.gain > thr * O.search2Thr) {
              const a = b2.a;
              return { ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true,
                note: `2手読み：${a.result} ${b[a.from].t}${b[a.from].p}(${a.from})→${b[a.to].t}${b[a.to].p}(${a.to})（+${(b2.gain / Math.max(1, v0) * 100).toFixed(1)}%）` };
            }
            S.stuck = sg;
          }
        }
        // 作業場を回す：rich で打つ手がなく盤面が埋まっているとき、そろえる組の外どうしの合成で、値打ちの下がりが小さいものを打つ（空いたマスに召喚して作り直す）
        if ((!best || best.gain <= thr) && actOk && MODE.rich && O.churn && !b.some(d => !d)) {
          value(b, stat, true);
          const inC = LAST.PC ? LAST.PC.mask : 0;
          let bc = null;
          for (const a of ACTS) {
            if (a.result !== 'merge' || ((inC >> a.from) & 1) || ((inC >> a.to) & 1)) continue;
            const e = evAct(b, a); if (e == null) continue;
            if (!bc || e > bc.e) bc = { e, a };
          }
          if (bc && v0 - bc.e <= O.churnLoss * Math.abs(v0)) {
            const a = bc.a;
            return { ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true,
              note: `作業場を回す：${b[a.from].t}${b[a.from].p}(${a.from})→${b[a.to].t}${b[a.to].p}(${a.to})（${((bc.e - v0) / Math.max(1, v0) * 100).toFixed(1)}%）` };
          }
        }
        if (!best || best.gain <= thr) { S.none = sg0; return null; }
        S.none = null;
        return { ops: [best.op], more: true, note: `${best.note}（+${(best.gain / Math.max(1, v0) * 100).toFixed(1)}%）` };
      },
    };
  },
});

})();
