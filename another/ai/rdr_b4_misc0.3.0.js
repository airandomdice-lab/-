// rdr_b4_misc 0.3.0 — 帯4（トロフィークラス15〜18）スコープ・その他系のデッキ別AI
//   rdr_b4_r14：スココン（R14）コンボ・適応・成長・ジョーカー・スコープ（0.2.0 で追加。ファイルの下のほう）
//   rdr_b4_x19：召喚スココン（X19）コンボ・適応・召喚・ジョーカー・スコープ（0.2.1）
//   rdr_b4_x20：壊れた成長スココン（X20）コンボ・適応・壊れた成長・ジョーカー・スコープ（0.2.1）
//   rdr_b4_x38：純コン（X38）コンボ・適応・ジョーカー・召喚・成長（0.3.0）
//   rdr_b4_x39：コンクリ（X39）コンボ・適応・成長・ジョーカー・クリティカル（0.3.0）
//   rdr_b4_x13：X13 ジョーカー・充電・ランダム成長・スコープ・スイッチ
//   rdr_b4_x17：X17 過熱・スコープ・スイッチ・ランダム成長・ジョーカー
//   （X12 守護者スコープは、自由枠が決まってから足す）
//   0.3.0：AnotherRD 0.19.0 で測り直した。純コン（X38）・コンクリ（X39）を足した（環境外。ユーザーの指示）。
//          全デッキに「星（出目7）のジョーカーがコピーしてよいダイスの一覧」（starOk）を入れた（作業計画0.10。一覧はユーザーが確認）。
//            スココン・召喚スココン・壊れた成長スココン：コンボ・スコープ／純コン：コンボ／コンクリ：コンボ・クリティカル／充電：充電／過熱：過熱・スコープ
//          コンボ系はパープルクラブ（EX）のバフを火力の目安に入れ、バフマスに乗った出目4以上のコンボは合成に使わない。
//   0.2.1：スココンの成長を召喚・壊れた成長にした 召喚スココン（X19 rdr_b4_x19）・壊れた成長スココン（X20 rdr_b4_x20）を足した（環境外。ユーザーの指示）。
//          作業計画0.6に合わせて、止まり対策の合成・コピー（forceSpend）を既定で切った。
//          X17 をユーザーの考え方で作り直した（ジョーカー・雑魚処理の火力で盤面を止める・過熱は必要なときとボスの前だけ）。
//          （試して戻したもの：危ない場面で空きがあれば召喚1回分のSPを残す、X17のジョーカーは過熱を先にコピー。どちらも練習・対戦とも下がった）
//
// 考え方（ユーザーと決めたこと。2つのデッキで同じ作りで、火力の柱〔充電・過熱〕の扱いだけが違う）
//   ・空きがあってSPがあれば、必ず召喚する。
//   ・最も出目の高いスコープ・最も出目の高い火力の柱は合成に使わない。
//   ・合成は盤面が埋まっているときだけ。順は スイッチどうし → ジョーカーどうし → スコープどうし → 火力の柱どうし（出目の低い組から）。
//     ランダム成長どうしは合成しない（どちらかが変わるのを待つ）。合成先は、なるべく最も出目の高いスコープの隣のマスにする。
//   ・ジョーカー：出目3以下は同じ出目のランダム成長をコピー（平均で出目4くらいのダイスになる）。出目4以上は同じ出目の火力の柱をコピー。
//   ・スイッチ：相手の暗殺の予告が付いたダイスを、同じ出目のスイッチで入れ替えて逃がす。
//     ふだんは盤面調整：出目の高い火力の柱を、最も出目の高いスコープの隣に寄せる入れ替え。
//   ・充電（X13）：盤面に空きがある間は［放出］（SPを召喚に回す）。埋まったら［充電］。
//     先頭が通路の3分の2を越えた・中ボスやボスがいる、のどれかなら［放出］。先頭が通路の半分より手前に戻ったら［充電］に戻す。
//   ・過熱（X17。0.2.1 でユーザーの考え方に作り直し）：
//     雑魚処理の火力 Z＝Σ（過熱の出目 × その過熱の隣で最も出目の高いスコープの出目）。Z が freezeV 以上なら、合成で盤面を動かさず、SPを過熱に回す。
//     雑魚処理ができている（先頭が通路の半分より手前）間は過熱にSPを使わない（盤面を動かさない間だけ、余ったSPで4秒ごとに1段保つ）。
//     先頭が通路の半分を越えた・ボスの前・ボス戦では、SPが続くかぎり毎回上げる。
//     ジョーカー：出目4まではランダム成長をコピー。出目5以上は、過熱かスコープのうち Z が上がるほうをコピー。スイッチの盤面調整も Z で見る。
//   （0.2.0 までの X17：盤面が埋まったら、召喚1回分のSPを残して段階を上げて保つ（4秒ごとに1段）。
//     先頭が通路の3分の2を越えた・中ボスやボスがいるときは、SPが続くかぎり毎回上げる。）
//   ・PU（火力の柱以外）：スコープだけLv5まで（盤面が埋まっているか、SPが召喚コストの3倍以上あるとき。召喚2回分のSPは残す）。
//   ・ボスでは特別なことはしない（放出・過熱を上げる以外）。崩されたら、そのときの盤面で立て直す。
//   ・止まり対策（0.1.0）：盤面が埋まってSPが召喚コスト以上あるのに上の合成がなければ、ランダム成長どうしも含めて出目の低い組を合成し、
//     それもなければジョーカーのコピーで組を作る。作業計画0.6で止まりの決まりがなくなったので、0.2.1 から既定で切っている（forceSpend）。
// 判断の間隔 0.5秒（相手のデッキに暗殺があるときだけ0.1秒。予告を早く見つけて逃がすため）。1回の判断の操作は最大4つ（重ねる・召喚・切り替え/過熱・PU）。
(function () {
  const JK = 'joker', RG = 'randomgrowth', SC = 'scope', SW = 'switch', CH = 'charge', OH = 'overheat', AS = 'assassin';
  const NB = [[5, 1], [6, 0, 2], [7, 1, 3], [8, 2, 4], [9, 3], [0, 10, 6], [1, 11, 5, 7], [2, 12, 6, 8], [3, 13, 7, 9], [4, 14, 8], [5, 11], [6, 10, 12], [7, 11, 13], [8, 12, 14], [9, 13]];
  const F = [0, 1, 2, 3, 4, 5.4, 8.33, 11.84]; // 出目ごとの重み（充電の出目倍率と同じ形。過熱も出目が高いほど撃つ数が多い）

  const DEF = {
    dangerFrac: 2 / 3,   // 先頭がこの割合を越えたら危ない
    calmFrac: 0.5,       // 充電：先頭がこの割合より手前なら［充電］に戻す
    heatGap: 4,          // 過熱：ふだんはこの秒ごとに1段
    preBoss: 10,         // 過熱：通常ウェーブの残りがこの秒以下なら、ボスに備えて毎回上げる（0.2.1）
    freezeV: 50,         // 過熱（X17）：雑魚処理の火力 Σ(過熱の出目×隣の最も出目の高いスコープの出目) がこれ以上なら、合成で盤面を動かさない（0.2.1）
    jokerHeatMin: 5,     // 過熱（X17）：この出目以上のジョーカーは、過熱かスコープのうち雑魚処理の火力が上がるほうをコピー（未満はランダム成長）
    scopePuMax: 5, puSpare: 2,
    jokerRgMax: 3,       // この出目以下のジョーカーはランダム成長をコピー
    swapGain: 0.15,      // 盤面調整の入れ替え：盤面の値がこの割合以上上がるなら
    forceSpend: false,   // 止まり対策の合成・コピー（0.1.0 の決まり）。作業計画0.6で止まりの決まりがなくなったので既定で切る（0.2.1）
  };

  function makeAgent(conf) {
    return {
      name: conf.name, desc: conf.desc, options: {},
      limits: (o, info) => ({ interval: info && (info.opponentDeck || []).some(d => d.type === AS) ? 0.1 : 0.5, maxOps: 4 }),
      create(ctx) {
        const O = Object.assign({}, DEF, ctx.options || {});
        const track = (ctx.info && ctx.info.trackLength) || 12;
        const S = { lastHeat: -1e9, mode: null };
        return { decide(obs) { return decide(obs, conf, O, track, S); } };
      },
    };
  }

  function decide(obs, conf, O, track, S) {
    if (obs.over) return null;
    const B = obs.board, deck = obs.deck || [], MAIN = conf.main;
    const ctl = obs.control || {};
    const ops = [];
    const full = B.every(Boolean);
    // 星（出目7）のジョーカーは、一覧（conf.starOk）にあるダイスしかコピーしない（0.3.0。例外なし）
    const acts = ((obs.legal && obs.legal.acts) || []).filter(a => !(a.result === 'copy' && B[a.from] && B[a.from].type === JK && B[a.from].pips >= 7 && B[a.to] && !conf.starOk.includes(B[a.to].type)));
    const en = (obs.enemies || []).filter(e => e.reachable !== false);
    const front = en.reduce((m, e) => (!m || e.pos > m.pos ? e : m), null);
    const bossy = en.some(e => e.bossLike) || !!(obs.boss);
    const danger = bossy || (front && front.pos >= track * O.dangerFrac);
    const calm = !bossy && (!front || front.pos < track * O.calmFrac);

    // 最も出目の高いスコープ・火力の柱（同点はマスの番号の小さいほう）
    const best = t => { let k = -1; for (let i = 0; i < 15; i++) if (B[i] && B[i].type === t && (k < 0 || B[i].pips > B[k].pips)) k = i; return k; };
    const bestScope = best(SC), bestMain = best(MAIN);
    // 盤面の値：火力の柱の出目の重み × （1 ＋ 隣の最も出目の高いスコープの出目×0.12）
    function value(b) {
      let v = 0;
      for (let i = 0; i < 15; i++) {
        const d = b[i]; if (!d || d.type !== MAIN || d.sealed) continue;
        let sp = 0; for (const j of NB[i]) { const n = b[j]; if (n && n.type === SC && !n.sealed && n.pips > sp) sp = n.pips; }
        v += F[d.pips] * (1 + 0.12 * sp);
      }
      return v;
    }
    const opAct = (a, why) => ({ op: 'act', from: a.from, to: a.to, fromId: B[a.from].id, toId: B[a.to].id, expect: a.result, why });
    // 過熱（X17）の雑魚処理の火力：Σ（過熱の出目 × その過熱の隣で最も出目の高いスコープの出目）（0.2.1）
    function zako(b) {
      let v = 0;
      for (let i = 0; i < 15; i++) {
        const d = b[i]; if (!d || d.type !== OH || d.sealed) continue;
        let sp = 0; for (const j of NB[i]) { const n = b[j]; if (n && n.type === SC && !n.sealed && n.pips > sp) sp = n.pips; }
        v += d.pips * sp;
      }
      return v;
    }
    const heatDeck = MAIN === OH;
    const z0 = heatDeck ? zako(B) : 0;
    const frozen = heatDeck && z0 >= O.freezeV; // 火力が足りている：合成で盤面を動かさない

    // ---------- 重ねる操作 ----------
    let act = null;
    const actReady = !(ctl.actReadyIn > 0) && !ctl.dragging;
    if (actReady && acts.length) {
      // 1. 暗殺よけ
      const doomed = new Set();
      for (const p of obs.pending || []) if (p.kind === 'assassin' && p.from === 'opponent') for (const c of p.cells || []) doomed.add(c);
      if (doomed.size) {
        const sw = acts.filter(a => a.result === 'swap' && (doomed.has(a.to) || doomed.has(a.from)) && !(doomed.has(a.to) && doomed.has(a.from)));
        // 狙われたダイスを、スイッチと入れ替える（狙われたのがスイッチなら、そのスイッチを動かす）
        sw.sort((x, y) => (B[y.to].pips + B[y.from].pips) - (B[x.to].pips + B[x.from].pips));
        if (sw.length) act = opAct(sw[0], '暗殺よけ');
        else { // スイッチがなければ、狙われたダイスを合成に使う（ランダム成長どうしは除く）
          const mg = acts.filter(a => a.result === 'merge' && (doomed.has(a.from) || doomed.has(a.to)) && B[a.from].type !== RG && a.from !== bestScope && a.to !== bestScope);
          if (mg.length) act = opAct(mg[0], '暗殺よけの合成');
        }
      }
      // 2. ジョーカーのコピー
      if (!act) {
        const cps = acts.filter(a => a.result === 'copy' && B[a.from].type === JK);
        let pick = null;
        if (heatDeck) { // X17（0.2.1）：出目4まではランダム成長、5以上は雑魚処理の火力が上がるほう（過熱かスコープ）
          let bg = 0;
          for (const a of cps) {
            const j = B[a.from], t = B[a.to];
            if (j.pips < O.jokerHeatMin) { if (t.type === RG && (!pick || j.pips > B[pick.from].pips)) pick = a; continue; }
            if (t.type !== OH && t.type !== SC) continue;
            const b = B.slice(); b[a.from] = { type: t.type, pips: j.pips };
            const g = zako(b) - z0; if (g > bg) { bg = g; pick = a; }
          }
          if (pick) act = opAct(pick, `ジョーカー${B[pick.from].pips}で${B[pick.to].type}をコピー`);
        } else {
        for (const a of cps) {
          const j = B[a.from], t = B[a.to];
          const want = conf.jokerMainFirst ? t.type === MAIN : (j.pips <= O.jokerRgMax ? t.type === RG : t.type === MAIN);
          if (want && (!pick || j.pips > B[pick.from].pips)) pick = a;
        }
        if (!pick) for (const a of cps) if (B[a.from].pips <= O.jokerRgMax && B[a.to].type === (conf.jokerMainFirst ? RG : MAIN) && (!pick || B[a.from].pips > B[pick.from].pips)) pick = a; // ランダム成長がなければ火力の柱（X17 は逆：火力の柱がなければランダム成長）
        if (pick) act = opAct(pick, `ジョーカー${B[pick.from].pips}で${B[pick.to].type}をコピー`);
        }
      }
      // 3. スイッチの盤面調整
      if (!act) {
        const val = heatDeck ? zako : value;
        const v0 = val(B); let bestA = null, bv = v0 * (1 + O.swapGain) + 0.5;
        for (const a of acts) {
          if (a.result !== 'swap') continue;
          const b = B.slice(); b[a.from] = B[a.to]; b[a.to] = B[a.from];
          const v = val(b); if (v > bv) { bv = v; bestA = a; }
        }
        if (bestA) act = opAct(bestA, '盤面調整の入れ替え');
      }
      // 4. 合成（盤面が埋まっているときだけ。X17 は雑魚処理の火力が足りていれば動かさない）
      if (!act && full && !frozen) {
        const keep = new Set([bestScope, bestMain]);
        const near = new Set(bestScope >= 0 ? NB[bestScope] : []);
        const mg = acts.filter(a => a.result === 'merge' && B[a.from].type === B[a.to].type);
        const order = [SW, JK, SC, MAIN];
        for (const t of order) {
          const c = mg.filter(a => B[a.from].type === t && !keep.has(a.from) && !keep.has(a.to));
          if (!c.length) continue;
          // 出目の低い組から。合成先は最も出目の高いスコープの隣を優先（火力の柱どうしなら特に）
          c.sort((x, y) => B[x.from].pips - B[y.from].pips || (near.has(y.to) ? 1 : 0) - (near.has(x.to) ? 1 : 0));
          act = opAct(c[0], `${t}どうしを合成`); break;
        }
        // 止まり：SPが召喚コスト以上あるのに合成がない → ランダム成長どうしも含めて出目の低い組
        if (!act && O.forceSpend && obs.sp >= obs.summonCost) {
          const c = acts.filter(a => a.result === 'merge' && a.from !== bestScope && a.to !== bestScope)
            .sort((x, y) => B[x.from].pips - B[y.from].pips);
          let any = c[0] || acts.find(a => a.result === 'merge');
          // 合成できる組がなければ、ジョーカーで同じ出目のダイスをコピーして組を作る（スイッチ → スコープ〔最も出目の高いものは除く〕→ ランダム成長 → 火力の柱）
          if (!any) {
            const rank = { [SW]: 0, [SC]: 1, [RG]: 2, [MAIN]: 3 };
            any = acts.filter(a => a.result === 'copy' && B[a.from].type === JK && a.to !== bestScope && B[a.from].pips < 7)
              .sort((x, y) => (rank[B[x.to].type] ?? 9) - (rank[B[y.to].type] ?? 9) || B[x.from].pips - B[y.from].pips)[0]
              // それもなければ、最も出目の高いスコープを使う合成・コピーも許す
              || acts.find(a => a.result === 'merge') || acts.find(a => a.result === 'copy' && B[a.from].type === JK && B[a.from].pips < 7);
          }
          if (any) act = opAct(any, '止まり防止の' + (any.result === 'copy' ? 'コピー' : '合成'));
        }
      }
      if (act) ops.push(act);
    }

    // ---------- 召喚 ----------
    let sp = obs.sp;
    const canSummon = obs.legal.summon && !(ctl.summonReadyIn > 0);
    if (canSummon) { ops.push({ op: 'summon' }); sp -= obs.summonCost; }
    const fullAfter = full && !(act && act.expect === 'merge');
    const pu = new Set(obs.legal.powerUp || []);

    // ---------- 火力の柱 ----------
    if (MAIN === CH) {
      const d = deck.find(x => x.type === CH), mode = d && d.mode;
      let want = mode;
      if (!full || danger) want = 'fire';
      else if (mode === 'fire' && calm) want = 'charge';
      else if (mode == null) want = 'fire';
      if (mode && want !== mode && pu.has(CH)) ops.push({ op: 'powerUp', type: CH });
    } else if (MAIN === OH) {
      const d = deck.find(x => x.type === OH);
      const cost = d && d.puCost != null ? d.puCost : Infinity;
      if (pu.has(OH) && isFinite(cost) && sp >= cost) {
        const t = obs.t;
        const preBoss = (obs.phase === 'wave' && obs.timeLeft != null && obs.timeLeft <= O.preBoss) || obs.phase === 'intro';
        // 0.2.1：雑魚処理ができている（先頭が通路の半分より手前）間は使わない。半分を越えた・ボスの前・ボス戦で上げる
        if (danger || preBoss || !calm) { ops.push({ op: 'powerUp', type: OH }); sp -= cost; S.lastHeat = t; }
        // 盤面を動かさない間にSPが余ったら、段階を保つ（4秒ごとに1段。召喚1回分は残す）
        else if (frozen && full && sp - cost >= obs.summonCost && t - S.lastHeat >= O.heatGap) { ops.push({ op: 'powerUp', type: OH }); sp -= cost; S.lastHeat = t; }
      }
    }

    // ---------- スコープのPU ----------
    if (!canSummon && (fullAfter || sp >= obs.summonCost * 3)) {
      const d = deck.find(x => x.type === SC);
      if (d && d.lv < O.scopePuMax && d.puCost != null && pu.has(SC) && sp - d.puCost >= obs.summonCost * O.puSpare) ops.push({ op: 'powerUp', type: SC });
    }
    return { ops, note: act ? act.why : '' };
  }

  RD.defineAgent('rdr_b4_x13', makeAgent({
    name: '帯4 X13 充電スコープ', desc: 'ジョーカー・充電・ランダム成長・スコープ・スイッチ。空きがある間は放出、埋まったら充電、危ない場面とボスで放出。',
    main: CH, starOk: [CH],
  }));
  RD.defineAgent('rdr_b4_x17', makeAgent({
    name: '帯4 X17 過熱スコープ', desc: '過熱・スコープ・スイッチ・ランダム成長・ジョーカー。埋まったら過熱を保ち、危ない場面とボスで上げ続ける。',
    main: OH, starOk: [OH, SC],
  }));
})();

// =====================================================================
// コンボ系：rdr_b4_r14 スココン／x19 召喚スココン／x20 壊れた成長スココン／x38 純コン／x39 コンクリ
//   土台：コンボAIプロジェクトの資料（コンボ総集編・合成ルール 盤面出目制限版1.0・火力段階の検証メモ・式0.2.0候補・スコープコンボ基礎AI 1.10.0）。
//   アマレベルの基本の動きなので、点数の式ではなく順番の決まりで作る（コンボ効率最大で回す）。
//
//   考え方（ユーザーと決めたこと）
//   ・空きがあればいつも召喚する（SPの召喚）。
//   ・序盤（盤面が一度埋まるまで）：効率最大の手だけ打つ（ジョーカー→コンボ、適応＋コンボ、出目1のバフ役〔スコープ・クリティカル〕どうし、召喚どうし）。
//     出目1のコンボを0個にする合成は打たない。同じ出目にコンボのないジョーカーは成長をコピーする（無料の出目上げを増やす）。
//   ・一度埋まった後：空きがあれば合成しない（コピーと召喚どうしだけ打ち、SPの召喚で埋める）。
//   ・埋まっているときの合成の順（総集編の損の表）：
//       1 ジョーカー→コンボ（受け皿を増やす唯一の手）
//       2 適応＋コンボ（その出目のコンボが残るもの）
//       3 バフ役どうし（最も出目の高いバフ役は残す）・召喚どうし
//       4 コンボどうし（その出目のコンボが残るときだけ。受け皿を2つ使って+1なので、受け皿を0個にしない。総集編 §4.3・4.4）
//       5 その出目の最後の受け皿を使う 適応＋コンボ・コンボどうし
//       6 余った素：ジョーカー→成長（同じ出目にコンボがないとき）、適応＋バフ役、適応・ジョーカー→召喚、適応＋成長、適応どうし、適応＋ジョーカー、ジョーカーどうし
//         （素を召喚に使う手は出目2まで損0.2・3以上0.5、バフ役に使う手はその逆）
//     どの段も出目の低い組から。合成先は、なるべく最も出目の高いバフ役の隣（バフ役がなければパープルクラブのバフマス）。
//   ・成長・壊れた成長は合成に使わず、育つのを待つ。
//   ・守り：
//     バフ役のあるデッキ：最も出目の高いバフ役と、その隣の最も出目の高いコンボは使わない。
//       火力の目安 V＝Σ（コンボの出目 × 隣の最も出目の高いバフ役の出目 × パープルクラブの倍率）を3割以上減らす手は後回し。
//     パープルクラブ（EX）：バフマスの攻撃回数は 1/(1−速度) 倍（約6倍）。バフマスに乗った出目4以上のコンボは合成に使わない（0.3.0）。
//   ・星（出目7）のジョーカーは、デッキの一覧（starOk）にあるダイスしかコピーしない（作業計画0.10）。
//   ・PU：盤面が埋まってSPが余ったら（召喚2回分は残す）、デッキの順で Lv5 まで（スココン系：スコープ→コンボ、純コン：コンボ、コンクリ：コンボ→クリティカル）。
//   ・相手の暗殺の予告：予告されたダイスを使う合成を先に打って逃がす。
//   ・止まり対策（0.2.0。forceSpend）は作業計画0.6で既定で切っている。
//   ・ボス：特別なことはしない（資料のボス対策はW8以降のもので、対戦はW3前後で終わる）。
(function () {
  const CO = 'combo', AD = 'adaptive', JK = 'joker', SU = 'summon';
  const NB = [[5, 1], [6, 0, 2], [7, 1, 3], [8, 2, 4], [9, 3], [0, 10, 6], [1, 11, 5, 7], [2, 12, 6, 8], [3, 13, 7, 9], [4, 14, 8], [5, 11], [6, 10, 12], [7, 11, 13], [8, 12, 14], [9, 13]];
  const DEF = { vDrop: 0.3, puSpare: 2, forceSpend: false, purpleKeep: 4 }; // purpleKeep：バフマスに乗ったこの出目以上のコンボは使わない

  // conf：buff（'scope'・'critical'・null）、grow（'growth'・'brokengrowth'・null）、summon（召喚があるか）、pu（PUの順）、starOk（星のジョーカーの一覧）
  function makeCombo(id, name, desc, conf) {
    RD.defineAgent(id, {
      name, desc, options: {},
      limits: (o, info) => ({ interval: info && (info.opponentDeck || []).some(d => d.type === 'assassin') ? 0.1 : 0.5, maxOps: 3 }),
      create(ctx) {
        const O = Object.assign({}, DEF, ctx.options || {});
        const S = { filled: false };
        return { decide(obs) { return decide(obs, O, S, conf); } };
      },
    });
  }
  makeCombo('rdr_b4_r14', '帯4 R14 スココン', 'コンボ・適応・成長・ジョーカー・スコープ。コンボ効率最大で回す。成長は待つ。スコープの隣の火力を守る。PUはスコープ→コンボ。',
    { buff: 'scope', grow: 'growth', summon: false, pu: ['scope', CO], starOk: [CO, 'scope'] });
  makeCombo('rdr_b4_x19', '帯4 X19 召喚スココン', 'コンボ・適応・召喚・ジョーカー・スコープ。スココンの成長を召喚にしたもの。召喚どうしは損0の良い手（いつでも）。',
    { buff: 'scope', grow: null, summon: true, pu: ['scope', CO], starOk: [CO, 'scope'] });
  makeCombo('rdr_b4_x20', '帯4 X20 壊れた成長スココン', 'コンボ・適応・壊れた成長・ジョーカー・スコープ。スココンの成長を壊れた成長にしたもの（壊れた成長も待つ）。',
    { buff: 'scope', grow: 'brokengrowth', summon: false, pu: ['scope', CO], starOk: [CO, 'scope'] });
  makeCombo('rdr_b4_x38', '帯4 X38 純コン', 'コンボ・適応・ジョーカー・召喚・成長。コンボ効率最大で回す。召喚どうしはいつでも、成長は待つ。パープルクラブのバフマスの出目4以上のコンボは残す。PUはコンボ。',
    { buff: null, grow: 'growth', summon: true, pu: [CO], starOk: [CO] });
  makeCombo('rdr_b4_x39', '帯4 X39 コンクリ', 'コンボ・適応・成長・ジョーカー・クリティカル。スココンのスコープをクリティカルにしたもの。クリティカルの隣の火力を守る。PUはコンボ→クリティカル。',
    { buff: 'critical', grow: 'growth', summon: false, pu: [CO, 'critical'], starOk: [CO, 'critical'] });

  function decide(obs, O, S, conf) {
    if (obs.over) return null;
    const B = obs.board, deck = obs.deck || [], ctl = obs.control || {}, ops = [];
    const BF = conf.buff, GT = conf.grow, SUM = conf.summon;
    const full = B.every(Boolean);
    if (full) S.filled = true;
    // 星（出目7）のジョーカーは一覧にあるダイスしかコピーしない
    const acts = ((obs.legal && obs.legal.acts) || []).filter(a => !(a.result === 'copy' && B[a.from] && B[a.from].type === JK && B[a.from].pips >= 7 && B[a.to] && !conf.starOk.includes(B[a.to].type)));
    const cnt = (t, p) => { let n = 0; for (const d of B) if (d && d.type === t && d.pips === p && !d.sealed) n++; return n; };
    // パープルクラブ（EX）のバフマス：攻撃回数 1/(1−速度) 倍
    const pm = new Array(15).fill(1), purple = new Set();
    for (const q of (obs.field && obs.field.purple) || []) { pm[q.cell] = 1 / Math.max(0.05, 1 - (q.spd || 0)); purple.add(q.cell); }
    function V(b) {
      let v = 0;
      for (let i = 0; i < 15; i++) {
        const d = b[i]; if (!d || d.type !== CO || d.sealed) continue;
        let s = 1;
        if (BF) { s = 0; for (const j of NB[i]) { const n = b[j]; if (n && n.type === BF && !n.sealed && n.pips > s) s = n.pips; } }
        v += d.pips * s * pm[i];
      }
      return v;
    }
    // 守るもの：最も出目の高いバフ役とその隣の最も出目の高いコンボ（出目2以上）、バフマスの出目4以上のコンボ
    let bs = -1, bc = -1;
    if (BF) {
      for (let i = 0; i < 15; i++) if (B[i] && B[i].type === BF && !B[i].sealed && (bs < 0 || B[i].pips > B[bs].pips)) bs = i;
      if (bs >= 0) for (const j of NB[bs]) if (B[j] && B[j].type === CO && (bc < 0 || B[j].pips > B[bc].pips)) bc = j;
    }
    const keep = new Set([bs, bc].filter(i => i >= 0 && B[i].pips > 1));
    for (const c of purple) if (B[c] && B[c].type === CO && B[c].pips >= O.purpleKeep) keep.add(c);
    const near = new Set(bs >= 0 ? NB[bs] : purple);
    const v0 = V(B);
    const doomed = new Set();
    for (const p of obs.pending || []) if (p.kind === 'assassin' && p.from === 'opponent') for (const c of p.cells || []) doomed.add(c);
    const role = t => (t === CO ? 'combo' : t === AD ? 'adaptive' : t === JK ? 'joker' : t === SU && SUM ? 'summon' : t === BF ? 'buff' : t === GT ? 'grow' : 'other');

    // 手の段（小さいほど先）。null は打たない
    function tier(a) {
      const x = B[a.from], y = B[a.to];
      if (!x || !y || x.sealed || y.sealed) return null;
      const p = x.pips;
      if (a.result === 'copy') {
        if (x.type !== JK) return null;
        const r = role(y.type);
        if (r === 'combo') return 1;
        if (r === 'grow') return p >= 7 || cnt(CO, p) ? null : (S.filled ? 6.0 : 1.5); // 待つダイス（成長・壊れた成長）をコピー
        if (r === 'summon') return S.filled && !cnt(CO, p) ? (p <= 2 ? 6.05 : 6.15) : null;
        return null;
      }
      if (a.result !== 'merge') return null;
      if (keep.has(a.from) || keep.has(a.to)) return null;
      const ts = [role(x.type), role(y.type)].sort().join('+');
      const usedC = (x.type === CO) + (y.type === CO);
      const left = usedC ? cnt(CO, p) - usedC : 1; // 合成した後に残るその出目のコンボ
      let t;
      switch (ts) {
        case 'adaptive+combo': t = left > 0 ? 2 : 5; break;
        case 'buff+buff': t = 3; break;
        case 'summon+summon': t = 3; break;
        case 'combo+combo': t = left > 0 ? 4 : 5; break;
        case 'adaptive+buff': t = SUM && p >= 3 ? 6.05 : 6.1; break;
        case 'adaptive+summon': t = p <= 2 ? 6.05 : 6.15; break;
        case 'adaptive+grow': t = 6.2; break;
        case 'adaptive+adaptive': t = 6.3; break;
        case 'adaptive+joker': t = 6.4; break;
        case 'joker+joker': t = 6.5; break;
        default: return null; // 成長どうしは打たない
      }
      // 序盤：効率最大の手だけ（出目1のコンボを0個にしない）
      if (!S.filled && !(t === 2 || (t === 3 && (p === 1 || ts === 'summon+summon')))) return null;
      // 守り（バフ役のあるデッキ）：V を3割以上減らす手は後回し
      if (BF && v0 > 0) {
        const b = B.slice(); b[a.from] = null; b[a.to] = { type: 'other', pips: p + 1 };
        if (V(b) < v0 * (1 - O.vDrop)) t += 10;
      }
      return t;
    }

    let act = null;
    const actReady = !(ctl.actReadyIn > 0) && !ctl.dragging;
    if (actReady && acts.length) {
      let best = null, bt = Infinity, bk = 0;
      for (const a of acts) {
        let t = tier(a); if (t == null) continue;
        if (a.result === 'merge' && S.filled && !full && !(SUM && B[a.from].type === SU && B[a.to].type === SU)) continue; // 一度埋まった後は、空きがあれば合成しない（召喚どうしは別）
        if (doomed.has(a.from) || doomed.has(a.to)) t = Math.min(t, 0); // 暗殺の予告から逃がす
        // 同じ段の中：出目の低い組 → 合成先がバフ役の隣（またはバフマス） → ジョーカーはバフ役の隣（またはバフマス）のものから
        const k = B[a.from].pips * 10 - (near.has(a.to) ? 1 : 0) - (a.result === 'copy' && near.has(a.from) ? 1 : 0);
        if (t < bt || (t === bt && k < bk)) { best = a; bt = t; bk = k; }
      }
      // 止まり対策（既定で切っている）
      if (!best && O.forceSpend && full && obs.sp >= obs.summonCost) {
        const ms = acts.filter(a => a.result === 'merge' && a.from !== bs && a.to !== bs).sort((x, y) => B[x.from].pips - B[y.from].pips);
        best = ms[0] || acts.filter(a => a.result === 'copy' && B[a.from].type === JK && B[a.from].pips < 7 && a.to !== bs).sort((x, y) => B[x.from].pips - B[y.from].pips)[0]
          || acts.find(a => a.result === 'merge');
      }
      if (best) {
        act = { op: 'act', from: best.from, to: best.to, fromId: B[best.from].id, toId: B[best.to].id, expect: best.result };
        ops.push(act);
      }
    }

    // 召喚
    let sp = obs.sp;
    const canSummon = obs.legal.summon && !(ctl.summonReadyIn > 0);
    if (canSummon) { ops.push({ op: 'summon' }); sp -= obs.summonCost; }
    // PU：盤面が埋まって（または召喚できず）SPが余ったら、デッキの順で
    if (!canSummon && (full || sp >= obs.summonCost * 3)) {
      const pu = new Set(obs.legal.powerUp || []);
      for (const t of conf.pu) {
        const d = deck.find(x => x.type === t);
        if (!d || d.lv >= 5 || d.puCost == null || !pu.has(t)) continue;
        if (sp - d.puCost >= obs.summonCost * O.puSpare) ops.push({ op: 'powerUp', type: t });
        break;
      }
    }
    return { ops, note: act ? `${B[act.from].type}${B[act.from].pips}→${B[act.to].type}` : '' };
  }
})();
