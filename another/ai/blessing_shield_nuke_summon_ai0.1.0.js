// 祝福盾核召喚AI 0.1.0（AI API v1・AIRandomDicesim 9.2.7）　登録ID：blessing_shield_nuke_summon
// 中身は「盾核テンプレAI 0.4.0」（旧ID shield_nuke_template）と同じ。2026-12-23 に名前と版を付け直した
// 想定デッキ：核・召喚・適応・ジョーカー・盾（祝福。核が一番上、盾が一番下）
// 旧テンプレ 0.3.0 からの変更（ユーザーとの会話 2026-12-22〜23）
//   ・種を残す：雑魚には、打った後もその出目の核が残る組を先に打つ（出目1→2→3の順に探す。出目4以上は残す）
//     種＝ジョーカー・適応の受け皿になる、同じ出目の核
//   ・ボスを1発で倒せる出目4以上の組が複数あれば、高い出目から打つ（盤面を広く使う）
//   ・試したが既定では切ってある動き：preMerge・lowOrder・knightStar（下の測定）
//
// 用語
//   通す敵：盾で止まる分・加速を入れて先を動かすと、このウェーブ中にゴールする敵
//   総数：盤面のダイスを出目1に直した個数の合計 Σ2^(出目−1)
//   すぐ打てる出目の合計：核＋適応・核＋核の組の出目の合計（1組の出目は4を上限に数える）
//
// 雑魚・中ボスへの核
//   ・通す敵がいなければ打たない（残りはボスに吸収される）
//   ・着弾の時刻ごとに巻き込める数を予測し、一番多い時刻（同じ数なら遅いほう）に着弾するように打つ
//     盾で先頭が止まっている間は後続が追いつくので、ふつう盾が外れる直前になる
//   ・最初の1体がゴールする goalMargin 秒前までには着弾させる
//   ・これから置かれる盾・これから湧く敵は計算に入らない
// ボスへの核
//   ・飛んでいる核の分を引いた残りHPで数え、続けて打つ。削りきれる最小の出目 → なければ最高の出目
//   ・holdPos のボスは、その位置を越えるまで打たない
//   ・ナイト：盾が多く核が少なければ、スキルを受けてから倒す
//   ・レオン・マジシャン：総数が多ければ、スキルを受けてから倒す（マジシャンは盤面を縮め、予告のマスへ合成を重ねる）
//   ・スライム：ライフが3以上で、すぐ打てる出目の合計が slimeSkipSum 以下なら、試合で1回だけ打たずに通す
//
// 測定（練習。複合・HP6.0.5・祝福Lv18・伝説11/ほか15・CD2500・ボスはスネークとサイレント以外・操作0.5秒・W70で打ち切り）
//   旧テンプレ 0.3.0 との比較（シード14001〜14090・15001〜15085）：W70到達 61%→72%、分かれた66試合で43勝23敗。W12まではほぼ同じ
//   既定との差（シード16001〜・17001〜・18001〜の計172試合。平均W・W70で分かれた試合）
//     preMerge 3（打つ前に出目3以上の適応の合成を試す） −2.0±0.9・15勝21敗
//     lowOrder [2,3,1,4,5,6]（出目1の種は2・3の後）     −2.7±1.3・27勝34敗
//     両方                                              −2.8±1.4・27勝31敗
//     knightStar ['shield']（星の引き直し）              −0.6±0.3・4勝8敗（2回目のスキルまで受けたのは350戦で3回だけ）
//   雑魚に打った核の92%は種が残る組だった（40試合）
//   未実装：暗殺対面
(() => {
'use strict';
RD.defineAgent('blessing_shield_nuke_summon', {
  name: '祝福盾核召喚AI', desc: '祝福の盾核（核・召喚・適応・ジョーカー・盾）用のAI',
  options: {
    speed: 0.5,           // 判断・召喚・重ねる操作・ドラッグの秒（nullなら画面の設定のまま）
    flight: 0.6,          // 核を離してから着弾までの見込み（秒）。これにドラッグ時間を足して、着弾の時刻を合わせる
    goalMargin: 1,        // 最初の1体がゴールする何秒前までに着弾させるか
    horizon: 16,          // 何秒先まで予測するか
    holdPos: { 1: { all: 8.5 }, 2: { hacker: 8.5 } }, // ウェーブ→ボス→この位置を越えるまで核を打たず殴る
    chain: true,          // ボスへ続けて打つ（falseなら1発ずつ着弾を待つ）
    knightShields: 4, knightNukes: 3, // 盾がこの数以上・核がこの数以下ならナイトを受ける（knightShields 99 で受けない）
    leonTotal: 120,       // 総数がこれ以上ならレオンを受ける（9999で受けない）
    magiTotal: 120,       // 総数がこれ以上ならマジシャンを受ける（9999で受けない）
    magiShrink: 8,        // 受けるとき、ボスの何秒前から召喚を止めて盤面を縮めるか
    magiPile: true,       // 予告のマスへ合成を重ねる
    summonWaves: 1,       // このウェーブまで：ジョーカーで召喚をコピーし、適応も召喚と混ぜる
    adaptSummonLater: true, // そのあとも召喚＋適応を合成する
    shieldGoal: 0,        // ふだんのウェーブの盾の目標の個数（ジョーカーでコピー。0でコピーしない）
    shieldGoalKnight: 4,  // ボスがナイトのウェーブの盾の目標の個数
    leonStop: 30,         // レオンの何秒前から召喚を止めるか（咆哮かレオンが倒れるまで。0で止めない）
    leonStopNukes: 4,     // 核がこの数より少なければ止めない
    leonStop1: 3,         // 1Wのレオン：盾と核が合わせてこの数以上なら、残り秒に関係なく止める（99で使わない）
    seedMax: 3,           // 雑魚には、打った後もその出目の核が残る組をこの出目まで探して先に打つ（0で使わない）
    bossHigh: true,       // 1発で倒せる出目4以上の組が複数あれば、高い出目から打つ（盤面を広く使う）
    knightStar: [], // ナイト戦：スキルの後、星（出目7）がこの種類でなければもう一度スキルを受けて引き直す（例 ['shield']。[]で使わない）
    preMerge: 0,          // 種が残る組がなければ、打つ前にこの出目以上の 適応＋召喚・適応同士・適応＋ジョーカー を試す（例 3。0で使わない）
    lowOrder: [1, 2, 3, 4, 5, 6], // それでもなければ打つ出目の順
    knightHigh: 4,        // 引き直さない条件：星以外のこの出目以上のダイスのうち、核と盾が半分以上（0で条件なし）
    knightStarPos: 8.5,   // 次のスキルの時にナイトがこの位置を越えていそうなら引き直さない
    slimeSkipSum: 10,     // スライムをスキップする「すぐ打てる出目の合計」の上限（-1でスキップしない）
    slimeSkipFrom: 2,     // スキップを使い始めるウェーブ
    puShieldMax: 5, puNeedFull: true, // 盾があり、盤面が埋まって次の召喚SPも残るなら盾をPU
  },
  limits: o => o.speed == null ? null : { interval: o.speed, summonInterval: o.speed, actInterval: o.speed, dragTime: o.speed },
  create(ctx) {
    const o = ctx.options, LEN = ctx.info.trackLength || 12;
    const xy = d => d <= 3.5 ? [0, d] : d <= 8.5 ? [d - 3.5, 3.5] : [5, 3.5 - (d - 8.5)];
    const nk = ctx.info.deck.find(d => d.type === 'nuke'), pct = nk ? 0.20 + 0.02 * (nk.cls - 7) : 0.2;
    const R = ctx.info.cfg.nukeR || 2.4;
    let shots = [];              // 打った核 {t, id, p}
    let skipUsed = false, skipW = 0, judgedW = 0; // スライムのスキップ
    let take = null, takeW = 0;  // このウェーブのボスのスキルを受けるか
    return { decide(obs) {
      const b = obs.board, ctl = obs.control || {}, W = obs.wave, bt = obs.bossType;
      const cells = t => b.filter(d => d && d.type === t && !d.sealed).map(d => d.cell);
      const cnt = t => b.filter(d => d && d.type === t).length;
      const full = b.every(Boolean), total = b.reduce((s, d) => s + (d ? 2 ** (d.pips - 1) : 0), 0);
      const isWave = obs.phase === 'wave';
      // ---- ボスのスキルを受けるか（ボスが出るまで毎回見直し、出たら固定） ----
      if (isWave || obs.phase === 'intro' || takeW !== W) {
        takeW = W;
        take = bt === 'knight' ? cnt('shield') >= o.knightShields && cnt('nuke') <= o.knightNukes : bt === 'leon' ? total >= o.leonTotal : bt === 'magician' ? total >= o.magiTotal : false;
      }
      const meteor = (obs.pending || []).find(p => p.kind === 'meteor' && p.from !== 'opponent');
      const holding = !!(take && obs.phase === 'boss' && obs.boss && !obs.boss.part && (obs.boss.cast < 1 || meteor));
      // 星の引き直し：次のスキルまで待っても位置に余裕があり、核の数が足りている時だけ
      const stars = b.filter(d => d && d.pips === 7), kb = obs.boss;
      const reroll = !!(bt === 'knight' && obs.phase === 'boss' && kb && !kb.part && kb.cast >= 1 && kb.skillIn != null && obs.enemies[0] && o.knightStar.length && stars.some(d => !o.knightStar.includes(d.type))
        && !(o.knightHigh && (H4 => H4.length && H4.filter(d => d.type === 'nuke' || d.type === 'shield').length * 2 >= H4.length)(b.filter(d => d && d.pips >= o.knightHigh && d.pips < 7)))
        && b.filter(Boolean).length >= 12 && obs.enemies[0].pos + 0.6 * kb.skillIn <= o.knightStarPos);
      const shrink = take && bt === 'magician' && (obs.phase === 'intro' || holding || (isWave && obs.timeLeft != null && obs.timeLeft <= o.magiShrink));
      // ---- スライムのスキップ（ボスが出た時に決める） ----
      if (bt === 'slime' && obs.phase === 'boss' && judgedW !== W) {
        judgedW = W; let sum = 0;
        for (let p = 1; p <= 6; p++) { const c = t => b.filter(d => d && !d.sealed && d.type === t && d.pips === p).length, N = c('nuke'), k = Math.min(N, c('adaptive')); sum += (k + ((N - k) >> 1)) * Math.min(p, 4); }
        if (!skipUsed && W >= o.slimeSkipFrom && obs.life >= 3 && sum <= o.slimeSkipSum) { skipUsed = true; skipW = W; }
      }
      const skipping = skipW === W && obs.phase === 'boss';
      // ---- レオン前は召喚を止める ----
      const leonWait = bt === 'leon' && o.leonStop > 0 && ((isWave && (W === 1 && cnt('shield') + cnt('nuke') >= o.leonStop1 || obs.timeLeft <= o.leonStop && cnt('nuke') >= o.leonStopNukes))
        || ((obs.phase === 'intro' || (obs.phase === 'boss' && obs.boss && obs.boss.cast < 1)) && (cnt('nuke') >= o.leonStopNukes || (W === 1 && cnt('shield') + cnt('nuke') >= o.leonStop1))));
      // ---- PU・召喚 ----
      const sd = obs.deck.find(d => d.type === 'shield');
      if (sd && cnt('shield') && sd.lv < o.puShieldMax && (full || !o.puNeedFull) && obs.legal.powerUp.includes('shield') && obs.sp - sd.puCost >= obs.summonCost)
        return { ops: [{ op: 'powerUp', type: 'shield' }], more: true, note: `盾をLv${sd.lv + 1}へ` };
      if (obs.legal.summon && !shrink && !leonWait && !(ctl.summonReadyIn > 1e-9)) return { ops: [{ op: 'summon' }], more: true, note: '召喚' };
      if (ctl.dragging || ctl.actReadyIn > 1e-9) return null;
      // ---- 道具 ----
      const L = new Map(obs.legal.acts.map(a => [a.from * 15 + a.to, a]));
      const act = (a, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: b[a.from].id, toId: b[a.to].id, expect: a.result }], more: true, note });
      const pair = (A, B, p, res = 'merge') => { for (const x of cells(A)) for (const y of cells(B)) { if (x === y || (p && b[x].pips !== p)) continue; const a = L.get(x * 15 + y); if (a && a.result === res) return a; } return null; };
      const low = (A, B, res) => { for (let p = 1; p <= 7; p++) { const a = pair(A, B, p, res); if (a) return a; } return null; };
      const high = (A, B, res) => { for (let p = 7; p >= 1; p--) { const a = pair(A, B, p, res); if (a) return a; } return null; };
      const shot = p => pair('adaptive', 'nuke', p) || pair('nuke', 'nuke', p);
      const shotLow = () => { for (let p = 1; p <= 6; p++) { const a = shot(p); if (a) return a; } return null; };
      // 雑魚用：打った後も同じ出目の核が残る組を低い出目から（seedMax まで）→ なければ低い出目から
      const seedPair = () => { for (let p = 1; p <= o.seedMax; p++) { const n = cells('nuke').filter(i => b[i].pips === p).length, a = shot(p); if (a && n - (b[a.from].type === 'adaptive' ? 1 : 2) >= 1) return a; } return null; };
      const shotOrder = () => { for (const p of o.lowOrder) { const a = shot(p); if (a) return a; } return null; };
      const pre = () => { if (!o.preMerge) return null; for (const t of ['summon', 'adaptive', 'joker']) for (let p = o.preMerge; p <= 6; p++) { const a = pair('adaptive', t, p); if (a) return a; } return null; };
      const shotHigh = () => { for (let p = 6; p >= 1; p--) { const a = shot(p); if (a) return a; } return null; };
      // ---- 飛んでいる核 ----
      const nd = b.find(d => d && d.type === 'nuke' && d.state && d.state.flying), air = {};
      if (nd) for (const x of nd.state.flying) air[x.targetId] = (air[x.targetId] || 0) + 1;
      const left = Object.assign({}, air);
      shots = shots.filter(s => { if (obs.t - s.t < (ctl.dragTime || 0) + 0.1) return true; if (obs.t - s.t > 5) return false; if (nd) { if (left[s.id] > 0) { left[s.id]--; return true; } return false; } return obs.t - s.t < 1.8; });
      const f = obs.enemies[0];
      const fire = (a, why) => { shots.push({ t: obs.t, id: f ? f.id : 0, p: b[a.from].pips }); return act(a, `核を打つ（出目${b[a.from].pips}）：${why}`); };
      // ---- マジシャンの予告のマスへ重ねる ----
      const bossRest = f ? f.hp - shots.filter(s => s.id === f.id).reduce((x, s) => x + f.maxHp * pct * s.p, 0) : 0;
      if (o.magiPile && holding && meteor) {
        const c = meteor.cells[0];
        const as = obs.legal.acts.filter(a => a.to === c && a.result === 'merge' && meteor.in > (ctl.dragTime || 0) + 0.05);
        const isN = a => b[a.from].type === 'nuke' || b[a.to].type === 'nuke';
        const a = as.find(x => !isN(x)) || as.find(x => f && bossRest - f.maxHp * pct * b[x.from].pips > f.maxHp * 0.05);
        if (a) { const n = `メテオのマスへ重ねる（${a.from}→${a.to}）`; return isN(a) ? fire(a, n) : act(a, n); }
      }
      // ---- 核を打つ ----
      if (f) {
        if (f.bossLike && f.kind !== 'mid') {
          const hp = o.holdPos && o.holdPos[W] || {}, hold = hp[bt] || hp.all || 0;
          if (!holding && !reroll && !skipping && f.pos >= hold && bossRest > 0 && (o.chain || !shots.length)) {
            let a = null;
            if (o.bossHigh) for (let p = 6; p >= 4 && !a; p--) if (f.maxHp * pct * p >= bossRest && f.maxHp * pct * 3 < bossRest) a = shot(p); // 出目3以下では倒しきれない時だけ
            for (let p = 1; p <= 6 && !a; p++) if (f.maxHp * pct * p >= bossRest) a = shot(p);
            a = a || shotHigh(); if (a) return fire(a, `ボス（残り${Math.round(bossRest / f.maxHp * 100)}%）`);
          }
        } else if (!shots.length) {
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
          let go = false, why = '';
          if (tg < Infinity && H.length) {
            const i0 = Math.min(H.length - 1, Math.round(((ctl.dragTime || 0) + o.flight) / DT)), last = Math.min(H.length - 1, Math.max(i0, Math.floor((tg - o.goalMargin) / DT)));
            let bi = i0; for (let i = i0; i <= last; i++) if (H[i] >= H[bi]) bi = i;
            go = bi <= i0 + 1; why = `今打つのが一番多い・${H[i0]}体`;
          }
          // 種が残る組がない時：間に合ううちは、打つ前に出目 preMerge 以上の適応を使う合成を試す（核や受け皿が出るのを狙う）
          const sPair = seedPair();
          if (tg < Infinity && !sPair && tg - o.goalMargin > 2 * (ctl.dragTime || 0) + o.flight + 0.5) { const m = pre(); if (m) return act(m, '打つ前に適応の合成を試す'); }
          if (go) { const a = sPair || shotOrder(); if (a) return fire(a, why); }
        }
      }
      // ---- ジョーカー ----
      const early = W <= o.summonWaves;
      if (cnt('shield') < (bt === 'knight' ? o.shieldGoalKnight : o.shieldGoal)) { const a = low('joker', 'shield', 'copy'); if (a) return act(a, '盾をコピー'); }
      for (const t of early ? ['summon', 'nuke'] : ['nuke', 'summon']) { const a = high('joker', t, 'copy'); if (a) return act(a, `${t === 'nuke' ? '核' : '召喚'}をコピー`); }
      // ---- 召喚の合成 ----
      { const a = low('summon', 'summon') || ((early || o.adaptSummonLater) && low('adaptive', 'summon')); if (a) return act(a, '召喚の合成'); }
      // ---- 盤面を空ける・縮める ----
      if (full || shrink) {
        const a = low('adaptive', 'adaptive') || low('adaptive', 'joker') || low('joker', 'joker')
          || (cnt('shield') > Math.max(3, o.shieldGoal) ? low('shield', 'shield') || low('adaptive', 'shield') : null);
        if (a) return act(a, shrink ? 'マジシャン前に盤面を縮める' : '盤面を空ける');
      }
      return null;
    } };
  },
});
})();
