// rdr_b4_bounty 0.1.0 — 帯4（トロフィークラス15〜18）懸賞金・暗殺・召喚系のデッキ別AI
//   rdr_b4_x3 ：X3  懸賞金・台風・暗殺・適応・ジョーカー
//   rdr_b4_x4 ：X4  懸賞金・台風・暗殺・ix10・ジョーカー
//   rdr_b4_x14：X14 懸賞金・暗殺・生贄・適応・ジョーカー
//   rdr_b4_x15：X15 生贄・暗殺・適応・ジョーカー・召喚（大暗殺）
//   rdr_b4_x16：X16 生贄・沈黙・適応・ジョーカー・召喚（大沈黙）
//
// 考え方（ユーザーと決めたこと）
//   ・合成の効果が出目で変わるかで、出目の使い方を分ける。
//       出目で得がある：懸賞金（出目の数だけ印）・生贄（80×出目のSP）・沈黙（出目の数だけ沈黙）・召喚（出せるダイスの出目が上がる）
//       出目で得がない：暗殺（いつも出目−1を1回）・ix10（いつもハッキング1回）
//     暗殺・ix10 は低い出目で数を撃ち、高い出目のダイス（とくに適応・ジョーカー）は出目で得があるダイスに使う。
//   ・召喚を最優先（空きがあってSPがあれば必ず召喚）。合成は1秒に1回しかできないので、いちばん得な合成を選ぶ。
//   ・合成の得点：効果の値（相手の盤面を見て見積もる）＋出目が上がる分 − 失うダイスの分。物差しは「ダイス1つ＝召喚1回」。
//     暗殺は「相手の出目1を消せるか・印つきに当たるか」で値が変わる。懸賞金は印が付けられる（3段でない）相手のダイスの割合で変わる。
//   ・空きがあるのに召喚で埋め直せないときの合成は、ダイスが減って守りが薄くなるので点を引く（早い合成で盤面が痩せないように）。
//   ・沈黙（X16）は攻撃力100で火力の柱なので、低い出目では崩さず、出目を上げてまとめて打つ。
//   ・ジョーカー・適応は、同じ出目に使い道があればコピー・合成に残し、なければジョーカーどうし・適応どうしで出目を上げる。
//   ・台風（X3・X4）は火力の柱：台風を合成で崩さず、ジョーカーで台風を増やす。PUも台風から。
//   ・相手の暗殺の予告：予告されたダイスを合成に使って逃がす（得点を足す）。相手の懸賞金の印がついた自分のダイスは、なるべく合成に使わない。
//   ・止まり：盤面が埋まってSPが召喚コスト以上あるときは、得点が低くても合成して空きを作る。召喚できないときにPU（デッキごとの順）。
// 判断の間隔 0.5秒（相手のデッキに暗殺があるときだけ0.1秒。予告を早く見つけて逃がすため）。1回の判断の操作は最大3つ（重ねる・召喚・PU）。
(function () {
  const AS = 'assassin', BO = 'bounty', SA = 'sacrifice', AD = 'adaptive', JK = 'joker', SU = 'summon', SI = 'silence', IX = 'ix10', TY = 'typhoon';
  const NEG = -1e9;
  const BOUNTY_MUL = [0, 1, 2, 4];

  function makeAgent(conf) {
    return {
      name: conf.name, desc: conf.desc,
      options: {},
      limits: (o, info) => ({ interval: info && (info.opponentDeck || []).some(d => d.type === AS) ? 0.1 : 0.5, maxOps: 3 }),
      create(ctx) {
        return { decide(obs) { return decide(obs, conf); } };
      },
    };
  }

  // ---------- 相手の盤面の見積もり ----------
  function oppView(obs) {
    const ob = (obs.opponent && obs.opponent.board) || [];
    const dice = ob.filter(Boolean);
    const n = dice.length;
    let pip1 = 0, unmarkable = 0, markSum = 0, unsil = 0, unhacked = 0;
    for (const d of dice) {
      if (d.pips <= 1) pip1++;
      if ((d.bounty || 0) >= 3) unmarkable++;
      markSum += BOUNTY_MUL[Math.min(3, d.bounty || 0)];
      if (!d.sealed) unsil++;
      if (!d.ixHack) unhacked++;
    }
    return { n, pip1, markable: n - unmarkable, markSum, unsil, unhacked, dice };
  }

  // ---------- 1回の判断 ----------
  function decide(obs, conf) {
    if (obs.over) return null;
    const B = obs.board, ops = [];
    const deck = obs.deck || [];
    const lvOf = t => { const d = deck.find(x => x.type === t); return d ? d.lv : 1; };
    const O = oppView(obs);
    const full = B.every(Boolean);
    const empties = B.filter(d => !d).length;
    // 値の物差し：ダイス1つ＝DV点。SPは「召喚1回＝ダイス1つ」で換算する（召喚コストが上がるほど1SPの値打ちは下がる）
    const DV = 15;
    const spWorth = DV / Math.max(20, obs.summonCost);
    const bsp = 100 + 20 * (lvOf(BO) - 1) + 20 * 5; // 懸賞金の印1段のSP（クラスの分は大まかに）

    // 相手の暗殺の予告（自分の盤面のマス）
    const doomed = new Set();
    for (const p of obs.pending || []) if (p.kind === 'assassin' && p.from === 'opponent') for (const c of p.cells || []) doomed.add(c);

    // 効果の値（その種類の合成効果が出目 p で1回出たとき）
    function effect(type, p) {
      switch (type) {
        case AS: { // 出目に関係なく相手のダイス1つを出目−1（出目1なら消す）。印つきなら回収のSP
          if (!O.n) return 0;
          const kill = O.pip1 / O.n, pay = O.markSum / O.n;
          return DV * (2.5 * kill + 0.6 * (1 - kill)) + bsp * pay * spWorth * 0.9 + (O.n <= 4 ? 10 : 0);
        }
        case IX: return O.unhacked ? 25 : 6;
        case BO: { // 出目の数だけ印（3段のダイスに当たったら無駄）
          if (!O.n) return 0;
          const hit = O.markable / O.n;
          return p * hit * bsp * spWorth * 0.6;
        }
        case SA: return 80 * p * spWorth;          // 生贄1つが消える分（合成相手も生贄なら2回）
        case SI: { // 出目の数だけ沈黙（相手の沈黙していないダイスの数まで）
          const k = Math.min(p, O.unsil);
          let v = 16 * k;
          if (k >= O.unsil && O.unsil > 0) v += 25;  // 相手の盤面をまるごと止められる
          return v;
        }
        case SU: return DV * (0.8 + 0.4 * (p - 1)); // 空いたマスに出目1〜p−1のダイスを1つ
        default: return 0;
      }
    }
    // 盤面に残しておきたいダイスの値（合成で失う分）
    function keepVal(d) {
      let v = 0;
      if (d.type === TY) v += conf.typhoon ? 14 + 10 * d.pips : 0;
      const k = conf.keep && conf.keep[d.type]; if (k) v += k[0] + k[1] * d.pips; // 火力になるダイス（沈黙は攻撃力100）
      if (d.bounty) v += 6 * BOUNTY_MUL[Math.min(3, d.bounty)]; // 相手の懸賞金の印：合成すると相手にSP
      return v;
    }

    function score(a) {
      const f = a.from, t = a.to, A = B[f], T = B[t];
      if (!A || !T || A.sealed || T.sealed) return NEG;
      const p = A.pips;
      let s;
      if (a.result === 'copy') { // ジョーカー f が T の種類になる（出目はそのまま）
        if (T.type === TY) s = conf.typhoon ? 30 + 8 * p : 0;
        else {
          // コピーで同じ種類の組ができ、次の合成で効果が出る（2手かかるので半分ほど）
          const pairEff = effect(T.type, p) * (T.type === SA ? 2 : 1);
          s = 0.5 * pairEff - 4;
          // 出目の高いジョーカーは出目で得があるダイスに、低いジョーカーは暗殺に
          if ((T.type === AS || T.type === IX) && p >= 3) s -= 10 * (p - 2);
        }
      } else if (a.result === 'merge') {
        const types = new Set([A.type, T.type]);
        s = 3 + 2 * p; // 合成で出目が1つ上がる分（新しいダイスはランダム）
        for (const ty of types) {
          if (ty === AD || ty === JK) continue;
          let e = effect(ty, p);
          if (ty === SA && A.type === SA && T.type === SA) e *= 2;
          s += e;
        }
        if (types.size === 1 && (A.type === AD || A.type === JK)) { // 適応どうし・ジョーカーどうし：効果はないが出目が上がる
          // 同じ出目に使い道（効果のあるダイス・台風）がなければ、出目を上げて使い道を探す。あればコピー・合成に残す
          const useful = B.some(x => x && x.type !== AD && x.type !== JK && x.pips === p);
          s += useful ? -4 : 4;
        }
        // 出目の高い適応を出目で得のないダイスに使うのはもったいない
        if (types.has(AD) && (types.has(AS) || types.has(IX)) && p >= 3) s -= 8 * (p - 2);
        // 出目で得のないダイスどうしの合成で出目を上げすぎない
        if (A.type === T.type && (A.type === AS || A.type === IX) && p >= 4) s -= 6 * (p - 3);
        s -= keepVal(A) + keepVal(T);
        // ジョーカーはコピーに残す（同じ出目にコピーできるダイスがないジョーカーは別）
        for (const d of [A, T]) if (d.type === JK && B.some(x => x && x.type !== JK && x.pips === d.pips)) s -= 5;
        // 合成でダイスが1つ減る：盤面が埋まっていれば空きができるだけ。空きがあるのに召喚で埋め直せないと、守りが薄くなる
        if (!full) s -= obs.sp >= obs.summonCost ? 0.3 * DV : 0.7 * DV;
      } else return NEG;
      if (doomed.has(f)) s += 30 + 8 * A.pips; // 予告されたダイスを動かして暗殺から逃がす
      else if (doomed.has(t) && a.result === 'merge') s += 25 + 8 * T.pips;
      return s;
    }

    const ctl = obs.control || {};
    const actReady = !(ctl.actReadyIn > 0) && !ctl.dragging;
    let note = '';
    if (actReady) {
      let best = null, bs = NEG;
      for (const a of obs.legal.acts || []) { const s = score(a); if (s > bs) { bs = s; best = a; } }
      const need = full && obs.sp >= obs.summonCost; // 盤面が詰まってSPが余っている：空きを作る
      const th = full ? 4 : 8;
      if (best && (bs >= th || (need && bs > NEG / 2))) {
        ops.push({ op: 'act', from: best.from, to: best.to, fromId: B[best.from].id, toId: B[best.to].id, expect: best.result });
        note = `${best.result} ${B[best.from].type}${B[best.from].pips}→${B[best.to].type} (${bs.toFixed(0)})`;
      }
    }

    // ---------- 召喚・PU ----------
    let sp = obs.sp;
    const canSummon = obs.legal.summon && !(ctl.summonReadyIn > 0);
    if (canSummon) { ops.push({ op: 'summon' }); sp -= obs.summonCost; }
    if (!canSummon && (full || sp >= obs.summonCost * 3)) {
      for (const t of conf.puOrder) {
        const d = deck.find(x => x.type === t);
        if (d && d.puCost != null && d.lv < d.puMax && sp >= d.puCost) { ops.push({ op: 'powerUp', type: t }); break; }
      }
    }
    return { ops, note: note || `空き${empties}` };
  }

  RD.defineAgent('rdr_b4_x3', makeAgent({
    name: '帯4 X3 台風懸賞金暗殺（適応）', desc: '懸賞金・台風・暗殺・適応・ジョーカー。序盤は暗殺と懸賞金で攻め、台風を育てて火力に。',
    typhoon: true, puOrder: [TY, BO, AS, AD, JK],
  }));
  RD.defineAgent('rdr_b4_x4', makeAgent({
    name: '帯4 X4 台風懸賞金暗殺（ix10）', desc: '懸賞金・台風・暗殺・ix10・ジョーカー。暗殺とix10は低い出目で撃ち、台風を育てる。',
    typhoon: true, puOrder: [TY, BO, IX, AS, JK],
  }));
  RD.defineAgent('rdr_b4_x14', makeAgent({
    name: '帯4 X14 懸賞金暗殺', desc: '懸賞金・暗殺・生贄・適応・ジョーカー。暗殺は低い出目で数を撃ち、高い出目は懸賞金・生贄に。',
    puOrder: [BO, SA, AS, AD, JK],
  }));
  RD.defineAgent('rdr_b4_x15', makeAgent({
    name: '帯4 X15 大暗殺', desc: '生贄・暗殺・適応・ジョーカー・召喚。生贄と召喚で回して暗殺を撃ち続ける。',
    puOrder: [SA, AS, SU, AD, JK],
  }));
  RD.defineAgent('rdr_b4_x16', makeAgent({
    name: '帯4 X16 大沈黙', desc: '生贄・沈黙・適応・ジョーカー・召喚。沈黙は出目を上げて相手の盤面をまとめて止める。',
    puOrder: [SI, SA, SU, AD, JK], keep: { silence: [10, 6] },
  }));
})();
