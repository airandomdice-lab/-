// 月スコープ充電AI 1.0.0（AI API v1）
//   RD.defineAgent('moon_scope_charge_bless', ...)   月・スコープ・充電・ランダム成長・ジョーカー／祝福（一番上ジョーカー・一番下スコープ）
//   RD.defineAgent('moon_scope_charge_switch', ...)  月・スコープ・充電・スイッチ・ランダム成長／コロシアム
// 本家 7.1.0（充電は 7.1.0〜）。中身は同じで、デッキにあるダイス（ジョーカー・スイッチ）の動きだけが加わる
//
// コンセプト：充電はふだん［充電］でレベルを貯め、危ない場面とボスで［放出］。
//   放出の一撃は重いので、スコープの追加弾（確率で、ほかの敵にもスコープの出目の数まで）で雑魚をまとめて倒す。月で速さ・会心・攻撃力を足す
//
// 充電／放出の切り替え（月死充電AI 1.0.0 と同じ）
//   放出：先頭が fireLine を越えた（chargeLine より手前に戻るまで）・中ボスが midFireLine を越えた・SPを使いたい（盤面に空き・スコープのPU）・
//         ボス戦で「いま放出しないとスキルまでに倒せない」
//   充電：それ以外（ボス出現の演出・ボス戦の始め・受けるナイトのスキル前・ふだんの通常ウェーブ）
//
// 盤面の値（手の良し悪しはこれの変化で比べる。合成は種類が抽選なので、デッキの種類ごと〔祝福なら重み付き〕の平均）
//   V ＝ log(雑魚火力) ＋ kBoss×log(ボス火力) ＋ kRate×log(充電の速さ) ＋ kRoom×log(1＋重ねられる組の数＋空きマス)
//   ボス火力：充電1個 A×(1＋0.1×月×活性)×K(c)÷I（I＝1.3÷出目×(1−R)、c＝5%＋月の会心、K(x)＝(1−x)＋x×CD）
//   雑魚火力：ボス火力の式の K(c) を K(c)＋p×min(s,3)×K(max(0.5,c)) にしたもの（p・s＝隣のスコープの確率・出目）
//   充電の速さ：Σ f(出目)（f＝1,2,3,4,5.40,8.33,11.84）
//
// 判断の順番（最初に当てはまったものを行う。1回の判断で操作は1つ、more:true で続ける）
//   0. 充電／放出の切り替え
//   1. ボス戦：受けるナイト（月の星なし）はスキルを待つ
//   2. スコープのPU（W3以降Lv3・W6以降Lv5。召喚5回分のSPを残して）
//   3. スイッチ：入れ替えで V が switchGain 以上上がるなら、いちばん良い入れ替え
//   4. ジョーカー：出目 jokerRgMax 以下のジョーカーは、同じ出目のランダム成長をコピー（出目1〜7のランダムなダイスに変わる＝平均出目4）
//      それ以外のコピーは V が copyGain 以上上がるもののうち、いちばん良いもの
//   5. 召喚（空きがあれば）
//   6. 盤面が埋まっていれば合成（V の期待値がいちばん良いもの）。守るダイス（最高出目の月・スコープ・充電）は使わない。
//      ランダム成長どうしは合成しない（どちらかが変わるのを待つ）。危ない場面では、月の活性を戻す合成を先に
//
// 検証（AIRandomDicesim 6.0.0ε・本家7.1.0・練習・月12・充電/スコープ/ジョーカー11・ランダム成長/スイッチ15・CD3000%・ボスはランダム・判断1秒・フィールドLv20）
//   祝福（上からジョーカー・月・充電・ランダム成長・スコープ）120試合：平均26.3W・中央値29W・下位10% 5W・上位10% 41W・最高49W
//   コロシアム（月・スコープ・充電・スイッチ・ランダム成長）150試合：平均22.0W・中央値23W・下位10% 13W・上位10% 31W・最高41W
//   参考：月死充電AI 1.0.0（月・死・充電・成長・ジョーカー／楽園）は同じ条件で平均14.7W
//   ・ウェーブ開始時の充電Lv（祝福）：W5 100・W10 296・W20 690・W30 1077（月死充電は W10 146）
//   ・祝福：ジョーカー→ランダム成長のコピーをやめると 25.2W、スコープのPUなし 25.9W、kRate・kRoom・fireLine の違いは誤差の範囲
//   ・エラー0、同じシードで再現
(() => {
'use strict';

const OPTIONS = {
  speed: null,          // 判断・操作の間隔（秒）。null＝画面の値のまま
  dangerLine: 8.5,      // 危ない場面：先頭がこの位置（2つ目の角）を越えた
  fireLine: 6,          // 通常ウェーブ：先頭がこの位置を越えたら放出
  chargeLine: 4,        // 放出にした後、先頭がこの位置より手前に戻ったら充電に戻す
  midFireLine: 3,       // 中ボスがこの位置を越えたら放出
  bossMargin: 1.5,      // ボス戦：倒すのに要る秒＋この秒が、スキルまでの秒を超えたら放出
  bossFireLine: 8.5,    // ボス戦：ボスがこの位置を越えたら必ず放出
  hpMargin: 1.3,        // ボス戦：残りHPに掛ける余裕
  travel: 0.3,          // 弾が届くまでの秒
  knightNoStarEat: true, // 月の星がなければナイトは受ける（スキルまでは充電）
  magicianHeal: 0.15,   // マジシャン：1回目の回復の分だけHPに上乗せ
  scopePu: [[3, 3], [6, 5]], // [このウェーブから, このLvまで] スコープをPU（召喚 puSpare 回分のSPを残して）
  puSpare: 5,
  kBoss: 0.7,           // 盤面の値：ボス火力の重み
  kRate: 0.5,           // 盤面の値：充電の速さの重み
  kRoom: 0.3,           // 盤面の値：重ねられる組の数＋空きマスの重み（詰まり防止）
  switchGain: 0.1,      // スイッチの入れ替え：盤面の値がこれ以上上がるなら（0.03 は20.6W、0.1 は22.0W、0.2 は20.1W、入れ替えなし15.8W）
  copyGain: 0.0,        // ジョーカーのコピー：盤面の値がこれより上がるなら
  jokerRgMax: 3,        // この出目以下のジョーカーは、ランダム成長があればコピーする
  noRgMerge: true,      // ランダム成長どうしは合成しない
  guardPips: 4,         // 守るダイス：この出目以上の、最高出目の月・スコープ・充電
};

function makeAgent(name, desc) {
  return {
    name, desc, options: Object.assign({}, OPTIONS),
    limits: o => (o.speed ? { interval: o.speed, actInterval: o.speed, dragTime: o.speed, summonInterval: o.speed } : null),
    create(ctx) {
      const O = ctx.options;
      const NB = ctx.info.board.neighbors;
      const CFG = ctx.info.cfg || {};
      const CD = (CFG.cd || 2000) / 100;
      const BASE_CRIT = ctx.info.baseCrit != null ? ctx.info.baseCrit : 0.05;
      const DECK = ctx.info.deck.map(d => d.type);
      const CLS = {}; for (const d of ctx.info.deck) CLS[d.type] = d.cls;
      const MOON_OK = (ctx.info.deck.find(d => d.type === 'moon') || {}).activeCounts || [3, 5, 7];
      const CHG = 'charge', RG = 'randomgrowth';
      const F = [0, 1, 2, 3, 4, 5.40, 8.33, 11.84];
      const NAME = { moon: '月', scope: 'スコープ', charge: '充電', joker: 'ジョーカー', switch: 'スイッチ', randomgrowth: 'ランダム成長' };
      const nm = t => NAME[t] || t;
      const S = { fireHold: false, idle: null };

      // ---------- 道具 ----------
      const count = (b, t) => b.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
      const md = n => Math.min(...MOON_OK.map(x => Math.abs(n - x)));
      const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };
      const chgMode = obs => { const d = obs.deck.find(x => x.type === CHG); return d && d.mode ? d.mode : 'fire'; };
      const clone = b => b.map(d => (d ? Object.assign({}, d) : null));
      const full = b => !b.some(d => !d);
      const moonActive = b => MOON_OK.includes(count(b, 'moon'));
      const moonStar = b => b.some(d => d && d.type === 'moon' && d.pips === 7);
      const weights = obs => {
        const bl = obs.field && obs.field.blessing;
        if (bl && bl.weights && bl.weights.length === DECK.length) return bl.weights;
        return DECK.map(() => 1 / DECK.length);
      };

      // ---------- 火力と盤面の値 ----------
      const moonAt = (b, i) => { let m = 0; for (const j of NB[i]) { const n = b[j]; if (n && n.type === 'moon' && !n.sealed) m = Math.max(m, n.pips); } return m; };
      const scopeAt = (b, i) => { let s = 0; for (const j of NB[i]) { const n = b[j]; if (n && n.type === 'scope' && !n.sealed) s = Math.max(s, n.pips); } return s; };
      const moonR = (obs, m, A) => (m ? Math.min(0.95, (0.01 * CLS.moon * m + 0.02 * (lv(obs, 'moon') - 1)) * (1 + 0.03 * A)) : 0);
      const scopeP = obs => (CLS.scope ? 0.20 + 0.03 * (CLS.scope - 7) + 0.03 * (lv(obs, 'scope') - 1) : 0);
      const chgAtk = L => 300 + 50 * ((CLS[CHG] || 7) - 7) + 5 * L * (L - 1);
      const K = x => (1 - x) + x * CD;
      // 戻り値 {boss, zako, rate}（攻撃力は1として比だけを見る。boss/zako の絶対値は chgAtk を掛けて使う）
      function power(obs, b) {
        const A = moonActive(b) ? 1 : 0, p = scopeP(obs);
        let boss = 0, zako = 0, rate = 0;
        b.forEach((d, i) => {
          if (!d || d.type !== CHG || d.sealed || d.hacked) return;
          const m = moonAt(b, i), s = scopeAt(b, i);
          const I = 1.3 / d.pips * (1 - moonR(obs, m, A));
          const c = Math.min(1, BASE_CRIT + 0.05 * m * A);
          const atk = (1 + 0.10 * m * A) * (1 - (d.dust || 0)) / I;
          boss += atk * K(c);
          zako += atk * (K(c) + (s ? p * Math.min(s, 3) * K(Math.max(0.5, c)) : 0));
          rate += F[d.pips];
        });
        return { boss, zako, rate };
      }
      function room(b) {
        let n = 0;
        for (let i = 0; i < 15; i++) {
          const x = b[i]; if (!x) { n += 1; continue; }
          for (let j = i + 1; j < 15; j++) {
            const y = b[j]; if (!y || x.pips !== y.pips) continue;
            if (x.type === y.type ? x.pips < 7 : (x.type === 'joker' || y.type === 'joker' || x.type === 'switch' || y.type === 'switch')) n++;
          }
        }
        return n;
      }
      const lg = x => Math.log(1e-3 + x);
      const value = (obs, b) => {
        const P = power(obs, b);
        return lg(P.zako) + O.kBoss * lg(P.boss) + O.kRate * lg(P.rate) + O.kRoom * Math.log(1 + room(b));
      };
      function mergeBoards(b, a) {
        return DECK.map(t => { const nb = clone(b); nb[a.from] = null; nb[a.to] = { type: t, pips: b[a.to].pips + 1 }; return nb; });
      }
      const mergeValue = (obs, b, a) => { const w = weights(obs); return mergeBoards(b, a).reduce((s, nb, k) => s + w[k] * value(obs, nb), 0); };
      function copyBoard(b, a) { const nb = clone(b); nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips }; return nb; }
      function swapBoard(b, a) { const nb = clone(b); nb[a.from] = b[a.to]; nb[a.to] = b[a.from]; return nb; }

      // 守るダイス：出目 guardPips 以上の、最高出目の月・スコープ・充電（同じ出目なら隣の充電の出目が多いほう）
      function guard(b) {
        const g = new Set();
        for (const t of ['moon', 'scope', CHG]) {
          let best = -1, bs = -1;
          b.forEach((d, i) => {
            if (!d || d.type !== t || d.pips < O.guardPips) return;
            const adj = NB[i].reduce((a, j) => a + (b[j] && b[j].type === CHG ? b[j].pips : 0), 0);
            const sc = d.pips * 100 + adj;
            if (sc > bs) { bs = sc; best = i; }
          });
          if (best >= 0) g.add(best);
        }
        return g;
      }

      // ---------- 操作 ----------
      const opAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
      const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });
      const opPu = (t, note) => ({ ops: [{ op: 'powerUp', type: t }], more: true, note });
      const summonReady = obs => obs.legal.summon && !(obs.control && obs.control.summonReadyIn > 1e-9);
      function idle(reason) { if (S.idle === reason) return null; S.idle = reason; return { ops: [], note: reason }; }

      // ---------- SPを使いたいか（充電中は盤面の充電がSPを吸う） ----------
      function scopeGoal(obs) { let g = 1; for (const [w, L] of O.scopePu || []) if (obs.wave >= w) g = L; return g; }
      function wantSp(obs) {
        if (!full(obs.board)) return '盤面に空き';
        if (CLS.scope && lv(obs, 'scope') < scopeGoal(obs)) return `スコープのPU（Lv${lv(obs, 'scope') + 1}）`;
        return null;
      }

      // ---------- ボス戦の見積もり ----------
      function bossInfo(obs) {
        const B = obs.boss;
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
        const eat = B.type === 'knight' && !moonStar(obs.board) && O.knightNoStarEat && B.cast === 0;
        return { hpRem, deadline, pos, eat };
      }
      const bossDps = obs => power(obs, obs.board).boss * chgAtk(lv(obs, CHG));
      const killTime = (obs, hp) => hp * O.hpMargin / Math.max(1, bossDps(obs)) + O.travel;

      function wantMode(obs) {
        if (!obs.board.some(d => d && d.type === CHG)) return { mode: chgMode(obs), why: '盤面に充電なし' };
        const front = obs.enemies[0];
        if (obs.phase === 'intro') { S.fireHold = false; return { mode: 'charge', why: 'ボス出現の演出' }; }
        if (obs.phase === 'boss' && obs.boss) {
          const I = bossInfo(obs);
          if (I.eat) return { mode: 'charge', why: 'ナイトのスキルを受けるまで充電' };
          if (I.pos >= O.bossFireLine) return { mode: 'fire', why: 'ボスが2つ目の角を越えた' };
          const step = (obs.control && obs.control.interval) || 1, t = killTime(obs, I.hpRem);
          if (t + O.bossMargin + step <= I.deadline) return { mode: 'charge', why: `ボス：まだ間に合う（放出で${t.toFixed(1)}秒・スキルまで${I.deadline.toFixed(1)}秒）` };
          return { mode: 'fire', why: `ボス：放出で${t.toFixed(1)}秒・スキルまで${I.deadline.toFixed(1)}秒` };
        }
        const pos = front ? front.pos : 0;
        if (pos >= O.fireLine) S.fireHold = true;
        else if (!front || pos < O.chargeLine) S.fireHold = false;
        if (S.fireHold) return { mode: 'fire', why: `先頭が前に出ている（${pos.toFixed(1)}）` };
        const mid = obs.enemies.find(e => e.bossLike && !e.bossPart && e.pos >= O.midFireLine);
        if (mid) return { mode: 'fire', why: `${mid.name}が前に出ている（${mid.pos.toFixed(1)}）` };
        if (obs.phase === 'wave') { const w = wantSp(obs); if (w) return { mode: 'fire', why: `SPを使いたい（${w}）` }; }
        return { mode: 'charge', why: 'ふだんは充電' };
      }

      // ---------- 月の活性を戻す合成（危ない場面・ボス戦） ----------
      function repairMoon(obs, tag) {
        if (!CLS.moon) return null;
        const b = obs.board, mc = count(b, 'moon'), cur = md(mc);
        if (cur === 0 || !b.some(d => d && d.type === 'moon' && d.pips >= 4)) return null;
        if (!full(b) && summonReady(obs) && obs.sp >= obs.summonCost && md(mc + 1) < cur) return opSummon(`${tag}：召喚（月${mc}個）`);
        const g = guard(b), v0 = value(obs, b);
        let best = null;
        for (const a of obs.legal.acts) {
          if (g.has(a.from) || g.has(a.to)) continue;
          let nb, mcAfter;
          if (a.result === 'merge') {
            if (b[a.from].type !== b[a.to].type) continue;
            const n0 = mc - (b[a.from].type === 'moon' ? 2 : 0);
            // 合成後に月になるかは抽選。外れたときの個数で見る
            if (md(n0) >= cur) continue;
            mcAfter = n0; nb = null;
          } else if (a.result === 'copy' && b[a.to].type === 'moon') {
            mcAfter = mc + 1; if (md(mcAfter) >= cur) continue; nb = copyBoard(b, a);
          } else continue;
          const v = nb ? value(obs, nb) : mergeValue(obs, b, a);
          if (!best || v > best.v) best = { a, v, mcAfter };
        }
        if (best && best.v > v0 - 1.0) return opAct(best.a, obs, `${tag}：月を${best.mcAfter}個に（${nm(b[best.a.to].type)}${b[best.a.to].pips}）`);
        return null;
      }

      // ---------- 盤面の手 ----------
      function bestSwap(obs) {
        const b = obs.board, v0 = value(obs, b);
        const doomed = new Set((obs.pending || []).flatMap(p => p.cells));
        let best = null;
        for (const a of obs.legal.acts) {
          if (a.result !== 'swap' || doomed.has(a.from) || doomed.has(a.to)) continue;
          const v = value(obs, swapBoard(b, a)) - v0;
          if (v >= O.switchGain && (!best || v > best.v)) best = { a, v };
        }
        return best ? opAct(best.a, obs, `スイッチ：${nm(b[best.a.to].type)}${b[best.a.to].pips}と入れ替え（+${best.v.toFixed(3)}）`) : null;
      }
      function bestCopy(obs) {
        const b = obs.board, g = guard(b), v0 = value(obs, b);
        const cs = obs.legal.acts.filter(a => a.result === 'copy' && !g.has(a.from));
        // 低い出目のジョーカー → ランダム成長
        const rg = cs.filter(a => b[a.to].type === RG && b[a.from].pips <= O.jokerRgMax).sort((x, y) => b[x.from].pips - b[y.from].pips)[0];
        if (rg) return opAct(rg, obs, `ジョーカー${b[rg.from].pips}でランダム成長をコピー`);
        let best = null;
        for (const a of cs) {
          if (b[a.to].type === RG) continue;
          const v = value(obs, copyBoard(b, a)) - v0;
          if (v > O.copyGain && (!best || v > best.v)) best = { a, v };
        }
        return best ? opAct(best.a, obs, `ジョーカー${b[best.a.from].pips}で${nm(b[best.a.to].type)}をコピー（+${best.v.toFixed(3)}）`) : null;
      }
      function bestMerge(obs, tag) {
        const b = obs.board, g = guard(b);
        let best = null;
        for (const a of obs.legal.acts) {
          if (a.result !== 'merge') continue;
          const x = b[a.from], y = b[a.to];
          if (x.type !== y.type) continue;
          if (O.noRgMerge && x.type === RG) continue;
          const guarded = g.has(a.from) || g.has(a.to);
          const v = mergeValue(obs, b, a) - (guarded ? 10 : 0) - 0.001 * y.pips;
          if (!best || v > best.v) best = { a, v };
        }
        if (!best) return null;
        const y = b[best.a.to];
        return opAct(best.a, obs, `${tag}：${nm(y.type)}${y.pips}どうしを合成`);
      }
      function scopePu(obs) {
        if (!CLS.scope) return null;
        const d = obs.deck.find(x => x.type === 'scope');
        if (!d || d.puCost == null || d.lv >= scopeGoal(obs)) return null;
        const spare = O.puSpare * obs.summonCost + 5 * O.puSpare * (O.puSpare - 1);
        if ((obs.legal.powerUp || []).includes('scope') && obs.sp - d.puCost >= (full(obs.board) ? 0 : spare)) return opPu('scope', `スコープをLv${d.lv + 1}に`);
        return null;
      }

      // ---------- 判断 ----------
      function decideInner(obs) {
        if (obs.over) return null;
        const b = obs.board;
        // 0. 充電／放出
        if (CLS[CHG]) {
          const W = wantMode(obs);
          if (W.mode !== chgMode(obs)) return opPu(CHG, `${W.mode === 'charge' ? '充電' : '放出'}に切り替え：${W.why}（Lv${lv(obs, CHG)}）`);
        }
        // 1. ボス戦
        if (obs.phase === 'boss' && obs.boss) {
          const I = bossInfo(obs);
          if (I.eat) return idle('ナイト：月の星がないので受ける（それまで充電）');
          const r = repairMoon(obs, 'ボス戦'); if (r) return r;
        }
        const front = obs.enemies[0];
        if (front && front.pos >= O.dangerLine) { const r = repairMoon(obs, '危ない場面'); if (r) return r; }
        // 2. スコープのPU
        const r2 = scopePu(obs); if (r2) return r2;
        // 3. スイッチ
        const r3 = bestSwap(obs); if (r3) return r3;
        // 4. ジョーカー
        const r4 = bestCopy(obs); if (r4) return r4;
        // 5. 召喚
        if (!full(b)) return summonReady(obs) && obs.sp >= obs.summonCost ? opSummon(`W${obs.wave}：召喚`) : idle('召喚：SP待ち');
        // 6. 合成
        return bestMerge(obs, `W${obs.wave}`) || idle(`打つ手なし（充電Lv${lv(obs, CHG)}）`);
      }

      return {
        decide(obs) {
          const r = decideInner(obs);
          if (r && r.ops && r.ops.length && r.ops[0].op === 'act' && obs.control && obs.control.actReadyIn > 1e-9) return null;
          if (r && r.ops && r.ops.length) S.idle = null;
          return r;
        },
      };
    },
  };
}

RD.defineAgent('moon_scope_charge_bless', makeAgent('月スコープ充電（祝福）',
  '月・スコープ・充電・ランダム成長・ジョーカー（祝福：一番上ジョーカー・一番下スコープ）。充電はふだん充電、危ない場面とボスで放出。スコープの追加弾で雑魚をまとめて倒す'));
RD.defineAgent('moon_scope_charge_switch', makeAgent('月スコープ充電スイッチ（コロシアム）',
  '月・スコープ・充電・スイッチ・ランダム成長（コロシアム）。充電はふだん充電、危ない場面とボスで放出。スイッチで月・スコープの隣に充電を寄せる'));
})();
