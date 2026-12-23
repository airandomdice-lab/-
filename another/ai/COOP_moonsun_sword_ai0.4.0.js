// 月太陽剣AI（協力モード用・AI API v1）  RD.defineAgent('moonsun_sword', ...)
// デッキ前提：月・太陽・光の剣・成長・ジョーカー（協力モード。練習でもそのまま動く）
// 想定のクラス：月12・光の剣13・ほか11、クリティカルダメージ2500%
// 土台：月太陽亀裂AI 0.1.0（moonsun_crack。月太陽AI 2026-11-17 版に協力対応を足したもの）を写し、
//   亀裂の扱いを外して、光の剣の扱いを足した。協力対応（狙える敵だけで先頭を見る・位置の読み替え・次のボス）はそのまま。
//
// 判断の順番は月太陽AIと同じ（最初に当てはまったものを行う）
//   1. ボス戦（ナイトを受ける／活性の立て直し）
//   2. 活性準備（W3〜：先頭の雑魚がレーンの真ん中を越えた／W1〜W2：2つ目の角を越えた）
//   2.5 停止中（W5〜：押し返したら出目上げを再開）
//   3. W1 ／ 3.5 W2
//   4. 作り込み（W3〜：出目上げ・隣接づくり）
//   5. パワーアップ
//
// 0.1.0（2026-12-04）光の剣
//   光の剣は、当たるたびに確率（クラス13で4.8%、PU1回で+1%）で敵の現在HPの50%（ボスは5%）を削る。
//   ダメージが割合なので、攻撃の回数＝出目×月の速度バフだけで強さが決まる（攻撃力・会心は関係ない）。
//   太陽が「月の速度の2乗×出目の2乗」で伸びるのに対し、光の剣は「月の速度×出目」で伸びる。
//   ・盤面の評価に光の剣の項を足す：光の剣ごとに、隣の月のうち出目が最大のものの速度 V で
//       swordW × 出目 × V（天上の剣は ×(1＋celestialW)）。隣に月がなければ swordW × 出目 × swordLoneW
//   ・守る光の剣：主力の月（出目4以上）の隣で、出目 swordGuardMin 以上の光の剣のうち最も強いもの（swordGuard）
//     主力の月には「最も強い光の剣の隣の月」も入る（光の剣を支えている月を崩さない）
//   ・隣接づくり：最大出目の月（出目4以上）の隣に光の剣がなければ、太陽と同じ手順（隣のジョーカーでコピー →
//     隣が空いていれば召喚 → 隣のマスへ合成 → 隣を空ける）で光の剣を作る（swordAdj）。順番は adjOrder
//   ・出目上げのコピー：主力の月の隣のジョーカーで光の剣をコピーするのも候補に入れる（評価が上がるときだけ）
//   ・天上の剣は出目 celestialGuardMin 以上なら守る（0で守らない）
//   ・PU：swordPu の順番で光の剣をLv5まで（'first'＝太陽Lv3の次／'moon'＝月・太陽をLv5にする条件と同じ条件で月の次／'free'＝自由枠と同じ／'off'）
//
//   試験（協力・相方は組み込み「標準」で同じデッキ・クラス 月12 剣13 ほか11・クリダメ2500・同じシード）：到達ウェーブの平均、
//   差は「光の剣の扱いをすべて切ったもの（＝月太陽亀裂AIと同じ動き）」との同じシードの差
//     すべて切ったもの                                     300試合 80.6（中央値 87）
//     隣接づくり：隣のジョーカーのコピーだけ（既定）       300試合 +0.7±1.3
//     隣接づくり：コピー・召喚                             300試合 −2.9±1.8
//     隣接づくり：太陽と同じ手順                           300試合 −2.0±1.8
//     評価に光の剣の項（swordW 1）                         300試合 −3.0±1.9
//     光の剣を守る（出目3以上。月は守らない）              300試合 −5.2±2.0
//     光の剣を守る（月も守る）                             150試合 −9.1±2.8
//     PU 'first'／'moon'                                   150試合 −5.3±3.0／−6.7±2.8
//     全部入り（swordW 3・full・守り3・コピー・PU first）  150試合 −9.2±2.9
//   切ったものでも、W30以降は出目4以上の月の隣に光の剣がいる時間が約85%（種類が5分の1なので自然にそろう）。
//   ダメージは太陽が6〜7割（ボス戦は太陽が中心）。光の剣を寄せると月の隣の太陽の場所が減り、太陽の火力（月の速度の2乗で効く）を落とすので悪くなる。
//   0.1.0 の既定は、太陽の場所を取らない「隣のジョーカーで光の剣をコピー」だけ（上の試験はシミュレータ 8.1.0）。
//
// 0.2.0（2026-12-04）月の星ができるまで光の剣を無視する（swordAfterStar）
//   ・盤面に月の星（出目7の月）がない間は、光の剣の扱い（評価・守り・隣接づくり・コピー・PUの順番）をすべて切る（月太陽亀裂AIと同じ動き）。
//     月の星ができたら、光の剣の扱いを全部入れる（swordW 3・隣接づくりは太陽と同じ手順・出目3以上を守る・コピー・PUは太陽Lv3の次）
//   ・月の星が初めてできるのは W35〜55 ごろ（30試合中23試合。できなかった試合は W41〜61 で終わる）
//   試験（シミュレータ 8.1.1・協力・相方は組み込み「標準」で同じデッキ・クラス 月12 剣13 ほか11・クリダメ2500・300試合・同じシード）：
//   差は光の剣の扱いをすべて切ったもの（平均 77.0・中央値 79）との差
//     月の星の後だけ：全部入り（既定）                    +1.2±1.2
//     月の星の後だけ：隣接づくりのコピーだけ（0.1.0の既定）+0.4±0.4
//     月の星の後だけ：隣接づくり（太陽と同じ手順）だけ    +0.9±0.7
//     月の星の後だけ：PU 'first' だけ／守り3だけ          +0.4±0.4／+0.5±1.1
//     月の星の後だけ：評価 swordW 3＋コピー               +1.4±1.0
//     参考：いつでも隣接づくり（太陽と同じ手順。swordAfterStar 切り） +3.6±1.8
//
// 0.3.0（2026-12-05）
//   ・光の剣を守るのは出目5以上のとき（swordGuardMin 3→5）
//   ・月の星に太陽が隣接していれば、月の星の隣の出目5以上のジョーカーで光の剣をコピーする（starJokerSword。どの場面でも。出目の高いジョーカーから）
//   試験（8.1.1・300試合・同じシード。0.2.0 は平均 78.2・中央値 81）：0.2.0 との差
//     0.3.0（両方）                         +1.4±1.0（平均 79.7・中央値 83）
//     守り5だけ（starJokerSword 0）         +1.3±0.9
//     ジョーカーのコピーだけ（守り3のまま） −0.1±0.5
//   伸びはほぼ守りを5に上げた分。ジョーカーのコピーは差がない
//
// 0.4.0（2026-12-05）月太陽亀裂AI 0.2.x の、亀裂に関係ない改良を取り入れた
//   ・成長どうしの合成はどの場面でもしない（growthMergeNever。合法手の一覧から外す）
//   ・協力の止める基準：次がボスのウェーブなら、敵を出し切った時点（とウェーブの間の待ち）から両活性にして止める（coopBossPrep）／
//     止めたらそのウェーブ中は再開しない（coopStopWave）／ウェーブの間の待ちは止めを解いて作り込む（gapBuild）
//   ・ジョーカーで合成の組を作る相手の順：守りでない 月 → 太陽 → 光の剣、同じ種類なら出目の低いもの。成長は相手にしない（pairOrder）
//   ・月の星の隣の太陽を絶対に合成しない（starSunHard）は入れたが既定は切り。守る光の剣を絶対に合成しない（swordHard）も切り
//   試験（8.1.1・300試合・同じシード）：
//     0.3.0                                         79.7 / 83
//     0.4.0（既定）                                 87.2 / 94（0.3.0 との差 +7.5±2.3）
//     0.4.0 から1つずつ変えたときの差：
//       starSunHard を入れる                        −5.1±1.1
//       ボス前の準備なし（coopBossPrep false）      −4.9±2.0（亀裂AIと同じく、最も効いている）
//       組の相手から光の剣を外す（['moon','sun']）  −3.9±1.7
//       止めの再開あり・待ちの作り込みなし          −1.2±1.4
//       swordHard を入れる                          −0.9±0.6
//       成長どうしの合成を許す                      −0.7±1.8
//   月の星の前に光の剣を寄せると悪くなる（0.1.0 の試験）ぶんは、門をつけたことで消えた。どれも差は誤差の幅に近い。
//   8.1.1 では「いつでも隣接づくり」が一番よかった（8.1.0 では −2.0）。シミュレータの版で変わるので、門を外す比べ方も残してある。
'use strict';
(() => {

RD.defineAgent('moonsun_sword', {
  name: '月太陽剣',
  desc: '月太陽AIを土台にした協力モード用AI（月・太陽・光の剣・成長・ジョーカー）。月に太陽と光の剣を隣接させる',
  options: {
    prepLine: 6.0,      // 活性準備に入る先頭の雑魚の位置（練習の通路で。協力では coopPosMap で読み替え）。W3以降
    earlyLine: 8.5,     // W1〜W2の活性準備（太陽4つにする）位置＝2つ目の角
    corner1: 3.5,       // 1つ目の角
    w1GoLeft: 55,       // W1：残りがこの秒数になったら盤面を広げ始める（協力では時間切れがないので使われない）
    w2Spare: 3,         // W2：召喚この回数分のSPがあれば動かす（盤面を広げる）
    tsumiLimit: 4,      // 動かせないダイス（星＋守る太陽）がこの数を超えたら作り込みを止める
    horizon: 10,        // 太陽の火力を比べるときの撃ち続ける秒数
    leonIdleKill: 2.0,  // 直前のボスをこの秒数以内に倒せていれば、レオン前は放置
    knightEatKill: 3.0, // 直前のボスをこの秒数以内に倒せていればナイトを受ける
    puReserve: 0,       // PU後に残すSP
    freePuGoal: { shield: 5, blizzard: 3 }, // 自由枠のPU（光の剣は swordPu で別に決める）
    growthW: 2.5,
    keepJokers: 2,
    growthFirst: true,
    resumeGap: 0,
    weakWave: 5,
    resumeLine: 3.5,
    weakMargin: 1.0,
    capMinTime: 3,
    startSummons: 10,
    startWave: 3,
    keepSummons: 5,
    pairFallback: 'copy',
    pairUseReserved: false,
    pairOnlyFull: true,
    w12GrowthCopy: true,
    dangerRelax: true,
    idleRepair: false,
    starSunMin: 3,
    topSunMode: 'potential',
    fpMoonGuard: false,
    growthMergeLine: 8.5,
    noBuildLeft: 15,
    activateLeft: 10,
    jokerLast: true,
    repairMode: 'simple',
    lowSummons: 5,
    sevenTarget: false,
    moonNeedsUse: false,
    simpleDangerOld: true,
    startOnce: false,
    summonHyst: true,
    over7: false,
    highJokerGrowth: 3,
    sunWaitFix: true,
    knightRules: true,
    pairMaxUrg: 1,
    repairJokerFallback: true,
    sunIdleFix: true,
    sunIdleFromWave: 3,
    sun7MergeWave: 6,
    sun7Summons: 5,
    w12GrowthAlways: true,
    w12SpFix: true,
    moonAdjMin: 3,
    sunOneActive: false,
    reservedGrowth: 3,
    alwaysBuildWave: 5,
    freeMerge: true,
    pairPreferMoon: true,
    puAdjSun: 2,
    w1MoonMerge: true,
    mergeDir: true,
    coopAware: true,      // 協力：狙える敵だけで先頭を見る・次のボスを協力の順番で見る
    coopPosMap: true,     // 協力：位置の線をゴールまでの残りの距離で読み替える
    // ---- 0.1.0 追加（光の剣） ----
    swordW: 3,            // 盤面の評価の光の剣の項の重み（swordW × 出目 × 隣の月の速度 V）。0で光の剣を評価しない（月太陽亀裂AIと同じ考え方）
    swordLoneW: 0.3,      // 隣に月がない光の剣の重み（V の代わり）
    celestialW: 0.5,      // 天上の剣の上乗せ（×(1＋この値)）
    swordAdj: true,       // 最大出目の月（出目 swordAdjMoon 以上）の隣に光の剣がなければ作る
    swordAdjMoon: 4,
    swordAdjPips: 3,      // 隣接づくりで「足りている」とみなす光の剣の出目
    adjOrder: 'sun',      // 隣接づくりの順番：'sun'＝太陽が先／'sword'＝光の剣が先
    swordAdjMode: 'full', // 光の剣の隣接づくりの手：'full'＝太陽と同じ（コピー・召喚・合成・隣を空ける）／'cheap'＝コピーと召喚だけ／'copy'＝隣のジョーカーのコピーだけ
    swordAdjFree: true,   // 光の剣の隣接づくりは、月の隣に空きか太陽以外のダイスがあるときだけ（太陽の場所を取らない）
    swordGuardMoon: true, // 守る光の剣の隣の月も主力の月として守る
    swordGuardMin: 5,     // 主力の月の隣の、この出目以上の光の剣のうち最も強いものを守る（0で守らない）
    swordCopy: true,      // 出目上げのコピーの候補に「主力の月の隣のジョーカーで光の剣」を入れる
    celestialGuardMin: 0, // 天上の剣はこの出目以上なら守る（0で守らない）
    swordAfterStar: true, // 月の星（出目7の月）が盤面にできるまでは、光の剣の扱い（評価・守り・隣接づくり・コピー・PUの順番）をすべて切る
    starJokerSword: 5,    // 月の星に太陽が隣接していれば、月の星の隣の出目この値以上のジョーカーで光の剣をコピーする（0で切る）
    // ---- 0.4.0 追加（月太陽亀裂AI 0.2.x から） ----
    growthMergeNever: true, // 成長どうしの合成はどの場面でもしない（ジョーカーで成長をコピーするのはよい）
    starSunHard: false,   // true＝月の星の隣の太陽は出目に関係なく合成しない（守りを外す立て直しでも）。光の剣のデッキでは試験で悪化（−5.1）したので切ってある
    swordHard: false,     // 出目 swordGuardMin 以上の最も強い光の剣（月の星の後）を、どの場面でも合成しない（守りを外す立て直しでも）
    coopBossPrep: true,   // 協力：次がボスのウェーブで、このウェーブの敵を出し切った（またはウェーブの間の待ち）なら、両活性して止める
    coopStopWave: true,   // 協力：先頭が真ん中を越えて止めたら、そのウェーブ中は再開しない
    gapBuild: true,       // 協力：ウェーブの間の待ちは止めを解いて作り込む（次がボスのウェーブのときは除く）
    pairOrder: ['moon', 'sun', 'lightsword'], // ジョーカーで合成の組を作る相手の順（守りでないもの・出目の低いものから。成長は相手にしない）
    swordPu: 'first',     // 光の剣のPU：'first'＝太陽Lv3の次／'moon'＝月Lv5の次（月・太陽をLv5にする条件と同じ）／'free'＝自由枠と同じ／'off'
  },

  create(ctx) {
    const O = ctx.options;
    const NB = ctx.info.board.neighbors;
    const COOP = ctx.info.mode === 'coop';
    const POS_OFF = COOP && O.coopPosMap ? 12 - (ctx.info.trackLength || 9.5) : 0;
    const P = e => e.pos + POS_OFF;
    const reach = obs => (O.coopAware ? obs.enemies.filter(e => e.reachable !== false) : obs.enemies);
    const bossNext = obs => {
      if (!COOP || !O.coopAware) return obs.bossType;
      const c = obs.coop; if (!c) return null;
      return c.nextBossWave === obs.wave + 1 ? c.nextBoss : null;
    };
    const INFO = {};
    for (const d of ctx.info.deck) INFO[d.type] = d;
    const DECK = ctx.info.deck.map(d => d.type);
    const SW = 'lightsword';
    const HAS_SW = DECK.includes(SW);
    const CD = (ctx.info.cfg && ctx.info.cfg.cd) || 1600;
    const AC = t => (INFO[t] && Array.isArray(INFO[t].activeCounts) && INFO[t].activeCounts.length ? INFO[t].activeCounts.slice() : null);
    const SUN_ALL = AC('sun') || [1, 4, 7];
    const SUN_OK = SUN_ALL.filter(n => O.sunOneActive || n !== 1);
    let sunTargets = [4];
    let over7Now = false;
    let dangerNow = false;
    let leadPos = 0;
    let banPairs = null;
    let swLive = true;      // 光の剣の扱いが有効か（swordAfterStar のときは、月の星が盤面にある間だけ）。decide の最初に決める
    const swPu = () => (swLive ? O.swordPu : 'free');   // 月の星ができるまでは自由枠と同じ扱い
    const banned = (b, a) => !!(banPairs && b[a.from] && b[a.to] && b[a.from].type === b[a.to].type && banPairs.has(b[a.from].type));
    const jokerPair = (b, a) => b[a.from] && b[a.from].type === 'joker' && b[a.to] && b[a.to].type === 'joker';
    const isGrowthPair = (b, a) => !!(b[a.from] && b[a.from].type === 'growth' && b[a.to] && b[a.to].type === 'growth');
    const growthOkInRepair = activation => !activation || leadPos >= O.growthMergeLine;
    const MOON_OK = AC('moon') || [3, 5, 7];

    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = w => (w === 1 ? 100 : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const baseHP = w => { let s = 0; for (let k = 1; k < w; k++) s += waveK(k) * dHP(k); return s; };
    const tableHP = (w, k) => baseHP(w) + k * dHP(w);

    const S = {
      wave: 0, frozenWave: 0, lastBossKill: 99, bossSeen: null, bossElapsed: 0, eatKnight: null,
      idleReason: null, buildWave: 0, started: false, spending: false, pair: null, fixPair: null,
      introWave: 0, knightPlanWave: 0, knightPlan: null, weakWave: 0, judgedAt: -1,
      prevHp: new Map(), prevT: null, prevLife: null, cap: { dmg: 0, time: 0 },
      seen: new Set(), waveT0: 0,
    };

    // ---------- 盤面の道具 ----------
    const count = (b, t) => b.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
    const dist = (c, set) => Math.min(...set.map(x => Math.abs(c - x)));
    const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };

    function moonRate(obs, pips, active) {
      const c = (INFO.moon && INFO.moon.cls) || 10;
      let r = (0.07 + 0.01 * (c - 7)) * pips + 0.02 * (lv(obs, 'moon') - 1);
      if (active) r *= 1.03;
      return Math.min(0.95, r);
    }
    const adjMoonPips = (b, i) => { let mp = 0; for (const j of NB[i]) if (b[j] && b[j].type === 'moon') mp = Math.max(mp, b[j].pips); return mp; };
    // 光の剣1つの強さ（攻撃の回数の目安）：出目 × 隣の月の速度（活性を仮定）
    function swordVal(obs, b, i) {
      const d = b[i], mp = adjMoonPips(b, i);
      const v = mp ? 1 / (1 - moonRate(obs, mp, true)) : O.swordLoneW;
      return d.pips * v * (d.celestial ? 1 + O.celestialW : 1);
    }
    // 最も強い光の剣（隣に月がいるもの）
    function topSword(obs, b) {
      let best = -1, bv = -1;
      b.forEach((d, i) => { if (d && d.type === SW && adjMoonPips(b, i) > 0) { const v = swordVal(obs, b, i); if (v > bv) { bv = v; best = i; } } });
      return best;
    }
    function mainMoon(b) {
      let best = null;
      b.forEach((d, i) => { if (d && d.type === 'moon' && (!best || d.pips > best.pips)) best = { i, pips: d.pips }; });
      return best;
    }
    // 主力の月：最高火力の太陽の隣の最大の月・盤面の最大の月・最も強い光の剣の隣の最大の月
    function mainMoonCells(b, obs) {
      const m = mainMoon(b); if (!m) return [];
      const out = new Set([m.i]);
      let bs = -1;
      b.forEach((d, i) => {
        if (!d || d.type !== 'moon' || d.pips !== m.pips) return;
        const sc = NB[i].reduce((a, j) => a + (b[j] && b[j].type === 'sun' ? b[j].pips * b[j].pips : 0) + (b[j] && b[j].type === SW && O.swordW && swLive ? b[j].pips : 0), 0);
        if (sc > bs) { bs = sc; out.clear(); out.add(i); }
      });
      if (obs) {
        const supOf = t => { let sup = -1; for (const j of NB[t]) if (b[j] && b[j].type === 'moon' && (sup < 0 || b[j].pips > b[sup].pips)) sup = j; if (sup >= 0) out.add(sup); };
        const t = topSun(obs, b); if (t >= 0) supOf(t);
        if (swLive && O.swordGuardMin && O.swordGuardMoon) { const s = topSword(obs, b); if (s >= 0 && b[s].pips >= O.swordGuardMin) supOf(s); }
      }
      return [...out];
    }
    function sunPower(obs, d, b) {
      const sunAct = SUN_ALL.includes(count(b, 'sun'));
      const buf = d.buffs || { spd: 0, atk: 0, crit: 0.05 };
      const iv = (sunAct ? 0.4 : 1.2) / d.pips * (1 - Math.min(0.95, buf.spd));
      const N = O.horizon / iv;
      const s = (d.state && d.state.stage) || 0;
      const hits = N + 0.55 * (N * s + N * N / 2);
      const base = 1 + 0.2 * (lv(obs, 'sun') - 1);
      const crit = buf.crit || 0.05;
      return hits * base * (1 + (buf.atk || 0)) * ((1 - crit) + crit * CD / 100);
    }
    function sunPotential(obs, b, i) {
      const d = b[i];
      const mp = adjMoonPips(b, i);
      const spd = mp ? moonRate(obs, mp, true) : 0;
      const crit = 0.05 + 0.05 * mp, atkB = 0.10 * mp;
      const sc = (INFO.sun && INFO.sun.cls) || 10;
      const atk = 35 + 5 * (sc - 7) + 11 * (lv(obs, 'sun') - 1);
      const iv = 0.4 / d.pips * (1 - spd);
      const N = O.horizon / iv;
      const hits = N + 0.55 * N * N / 2;
      return hits * atk * (1 + atkB) * ((1 - crit) + crit * CD / 100);
    }
    function topSun(obs, b) {
      let best = -1, bp = -1;
      b.forEach((d, i) => { if (d && d.type === 'sun') { const p = O.topSunMode === 'observed' ? sunPower(obs, d, b) : sunPotential(obs, b, i); if (p > bp) { bp = p; best = i; } } });
      return best;
    }
    function protectedSuns(obs, b, forTsumi = false) {
      const set = new Set();
      const t = topSun(obs, b); if (t >= 0) set.add(t);
      const m = mainMoon(b);
      if (m && m.pips >= 4) for (const mi of mainMoonCells(b, obs)) for (const j of NB[mi]) {
        const d = b[j]; if (d && d.type === 'sun' && d.pips >= 4) set.add(j);
      }
      if (!forTsumi) b.forEach((d, i) => { if (d && d.type === 'moon' && d.pips === 7) for (const j of NB[i]) if (b[j] && b[j].type === 'sun' && (O.starSunHard || b[j].pips >= O.starSunMin)) set.add(j); });
      return set;
    }
    // 守る光の剣：主力の月（出目4以上）の隣の、出目 swordGuardMin 以上の光の剣のうち最も強いもの＋出目 celestialGuardMin 以上の天上の剣
    function protectedSwords(obs, b) {
      const set = new Set();
      if (!HAS_SW || !swLive) return set;
      if (O.swordGuardMin) {
        const m = mainMoon(b);
        if (m && m.pips >= 4) {
          const cells = new Set(); for (const mi of mainMoonCells(b, obs)) for (const j of NB[mi]) cells.add(j);
          let best = -1, bv = -1;
          for (const j of cells) { const d = b[j]; if (d && d.type === SW && d.pips >= O.swordGuardMin) { const v = swordVal(obs, b, j); if (v > bv) { bv = v; best = j; } } }
          if (best >= 0) set.add(best);
        }
      }
      if (O.celestialGuardMin) b.forEach((d, i) => { if (d && d.type === SW && d.celestial && d.pips >= O.celestialGuardMin) set.add(i); });
      return set;
    }
    function reservedJokers(b, n, preferPips) {
      const js = b.map((d, i) => (d && d.type === 'joker' && d.pips <= 3 ? i : -1)).filter(i => i >= 0);
      js.sort((x, y) => {
        const px = preferPips && preferPips.has(b[x].pips) ? 0 : 1, py = preferPips && preferPips.has(b[y].pips) ? 0 : 1;
        return px - py || b[x].pips - b[y].pips;
      });
      return new Set(js.slice(0, n));
    }
    function guard(obs, b) {
      const g = protectedSuns(obs, b);
      const m = mainMoon(b); if (m && m.pips >= 4) for (const i of mainMoonCells(b, obs)) g.add(i);
      const sunPips = new Set(b.filter(d => d && d.type === 'sun').map(d => d.pips));
      for (const i of reservedJokers(b, O.keepJokers, obs.wave <= 2 ? sunPips : null)) g.add(i);
      for (const i of protectedSwords(obs, b)) g.add(i);
      for (const i of hardGuard(b)) g.add(i);
      return g;
    }
    function tsumi(obs, b) {
      const s = protectedSuns(obs, b, true);
      b.forEach((d, i) => { if (d && d.pips === 7) s.add(i); });
      return s.size > O.tsumiLimit;
    }

    // ---------- 盤面の評価（作り込み用） ----------
    function evalBoard(obs, b, urgency) {
      const m = mainMoon(b);
      const mp = m ? m.pips : 0;
      let v = 0;
      if (mp >= 4) {
        const Vm = p => 1 / (1 - moonRate(obs, p, true));
        v += 2 * Vm(mp) * Vm(mp);
        b.forEach((d, i) => {
          if (!d || d.type !== 'sun') return;
          let best = 0;
          for (const j of NB[i]) if (b[j] && b[j].type === 'moon' && b[j].pips >= 4) best = Math.max(best, b[j].pips);
          if (best) { const V = Vm(best); v += V * V * d.pips * d.pips * (d.pips >= 4 ? 1 : 0.3); }
        });
      } else if (mp > 0) v += 1.5 * mp * mp;
      // 光の剣：出目 × 隣の月の速度（隣に月がなければ swordLoneW）
      if (O.swordW && HAS_SW && swLive) b.forEach((d, i) => { if (d && d.type === SW) v += O.swordW * swordVal(obs, b, i); });
      for (const d of b) {
        if (!d) { v += 0.4; continue; }
        v += 0.3 * Math.pow(2, d.pips - 1) * (1 + 0.15 * (d.pips - 1));
        if (d.type === 'growth' && d.pips < 7) v += O.growthW * Math.pow(2, d.pips - 1);
        if (d.type === 'sun' && mp < 4) v += 0.5 * d.pips * d.pips;
      }
      return v;
    }
    const clone = b => b.map(d => (d ? Object.assign({}, d) : null));

    // ---------- 操作の候補 ----------
    function mergeCands(obs, g) {
      return obs.legal.acts.filter(a => a.result === 'merge' && !g.has(a.from) && !g.has(a.to));
    }
    const starJokerOk = (b, a) => !(b[a.from] && b[a.from].type === 'joker' && b[a.from].pips === 7 && b[a.to] && !['sun', 'moon', SW].includes(b[a.to].type));
    function copyCands(obs) { return obs.legal.acts.filter(a => a.result === 'copy' && starJokerOk(obs.board, a)); }
    const opAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
    const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });
    const fixDir = r => { if (r) r.dirFixed = true; return r; };
    const CORNERS = new Set([0, 4, 10, 14]);
    const cellRank = i => { const r = Math.floor(i / 5), c = i % 5; return (r === 1 && c >= 1 && c <= 3 ? 0 : CORNERS.has(i) ? 2 : 1) * 100 + c * 10 + r; };

    function expMerge(obs, b, a, f) {
      let s = 0;
      for (const t of DECK) { const nb = clone(b); nb[a.from] = null; nb[a.to] = { type: t, pips: b[a.to].pips + 1 }; s += f(nb); }
      return s / DECK.length;
    }
    function distMerge(b, a, f) {
      let e = 0, p0 = 0;
      for (const t of DECK) { const nb = clone(b); nb[a.from] = null; nb[a.to] = { type: t, pips: b[a.to].pips + 1 }; const v = f(nb); e += v; if (v === 0) p0++; }
      return { e: e / DECK.length, p0: p0 / DECK.length };
    }
    function distSummon(b, f) {
      const em = b.map((d, i) => (d ? -1 : i)).filter(i => i >= 0);
      if (!em.length) return null;
      let e = 0, p0 = 0, n = 0;
      for (const i of em) for (const t of DECK) { const nb = clone(b); nb[i] = { type: t, pips: 1 }; const v = f(nb); e += v; if (v === 0) p0++; n++; }
      return { e: e / n, p0: p0 / n };
    }
    function expSummon(obs, b, f) {
      const em = b.map((d, i) => (d ? -1 : i)).filter(i => i >= 0);
      if (!em.length) return null;
      let s = 0, n = 0;
      for (const i of em) for (const t of DECK) { const nb = clone(b); nb[i] = { type: t, pips: 1 }; s += f(nb); n++; }
      return s / n;
    }
    function applyCopy(b, a) { const nb = clone(b); nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips }; return nb; }
    // ジョーカーで組を作る相手の順：pairOrder の種類順 → 相手の出目の低い順 → ジョーカーの出目の低い順。成長・順にない種類は相手にしない
    const pairKey = (b, a) => { const k = (O.pairOrder || []).indexOf(b[a.to].type); return k < 0 ? null : k * 100 + b[a.to].pips * 10 + b[a.from].pips; };
    const pairOk = (b, a) => b[a.from] && b[a.from].type === 'joker' && pairKey(b, a) != null;
    const pairBetter = (b, a, cur) => !cur || pairKey(b, a) < pairKey(b, cur);

    // ---------- 活性 ----------
    function actDist(b, needMoon) {
      const sc = count(b, 'sun');
      const ds = SUN_OK.includes(sc) ? 0 : dist(sc, sc > 7 && (O.over7 || over7Now) ? [4, 7] : sunTargets);
      return ds + (needMoon ? dist(count(b, 'moon'), MOON_OK) : 0);
    }
    function engineActive(b, type) { const d = b.find(x => x && x.type === type); return d && typeof d.active === 'boolean' ? d.active : null; }
    function sunActive(b) {
      const sc = count(b, 'sun'), ea = engineActive(b, 'sun');
      if (ea == null) return SUN_OK.includes(sc);
      return ea && (O.sunOneActive || sc !== 1);
    }
    function moonActive(b) { const ea = engineActive(b, 'moon'); return ea == null ? MOON_OK.includes(count(b, 'moon')) : ea; }
    function isActive(b, needMoon) { return sunActive(b) && (!needMoon || moonActive(b)); }

    function copiesOn(b) {
      const out = [];
      b.forEach((a, i) => { if (a && a.type === 'joker') b.forEach((c, j) => { if (c && c.type !== 'joker' && c.pips === a.pips && (a.pips !== 7 || ['sun', 'moon'].includes(c.type))) out.push({ from: i, to: j, result: 'copy' }); }); });
      return out;
    }
    // 立て直しで守るもの（守りを外さないとき）：守る太陽・主力の月・守る光の剣
    function repairGuard(obs, b, relax) {
      const g2 = new Set(relax ? [] : [...protectedSuns(obs, b)]);
      if (relax) return g2;
      const m = mainMoon(b); if (m && m.pips >= 4) for (const i of mainMoonCells(b, obs)) g2.add(i);
      for (const i of protectedSwords(obs, b)) g2.add(i);
      return g2;
    }
    function repairSimple(obs, needMoon, tag, relax, activation) {
      const b = obs.board;
      const f1 = nb => actDist(nb, needMoon);
      const cur = f1(b);
      if (cur === 0) return null;
      const sc = count(b, 'sun');
      const sunOk = sunActive(b), moonOk = !needMoon || moonActive(b);
      const full = !b.some(d => !d);
      const low = !obs.legal.summon || obs.sp < costN(obs.summonCost, O.lowSummons);
      const jokerOk = low && (sunOk || moonOk);
      const g2 = repairGuard(obs, b, relax);
      const merges = obs.legal.acts.filter(a => a.result === 'merge' && !g2.has(a.from) && !g2.has(a.to) && !jokerPair(b, a) && !banned(b, a) && (!isGrowthPair(b, a) || (growthOkInRepair(activation) && !banned(b, a))));
      if (jokerOk) {
        let bc = null;
        for (const a of copyCands(obs)) {
          if (!['sun', 'moon'].includes(b[a.to].type)) continue;
          const v = f1(applyCopy(b, a));
          if (v < cur && (!bc || v < bc.v || (v === bc.v && b[a.from].pips < b[bc.a.from].pips))) bc = { a, v };
        }
        if (bc) return opAct(bc.a, obs, `${tag}：SPが少なく片方が活性しているので、ジョーカーで${b[bc.a.to].type === 'sun' ? '太陽' : '月'}をそろえる`);
      }
      if (!sunOk && sc > 4) {
        let bs = null;
        for (const a of merges) if (b[a.from].type === 'sun' && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
        if (bs) return opAct(bs, obs, `${tag}：太陽が${sc}個なので太陽どうしを合成`);
      }
      if (!full && obs.legal.summon) return opSummon(`${tag}：召喚`);
      let bm = null;
      for (const a of merges) {
        if (b[a.from].type === 'sun' && sc <= 4) continue;
        const r = distMerge(b, a, f1);
        if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
        const scv = r.e - r.p0;
        if (!bm || scv < bm.sc - 1e-9 || (Math.abs(scv - bm.sc) < 1e-9 && b[a.to].pips < b[bm.a.to].pips)) bm = { a, sc: scv };
      }
      if (bm) return opAct(bm.a, obs, `${tag}：合成`);
      if (full && obs.legal.summon) {
        let bz = null;
        for (const a of merges) {
          if (b[a.from].type === 'sun' && sc <= 4) continue;
          if (['sun', 'moon'].includes(b[a.from].type)) continue;
          const r = distMerge(b, a, f1);
          if (r.e > cur + 1e-9) continue;
          if (!bz || b[a.to].pips < b[bz.to].pips) bz = a;
        }
        if (bz) return opAct(bz, obs, `${tag}：埋まっているので合成して空ける`);
      }
      if (!jokerOk) return null;
      let bf = null;
      for (const a of copyCands(obs)) {
        if (g2.has(a.to) || !pairOk(b, a)) continue;
        const r = distMerge(applyCopy(b, a), { from: a.from, to: a.to }, f1);
        if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
        if (!bf || pairBetter(b, a, bf.a)) bf = { a, sc: r.e - r.p0 };
      }
      return bf ? opAct(bf.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bf.a.to].type}${b[bf.a.to].pips}）`) : null;
    }
    const CORE = ['moon', 'sun', 'growth', 'joker'];
    function repairFallback(obs, needMoon, tag, activation) {
      const b = obs.board;
      if (!O.repairJokerFallback || isActive(b, needMoon)) return null;
      if (S.fixPair) {
        const Pp = S.fixPair; S.fixPair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === Pp.from && x.to === Pp.to && b[x.to] && b[x.to].id === Pp.toId && b[x.from] && b[x.from].id === Pp.fromId);
        if (a && !banned(b, a)) return opAct(a, obs, `${tag}：ジョーカーで作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
      }
      const sc = count(b, 'sun');
      if (!SUN_OK.includes(sc)) {
        let bc = null;
        for (const a of copyCands(obs)) if (b[a.from].type === 'joker' && b[a.to].type === 'sun' && SUN_OK.includes(count(applyCopy(b, a), 'sun')) && (!bc || b[a.from].pips < b[bc.from].pips)) bc = a;
        if (bc) return opAct(bc, obs, `${tag}：手がないので、ジョーカー${b[bc.from].pips}で太陽だけ活性させる`);
      }
      const g = guard(obs, b);
      let bp = null;
      for (const a of copyCands(obs)) {
        if (g.has(a.to) || !pairOk(b, a)) continue;
        if (pairBetter(b, a, bp)) bp = a;
      }
      if (!bp) return null;
      S.fixPair = { from: bp.from, to: bp.to, fromId: b[bp.from].id, toId: b[bp.to].id };
      return opAct(bp, obs, `${tag}：手がないので、ジョーカー${b[bp.from].pips}で${b[bp.to].type}${b[bp.to].pips}をコピーして組を作る（次に合成）`);
    }
    function repair(obs, needMoon, tag, urgent = true, relax = false, activation = false) {
      const r = repair0(obs, needMoon, tag, urgent, relax, activation);
      if (r || relax) return r;
      return repairFallback(obs, needMoon, tag, activation);
    }
    function repair0(obs, needMoon, tag, urgent = true, relax = false, activation = false) {
      if (O.repairMode === 'simple' && !dangerNow) return repairSimple(obs, needMoon, tag, relax, activation);
      const b = obs.board;
      const f1 = nb => actDist(nb, needMoon);
      const f = (nb, depth = 2) => {
        let m = f1(nb); if (m === 0 || depth === 0) return m;
        for (const a of copiesOn(nb)) if (['sun', 'moon'].includes(nb[a.to].type)) m = Math.min(m, f(applyCopy(nb, a), depth - 1));
        return m;
      };
      if (f1(b) === 0) return null;
      const copies = urgent ? copyCands(obs).filter(a => ['sun', 'moon'].includes(b[a.to].type)) : [];
      for (const a of copies) if (f1(applyCopy(b, a)) === 0) return opAct(a, obs, `${tag}：コピーで活性`);
      const cands = [];
      if (obs.legal.summon) { const r = distSummon(b, f); if (r) cands.push(Object.assign(r, { pr: 0, r: opSummon(`${tag}：召喚`) })); }
      const g2 = repairGuard(obs, b, relax);
      if (!relax && O.fpMoonGuard) b.forEach((d, i) => { if (d && d.type === 'moon' && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4)) g2.add(i); });
      for (const a of obs.legal.acts.filter(a => a.result === 'merge' && !g2.has(a.from) && !g2.has(a.to) && !banned(b, a) && (!isGrowthPair(b, a) || growthOkInRepair(activation))))
        cands.push(Object.assign(distMerge(b, a, f), { pr: b[a.from].type === 'moon' ? 0.5 : 1, r: opAct(a, obs, `${tag}：合成`) }));
      for (const a of copies) { const v = f(applyCopy(b, a)); cands.push({ e: v, p0: v === 0 ? 1 : 0, pr: 2, r: opAct(a, obs, `${tag}：コピー`) }); }
      const good = cands.filter(c => c.e < f1(b) - 1e-9 || (c.e <= f1(b) + 1e-9 && c.p0 > 0));
      if (!good.length) {
        if (!urgent) return null;
        let bf = null;
        for (const a of copyCands(obs)) {
          if (g2.has(a.to) || !pairOk(b, a)) continue;
          const nb = applyCopy(b, a);
          const r = distMerge(nb, { from: a.from, to: a.to }, f);
          if (!(r.e < f1(b) - 1e-9 || (r.e <= f1(b) + 1e-9 && r.p0 > 0))) continue;
          if (!bf || pairBetter(b, a, bf.a)) bf = { a, sc: r.e - r.p0 };
        }
        return bf ? opAct(bf.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bf.a.to].type}${b[bf.a.to].pips}）`) : null;
      }
      good.forEach(c => { c.score = c.e - c.p0; });
      good.sort((x, y) => (x.score - y.score) || (x.pr - y.pr));
      const best = good[0];
      if (best.pr === 2) { const alt = good.find(c => c.pr < 2 && c.score <= best.score + 1e-9); if (alt) return alt.r; }
      return good[0].r;
    }

    function breakActive(obs) {
      const b = obs.board, sc = count(b, 'sun');
      if (!SUN_ALL.includes(sc)) return null;
      for (const a of copyCands(obs)) {
        const nb = applyCopy(b, a);
        if (!SUN_ALL.includes(count(nb, 'sun'))) return opAct(a, obs, 'ナイトを受ける：活性を切る（コピー）');
      }
      const ps = protectedSuns(obs, b);
      for (const a of obs.legal.acts.filter(a => a.result === 'merge' && b[a.from].type === 'sun' && !ps.has(a.from) && !ps.has(a.to))) {
        return opAct(a, obs, 'ナイトを受ける：活性を切る（太陽どうしを合成）');
      }
      if (obs.legal.summon) return opSummon('ナイトを受ける：活性を切る（召喚）');
      return null;
    }

    // ---------- より高い月への隣接づくり（太陽） ----------
    function seekAdjacency(obs, g, tag, inBuild) {
      const b = obs.board;
      const m = mainMoon(b); if (!m || m.pips < 4) return null;
      const t = topSun(obs, b);
      let support = 0;
      if (t >= 0) support = adjMoonPips(b, t);
      if (m.pips <= support) return null;
      const targets = b.map((d, i) => (d && d.type === 'moon' && d.pips === m.pips ? i : -1)).filter(i => i >= 0);
      if (targets.some(i => NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4))) return null;
      return makeAdj(obs, g, tag, inBuild, m, targets, 'sun', '太陽');
    }
    // ---------- 月の隣に光の剣を作る ----------
    //   最大出目の月（出目 swordAdjMoon 以上）の隣に、出目 swordAdjPips 以上の光の剣がなければ作る
    function seekSwordAdjacency(obs, g, tag, inBuild) {
      if (!O.swordAdj || !HAS_SW || !swLive) return null;
      const b = obs.board;
      const m = mainMoon(b); if (!m || m.pips < O.swordAdjMoon) return null;
      const targets = b.map((d, i) => (d && d.type === 'moon' && d.pips === m.pips ? i : -1)).filter(i => i >= 0);
      if (targets.some(i => NB[i].some(j => b[j] && b[j].type === SW && b[j].pips >= O.swordAdjPips))) return null;
      if (O.swordAdjFree) {   // 月の隣が太陽で埋まっているなら作らない
        const adj = new Set(); for (const i of targets) for (const j of NB[i]) adj.add(j);
        if (![...adj].some(j => !b[j] || b[j].type !== 'sun')) return null;
      }
      return makeAdj(obs, g, tag, inBuild, m, targets, SW, '光の剣', O.swordAdjMode);
    }
    // 共通の手順：隣のジョーカーでコピー → 隣が空いていれば召喚 → 隣のマスへ合成 → 隣を空ける
    function makeAdj(obs, g, tag, inBuild, m, targets, type, nm, mode = 'full') {
      const b = obs.board;
      const adj = new Set(); for (const i of targets) for (const j of NB[i]) adj.add(j);
      const note = s => `${tag}：月${m.pips}の隣に${nm}を作る（${s}）`;
      let bc = null;
      for (const a of copyCands(obs)) if (adj.has(a.from) && !g.has(a.from) && b[a.to].type === type && (!bc || b[a.from].pips > b[bc.from].pips)) bc = a;
      // 太陽のコピーは守りのジョーカーでもよい（月太陽AIのまま）
      if (!bc && type === 'sun') for (const a of copyCands(obs)) if (adj.has(a.from) && b[a.to].type === type && (!bc || b[a.from].pips > b[bc.from].pips)) bc = a;
      if (bc) return opAct(bc, obs, note('コピー'));
      if (mode === 'copy') return null;
      if ((inBuild ? canSummonBuild(obs) : obs.legal.summon) && [...adj].some(j => !b[j])) return opSummon(note('召喚'));
      if (mode === 'cheap') return null;
      // 隣のマスに向けて合成（光の剣のときは、隣の太陽は使わない）
      let bm = null;
      for (const a of mergeCands(obs, g)) if (adj.has(a.to) && b[a.to].type !== 'moon' && !(type === SW && (b[a.to].type === 'sun' || b[a.to].type === SW)) && !isGrowthPair(b, a) && (!bm || b[a.to].pips > b[bm.to].pips)) bm = a;
      if (bm) return fixDir(opAct(bm, obs, note('合成')));
      for (const a of mergeCands(obs, g)) if (adj.has(a.from) && !adj.has(a.to) && b[a.from].type !== 'sun' && b[a.from].type !== 'moon' && b[a.from].type !== SW && !isGrowthPair(b, a)) return fixDir(opAct(a, obs, note('隣を空ける')));
      return null;
    }
    function seekAll(obs, g, tag, inBuild) {
      const f = [() => seekAdjacency(obs, g, tag, inBuild), () => seekSwordAdjacency(obs, g, tag, inBuild)];
      if (O.adjOrder === 'sword') f.reverse();
      for (const x of f) { const r = x(); if (r) return r; }
      return null;
    }

    // ---------- SPの貯金 ----------
    const costN = (c, n) => n * c + 5 * n * (n - 1);
    const reserve5 = obs => obs.wave >= 3 ? costN(obs.summonCost, O.keepSummons) : 0;
    const need10 = obs => costN(obs.summonCost, O.startSummons);
    const canSummonBuild0 = obs => obs.legal.summon && obs.sp - obs.summonCost >= reserve5(Object.assign({}, obs, { summonCost: obs.summonCost + 10 }));
    function canSummonBuild(obs) {
      if (!O.summonHyst || obs.wave < O.startWave) return canSummonBuild0(obs);
      if (!S.spending && obs.sp >= need10(obs)) S.spending = true;
      if (S.spending && !canSummonBuild0(obs)) S.spending = false;
      return S.spending && canSummonBuild0(obs);
    }

    // ---------- 作り込み ----------
    function build(obs, tag, urgency) {
      const b = obs.board, g = guard(obs, b);
      const early = obs.wave <= 2;
      const ev = nb => evalBoard(obs, nb, urgency);
      const base = ev(b);
      const full = !b.some(d => !d);
      if (urgency < 0.5) { const r = seekAll(obs, g, tag, true); if (r) return r; }
      if (S.pair) {
        const Pp = S.pair; S.pair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === Pp.from && x.to === Pp.to && b[x.to].id === Pp.toId);
        if (a) return opAct(a, obs, `${tag}：作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
      }
      if (O.freeMerge) {
        let bf = null;
        for (const a of mergeCands(obs, g)) {
          if (b[a.from].type === 'sun' || b[a.to].type === 'sun') continue;
          if (isGrowthPair(b, a) || jokerPair(b, a)) continue;
          if (!bf || b[a.to].pips < b[bf.to].pips) bf = a;
        }
        if (bf) return opAct(bf, obs, `${tag}：守り・太陽以外の${b[bf.to].type}${b[bf.to].pips}どうしを合成`);
      }
      if (canSummonBuild(obs)) {
        const e = expSummon(obs, b, ev);
        if (e != null && e - base > -0.5) return opSummon(`${tag}：召喚`);
      }
      if (O.growthFirst) {
        let bg = null;
        for (const a of copyCands(obs)) if (!g.has(a.from) && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
        if (bg) return opAct(bg, obs, `${tag}：コピー→成長${b[bg.to].pips}`);
      }
      let best = null;
      for (const a of mergeCands(obs, g)) {
        if (early && b[a.from].type === 'sun') continue;
        if (isGrowthPair(b, a)) continue;
        if (O.jokerLast && jokerPair(b, a)) continue;
        const e = expMerge(obs, b, a, ev) - base;
        if (e > 0 && (full || (!early && e >= 5)) && (!best || e > best.e)) best = { a, e };
      }
      const ts = topSun(obs, b);
      const supPips = ts < 0 ? 0 : adjMoonPips(b, ts);
      let bestC = null;
      for (const a of copyCands(obs)) {
        if (g.has(a.from)) continue;
        const tt = b[a.to].type;
        if (!['sun', 'moon', 'growth', SW].includes(tt)) continue;
        if (early && tt === 'sun') continue;
        if (tt === 'moon' && !(ts >= 0 && NB[ts].includes(a.from) && b[a.from].pips >= 4 && b[a.from].pips > supPips)) continue;
        // 光の剣のコピー：月（出目4以上）の隣のジョーカーだけ
        if (tt === SW && !(O.swordCopy && swLive && adjMoonPips(b, a.from) >= 4)) continue;
        const e = ev(applyCopy(b, a)) - base;
        if (e > 0 && (!bestC || e > bestC.e)) bestC = { a, e };
      }
      if (bestC && (!best || bestC.e > 2 * best.e)) return opAct(bestC.a, obs, `${tag}：コピー→${b[bestC.a.to].type}（評価+${bestC.e.toFixed(1)}）`);
      if (best) return opAct(best.a, obs, `${tag}：合成（評価+${best.e.toFixed(1)}）`);
      const PF = O.pairFallback === true ? 'copy' : O.pairFallback;
      if (PF === 'merge' || PF === 'both') {
        let bm = null;
        for (const a of mergeCands(obs, g)) {
          if (early && b[a.from].type === 'sun') continue;
          if (isGrowthPair(b, a)) continue;
          const e = expMerge(obs, b, a, ev) - base;
          if (e > 0 && (!bm || e > bm.e)) bm = { a, e };
        }
        if (bm) return opAct(bm.a, obs, `${tag}：合成（評価+${bm.e.toFixed(1)}）`);
      }
      const pfOk = (!O.pairOnlyFull || full) && urgency <= O.pairMaxUrg;
      if (pfOk && (PF === 'copy' || PF === 'both')) {
        let bp = null;
        for (const a of copyCands(obs)) {
          if (g.has(a.to) || !pairOk(b, a)) continue;
          if (g.has(a.from) && !O.pairUseReserved) continue;
          if (early && b[a.to].type === 'sun') continue;
          const e = expMerge(obs, applyCopy(b, a), { from: a.from, to: a.to }, ev) - base;
          if (!(e > 0 || (O.pairPreferMoon && b[a.to].type === 'moon'))) continue;
          if (!bp || pairBetter(b, a, bp.a)) bp = { a, e };
        }
        if (bp) S.pair = { from: bp.a.from, to: bp.a.to, toId: obs.board[bp.a.to].id };
        if (bp) return opAct(bp.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bp.a.to].type}${b[bp.a.to].pips}）`);
      }
      if (O.jokerLast && full) {
        const jp = obs.legal.acts.filter(a => a.result === 'merge' && jokerPair(b, a));
        if (jp.length) {
          const inPair = new Set(); for (const a of jp) { inPair.add(a.from); inPair.add(a.to); }
          let bc = null;
          for (const a of copyCands(obs)) {
            if (!inPair.has(a.from) || g.has(a.to) || !pairOk(b, a)) continue;
            if (early && b[a.to].type === 'sun') continue;
            if (!bc || pairBetter(b, a, bc.a)) bc = { a };
          }
          if (bc) { S.pair = { from: bc.a.from, to: bc.a.to, toId: obs.board[bc.a.to].id };
            return opAct(bc.a, obs, `${tag}：ジョーカーどうししかないので、片方で${b[bc.a.to].type}${b[bc.a.to].pips}をコピーして合成する`); }
          let bj = null;
          for (const a of jp) { if (g.has(a.from) && g.has(a.to)) continue; const e = expMerge(obs, b, a, ev) - base; if (!bj || e > bj.e) bj = { a, e }; }
          if (bj && bj.e > 0) return opAct(bj.a, obs, `${tag}：ジョーカーどうしを合成（ほかに手がない）`);
        }
      }
      return null;
    }

    function expand(obs, tag) {
      if (O.w12GrowthCopy) {
        let bg = null;
        for (const a of copyCands(obs)) if (obs.board[a.to].type === 'growth' && obs.board[a.to].pips < 7 && (!bg || obs.board[a.from].pips > obs.board[bg.from].pips)) bg = a;
        if (bg) return opAct(bg, obs, `${tag}：ジョーカーで成長${obs.board[bg.to].pips}をコピー`);
      }
      const full = !obs.board.some(d => !d);
      if (!full) return obs.legal.summon ? opSummon(`${tag}：召喚`) : null;
      return build(obs, tag, 0);
    }

    // ---------- 火力の判定（練習用。協力では alwaysBuildWave が先に入る） ----------
    function track(obs) {
      if (obs.wave !== S.wave) return;
      const now = new Map();
      for (const e of reach(obs)) if (!e.bossLike) {
        now.set(e.id, e.hp);
        if (!S.seen.has(e.id)) S.seen.add(e.id);
      }
      if (obs.phase === 'wave' && S.frozenWave === obs.wave && S.prevT != null) {
        if (obs.life === S.prevLife) {
          let d = 0;
          for (const [id, hp] of S.prevHp) { const h = now.get(id); d += h == null ? hp : Math.max(0, hp - h); }
          S.cap.dmg += d; S.cap.time += obs.t - S.prevT;
        }
      }
      S.prevHp = now; S.prevT = obs.t; S.prevLife = obs.life;
    }
    function judgePower(obs) {
      if (S.cap.time < O.capMinTime) return null;
      const have = S.cap.dmg / S.cap.time;
      const el = Math.max(1, obs.t - S.waveT0);
      const rate = S.seen.size / el;
      const w = obs.wave + 1;
      const hp = tableHP(w, waveK(w));
      const need = hp * rate * O.weakMargin;
      return { weak: have < need, have, need, rate };
    }
    const fmt = n => (n >= 1e8 ? (n / 1e8).toFixed(2) + '億' : n >= 1e4 ? (n / 1e4).toFixed(1) + '万' : Math.round(n) + '');

    // ---------- パワーアップ ----------
    function powerUp(obs, reserve = 0) {
      const b = obs.board;
      const can = new Set(obs.legal.powerUp || []);
      const cost = t => { const d = obs.deck.find(x => x.type === t); return d && d.puCost != null ? d.puCost : Infinity; };
      const ok = t => can.has(t) && obs.sp - cost(t) >= Math.max(O.puReserve, reserve);
      const m = mainMoon(b);
      if (lv(obs, 'sun') < 3 && ok('sun')) return 'sun';
      if (swPu() === 'first' && HAS_SW && lv(obs, SW) < 5 && ok(SW)) return SW;
      const puPair = !O.puAdjSun || (isActive(b, true) && b.some((d, i) => d && d.type === 'moon' && d.pips >= 4 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= O.puAdjSun)));
      if (m && m.pips >= 4 && puPair) {
        if (lv(obs, 'moon') < 5 && ok('moon')) return 'moon';
        if (swPu() === 'moon' && HAS_SW && lv(obs, SW) < 5 && ok(SW)) return SW;
        if (lv(obs, 'sun') < 5 && ok('sun')) return 'sun';
      }
      const w4End = obs.wave >= 5 || (obs.wave === 4 && obs.phase !== 'wave');
      if (w4End) for (const t of DECK) {
        const goal = (O.freePuGoal || {})[t]; if (!goal) continue;
        if (lv(obs, t) < goal && ok(t) && obs.sp - cost(t) >= costN(obs.summonCost, O.keepSummons)) return t;
      }
      if (m && m.pips >= 4)
        for (const t of DECK) if (!['moon', 'sun', 'growth', 'joker'].includes(t) && !(t === SW && swPu() !== 'free') && lv(obs, t) < 5 && ok(t) && obs.sp > 5000) return t;
      return null;
    }

    // ---------- 判断 ----------
    function idle(reason) {
      if (S.idleReason === reason) return null;
      S.idleReason = reason;
      return { ops: [], note: reason };
    }
    function pu(o, reserve = 0) {
      const t = powerUp(o, reserve);
      return t ? { ops: [{ op: 'powerUp', type: t }], more: true, note: `PU ${t}` } : null;
    }
    function repairDanger(obs, needMoon, tag, activation = false) {
      dangerNow = !!O.simpleDangerOld;
      try { return repair(obs, needMoon, tag, true, false, activation) || (O.dangerRelax ? repair(obs, needMoon, tag + '（守りを外す）', true, true, activation) : null); }
      finally { dangerNow = false; }
    }
    function repairKnight(obs, needMoon, tag, moonStar) {
      const B = obs.boss;
      if (!O.knightRules || moonStar || B.cast < 1) return repairDanger(obs, needMoon, tag);
      if (B.cast === 1) {
        banPairs = new Set(['growth', 'joker']);
        try { return repair(obs, needMoon, tag + '（1回目の変換）') || (O.dangerRelax ? repair(obs, needMoon, tag + '（1回目の変換・守りを外す）', true, true) : null); }
        finally { banPairs = null; }
      }
      if (obs.life >= 3) {
        banPairs = new Set(['growth', 'joker']);
        try { return repairDanger(obs, needMoon, tag + '（2回目の変換・ライフ3）'); } finally { banPairs = null; }
      }
      return repairDanger(obs, needMoon, tag);
    }
    function sunWaitFix(obs) {
      if (!O.sunWaitFix) return null;
      const b = obs.board, sc = count(b, 'sun');
      if (SUN_OK.includes(sc)) return null;
      if (sc >= 5) {
        const ps = protectedSuns(obs, b);
        let bs = null;
        for (const a of obs.legal.acts) if (a.result === 'merge' && b[a.from].type === 'sun' && !ps.has(a.from) && !ps.has(a.to) && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
        if (bs) return opAct(bs, obs, `SP待ち：太陽が${sc}個なので守る太陽以外の太陽どうしを合成`);
      }
      let bc = null;
      for (const a of copyCands(obs)) if (b[a.from].pips <= 2 && b[a.to].type === 'sun' && SUN_OK.includes(count(applyCopy(b, a), 'sun')) && (!bc || b[a.from].pips < b[bc.from].pips)) bc = a;
      return bc ? opAct(bc, obs, `SP待ち：ジョーカー${b[bc.from].pips}で太陽をコピーして活性`) : null;
    }
    function highJokerGrowthCopy(obs, moonStar) {
      if (!O.highJokerGrowth || moonStar) return null;
      const b = obs.board;
      let bg = null;
      for (const a of copyCands(obs)) if (b[a.from].pips >= O.highJokerGrowth && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
      return bg ? opAct(bg, obs, `ジョーカー${b[bg.from].pips}で成長をコピー（月の星なし）`) : null;
    }
    // 月の星に太陽が隣接している（太陽の出目は問わない）：月の星の隣の、出目 starJokerSword 以上のジョーカーで光の剣をコピー（出目の高いジョーカーから）
    function starJokerSwordCopy(obs) {
      if (!O.starJokerSword || !HAS_SW) return null;
      const b = obs.board;
      const stars = b.map((d, i) => (d && d.type === 'moon' && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === 'sun') ? i : -1)).filter(i => i >= 0);
      if (!stars.length) return null;
      const adj = new Set(); for (const i of stars) for (const j of NB[i]) adj.add(j);
      let bc = null;
      for (const a of copyCands(obs)) if (adj.has(a.from) && b[a.from].type === 'joker' && b[a.from].pips >= O.starJokerSword && b[a.to].type === SW && (!bc || b[a.from].pips > b[bc.from].pips)) bc = a;
      return bc ? opAct(bc, obs, `月の星の隣のジョーカー${b[bc.from].pips}で光の剣をコピー`) : null;
    }
    function reservedGrowthCopy(obs) {
      if (!O.reservedGrowth) return null;
      const b = obs.board, res = reservedJokers(b, O.keepJokers, null);
      let bg = null;
      for (const a of copyCands(obs)) if (res.has(a.from) && b[a.from].pips >= O.reservedGrowth && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
      return bg ? opAct(bg, obs, `調整用のジョーカー${b[bg.from].pips}で成長をコピー（先頭が真ん中の手前）`) : null;
    }
    function sun7Merge(obs) {
      if (!O.sun7MergeWave || obs.over || obs.phase !== 'wave' || obs.wave > O.sun7MergeWave) return null;
      const b = obs.board;
      if (count(b, 'sun') !== 7) return null;
      if (obs.sp < costN(obs.summonCost, O.sun7Summons)) return null;
      const front = reach(obs).find(e => e.kind !== 'boss');
      if (front && P(front) >= O.prepLine) return null;
      const ps = protectedSuns(obs, b);
      let bs = null;
      for (const a of obs.legal.acts) if (a.result === 'merge' && b[a.from].type === 'sun' && b[a.to].type === 'sun' && !ps.has(a.from) && !ps.has(a.to) && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
      return bs ? opAct(bs, obs, `待機中：太陽が7個なので守りでない太陽${b[bs.to].pips}どうしを合成`) : null;
    }
    function sunIdleFix(obs) {
      if (!O.sunIdleFix || obs.over || obs.phase !== 'wave' || obs.wave < O.sunIdleFromWave) return null;
      const b = obs.board, sc = count(b, 'sun');
      if (SUN_OK.includes(sc)) return null;
      if (b.some(d => !d)) return obs.legal.summon ? opSummon(`打つ手なし：太陽が${sc}個で活性していないので召喚`) : null;
      if (sc >= 5) {
        const ps = protectedSuns(obs, b);
        let bs = null;
        for (const a of obs.legal.acts) if (a.result === 'merge' && b[a.from].type === 'sun' && b[a.to].type === 'sun' && !ps.has(a.from) && !ps.has(a.to) && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
        return bs ? opAct(bs, obs, `打つ手なし：太陽が${sc}個なので守りでない太陽${b[bs.to].pips}どうしを合成`) : null;
      }
      if (sc <= 3) {
        const g = guard(obs, b);
        let bm = null;
        for (const a of mergeCands(obs, g)) if (b[a.from].type !== 'sun' && b[a.to].type !== 'sun' && (!bm || b[a.to].pips < b[bm.to].pips)) bm = a;
        return bm ? opAct(bm, obs, `打つ手なし：太陽が${sc}個なので${b[bm.to].type}${b[bm.to].pips}どうしを合成（太陽を出す）`) : null;
      }
      return null;
    }
    function w12SpFix(obs, tag) {
      if (!O.w12SpFix) return null;
      const b = obs.board, sc = count(b, 'sun');
      if (SUN_ALL.includes(sc)) return null;
      const g = guard(obs, b);
      let bm = null;
      for (const a of mergeCands(obs, g)) {
        const t = b[a.from].type;
        if (b[a.to].type !== t) continue;
        if (sc <= 3 ? !(t === 'moon' || !CORE.includes(t)) : t !== 'sun') continue;
        if (!bm || b[a.to].pips < b[bm.to].pips) bm = a;
      }
      if (!bm) return null;
      const t = b[bm.to].type, nm = t === 'moon' ? '月' : t === 'sun' ? '太陽' : t === SW ? '光の剣' : t;
      return opAct(bm, obs, `${tag}：SPに余裕がないので、太陽が${sc}個のうちに${nm}${b[bm.to].pips}どうしを合成（召喚はしない）`);
    }

    function decideInner(obs) {
      if (obs.over) return null;
      const b = obs.board;
      const RE = reach(obs);
      const moonNextToSun = b.some((d, i) => d && d.type === 'moon' && d.pips >= O.moonAdjMin && NB[i].some(j => b[j] && b[j].type === 'sun'));
      const needMoon = obs.wave >= 3 && (!O.moonNeedsUse || b.some(d => d && d.type === 'moon' && d.pips >= 4)) && (!O.moonAdjMin || moonNextToSun);
      const front = RE.find(e => e.kind !== 'boss');
      const frontPos = front ? P(front) : 0;
      const moonStar = b.some(d => d && d.type === 'moon' && d.pips === 7);
      const starDone = b.some((d, i) => d && d.type === 'moon' && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4));
      // 月の星の隣に光の剣がない（停止中・出目上げ前でも隣接づくりをする）
      const starSwordMissing = O.swordAdj && HAS_SW && moonStar && !b.some((d, i) => d && d.type === 'moon' && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === SW && b[j].pips >= O.swordAdjPips));
      const otherStar = b.some(d => d && d.type !== 'moon' && d.pips === 7);
      const lead = RE.length ? P(RE[0]) : 0;
      sunTargets = O.sevenTarget && lead >= 8.5 ? [4, 7] : [4];
      leadPos = lead;
      const bossT = bossNext(obs);

      if (obs.wave !== S.wave) {
        S.wave = obs.wave; S.frozenWave = 0; S.weakWave = 0; S.judgedAt = -1;
        S.seen = new Set(); S.waveT0 = obs.t; S.cap = { dmg: 0, time: 0 }; S.prevHp = new Map(); S.prevT = null;
        S.spending = false;
      }
      track(obs);
      if (obs.boss) {
        if (S.bossSeen !== obs.boss.id) { S.bossSeen = obs.boss.id; S.eatKnight = S.knightPlanWave === obs.wave ? S.knightPlan : null; }
        S.bossElapsed = obs.boss.elapsed;
      } else if (S.bossSeen != null) { S.lastBossKill = S.bossElapsed; S.bossSeen = null; }

      // 月の星（太陽隣接）の隣の出目5以上のジョーカーは光の剣をコピー（太陽・月の個数は変わらないので、どの場面でも行う）
      { const r = starJokerSwordCopy(obs); if (r) return r; }

      if (O.w12GrowthAlways && obs.wave <= 2 && lead < O.earlyLine) {
        let bg = null;
        for (const a of copyCands(obs)) if (b[a.from].type === 'joker' && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
        if (bg) return opAct(bg, obs, `W${obs.wave}：2つ目の角を越えるまではジョーカー${b[bg.from].pips}で成長をコピー`);
      }

      const eatJudge = () => obs.wave <= 3 || otherStar || moonStar || S.lastBossKill <= O.knightEatKill;
      if (obs.phase === 'intro') {
        S.introWave = obs.wave;
        if (obs.nextBoss && obs.nextBoss.type === 'knight' && !starDone) {
          if (S.knightPlanWave !== obs.wave) {
            S.knightPlanWave = obs.wave; S.knightPlan = eatJudge();
            ctx.log(`ナイト：${S.knightPlan ? '受ける' : '受けない'}（演出中に判断。W${obs.wave}）`);
          }
          if (S.knightPlan) return breakActive(obs) || idle('ナイトを受ける：演出中に活性を切った。スキルを待つ');
        }
        return pu(obs) || idle('ボス出現の演出');
      }

      if (obs.phase === 'boss' && obs.boss) {
        const B = obs.boss;
        if (B.type === 'knight' && !starDone) {
          if (S.eatKnight == null) {
            S.eatKnight = eatJudge();
            ctx.log(`ナイト：${S.eatKnight ? '受ける' : '受けない'}（W${obs.wave} 星${otherStar || moonStar} 直前のボス${S.lastBossKill.toFixed(1)}s）`);
          }
          if (S.eatKnight && B.cast === 0) return (S.introWave === obs.wave && !isActive(b, needMoon) ? null : breakActive(obs)) || idle('ナイトを受ける：スキルを待つ');
          if (S.eatKnight && B.cast >= 1) return repairKnight(obs, needMoon, 'ナイト後の立て直し', moonStar) || idle('ナイト後：打てる立て直しなし');
        }
        if (B.type === 'knight' && B.cast >= 1 && !isActive(b, needMoon)) return repairKnight(obs, needMoon, 'ナイト後の立て直し', moonStar) || idle('ナイト後：打てる立て直しなし');
        if (!isActive(b, needMoon)) return repairDanger(obs, needMoon, 'ボス戦の立て直し') || idle('ボス戦：打てる立て直しなし');
        return pu(obs) || idle('ボス戦：活性を保って待つ');
      }
      if (obs.phase === 'cleanup') return repairDanger(obs, needMoon, 'ボス後の残りの立て直し') || pu(obs) || idle('ボス後の残りの敵を待つ');
      if (obs.phase !== 'wave') return pu(obs) || idle('ボス抽選・相手待ち');
      // 協力の止める基準（月太陽亀裂AI 0.2.0）
      const C = COOP ? obs.coop : null;
      const gap = !!(C && C.phase === 'gap');
      if (C && O.coopBossPrep && C.nextBossWave === obs.wave + 1 && (gap || C.toSpawn === 0)) {
        const r = repair(obs, needMoon, 'ボス前の準備', true, false, true) || (!isActive(b, needMoon) ? repairDanger(obs, needMoon, 'ボス前の準備', true) : null);
        if (r) return r;
        S.frozenWave = obs.wave;
        return pu(obs) || idle('ボス前：両活性にして止める');
      }
      if (C && O.gapBuild && gap && S.frozenWave === obs.wave) S.frozenWave = 0;   // 待ちの間は作り込む
      if (frontPos < 8.5) { const r = highJokerGrowthCopy(obs, moonStar); if (r) return r; }
      if (frontPos < O.prepLine) { const r = reservedGrowthCopy(obs); if (r) return r; }
      if (O.w1MoonMerge && obs.wave === 1 && frontPos >= O.prepLine) {
        const a = obs.legal.acts.find(x => x.result === 'merge' && b[x.from].type === 'moon' && b[x.to].type === 'moon' && b[x.to].pips === 1);
        if (a) return opAct(a, obs, 'W1：先頭が真ん中を越えたので出目1の月どうしを合成');
      }

      const line = obs.wave <= 2 ? O.earlyLine : O.prepLine;
      if (frontPos >= line) {
        const tag = obs.wave <= 2 ? '活性準備（2つ目の角）' : '活性準備';
        const r = frontPos >= 8.5 ? repairDanger(obs, needMoon, tag, true) : repair(obs, needMoon, tag, true, false, true);
        if (r) return r;
        if (isActive(b, needMoon)) { S.frozenWave = obs.wave; return pu(obs) || idle(`${tag}：活性済み。このウェーブは止めてSPを貯める`); }
        return idle(`${tag}：打てる立て直しなし`);
      }
      if (S.frozenWave === obs.wave && O.resumeGap > 0 && frontPos < O.prepLine - O.resumeGap && obs.wave >= 3) S.frozenWave = 0;
      const noResume = COOP && O.coopStopWave;   // 協力：止めたらそのウェーブ中は再開しない
      if (!noResume && S.frozenWave === obs.wave && O.alwaysBuildWave && obs.wave >= O.alwaysBuildWave && frontPos <= O.resumeLine && S.judgedAt < 0) {
        S.judgedAt = obs.t; S.frozenWave = 0; S.weakWave = obs.wave; S.buildWave = obs.wave;
        ctx.log(`W${obs.wave}：押し返したので、火力に関係なく出目上げを再開`);
      }
      if (!noResume && S.frozenWave === obs.wave && O.weakWave > 0 && obs.wave >= O.weakWave && frontPos <= O.resumeLine && S.judgedAt < 0) {
        const j = judgePower(obs);
        if (j) {
          S.judgedAt = obs.t;
          const msg = `火力の判定：実測${fmt(j.have)}/秒 必要${fmt(j.need)}/秒`;
          if (j.weak) { S.frozenWave = 0; S.weakWave = obs.wave; S.buildWave = obs.wave; ctx.log(msg + '→ 足りないので作り込みを再開'); }
          else ctx.log(msg + '→ 足りているので止めたまま');
        }
      }
      if (S.frozenWave === obs.wave) {
        const r = sunWaitFix(obs) || repair(obs, needMoon, '停止中の立て直し'); if (r) return r;
        if ((moonStar && !starDone) || starSwordMissing) { const a = seekAll(obs, guard(obs, b), '停止中', false); if (a) return a; }
        const why = noResume ? 'このウェーブは止める' : S.judgedAt >= 0 ? '火力は足りている' : obs.wave >= O.weakWave && O.weakWave > 0 ? '押し返し待ち' : 'レーンの真ん中を越えた';
        return pu(obs) || idle(`停止中：活性を保ってSPを貯める（${why}）`);
      }
      if (S.weakWave === obs.wave && S.judgedAt >= 0 && frontPos > O.resumeLine) S.judgedAt = -1;

      if (obs.wave === 1) {
        const sc = count(b, 'sun');
        const go = frontPos >= O.corner1 || (obs.timeLeft != null && obs.timeLeft <= O.w1GoLeft);
        if (sc === 0 && !go) return obs.legal.summon ? opSummon('W1：太陽が出るまで召喚') : (w12SpFix(obs, 'W1') || idle('W1：SP待ち'));
        if (!go) return w12SpFix(obs, 'W1') || idle('W1：1つ目の角まで貯める');
        return expand(obs, 'W1：盤面を広げる') || pu(obs) || idle('W1：2つ目の角まで広げて待つ');
      }
      if (obs.wave === 2) {
        if (obs.timeLeft != null && obs.timeLeft <= 40 && isActive(b, false)) { S.frozenWave = 2; return pu(obs) || idle('W2中盤：太陽が活性したので止める'); }
        if (obs.sp < costN(obs.summonCost, O.w2Spare)) return w12SpFix(obs, 'W2') || pu(obs) || idle(`W2：SPに余裕がない（召喚${O.w2Spare}回分未満）ので動かさない`);
        return expand(obs, 'W2：盤面を広げる') || pu(obs) || idle('W2：2つ目の角まで広げて待つ');
      }

      if (obs.wave >= 3 && obs.timeLeft != null && obs.timeLeft <= O.noBuildLeft) {
        const late = obs.wave >= 4 && obs.timeLeft <= O.activateLeft;
        if (late && !isActive(b, needMoon)) return repair(obs, needMoon, `残り${O.activateLeft}秒：両活性`, true, false, true) || idle(`残り${O.activateLeft}秒：打てる立て直しなし`);
        return sunWaitFix(obs) || pu(obs, reserve5(obs)) || idle(late ? `残り${O.activateLeft}秒：両活性を保ってボスを待つ` : `残り${O.noBuildLeft}秒以下なので出目上げを始めない`);
      }

      const res = reserve5(obs);
      const weak = S.weakWave === obs.wave;
      const repair7 = tag => { over7Now = true; try { return repair(obs, needMoon, tag); } finally { over7Now = false; } };
      if (tsumi(obs, b)) return repair7('詰み：活性の立て直し') || pu(obs) || idle('詰み：作り込みをやめた');
      if (!weak && starDone && ['leon', 'knight'].includes(bossT))
        return repair7('月の星（太陽隣接済み）：レオン・ナイト前の両活性') || pu(obs) || idle('月の星（太陽隣接済み）：レオン・ナイト前は動かさない（両活性済み）');
      if (!weak && bossT === 'leon' && !(moonStar && !starDone) && isActive(b, needMoon) && S.lastBossKill <= O.leonIdleKill && obs.wave >= 3) return pu(obs) || idle('レオン前：火力に余裕があるので放置');
      if (!weak && obs.wave >= O.startWave && S.buildWave !== obs.wave && !(O.startOnce && S.started)) {
        if (obs.sp >= need10(obs)) { S.buildWave = obs.wave; S.started = true; S.spending = true; }
        else {
          const r = sunWaitFix(obs) || (O.idleRepair === true ? repairDanger(obs, needMoon, '活性の立て直し（出目上げ前）') : repair(obs, needMoon, '活性の立て直し（出目上げ前）')); if (r) return r;
          if ((moonStar && !starDone) || starSwordMissing) { const a = seekAll(obs, guard(obs, b), '出目上げ前', false); if (a && a.ops[0].op !== 'summon') return a; }
          return pu(obs, need10(obs)) || idle(`出目上げ：召喚${O.startSummons}回分のSPが貯まるまで始めない`);
        }
      }
      const urgency = Math.max(0, Math.min(1, (frontPos - (O.prepLine - 1.5)) / 1.5));
      return build(obs, weak ? '出目上げ（火力不足）' : '出目上げ', urgency)
        || (O.idleRepair && !isActive(b, needMoon) ? (O.idleRepair === true ? repairDanger : repair)(obs, needMoon, '出目上げの手がないので両活性に戻す') : null)
        || (obs.legal.summon && !canSummonBuild(obs) ? sunWaitFix(obs) : null)
        || pu(obs, res)
        || idle(obs.legal.summon && !canSummonBuild(obs) ? (O.summonHyst ? `出目上げ：召喚${O.startSummons}回分のSPがたまるまで召喚しない` : `出目上げ：召喚${O.keepSummons}回分のSPを貯金中`) : '出目上げ：良い手なし');
    }

    // 絶対に合成しないダイス（どの場面でも）：月の星の隣の太陽・（swordHard）守る光の剣
    function hardGuard(b) {
      const h = new Set();
      if (O.starSunHard) b.forEach((d, i) => { if (d && d.type === 'moon' && d.pips === 7) for (const j of NB[i]) if (b[j] && b[j].type === 'sun') h.add(j); });
      if (O.swordHard && swLive && HAS_SW && O.swordGuardMin) {
        let k = -1, kv = -1;
        b.forEach((d, i) => { if (d && d.type === SW && d.pips >= O.swordGuardMin) { const v = d.pips * 10 + adjMoonPips(b, i); if (v > kv) { kv = v; k = i; } } });
        if (k >= 0) h.add(k);
      }
      return h;
    }
    // 合法手から、しない手を外す（合成：絶対に守るダイス・成長どうし）
    function filterLegal(obs) {
      const b = obs.board, h = hardGuard(b);
      const acts = obs.legal.acts.filter(a => a.result !== 'merge' || (!h.has(a.from) && !h.has(a.to) && !(O.growthMergeNever && isGrowthPair(b, a))));
      return Object.assign({}, obs, { legal: Object.assign({}, obs.legal, { acts }) });
    }

    return {
      decide(obs0) {
        swLive = !O.swordAfterStar || obs0.board.some(d => d && d.type === 'moon' && d.pips === 7);
        const obs = filterLegal(obs0);
        const savedPair = S.pair, savedFix = S.fixPair;
        swLive = !O.swordAfterStar || obs.board.some(d => d && d.type === 'moon' && d.pips === 7);
        let r = decideInner(obs);
        if (!(r && r.ops && r.ops.length)) { const m = sun7Merge(obs) || sunIdleFix(obs); if (m) r = m; }
        if (O.mergeDir && r && r.ops && r.ops.length && r.ops[0].op === 'act' && r.ops[0].expect === 'merge' && !r.dirFixed) {
          const op = r.ops[0];
          const rev = obs.legal.acts.find(x => x.result === 'merge' && x.from === op.to && x.to === op.from);
          if (rev && cellRank(op.from) < cellRank(op.to)) {
            const Pp = S.pair, F = S.fixPair;
            r.ops[0] = Object.assign({}, op, { from: op.to, to: op.from, fromId: op.toId, toId: op.fromId });
            if (Pp && Pp.from === op.from && Pp.to === op.to) S.pair = Object.assign({}, Pp, { from: op.to, to: op.from, toId: op.fromId });
            if (F && F.from === op.from && F.to === op.to) S.fixPair = Object.assign({}, F, { from: op.to, to: op.from, toId: op.fromId, fromId: op.toId });
          }
        }
        if (r && r.ops && r.ops.length && r.ops[0].op === 'act' && obs.control && obs.control.actReadyIn > 1e-9) { S.pair = savedPair; S.fixPair = savedFix; return null; }
        if (r && r.ops && r.ops.length) S.idleReason = null;
        return r;
      },
    };
  },
});

})();
