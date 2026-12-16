// 祝コンAI 0.1.1（AI API v1／AIRandomDicesim 7.1.0 で確認）  登録ID：shukucon
//   0.1.1：2W以降、盤面が12マス以上埋まっていて雑魚火力が必要量を下回ったら、召喚より先にRD2をPU（puShort）
//          火力が足りない間（雑魚火力÷必要＜1.2）は、火力が上がる手に加点（kShort）
//          練習60試合（上限1500秒）：20W到達 0.1.0 32試合 → 0.1.1 42試合
//          試して外したもの：合成できない出目7の見込みの減点（kDead）、適応・ジョーカーの減点を半分、召喚できないときに全部の手を見る（fillMin 12）
// 想定デッキ：RD2コンボ・祝福のダイス・適応・成長・ジョーカー（RD2・祝福・成長・ジョーカー11、適応15）、神々の楽園Lv20、CD2300%
// 複合（EXダイスは複合だけ）。雑魚HPの増え方は ctx.info.hpSpec で切り替える（6.0.5／6.5.0以降。デスウェーブも hpSpec で判断）
//
// 1回の判断
//   1) 超越：超越できて、雑魚処理の火力が必要量を下回ったら（ボス前・ボス戦はボス火力も見る）
//   2) 召喚：できれば召喚
//   2') PU（火力不足）：2W以降・12マス以上埋まっていて雑魚火力が必要量を下回れば、召喚より先にRD2をPU
//   3) PU：盤面が埋まっていて、SPが PU＋召喚 puKeep 回分あれば RD2コンボをPU（PUで変わるのはRD2だけ）
//   4) 重ねる操作：候補すべてに点数を付けて、最も高い手。盤面が埋まっていない間は freeKeys の手だけ
// 点数 ＝ コンボの増え方 ＋ 祝福ゲージの価値 ＋ 手の種類ごとの加点・減点 − 種の減点 − 守りの罰点
//   コンボ：RD2が関わる合成（RD2どうし・RD2＋適応）+2（超越後は base200以上で3、777以上で6）、ほかの合成+0.3、
//           出目6の合成は1/5でRD2の出目7（+20）、出目7のジョーカーで出目7のRD2をコピー+20
//   ゲージ：祝福が関わる合成（祝福どうし・祝福＋適応）で、合成前の出目×1.8（3倍・5倍の期待値）
//           1ゲージの価値（コンボ何個分か）＝ kGauge×(コンボ数＋n0)。祝福1回で火力が約8%上がるとみる
//   → 何もしなくても「低い出目はRD2、高い出目は祝福」の比べ方になる（RD2は出目に関係なく+2、ゲージは出目に比例）
//   守り：雑魚処理の火力の余裕（火力−必要×(1＋safety)）を超えて下げる手は打たない。余裕がないときは noMarginCut 以上下げる手を打たない
//         それ以外の下がる手は 罰点＝kG×損÷余裕。ボス前はボス火力にも同じ形の罰点（禁止はしない）
// 火力（シミュレータの式）
//   RD2：50＋50(PU−1)＋50(出目−1)＋(8(PU−1)＋5(出目−1)＋12(クラス−3))×コンボ数、0.8秒÷出目
//   極限：(1000＋100(PU−1)＋300(出目−1))×(1＋総スタック×(10＋(PU−1)＋(出目−1))%)、0.7秒÷出目
//   どのダイスも ×(1＋祝福の最終ダメージ)、攻撃回数×(1＋祝福の攻撃速度)、会心率＝基本＋祝福＋楽園マス、会心＝(CD＋祝福)÷100
//   雑魚：1発は雑魚1体のHPで頭打ち。祝福の追加攻撃（弾ごとに20%×弾丸数）を足す
(() => {
RD.defineAgent('shukucon', {
  name: '祝コンAI 0.1.1',
  desc: '祝コン用（RD2コンボ・祝福・適応・成長・ジョーカー）。召喚を優先し、盤面が埋まったら候補すべてに点数（コンボの増え方＋祝福ゲージの価値−種−火力の守り）を付けて最も高い手。低い出目はRD2、高い出目は祝福に寄る。火力が足りなくなったら超越。',
  options: {
    kGauge: 0.008, n0: 20,     // 1ゲージ＝kGauge×(コンボ数＋n0) コンボ分
    gaugeMul: 1.8,             // ゲージの倍率の期待値（70%で1倍・20%で3倍・10%で5倍）
    other: 0.3,                // RD2が関わらない合成のコンボの期待値
    star: 20,                  // 出目7のRD2ができたときのコンボ
    vJown: 1.6,                // ジョーカーでRD2をコピー（受け皿が増える。次の1手で+2）
    kJbless: 0.9,              // ジョーカーで祝福をコピー：祝福どうしの合成の価値×これ
    vJgrow: 0.2,               // ジョーカーで成長をコピー
    penJA: 3.0,                // ジョーカーで適応をコピー
    penA: 1.0,                 // 適応を RD2・祝福以外との合成に使う
    penJ: 1.2,                 // ジョーカーを合成に使う（ジョーカーどうし・適応と）
    seed: 0.6,                 // その出目のRD2を盤面から0個にする合成の減点×2^−(出目−1)
    lowFirst: 0.01,
    safety: 0.2, kG: 1.0, noMarginCut: 0.2, kBoss: 1.0, bossWMin: 0.3,
    lookAhead: 10, bossHpMul: 8, bossKillFrac: 0.8,
    extraP: 0.2,               // 祝福の追加攻撃の確率
    transZ: 1.0, transB: 1.0, transLead: 15, // 超越：雑魚火力÷必要 がこれ未満／ボス前 transLead 秒からボス火力÷必要 がこれ未満
    puKeep: 2,
    puShort: true, puShortR: 1.0, puShortWave: 2, puShortFill: 12, // 雑魚火力÷必要 がこれ未満なら、召喚より先にRD2をPU
    kShort: 2.0, shortR: 1.2,   // 雑魚火力÷必要 が shortR 未満の間、火力が上がる手に kShort×(上がった火力÷必要)
    kDead: 0,                 // 合成できない出目7（適応・成長、出目7のRD2がないときのジョーカー）ができる見込み1個の減点

    freeKeys: ['J>rd2combo', 'J>kyokugen', 'A+rd2combo', 'A+kyokugen'], freeMaxPips: 2, fillMin: 99, // 召喚できずこのマス数以上埋まっていればすべての手を見る（12にすると下がったので切ってある）
  },
  limits: { interval: 0.5, actInterval: 0.2, dragTime: 0.2 },
  create(ctx) {
    const o = ctx.options, info = ctx.info, CD0 = info.cfg.cd;
    const TRACK = info.trackLength || 12;
    const C0 = info.baseCrit != null ? info.baseCrit : 0.05;
    // ---- HP表（hpSpec で切り替え） ----
    const late = !!info.hpSpec && info.hpSpec !== '6.0.5';
    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = late ? (w => w === 1 ? 100 : 20 * (w - 1) * (w + 4) * (w + 6)) : (w => w === 1 ? 100 : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const bc = [0, 0];
    const baseHP = w => { while (bc.length <= w) { const pw = bc.length - 1; bc.push(bc[pw] + waveK(pw) * dHP(pw)); } return bc[w]; };
    const tableHP = (w, k) => baseHP(w) + k * dHP(w);
    const deathOn = w => late && info.cfg.deathWave != null && w >= info.cfg.deathWave;
    const bossTravel = w => TRACK / (0.6 * (deathOn(w) ? 1 + (info.cfg.deathSpeedUp || 0) : 1));
    const clsOf = t => (info.deck.find(d => d.type === t) || {}).cls || 11;
    const T0 = { dmg: 0, spd: 0, cd: 0, crit: 0, sp: 0, shots: 0 };

    return { decide(obs) {
      if (obs.call > 0 && obs.results.some(r => r.reason === 'limit')) return null;
      const ctl = obs.control || {};
      const D = t => obs.deck.find(d => d.type === t) || {};
      const R = D('rd2combo'), BL = D('blessdice');
      const trans = !!R.transcended, own = trans ? 'kyokugen' : 'rd2combo';
      const tot = BL.total || T0, nShots = BL.extraShots || 0, slots = new Set(BL.slots || []);
      const crit = {}; for (const q of (obs.field && obs.field.paradise) || []) crit[q.cell] = q.crit;
      const cellCrit = Object.values(crit)[0] || 0.5;
      const L = R.lv || 1, RC = R.cls || 11, n0 = R.combo || 0, base = R.base || 0, stack0 = R.stack || 0;
      const nEff = trans ? base * (1.5 + 0.1 * RC) + stack0 : n0;
      const gW = o.kGauge * (nEff + o.n0);
      const deckT = obs.deck.map(d => d.type === 'rd2combo' && trans ? 'kyokugen' : d.type);

      // ---- 1発のダメージと間隔 ----
      const atkOf = (t, p, gain) => {
        if (t === 'rd2combo') return [50 + 50 * (L - 1) + 50 * (p - 1) + (8 * (L - 1) + 5 * (p - 1) + 12 * (RC - 3)) * (n0 + gain), 0.8];
        if (t === 'kyokugen') { const T = base * (1.5 + 0.1 * RC) + stack0 + gain + (p === 7 ? base : 0);
          return [(1000 + 100 * (L - 1) + 300 * (p - 1)) * (1 + T * (10 + (L - 1) + (p - 1)) / 100), 0.7]; }
        if (t === 'blessdice') return [60, 1.0];
        const d = D(t), lv = d.lv || 1;
        if (t === 'adaptive') return [20 + 5 * (clsOf(t) - 5) + 10 * (lv - 1), 1.0];
        if (t === 'joker') return [20 + 5 * (clsOf(t) - 7) + 10 * (lv - 1), 1.0];
        if (t === 'growth') return [10 + 5 * (clsOf(t) - 7) + 10 * (lv - 1), 2.0];
        return null;
      };
      // ---- 火力 [雑魚, ボス] ----
      const Kc = (CD0 + tot.cd) / 100, dm = 1 + tot.dmg / 100, sp = 1 + tot.spd / 100, c0 = C0 + tot.crit / 100, exZ = 1 + o.extraP * nShots;
      const kyB = base >= 777 ? 6 : base >= 300 ? 3 : 1, kyZ = 1 + (base >= 777 ? 2 : base >= 400 ? 1 : 0);
      const fire = (b, gain, H) => {
        let fz = 0, fb = 0;
        for (let i = 0; i < 15; i++) {
          const d = b[i]; if (!d || d.sealed) continue;
          const at = atkOf(d.type, d.pips, gain); if (!at) continue;
          const sl = slots.has(i), a = at[0] * (dm + (sl ? 1 : 0)), r = d.pips / at[1] * (sp + (sl ? 1 : 0));
          const c = Math.min(1, c0 + (sl || crit[i] != null ? cellCrit : 0)), sg = d.hacked ? -1 : 1, ky = d.type === 'kyokugen';
          fz += sg * r * ((1 - c) * Math.min(a, H) + c * Math.min(a * Kc, H)) * exZ * (ky ? kyZ : 1);
          fb += sg * r * a * ((1 - c) + c * Kc) * (ky ? kyB : 1);
        }
        return [fz, fb];
      };

      // ---- 必要な火力 ----
      const w = obs.wave, el = waveT(w) - (obs.timeLeft || 0);
      let H;
      if (obs.phase === 'wave') { const t = el + o.lookAhead; H = t < waveT(w) ? tableHP(w, Math.floor(t / waveDt(w)) + 1) : tableHP(w + 1, 1); }
      else H = tableHP(w + 1, 1);
      const zak = obs.enemies.filter(e => !e.bossLike);
      const backlog = zak.reduce((s, e) => s + Math.max(0, e.hp), 0) / Math.max(obs.front && obs.front.eta != null ? obs.front.eta : 10, 2);
      const needZ = Math.max(1, (2 + 1 / waveDt(w)) * H + backlog);
      const bossNow = obs.phase === 'boss' && obs.boss;
      let needB = 1, bw = 0;
      if (bossNow) {
        const be = obs.enemies.find(e => e.id === obs.boss.id) || obs.enemies.find(e => e.bossLike);
        const eta = be ? Math.max(0, TRACK - be.pos) / Math.max(be.speed, 0.01) : 10;
        needB = Math.max(1, obs.boss.hp / Math.max(eta, 1)); bw = 1;
      } else if (obs.phase === 'wave' || obs.phase === 'intro') {
        const HB = tableHP(w, waveK(w)) * o.bossHpMul + obs.enemies.reduce((s, e) => s + Math.max(0, e.hp), 0);
        needB = Math.max(1, HB / (bossTravel(w) * o.bossKillFrac));
        bw = obs.phase === 'intro' ? 1 : o.bossWMin + (1 - o.bossWMin) * Math.max(0, Math.min(1, el / waveT(w)));
      }
      const b = obs.board.map(d => d ? { type: d.type, pips: d.pips, sealed: !!d.sealed, hacked: !!d.hacked } : null);
      const occ0 = b.filter(Boolean).length;
      const [Fz0, Fb0] = fire(b, 0, H);
      const rz = Fz0 / needZ, rb = Fb0 / needB;
      const tag = `雑魚${rz.toFixed(2)} ボス${rb.toFixed(2)} コンボ${trans ? `極限${base}+${stack0}` : n0}`;

      // 1) 超越
      const bossSoon = bossNow || obs.phase === 'intro' || (obs.phase === 'wave' && (obs.timeLeft || 0) <= o.transLead);
      if (R.canTranscend && (rz < o.transZ || (bossSoon && rb < o.transB)))
        return { ops: [{ op: 'special', type: 'rd2combo' }], more: true, note: `超越（${tag}）` };
      // 2) 召喚（雑魚火力が足りないときは、先にRD2をPU）
      if (o.puShort && rz < o.puShortR && w >= o.puShortWave && occ0 >= o.puShortFill && R.puCost != null && obs.sp >= R.puCost)
        return { ops: [{ op: 'powerUp', type: 'rd2combo' }], more: true, note: `PU（火力不足）RD2 Lv${L}→${L + 1}（${tag}）` };
      if (obs.legal.summon && !(ctl.summonReadyIn > 0)) return { ops: [{ op: 'summon' }], more: true };
      const occ = b.filter(Boolean).length, full = occ === 15;
      const open = full || (!obs.legal.summon && occ >= o.fillMin); // 召喚できず fillMin マス以上埋まっていれば、すべての手を見る
      // 3) PU
      if (full && R.puCost != null && obs.sp >= R.puCost + o.puKeep * obs.summonCost)
        return { ops: [{ op: 'powerUp', type: 'rd2combo' }], more: true, note: `PU RD2 Lv${L}→${L + 1}` };
      // 4) 重ねる操作
      if (ctl.dragging || ctl.actReadyIn > 0) return null;
      const acts = obs.legal.acts.filter(a => a.result === 'merge' || a.result === 'copy');
      if (!acts.length) return null;
      const cnt = (t, p) => b.filter(d => d && !d.sealed && d.type === t && d.pips === p).length;
      const XZ = Fz0 - needZ * (1 + o.safety), XB = Fb0 - needB;
      const bigGain = trans ? (base >= 777 ? 6 : base >= 200 ? 3 : 2) : 2;
      let best = null;
      for (const a of acts) {
        const copy = a.result === 'copy', x = b[a.from], y = b[a.to], p = x.pips;
        if (!x || !y) continue;
        let cg = 0, gg = 0, v = 0, key, after = [];
        if (copy) {
          key = 'J>' + y.type;
          if (y.type === own) { if (p === 7) cg += o.star; else v += o.vJown; }
          else if (y.type === 'blessdice') { if (p < 7) v += o.kJbless * gW * p * o.gaugeMul; }
          else if (y.type === 'adaptive') v -= o.penJA;
          else if (y.type === 'growth') v += o.vJgrow;
          const bb = b.slice(); bb[a.from] = { type: y.type, pips: p }; after.push([bb, 0]);
        } else {
          const T = [x.type, y.type];
          key = T.includes('adaptive') && x.type !== y.type ? 'A+' + (x.type === 'adaptive' ? y.type : x.type) : x.type === y.type ? x.type + '+' + y.type : T.sort().join('+');
          if (T.includes(own) && T.every(t => t === own || t === 'adaptive')) cg += bigGain; else cg += o.other;
          if (T.includes('blessdice') && T.every(t => t === 'blessdice' || t === 'adaptive')) gg += p * o.gaugeMul;
          if (p === 6) { cg += o.star / deckT.length;
            const star7 = b.some(d => d && d.type === own && d.pips === 7);
            v -= o.kDead * deckT.filter(t => t === 'adaptive' || t === 'growth' || (t === 'joker' && !star7)).length / deckT.length; }
          if (T.includes('adaptive') && !T.some(t => t === own || t === 'blessdice')) v -= o.penA;
          if (T.includes('joker')) v -= o.penJ;
          const usedOwn = T.filter(t => t === own).length;
          if (usedOwn && cnt(own, p) - usedOwn <= 0) v -= o.seed * Math.pow(2, -(p - 1));
          for (const t of deckT) { const bb = b.slice(); bb[a.from] = null; bb[a.to] = { type: t, pips: p + 1 }; after.push([bb, cg]); }
        }
        if (!open && !(o.freeKeys.includes(key) && p <= o.freeMaxPips)) continue;
        // 守り（結果の種類で平均した火力）
        let fz = 0, fb = 0;
        for (const [bb, g] of after) { const f = fire(bb, g, H); fz += f[0]; fb += f[1]; }
        fz /= after.length; fb /= after.length;
        let pen = 0;
        const LZ = Fz0 - fz;
        if (LZ > 0) {
          if (XZ <= 0) { if (LZ >= o.noMarginCut * Fz0) continue; pen += o.kG * LZ / (o.noMarginCut * Math.max(Fz0, 1e-9)); }
          else { if (LZ >= XZ) continue; pen += o.kG * LZ / XZ; }
        }
        const LB = Fb0 - fb;
        if (bw > 0 && LB > 0) pen += bw * o.kBoss * (XB > 0 ? LB / XB : LB / (o.noMarginCut * Math.max(Fb0, 1e-9)));
        if (rz < o.shortR) pen -= o.kShort * (fz - Fz0) / needZ;
        const S = cg + gW * gg + v - o.lowFirst * p - pen;
        if (!best || S > best.S) best = { a, S, key, p };
      }
      if (!best) return null;
      if (!full && best.S <= 0) return null;
      const a = best.a;
      return { ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }],
        more: true, note: `${best.key} 出目${best.p} ${a.from}→${a.to} S=${best.S.toFixed(2)} ${tag}` };
    } };
  },
});
})();
