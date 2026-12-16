// 強化歯車ロイヤル（楽園）AI 0.1.0  登録ID：gear_royal_paradise
// デッキ前提：強化歯車（EX・クラス15）・ロイヤル・スイッチ・養分・ジョーカー（神々の楽園）。総合環境（version:'mix'）だけ
//
// 考え方（強化歯車の火力の形から）
//   - 1個の強化歯車の火力 ∝ 攻撃力(1+0.5n) × 攻撃回数(1+0.3n) × 出目（n＝塊の大きさ−1）
//   - 塊が8個以上なら1つが活性：さらに 攻撃力×1.5^n・攻撃回数×1.2^n（＝1.8^n）。n=7で約61倍、n=14で約3700倍
//     → いちばん大事なのは「つながった歯車の塊を大きくすること」。出目は2番目（実測：W12で全体の約8割が活性の歯車1個の火力）
//   - 活性の歯車は対象ランダムで、楽園マスに置けば会心が大きく乗る（CD3000・楽園Lv20で約7倍）→ 活性は楽園マスの、出目の高い歯車へ移す
//   - PUは攻撃力+100/Lv（Lv5で5倍）。安いので早めに
//   - 歯車どうしの合成は歯車が減るのでしない。歯車を増やす手段は
//       ジョーカーのコピー（同じ出目の歯車）／歯車以外どうしの合成（20%で歯車）／召喚（20%で歯車）
//   - 出目を上げる手段は養分（同じ出目の歯車へ。歯車は減らない）
//   - スイッチは、離れた歯車を塊につなぐ・楽園マスへ歯車を運ぶのに使う
//   - ロイヤルは盤面が埋まったときの引き直しとして合成する（そのたびに相手を崩す）
//   - 空きマスがあるうちはダイスを減らさない（序盤はSPが足りず、合成で数を減らすと火力が落ちる）
//
// 判断の順（上から試し、打てる手があればそれを1手）
//   1. 暗殺の予告が塊の歯車に来ていたら、養分を入れて逃がす（同じ出目の養分があるとき）
//   2. 活性の移動：同じ塊の中で「会心の倍率×出目」が1.3倍以上の歯車があれば活性を移す
//   3. ジョーカー → 同じ出目の歯車をコピー（いちばん大きい塊につながるジョーカーから）
//   4. スイッチの入れ替え：いちばん大きい塊が大きくなるか、活性の候補（楽園マスの歯車）が1.2倍以上良くなるなら
//   5. 養分 → 同じ出目の歯車（塊の中・楽園マス・出目の高い順）
//   6. ロイヤルどうしの合成（盤面が埋まっているとき。合成先は塊の隣を選ぶ）
//   7. PU（強化歯車をLv5まで）：盤面が埋まっている、または召喚3回分を残せるとき
//   8. 召喚（空きマスがあれば。空きマスがあるときはここで止まり、下の合成はしない）
//   9. 盤面が埋まっているとき：
//      養分でジョーカーを「次の出目の歯車をコピーできる出目」に → 養分どうし → スイッチどうし・同じ出目の歯車がないジョーカーどうし
//      → 同じ出目の歯車がないジョーカーで養分などをコピー（組を作る）→ 歯車以外への養分（マスを空ける）
//  10. それでも何もできなければ：いちばん大きい塊に入っていない歯車どうしを合成
//  11. 出目上げの循環（既定は切ってある）：SPが余って打つ手がないとき、塊が割れない出目の低い歯車どうしを合成して作り直す
//
// 検証（AIRandomDicesim 6.0.0ε のエンジン、version:'mix'。こちら ロイヤル・養分・ジョーカー11、スイッチ15（既定）、歯車15、CD3000、楽園Lv20）
//   練習（シード1〜30）：平均W28.0・中央値26（W3以下の負けは1試合）
//   対 楽園スココンAI 1.6.11（伝説11・適応15・CD3000・楽園）：37勝/40
//   同じAIどうし（ミラー）：9勝/20（動作の確認）。エラー0・同じシードの再現性の一致を確認
//   効かなかったこと：出目上げの循環（練習 28.2→19.9、対スココン 37→26勝）／対戦でW2からロイヤルをいつでも合成（37→31勝。分かれた6試合すべて悪化）
//   負け方：盤面が歯車11〜15個・出目1〜3で止まり（歯車以外のダイスが組を作れず残る）、SPが数十万余ったまま通常ウェーブの雑魚に押し切られる
//
// 版
//   0.1.0（2026-11-20）：初版。指示なしで Claude が立ち回りを設計
(() => {
  const GR_ID = 'gear_royal_paradise';
  RD.defineAgent(GR_ID, {
    name: '強化歯車ロイヤル（楽園）',
    desc: '強化歯車の塊を大きくし（ジョーカーのコピー・スイッチでつなぐ・歯車以外の合成で引き直し）、活性を楽園マスの高い出目へ移す。ロイヤルは盤面が埋まったときの引き直しで打つ。',
    options: {
      activeMoveRatio: 1.3,   // 活性を移すのは、移す先の「会心の倍率×出目」がこの倍以上のとき
      puReserveSummons: 3,    // 盤面に空きがあるとき、PUの後にこの召喚回数分のSPが残るならPU
      gearPuMax: 5,           // 強化歯車のPUの上限
      royalPu: false,         // 強化歯車がLv5のあと、ロイヤルもPUする（既定は切ってある）
      royalFromWave: null,    // 対戦で、このウェーブから盤面が埋まっていなくてもロイヤルどうしを合成する（null＝しない。W2からにすると対楽園スココンで 37→31勝/40）
      dodgeAssassin: true,    // 暗殺の予告を養分で逃がす
      feedJunk: true,         // 盤面が埋まっているとき、歯車以外のダイスに養分を入れてマスを空ける
      nutPairNeedGear: false, // 養分どうしの合成は、合成後の出目の歯車があるときだけ
      stuckGearMerge: true,   // 打つ手がないとき、塊の外の歯車どうしを合成
      cycle: false,           // 出目上げの循環（SPが余って打つ手がないとき、出目の低い歯車どうしを合成して作り直す）
      cycleFromWave: 3,       // 循環するのは、このウェーブから
      cycleMaxJunk: 3,        // 循環するのは、歯車以外のダイスがこの個数以下のとき（ごみが増えて塊が細るのを防ぐ）
      cycleReserve: 10,       // 循環するのは、召喚この回数分のSPがあるとき
      cycleFrontMax: 6,       // 循環するのは、先頭の敵がこの位置（通路の真ん中）より手前のとき
    },
    limits: (o, info) => {
      const asn = info && info.opponentDeck && info.opponentDeck.some(d => d.type === 'assassin');
      return asn ? { interval: 0.1, summonInterval: 0.1, actInterval: 0.1, dragTime: 0.1 }
                 : { interval: 0.5, summonInterval: 0.3, actInterval: 0.3, dragTime: 0.3 };
    },
    create(ctx) {
      const O = ctx.options, NB = ctx.info.board.neighbors;
      const CD = (ctx.info.cfg && ctx.info.cfg.cd) || 2000, BASE_CRIT = ctx.info.baseCrit || 0.05;
      const S = { lastIdle: null };
      const costN = (c, n) => n * c + 5 * n * (n - 1);
      const isGear = d => !!(d && d.type === 'gear');

      // 盤面の歯車の塊（b はダイスの配列）。返り値：{ groups:[[cell..]], of: Map(cell→groupIndex) }
      function gearGroups(b) {
        const seen = new Array(15).fill(false), groups = [], of = new Map();
        for (let i = 0; i < 15; i++) {
          if (!isGear(b[i]) || seen[i]) continue;
          const g = [], q = [i]; seen[i] = true;
          while (q.length) { const x = q.shift(); g.push(x); for (const j of NB[x]) if (!seen[j] && isGear(b[j])) { seen[j] = true; q.push(j); } }
          for (const x of g) of.set(x, groups.length);
          groups.push(g);
        }
        return { groups, of };
      }
      const mainOf = b => { const G = gearGroups(b); let m = []; for (const g of G.groups) if (g.length > m.length) m = g; return m; };
      // マスの会心の倍率（楽園マスの会心率を足す）
      let PAR = {};
      const critMul = cell => { const q = Math.min(1, BASE_CRIT + (PAR[cell] || 0)); return (1 - q) + q * CD / 100; };
      const actScore = (b, cell) => critMul(cell) * b[cell].pips;
      // 塊の中の、活性の候補の最高点
      const bestAct = (b, grp) => { let s = 0; for (const c of grp) s = Math.max(s, actScore(b, c)); return s; };
      // 盤面の評価（塊の大きさが第一、次に活性の候補）
      const evalBoard = b => { const m = mainOf(b); return { size: m.length, act: m.length >= 8 ? bestAct(b, m) : 0, grp: m }; };
      const better = (x, y) => x.size !== y.size ? x.size > y.size : x.act > y.act * 1.2 + 1e-9;

      const opAct = (obs, a, why) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], note: why, more: true });
      const idle = why => { const n = S.lastIdle === why ? undefined : why; S.lastIdle = why; return { ops: [], note: n }; };

      return {
        decide(obs) {
          if (obs.over) return null;
          if (obs.field && obs.field.paradise) { PAR = {}; for (const p of obs.field.paradise) PAR[p.cell] = p.crit; }
          const b = obs.board, ready = !(obs.control.actReadyIn > 0) && !obs.control.dragging;
          const empty = b.filter(d => !d).length;
          const pending = new Set(); for (const p of obs.pending || []) for (const c of p.cells || []) pending.add(c);
          const acts = obs.legal.acts.filter(a => !pending.has(a.to) || a.result === 'feed');
          const cur = evalBoard(b), main = new Set(cur.grp);
          const adjMain = c => NB[c].some(j => main.has(j));
          const gear = obs.deck.find(d => d.type === 'gear'), royal = obs.deck.find(d => d.type === 'royal');

          if (ready) {
            // 1. 暗殺の予告を養分で逃がす
            if (O.dodgeAssassin) for (const p of obs.pending || []) {
              if (p.kind !== 'assassin' || p.from !== 'opponent') continue;
              for (const c of p.cells) {
                if (!isGear(b[c]) || !main.has(c)) continue;
                const a = obs.legal.acts.find(x => x.to === c && x.result === 'feed');
                if (a) return opAct(obs, a, `暗殺の予告の歯車${c}に養分`);
              }
            }
            // 2. 活性の移動
            const act = b.findIndex(d => d && d.gearActive);
            if (act >= 0) {
              let best = null, bs = actScore(b, act) * O.activeMoveRatio;
              for (const a of acts) if (a.result === 'gearMove' && a.from === act) { const s = actScore(b, a.to); if (s > bs) { bs = s; best = a; } }
              if (best) return opAct(obs, best, `活性を移す ${best.from}→${best.to}`);
            }
            // 3. ジョーカー → 歯車のコピー
            {
              let best = null, bv = null;
              for (const a of acts) {
                if (a.result !== 'copy' || !isGear(b[a.to])) continue;
                const nb = b.slice(); nb[a.from] = { type: 'gear', pips: b[a.from].pips };
                const v = evalBoard(nb);
                if (!bv || better(v, bv)) { bv = v; best = a; }
              }
              if (best) return opAct(obs, best, `ジョーカー${best.from}で歯車をコピー（塊${bv.size}）`);
            }
            // 4. スイッチの入れ替え
            {
              let best = null, bv = cur;
              for (const a of acts) {
                if (a.result !== 'swap') continue;
                const nb = b.slice(); nb[a.from] = b[a.to]; nb[a.to] = b[a.from];
                const v = evalBoard(nb);
                if (better(v, bv)) { bv = v; best = a; }
              }
              if (best) return opAct(obs, best, `スイッチ${best.from}⇔${best.to}（塊${cur.size}→${bv.size}）`);
            }
            // 5. 養分 → 歯車
            {
              let best = null, bs = -1;
              for (const a of acts) {
                if (a.result !== 'feed' || !isGear(b[a.to])) continue;
                const s = (main.has(a.to) ? 1e6 : 0) + critMul(a.to) * 100 + b[a.to].pips;
                if (s > bs) { bs = s; best = a; }
              }
              if (best) return opAct(obs, best, `養分で歯車${best.to}の出目+1`);
            }
            // 6. ロイヤルどうしの合成
            if (!empty || (obs.mode === 'battle' && O.royalFromWave != null && obs.wave >= O.royalFromWave)) {
              const r = acts.filter(a => a.result === 'merge' && b[a.from].type === 'royal');
              if (r.length) {
                r.sort((x, y) => (adjMain(y.to) - adjMain(x.to)) || (adjMain(x.from) - adjMain(y.from)) || (b[y.from].pips - b[x.from].pips));
                return opAct(obs, r[0], `ロイヤル合成（出目${b[r[0].from].pips}）`);
              }
            }
          }

          // 7. PU
          const okSum = !(obs.control.summonReadyIn > 0);
          if (gear && gear.lv < O.gearPuMax && gear.puCost != null && obs.legal.powerUp.includes('gear')) {
            if (!empty || obs.sp >= gear.puCost + costN(obs.summonCost, O.puReserveSummons))
              return { ops: [{ op: 'powerUp', type: 'gear' }], note: `強化歯車PU→Lv${gear.lv + 1}`, more: true };
          }
          if (O.royalPu && gear && gear.lv >= O.gearPuMax && royal && royal.puCost != null && obs.legal.powerUp.includes('royal') && !empty)
            return { ops: [{ op: 'powerUp', type: 'royal' }], note: 'ロイヤルPU', more: true };
          // 8. 召喚
          if (empty && obs.sp >= obs.summonCost) {
            if (okSum) return { ops: [{ op: 'summon' }], more: true };
            return idle('召喚の間隔待ち');
          }

          // 9. 盤面が埋まっている：マスを空ける・引き直す（空きがあるうちはダイスを減らさない）
          if (empty) return idle('SP待ち');
          if (!ready) return idle('操作の間隔待ち');
          const gearPips = new Set(); for (const d of b) if (isGear(d)) gearPips.add(d.pips);
          {
            const pref = a => adjMain(a.to) ? 1 : 0;
            const cands = [];
            for (const a of acts) {
              const f = b[a.from], t = b[a.to];
              if (isGear(f) || isGear(t)) continue;
              if (a.result === 'feed') {
                // 養分：ジョーカーに入れて、次の出目の歯車をコピーできるようにする＞マスを空ける
                if (t.type === 'joker' && gearPips.has(t.pips + 1) && !gearPips.has(t.pips)) cands.push([3, a, `養分でジョーカー${a.to}を出目${t.pips + 1}に`]);
                else if (O.feedJunk && (t.type !== 'joker' || !gearPips.has(t.pips))) cands.push([1, a, `養分で${a.to}の出目+1（マスを空ける）`]);
              } else if (a.result === 'merge') {
                if (f.type === 'nutrient') { if (gearPips.has(f.pips + 1) || !O.nutPairNeedGear) cands.push([gearPips.has(f.pips + 1) ? 2.5 : 1.5, a, `養分どうしの合成（出目${f.pips + 1}）`]); }
                else if (f.type === 'switch') cands.push([2, a, 'スイッチどうしの合成（引き直し）']);
                else if (f.type === 'joker' && !gearPips.has(f.pips)) cands.push([2, a, 'ジョーカーどうしの合成（引き直し）']);
              } else if (a.result === 'copy' && !gearPips.has(f.pips) && t.type !== 'joker') {
                // 同じ出目の歯車がないジョーカー：ほかのダイスをコピーして組を作る（次に合成・養分で空ける）
                cands.push([t.type === 'nutrient' ? 2.2 : 1.8, a, `ジョーカー${a.from}で${t.type}をコピー（組を作る）`]);
              }
            }
            if (cands.length) {
              cands.sort((x, y) => (y[0] - x[0]) || (pref(y[1]) - pref(x[1])) || (b[x[1].from].pips - b[y[1].from].pips));
              return opAct(obs, cands[0][1], cands[0][2]);
            }
          }
          // 10. 打つ手がない：塊の外の歯車どうしを合成
          if (O.stuckGearMerge) {
            const g = acts.filter(a => a.result === 'merge' && isGear(b[a.from]) && !main.has(a.from) && !main.has(a.to));
            if (g.length) {
              g.sort((x, y) => (adjMain(y.to) - adjMain(x.to)) || (b[x.from].pips - b[y.from].pips));
              return opAct(obs, g[0], `塊の外の歯車どうしを合成（${g[0].from}→${g[0].to}）`);
            }
          }
          // 11. 出目上げの循環：SPが余っていて打つ手がないとき、塊が割れない出目の低い歯車どうしを合成（空いたマスに召喚して作り直す）
          const junk = b.filter(d => d && !isGear(d)).length;
          if (O.cycle && obs.wave >= O.cycleFromWave && junk <= O.cycleMaxJunk && obs.sp >= costN(obs.summonCost, O.cycleReserve) && (obs.phase === 'wave' || obs.phase === 'roll' || obs.phase === 'cleanup')
              && (!obs.front || obs.front.pos < O.cycleFrontMax)) {
            let best = null, bk = null;
            for (const a of acts) {
              if (a.result !== 'merge' || !isGear(b[a.from]) || !isGear(b[a.to]) || b[a.from].gearActive || b[a.to].gearActive) continue;
              const nb = b.slice(); nb[a.from] = null; nb[a.to] = { type: 'royal', pips: b[a.from].pips + 1 };
              const sz = mainOf(nb).length; if (sz < cur.size - 2) continue;
              const k = [sz, -b[a.from].pips, adjMain(a.to) ? 1 : 0, b[a.to].gearActive ? 0 : 1];
              if (!bk || k.some((v, i) => v !== bk[i]) && (() => { for (let i = 0; i < k.length; i++) if (k[i] !== bk[i]) return k[i] > bk[i]; return false; })()) { bk = k; best = a; }
            }
            if (best) return opAct(obs, best, `出目上げの循環：歯車${best.from}→${best.to}（出目${b[best.from].pips}）`);
          }
          return idle(`打つ手なし（塊${cur.size}）`);
        },
      };
    },
  });
})();
