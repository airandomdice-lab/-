// 祝福盾核吸収AI 0.4.0（AI API v1・AIRandomDicesim 9.2.7）　登録ID：blessing_shield_nuke_absorb
// 想定デッキ：核・盾・ジョーカー・適応・吸収（祝福。この並びで確定：核が一番上、吸収が一番下）
// 土台：祝福盾核召喚AI 0.1.0。核の打ち方とボスの受け方は同じ
//
// 用語
//   通す敵：盾で止まる分・加速を入れて先を動かすと、このウェーブ中にゴールする敵
//   総数：盤面のダイスを出目1に直した個数の合計 Σ2^(出目−1)
//   種：ジョーカー・適応の受け皿になる、同じ出目の核
//   SPが余っている：SPが次の召喚の richMul 倍以上
//
// 召喚と吸収の違い → 吸収の決まり
//   召喚は合成した時に得をする（ダイスが1個増える）。吸収は合成では得をせず、盤面で敵に当て続けると得をする
//   1. SPが余っていない間は、一番出目の高い吸収を合成に使わない（盤面から吸収を切らさない）【0.2.0】
//   2. 吸収は敵1体に1回だけ付き、付けたダイスの出目で量が決まる（上書きできない）。低い出目の吸収は先に付いて損をさせる
//      → SPが余っていない間は、守っていない吸収どうしを盤面が埋まる前でも合成する【0.2.0】
//   3. PUで量が増える（Lv1の13倍まで）→ 吸収のPUを召喚より先に（1W Lv2、2W Lv3、4W Lv4、6W〜 Lv5。0.3.0より少し遅らせ、序盤のSPを召喚に回す【0.4.0】）
//   4. SPが余ったら吸収は役目を終える → 守りを外し、盤面を空ける時に真っ先に使う
//   5. 盤面を空ける合成は、盤面が埋まり、次の召喚のSPがある時だけ。吸収 → 盾 → ジョーカー → コピーで組を作る → 余っている適応 の順
//   6. 適応＋召喚はダイスが1個増えるが、適応＋吸収は核の相方になれる適応を失うだけ
//      → 適応を核以外と合成するのは、余っている時（同じ出目の核がない、または核より数が多い）だけ【0.3.0】
//        全部やめると詰まるので、余りは使う。余りなら吸収・盾・適応・ジョーカーのどれとでも合成する
//   一番下が吸収：盾を5個残す ／ それ以外：盾を3個残す。一番下が適応の時だけ、ジョーカーは低い出目の核からコピー
// 雑魚・中ボスへの核：通す敵がいる時だけ、巻き込みが一番多い時刻に着弾するように打つ（ふつう盾が外れる直前）。種が残る組から
// ボスへの核：1発で倒せる高い出目 → 削りきれる最小の出目 → 最高の出目。holdPos のボスは殴って待つ
//   レオン前は召喚を止める。ただし、通す敵がいて打てる核の組がなければ召喚する【0.4.0】
//   ナイト・レオン・マジシャンは条件を満たせばスキルを受ける。スライムは試合で1回だけ通す
// 測定と、試して入れなかった動きは「祝福盾核吸収AI_まとめ0.4.0.md」。未実装：暗殺対面
(() => {
'use strict';
RD.defineAgent('blessing_shield_nuke_absorb', {
  name: '祝福盾核吸収AI', desc: '祝福の盾核（核・盾・ジョーカー・適応・吸収）用のAI。核が一番上なら、残りの並びは問わない',
  options: {
    speed: 0.5,           // 判断・召喚・重ねる操作・ドラッグの秒（nullなら画面の設定のまま）
    flight: 0.6,          // 核を離してから着弾までの見込み（秒）。これにドラッグ時間を足して、着弾の時刻を合わせる
    goalMargin: 1,        // 最初の1体がゴールする何秒前までに着弾させるか
    horizon: 16,          // 何秒先まで予測するか
    holdPos: { 1: { all: 8.5 }, 2: { hacker: 8.5 } }, // ウェーブ→ボス→この位置を越えるまで核を打たず殴る
    // ---- 吸収 ----
    absorbPu: [[1, 2], [2, 3], [4, 4], [6, 5]],         // 吸収のPU。[ウェーブ, 目標Lv] の並び：そのウェーブから目標Lvまで上げる
    absorbPuNeed: 1,      // 吸収がこの個数以上ある時だけPUする
    richMul: 10,          // SPが次の召喚の何倍以上あれば「SPが余っている」とみなすか
    absorbGuard: 1,       // SPが余っていない間、出目の高い順に吸収をこの個数だけ合成に使わない
    absorbMix: true,      // SPが余っていない間も、守っていない吸収どうしは盤面が埋まる前に合成する
    // ---- 盤面を空ける ----
    roomAt: 15,           // ダイスがこの個数以上なら盤面を空ける
    roomNeedSp: true,     // 次の召喚のSPがある時だけ空ける
    roomOrder: ['absorb+absorb', 'shield+shield', 'joker+joker', 'adaptive+absorb', 'adaptive+shield', 'adaptive+adaptive', 'adaptive+joker'],
    spareMin: 1,          // 適応を核以外と合成するのは、この出目以上で、同じ出目の核より数が多い（余っている）時だけ（0で制限なし）
    jamCopy: true,        // 空ける合成がなければ、ジョーカーで盾・吸収・適応をコピーして合成の組を作る
    shieldKeep: null,     // 盤面を空ける時も、盾をこの個数は残す（null：デッキの一番下が吸収なら5、それ以外は3）
    // ---- ボスのスキルを受けるか ----
    knightShields: 4, knightNukes: 3, // 盾がこの数以上・核がこの数以下ならナイトを受ける（knightShields 99 で受けない）
    leonTotal: 120,       // 総数がこれ以上ならレオンを受ける（9999で受けない）
    magiTotal: 120,       // 総数がこれ以上ならマジシャンを受ける（9999で受けない）
    magiShrink: 8,        // 受けるとき、ボスの何秒前から召喚を止めて盤面を縮めるか
    // ---- 盾・ジョーカー ----
    shieldGoal: 0,        // ふだんのウェーブの盾の目標の個数（ジョーカーでコピー。0でコピーしない）
    shieldGoalKnight: 4,  // ボスがナイトのウェーブの盾の目標の個数
    puShieldMax: 5,       // 盾があり、盤面が埋まって次の召喚SPも残るなら、このLvまで盾をPU
    jokerLow: null,       // ジョーカーは低い出目の核からコピー（falseなら高い出目から。null：デッキの一番下が適応ならtrue、それ以外はfalse）
    // ---- 召喚を止める ----
    leonStop: 30,         // レオンの何秒前から召喚を止めるか（咆哮かレオンが倒れるまで。0で止めない）
    leonStopNukes: 4,     // 核がこの数より少なければ止めない
    leonDanger: true,     // レオン前でも、通す敵がいて打てる核の組がなければ召喚する
    leonStop1: 3,         // 1Wのレオン：盾と核が合わせてこの数以上なら、残り秒に関係なく止める（99で使わない）
    // ---- 核の選び方 ----
    seedMax: 3,           // 雑魚には、打った後もその出目の核が残る組をこの出目まで探して先に打つ（0で使わない）
    slimeSkipSum: 10,     // スライムをスキップする「すぐ打てる出目の合計」の上限（-1でスキップしない）
    slimeSkipFrom: 2,     // スキップを使い始めるウェーブ
  },
  limits: o => o.speed == null ? null : { interval: o.speed, summonInterval: o.speed, actInterval: o.speed, dragTime: o.speed },
  create(ctx) {
    const o = ctx.options, LEN = ctx.info.trackLength || 12;
    const xy = d => d <= 3.5 ? [0, d] : d <= 8.5 ? [d - 3.5, 3.5] : [5, 3.5 - (d - 8.5)];
    const nk = ctx.info.deck.find(d => d.type === 'nuke'), pct = nk ? 0.20 + 0.02 * (nk.cls - 7) : 0.2;
    const R = ctx.info.cfg.nukeR || 2.4;
    const bottom = ctx.info.deck[ctx.info.deck.length - 1].type;
    const shieldKeep = o.shieldKeep != null ? o.shieldKeep : bottom === 'absorb' ? 5 : 3, jokerLow = o.jokerLow != null ? o.jokerLow : bottom === 'adaptive';
    let shots = [];              // 打った核 {t, id, p}
    let skipUsed = false, skipW = 0, judgedW = 0; // スライムのスキップ
    let take = false, takeW = 0; // このウェーブのボスのスキルを受けるか
    return { decide(obs) {
      const b = obs.board, ctl = obs.control || {}, W = obs.wave, bt = obs.bossType, drag = ctl.dragTime || 0;
      const cells = t => b.filter(d => d && d.type === t && !d.sealed).map(d => d.cell);
      const cnt = t => b.filter(d => d && d.type === t).length;
      const dice = b.filter(Boolean).length, full = dice === b.length, total = b.reduce((s, d) => s + (d ? 2 ** (d.pips - 1) : 0), 0);
      const isWave = obs.phase === 'wave';
      // ---- ボスのスキルを受けるか（ボスが出るまで毎回見直し、出たら固定） ----
      if (isWave || obs.phase === 'intro' || takeW !== W) {
        takeW = W;
        take = bt === 'knight' ? cnt('shield') >= o.knightShields && cnt('nuke') <= o.knightNukes : bt === 'leon' ? total >= o.leonTotal : bt === 'magician' ? total >= o.magiTotal : false;
      }
      const meteor = (obs.pending || []).find(p => p.kind === 'meteor' && p.from !== 'opponent');
      const holding = !!(take && obs.phase === 'boss' && obs.boss && !obs.boss.part && (obs.boss.cast < 1 || meteor));
      const shrink = take && bt === 'magician' && (obs.phase === 'intro' || holding || (isWave && obs.timeLeft != null && obs.timeLeft <= o.magiShrink));
      // ---- スライムのスキップ（ボスが出た時に決める） ----
      if (bt === 'slime' && obs.phase === 'boss' && judgedW !== W) {
        judgedW = W; let sum = 0;
        for (let p = 1; p <= 6; p++) { const c = t => b.filter(d => d && !d.sealed && d.type === t && d.pips === p).length, N = c('nuke'), k = Math.min(N, c('adaptive')); sum += (k + ((N - k) >> 1)) * Math.min(p, 4); }
        if (!skipUsed && W >= o.slimeSkipFrom && obs.life >= 3 && sum <= o.slimeSkipSum) { skipUsed = true; skipW = W; }
      }
      const skipping = skipW === W && obs.phase === 'boss';
      // ---- 先の予測（盾で止まる分・加速を入れる） ----
      const predict = () => {
        const es = obs.enemies, tl = isWave ? obs.timeLeft : 1e9, flow = (obs.opponent && obs.opponent.flow) || 0, DT = 0.25;
        const sp = es.map(e => (e.baseSpeed || 0.6) * (1 - (e.slow || 0) + flow)), ps = es.map(e => e.pos), gone = es.map(() => false);
        const stop = (k, t) => obs.shields.some(s => s.left > t && Math.abs(ps[k] - s.pos) <= 0.3 + es[k].size / 2);
        const H = []; let tg = Infinity; // H[i]：i×DT 秒後に先頭へ着弾した時の巻き込み数。tg：最初の1体がゴールする時刻
        for (let t = 0; t <= Math.min(tl, o.horizon) + 1e-9; t += DT) {
          let m = -1; for (let k = 0; k < ps.length; k++) if (!gone[k] && (m < 0 || ps[k] > ps[m])) m = k;
          if (m < 0) break;
          const [cx, cy] = xy(ps[m]); let n = 0;
          for (let k = 0; k < ps.length; k++) if (!gone[k]) { const [x, y] = xy(ps[k]); if (Math.hypot(x - cx, y - cy) <= R) n++; }
          H.push(n);
          for (let k = 0; k < ps.length; k++) if (!gone[k] && !stop(k, t)) { ps[k] += sp[k] * DT; if (ps[k] >= LEN) { gone[k] = true; tg = Math.min(tg, t); } }
        }
        return { H, tg, DT };
      };
      // ---- レオン前は召喚を止める ----
      const stop1 = W === 1 && cnt('shield') + cnt('nuke') >= o.leonStop1, stopN = cnt('nuke') >= o.leonStopNukes;
      let leonWait = bt === 'leon' && o.leonStop > 0 && (isWave ? stop1 || (obs.timeLeft <= o.leonStop && stopN)
        : (obs.phase === 'intro' || (obs.phase === 'boss' && obs.boss && obs.boss.cast < 1)) && (stopN || stop1));
      // レオン前でも、通す敵がいて打てる核の組がなければ召喚する
      if (leonWait && o.leonDanger && isWave && obs.enemies.length) {
        const n = (t, p) => b.filter(d => d && !d.sealed && d.type === t && d.pips === p).length; let ok = false;
        for (let p = 1; p <= 6; p++) if (n('nuke', p) && n('nuke', p) + n('adaptive', p) >= 2) ok = true;
        if (!ok && predict().tg < Infinity) leonWait = false;
      }
      // ---- PU ----
      const D = t => obs.deck.find(d => d.type === t), up = (t, why) => ({ ops: [{ op: 'powerUp', type: t }], more: true, note: `${why}をLv${D(t).lv + 1}へ` });
      const ab = D('absorb'), rich = obs.sp >= obs.summonCost * o.richMul;
      const abs = b.filter(d => d && d.type === 'absorb').sort((x, y) => y.pips - x.pips || x.cell - y.cell);
      const guard = new Set(rich ? [] : abs.slice(0, o.absorbGuard).map(d => d.cell));
      if (ab) {
        const goal = o.absorbPu.reduce((m, [w, l]) => W >= w ? Math.max(m, l) : m, 1);
        if (ab.lv < goal && cnt('absorb') >= o.absorbPuNeed && obs.legal.powerUp.includes('absorb')) return up('absorb', '吸収');
      }
      const sd = D('shield');
      if (sd && cnt('shield') && sd.lv < o.puShieldMax && full && obs.legal.powerUp.includes('shield') && obs.sp - sd.puCost >= obs.summonCost) return up('shield', '盾');
      // ---- 召喚 ----
      if (obs.legal.summon && !shrink && !leonWait && !(ctl.summonReadyIn > 1e-9)) return { ops: [{ op: 'summon' }], more: true, note: '召喚' };
      if (ctl.dragging || ctl.actReadyIn > 1e-9) return null;
      // ---- 道具 ----
      const L = new Map(obs.legal.acts.map(a => [a.from * 15 + a.to, a]));
      const act = (a, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: b[a.from].id, toId: b[a.to].id, expect: a.result }], more: true, note });
      const pair = (A, B, p, res = 'merge') => { for (const x of cells(A)) for (const y of cells(B)) { if (x === y || b[x].pips !== p || (res === 'merge' && (guard.has(x) || guard.has(y)))) continue; const a = L.get(x * 15 + y); if (a && a.result === res) return a; } return null; };
      const low = (A, B, res) => { for (let p = 1; p <= 7; p++) { const a = pair(A, B, p, res); if (a) return a; } return null; };
      const high = (A, B, res) => { for (let p = 7; p >= 1; p--) { const a = pair(A, B, p, res); if (a) return a; } return null; };
      const shot = p => pair('adaptive', 'nuke', p) || pair('nuke', 'nuke', p);
      const shotLow = () => { for (let p = 1; p <= 6; p++) { const a = shot(p); if (a) return a; } return null; };
      const shotHigh = () => { for (let p = 6; p >= 1; p--) { const a = shot(p); if (a) return a; } return null; };
      // 雑魚用：打った後も同じ出目の核（種）が残る組を低い出目から（seedMax まで）
      const seedPair = () => { for (let p = 1; p <= o.seedMax; p++) { const n = cells('nuke').filter(i => b[i].pips === p).length, a = shot(p); if (a && n - (b[a.from].type === 'adaptive' ? 1 : 2) >= 1) return a; } return null; };
      // ---- 飛んでいる核 ----
      const nd = b.find(d => d && d.type === 'nuke' && d.state && d.state.flying), left = {};
      if (nd) for (const x of nd.state.flying) left[x.targetId] = (left[x.targetId] || 0) + 1;
      shots = shots.filter(s => { if (obs.t - s.t < drag + 0.1) return true; if (obs.t - s.t > 5) return false; if (nd) { if (left[s.id] > 0) { left[s.id]--; return true; } return false; } return obs.t - s.t < 1.8; });
      const f = obs.enemies[0];
      const fire = (a, why) => { shots.push({ t: obs.t, id: f ? f.id : 0, p: b[a.from].pips }); return act(a, `核を打つ（出目${b[a.from].pips}）：${why}`); };
      const bossRest = f ? f.hp - shots.filter(s => s.id === f.id).reduce((x, s) => x + f.maxHp * pct * s.p, 0) : 0;
      // ---- マジシャンの予告のマスへ重ねる ----
      if (holding && meteor) {
        const c = meteor.cells[0], isN = a => b[a.from].type === 'nuke' || b[a.to].type === 'nuke';
        const as = obs.legal.acts.filter(a => a.to === c && a.result === 'merge' && meteor.in > drag + 0.05);
        const a = as.find(x => !isN(x)) || as.find(x => f && bossRest - f.maxHp * pct * b[x.from].pips > f.maxHp * 0.05);
        if (a) { const n = `メテオのマスへ重ねる（${a.from}→${a.to}）`; return isN(a) ? fire(a, n) : act(a, n); }
      }
      // ---- 核を打つ ----
      if (f && f.bossLike && f.kind !== 'mid') {
        const hp = o.holdPos && o.holdPos[W] || {}, hold = hp[bt] || hp.all || 0;
        if (!holding && !skipping && f.pos >= hold && bossRest > 0) {
          let a = null; const dmg = p => f.maxHp * pct * p;
          if (dmg(3) < bossRest) for (let p = 6; p >= 4 && !a; p--) if (dmg(p) >= bossRest) a = shot(p); // 出目3以下では倒しきれない時は、1発で倒せる高い出目から
          for (let p = 1; p <= 6 && !a; p++) if (dmg(p) >= bossRest) a = shot(p);
          a = a || shotHigh(); if (a) return fire(a, `ボス（残り${Math.round(bossRest / f.maxHp * 100)}%）`);
        }
      } else if (f && !shots.length) {
        const { H, tg, DT } = predict();
        if (tg < Infinity && H.length) {
          const i0 = Math.min(H.length - 1, Math.round((drag + o.flight) / DT)), last = Math.min(H.length - 1, Math.max(i0, Math.floor((tg - o.goalMargin) / DT)));
          let bi = i0; for (let i = i0; i <= last; i++) if (H[i] >= H[bi]) bi = i;
          if (bi <= i0 + 1) { const a = seedPair() || shotLow(); if (a) return fire(a, `今打つのが一番多い・${H[i0]}体`); }
        }
      }
      // ---- ジョーカー ----
      if (cnt('shield') < (bt === 'knight' ? o.shieldGoalKnight : o.shieldGoal)) { const a = low('joker', 'shield', 'copy'); if (a) return act(a, '盾をコピー'); }
      { const a = (jokerLow ? low : high)('joker', 'nuke', 'copy'); if (a) return act(a, '核をコピー'); }
      if (o.absorbMix && !rich) { const a = low('absorb', 'absorb'); if (a) return act(a, '吸収を混ぜる'); }
      // ---- 盤面を空ける・縮める ----
      if (shrink || (dice >= o.roomAt && (!o.roomNeedSp || obs.sp >= obs.summonCost))) {
        const jam = () => { if (o.jamCopy) for (let p = 1; p <= 6; p++) for (const t of ['absorb', 'shield', 'adaptive']) { if (t === 'absorb' && b.some(d => d && d.type === t && d.pips === p && guard.has(d.cell))) continue; const a = pair('joker', t, p, 'copy'); if (a) return a; } return null; };
        let jd = false;
        for (const x of o.roomOrder) {
          const [A, B] = x.split('+');
          if (A === 'adaptive' && !jd) { jd = true; const a = jam(); if (a) return act(a, '合成の組を作るためにコピー'); }
          if ((A === 'shield' || B === 'shield') && cnt('shield') <= shieldKeep) continue;
          if ((A === 'absorb' || B === 'absorb') && cnt('absorb') <= 0) continue;
          let a = null;
          if (A === 'adaptive' && o.spareMin && !shrink) { for (let p = o.spareMin; p <= 6 && !a; p++) { const n = t => b.filter(d => d && !d.sealed && d.type === t && d.pips === p).length; if (n('adaptive') > n('nuke')) a = pair(A, B, p); } }
          else a = low(A, B);
          if (a) return act(a, shrink ? 'マジシャン前に盤面を縮める' : `盤面を空ける（${x}）`);
        }
        if (!jd) { const a = jam(); if (a) return act(a, '合成の組を作るためにコピー'); }
      }
      return null;
    } };
  },
});
})();
