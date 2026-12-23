// ===== 月祝AI 0.2.3（祝福の独占）=====
// AI API v1／AnotherRD 0.3.0 で確認
// 想定デッキ：祝福のダイス（特性「祝福の独占」）・月・成長・ジョーカー・適応（この並び）、フィールド：祝福（Lv20）、本家：複合（mix。HP表は自由。info.hpSpec を見る）
// 既定のクラス：月12、ほか伝説11・適応15、CD3000%
// 登録ID：moon_bless_mono（0.1.0 と同じ）
// 判断の間隔0.5秒、重ねる操作の間隔0.2秒・ドラッグ0.2秒（limits で指定）
//
// 土台：楽園月コンAI 1.0.0（手すべてに点数を付けて最も高い手を打つ。マジシャン合わせのない版）。コンボ → 祝福のダイスに読み替えた
//   ・コンボ数 → 祝福の回数（ゲージの端数も入れた n＝祝福の回数＋ゲージ÷最大）
//     祝福が関わる合成で n が「合成前の出目×ゲージ倍率の期待値（独占：2.6、5倍確定なら5）÷ゲージの最大」だけ増える
//   ・火力：祝福のダイスの1発＝攻撃力(n)×1.1（祝福スキンの一番上）×(1＋2.0＋最終ダメージ%)、1.0秒÷出目、×(1＋攻撃速度%)、
//           会心率＝基本クリ率＋（活性の月 5%×出目）＋祝福のクリ率、会心ダメージ＝CD＋祝福のクリダメ。
//           雑魚火力は追加攻撃（弾1発ごとに20%で ⌊弾丸数⌋ 体）も入れる
//     攻撃力(n)＝60×(1＋Σ_{k≤n} 1/⌈k/10⌉)（端数は次の1回分を割合で足す）
//   ・合成でできる種類・成長の変化・召喚の種類は、祝福スキンの重み（field.blessing.weights）で平均する
//   ・楽園マスの項（会心マス・楽園マスの出目の減点）は外した
//   ・PU は月だけ（祝福のダイスはPUで変わらない）
//
// 0.2.0 で月コンから変えたところ（ユーザー指定）
//   1) 祝福ホール：盤面が埋まって詰んだら（良い手がない）、ホールで1個消す。消すダイスは「消した後（SPがあれば召喚の期待値も入れる）の
//      盤面の値」が最も高いもの。ホールのクールダウンが0秒（伝説で縮めきった）なら、良い手より得なときはいつでも使う
//   2) ミシック「適応の効果」：祝福のダイスは同じ出目のどの種類とも合成できる（ゲージもたまる）。組の数え方と点数に入れる
//   3) ミシック「召喚の効果」：祝福が関わる合成のたびに空きマスに出目1が1個出る。合成の点数にその1個を入れ、
//      盤面が埋まっていなくても祝福が関わる合成を打つ
//   ・星の祝福（出目7。20秒ごとにゲージ+1）に価値を足した（kStarBless）
//   ・月の価値は高い出目だけに集中させ、星の月は圧倒的に（moonVal・kStar）
//
// 変更履歴
//   0.1.0：仮の基本形（順に試す方式）
//   0.2.0（2026-11-24）：楽園月コンAI 1.0.0 を土台に作り直し
//   0.2.1（2026-11-24）：SPを貯める動きをやめた（召喚の期待値が下がるなら召喚しない summonTol を削除。SPがあればいつでも召喚）
//   0.2.2（2026-11-24）：主力を守る禁止（ユーザー指定）。盤面火力の式（claude/月祝_盤面火力の式1.0.0.md）で、
//          最も火力の出ている祝福（同じ値なら全部）の火力が下がる・なくなる手を打たない。
//          f＝出目×V×P×K（隣の月の最高出目 m で決まる）。活性は考えない（いつも活性として計算）。
//          対象の手：合成・コピー・祝福ホール（召喚は対象外）。その祝福を使う手と、支えている月（m を決めている月）を使う手が止まる。
//          合成でできるダイスは「月ではない」とみなす（月の出目が上がる・月が増えることには期待しない）
//   試験（練習40試合・シード1〜40、0.2.0 と同じ条件）：0.2.1 平均W29.7（中央25・W5以下6）→ 0.2.2 平均W23.1（中央17・W5以下11）。
//          同じシードの差 −6.6±3.9W（上15・下22）。序盤、出目1の祝福と出目1の月が並ぶと「最も火力の出ている祝福」が同じ値で何個もあり、
//          その全部と隣の月が止まって盤面が回らない（シード15：W1で月1が7個・祝福1が7個のまま埋まる）
//   0.2.3（2026-11-24）：主力を守る禁止の直し（ユーザー指定）
//          ・守るのは1個だけ。同じ値なら B2（マス6）→ 中央（マス7）→ 左（列の小さい順、同じ列なら上）
//          ・主力の隣の月の最高出目が topMinMoon（3）以上になってから禁止を始める
//          試験（練習40試合・シード1〜40）：平均W34.0（中央35・最低4・最高61）・W5以下3・W8以下6・上限4000秒に届いた12。
//          0.2.1 との差（同じシード）+4.3±2.9W（上23・下10）。0.2.2 は平均W23.1
//
// 試験（練習・即処理・ボスランダム、複合〔HP 6.7.2〕、祝福の独占11・月12・成長11・ジョーカー11・適応15、CD3000%、祝福Lv20、シード1〜40、上限4000秒）
//   0.1.0：平均W18.0・中央値W12・W5以下9試合
//   0.2.0：平均W28.6・中央値W29（最低W4・最高W61）・W5以下3試合・W8以下12試合。上限4000秒に届いた試合が9（その分、平均は低めに出る）
//          祝福ホールを持った試合14・使った回数の合計約3000（クールダウン0秒まで縮めた試合で多い）。ミシック 適応の効果6試合・召喚の効果9試合
//   エラー0・同じシードの再現性の不一致0。HP表 6.0.5・6.5.0 でもエラーなく動く
(() => {
  const ID = 'moon_bless_mono';
  const BD = 'blessdice';
  const HOLE = 15;

  RD.defineAgent(ID, {
    name: '月祝AI 0.2.3',
    desc: '祝福の独占・月・成長・ジョーカー・適応（祝福スキン）。楽園月コンAIの点数方式で、コンボを祝福のダイスに読み替えたもの。祝福が関わる合成でゲージを回し、月の活性と星の月を守る。詰んだら祝福ホールで消す。ミシックの適応・召喚の効果に対応。',
    options: {
      eff: { // 手の効率（合成は種類をアルファベット順に「+」でつなぐ。コピーは「joker>コピー先」。joker>moon は moonCopy）
        'joker>blessdice': 1.00, 'adaptive+blessdice': 0.90, 'blessdice+blessdice': 0.70, 'moon+moon': 0.45, 'joker>growth': 0.40,
        'growth+growth': 0.30, 'adaptive+growth': 0.30, 'adaptive+moon': 0.30,
        'adaptive+adaptive': 0.15, 'joker>adaptive': 0.10, 'joker+joker': 0.10, 'adaptive+joker': 0.05,
        // ミシック「適応の効果」のあとの合成
        'blessdice+growth': 0.50, 'blessdice+joker': 0.50, 'blessdice+moon': 0.40,
      },
      moonCopy: { splitPips: 4, lo: 0.275, hi: 0.325 },
      lowFirst: 0.01, minScoreNotFull: 0,
      Lref: 30, emptyW: 3,
      kL: 1.0, kSeed: 0.8, seedMaxPips: 4, kJoker: 0.3, kW: 0.5,
      kTok: 1.0, tokJoker: 1.5, tokAdaptive: 0.7,
      kFire: 4.0, kShort: 2.0, marginHi: 2.5, bossWeightMin: 0.3,
      bossHpMul: 8, bossKillFrac: 0.8,
      bossNeedMul: { leon: 0.5 },
      sendFactor: 1.0, inflowMul: 1.2, lookAhead: 20,
      leonLead: 15, leonStopFromWave: 5, kLeon1: 1.5, bless1UseAdaptive: true, leonForceToWave: 2, seed1Mul: 1.5,
      knightBossMul: 2.0, knightActual: 0.1, knightPierce: 1.0,
      joker1Pen: 0.4, jokerToAdaptivePen: 5.0,
      repairCopy: 0.95, repairMerge: 0.9,   // 活性の保険：次の1手で戻すときの火力の割合
      growH: 2.0,                           // 成長の予測：残りがこの秒以下の成長は、変わった後の盤面で評価
      kGrow: 0.15,                          // 成長1個の価値（出目に比例：kGrow×出目/6）
      // ---- 月祝で変えた・足した値 ----
      kStar: 3.0, b2Cell: 6, b2Mul: 1.3,    // 星の月1個の価値（月コンは1.5）／B2のマス／B2なら倍率
      moonVal: [0, 0, 0, 0, 0.05, 0.15, 0.4], // 星でない月の価値（添字＝出目。出目の高いものだけに集中。いちばん高い月1個だけ数える）
      kStarBless: 0.4,                      // 星の祝福1個の価値（20秒ごとにゲージ+1）
      gaugeMulExp: 2.6,                     // 合成のゲージ倍率の期待値（独占：40%で3倍・20%で5倍）。5倍確定のあとは5
      banTopDrop: true,                     // 最も火力の出ている祝福の火力が下がる手を禁止（0.2.2〜）
      topMinMoon: 3,                        // 主力の隣の月の最高出目がこれ以上になってから禁止する（0.2.3〜）
      topOrder: [6, 7],                     // 同じ値のときに守る祝福の順（B2・中央。そのあとは左から）
      holeMinS: 0,                          // 詰んだときのホール：消した後の点数の上がりがこれより大きければ使う
      holeFreeUse: true,                    // ホールのクールダウンが0秒なら、良い手より得なときはいつでも使う
      summonFxNotFull: true,                // 召喚の効果があれば、盤面が埋まっていなくても祝福が関わる合成を打つ
      // ----
      kDead7: 0,
      puMode: 'free',
      dangerProg: 0.75, bossDangerProg: 0.5, stuckS: 0,
      bossFreezeStar: false,
      stagT: 60, stagMaxLoss: 2.0,          // 盤面を回す：祝福の回数（ゲージ込み）がこの秒数増えていなければ、点数がこの値より上の手は打つ
      notFullShort: 1.0, notFullShortBoss: 0,
      notFullKeys: ['joker>blessdice'],
      notFullKeysEarly: ['joker>blessdice', 'adaptive+blessdice'], fullOnlyFromWave: 2,
    },
    limits: { interval: 0.5, actInterval: 0.2, dragTime: 0.2 },
    create(ctx) {
      if (ctx.info.v !== 1) ctx.log(`想定していない版 v${ctx.info.v}`);
      const o = ctx.options, info = ctx.info, nb = info.board.neighbors, CD = info.cfg.cd / 100;
      const TRACK = info.trackLength || 12;
      const moonInfo = info.deck.find(d => d.type === 'moon');
      const MOON_CLS = moonInfo ? moonInfo.cls : 12;
      const AC = (moonInfo && moonInfo.activeCounts) || [3, 5, 7];
      const C0 = info.baseCrit != null ? info.baseCrit : 0.05;

      // ---- HP表（シミュレータと同じ式）。複合はHP表を自由に選べるので info.hpSpec で分ける：6.0.5 とそれ以外（6.5.0 以降は同じ式） ----
      const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
      const dHP = info.hpSpec !== '6.0.5' ? (w => w === 1 ? 100 : 20 * (w - 1) * (w + 4) * (w + 6))
                                          : (w => w === 1 ? 100 : 100 * (w - 1) * (w + 6));
      const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
      const spawnSteps = w => Math.ceil(waveT(w) / waveDt(w));
      const bc = [0, 0];
      const baseHP = w => { while (bc.length <= w) { const pw = bc.length - 1; bc.push(bc[pw] + waveK(pw) * dHP(pw)); } return bc[w]; };
      const tableHP = (w, k) => baseHP(w) + k * dHP(w);
      const deathOn = w => info.cfg.deathWave != null && info.hpSpec !== '6.0.5' && w >= info.cfg.deathWave; // デスウェーブはHP表に付く（複合でHP 6.0.5 ならない）
      const bossTravel = w => TRACK / (0.6 * (deathOn(w) ? 1 + (info.cfg.deathSpeedUp || 0) : 1));

      // ---- 祝福の独占の攻撃力：60×(1＋Σ 1/⌈k/10⌉)。n は端数つき ----
      const atkMulAt = n => { const f = Math.floor(n); let m = 1; for (let k = 1; k <= f; k++) m += 1 / Math.ceil(k / 10); return m + (n - f) / Math.ceil((f + 1) / 10); };

      const pairKey = (x, y) => [x, y].sort().join('+');
      const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
      const ST = { hadStar: false, nEff: -1, nT: 0 };

      return { decide(obs) {
        if (obs.call > 0 && obs.results.some(r => r.reason === 'limit')) return null;
        const ctl = obs.control || {};
        const deckTypes = obs.deck.map(d => d.type);
        const bw = obs.field && obs.field.blessing && obs.field.blessing.weights;
        const deckW = bw && bw.length === deckTypes.length ? bw.slice() : deckTypes.map(() => 1 / deckTypes.length);
        const st = t => obs.deck.find(d => d.type === t);
        const bd = st(BD), mn = st('moon');
        const MP = (bd && bd.ax && bd.ax.monopoly) || null;
        const tot = (bd && bd.total) || { dmg: 0, spd: 0, cd: 0, crit: 0, sp: 0, shots: 0 };
        const myth = (MP && MP.mythic) || {};
        const adaptFx = !!myth.adapt, summonFx = !!myth.summon;
        const gMax = (bd && bd.gaugeMax) || 10;
        const gMul = myth.five ? 5 : o.gaugeMulExp;
        const n0 = bd ? bd.blessings + (bd.gauge || 0) / gMax : 0;
        const gainN = pips => pips * gMul / gMax;           // 祝福が関わる合成1回で増える n
        const skinUp = obs.field && obs.field.blessing && obs.field.blessing.up === BD ? 1 + (obs.field.blessing.atkUp || 0.1) : 1;
        const BLS = { // 祝福のダイスの性能（n 以外）
          dmg: 1 + ((MP ? MP.baseDmg : 200) + (tot.dmg || 0)) / 100,
          spd: 1 + (tot.spd || 0) / 100,
          cd: CD + (tot.cd || 0) / 100,
          crit: (MP ? MP.critAdd : 0) / 100,
          extra: (bd && bd.extraShots) || 0, extraP: (bd && bd.extraProb) || 0.2 };
        const blessAtk = n => 60 * atkMulAt(Math.max(0, n)) * skinUp * BLS.dmg;
        // ---- 主力を守る禁止（0.2.2〜）：盤面火力の式の1個分 f＝出目×V×P×K。活性は考えない（いつも活性） ----
        const mLv = mn ? mn.lv : 1;
        const fOne = (b, i) => {
          const d = b[i]; if (!d || d.type !== BD || d.sealed) return 0;
          let m = 0; for (const j of nb[i]) if (b[j] && b[j].type === 'moon' && !b[j].sealed) m = Math.max(m, b[j].pips);
          const sp = m ? Math.min(0.95, ((0.07 + 0.01 * (MOON_CLS - 7)) * m + 0.02 * (mLv - 1)) * 1.03) : 0;
          const c = Math.min(1, C0 + 0.05 * m + BLS.crit);
          return d.pips / (1 - sp) * (m ? 1 + 0.1 * m : 1) * (1 + c * (BLS.cd - 1));
        };
        const moonAt = (b, i) => { let m = 0; for (const j of nb[i]) if (b[j] && b[j].type === 'moon' && !b[j].sealed) m = Math.max(m, b[j].pips); return m; };
        const rankCell = i => { const k = o.topOrder.indexOf(i); return k >= 0 ? k : o.topOrder.length + (i % 5) * 3 + Math.floor(i / 5); };
        const topCells = (() => { if (!o.banTopDrop) return []; let best = -1, bv = 0;
          for (let i = 0; i < 15; i++) { const v = fOne(obs.board, i); if (v <= 0) continue;
            if (v > bv + 1e-9 || (Math.abs(v - bv) <= 1e-9 && rankCell(i) < rankCell(best))) { bv = v; best = i; } }
          if (best < 0 || moonAt(obs.board, best) < o.topMinMoon) return []; // 隣の月が出目 topMinMoon 未満なら守らない
          return [[best, bv]]; })();
        // 手の後の盤面（合成の結果は月ではないダイス、ホールは空き）で、主力の火力が下がるか
        const banned = (from, to, kind) => {
          if (!topCells.length) return false;
          const b = obs.board.slice();
          if (kind === 'hole') b[from] = null;
          else if (kind === 'copy') b[from] = { type: b[to].type, pips: b[from].pips, sealed: false };
          else { b[from] = null; b[to] = { type: '?', pips: b[to].pips + 1, sealed: false }; }
          for (const [i, v] of topCells) if (fOne(b, i) < v - 1e-9) return true;
          return false;
        };
        // 祝福以外の攻撃ダイス（ジョーカー・適応・成長）：序盤の火力（祝福効果はかからない）
        const OTH = {};
        for (const [t, a0, ac, ap, sp] of [['joker', 20, 5, 10, 1.0], ['adaptive', 20, 5, 10, 1.0], ['growth', 10, 5, 10, 2.0]]) {
          const d = st(t), di = info.deck.find(x => x.type === t); if (!d) continue;
          OTH[t] = { atk: a0 + ac * (d.cls - (di && di.rar === 'H' ? 5 : 7)) + ap * (d.lv - 1), spd: sp };
        }
        const K0 = { L: mn ? mn.lv : 1 };
        const drag = ctl.dragTime || 0;
        const tSlow = obs.board.reduce((m, d) => Math.max(m, d && d.timeSlow ? d.timeSlow : 0), 0);
        const wB = deckW[deckTypes.indexOf(BD)] || 0.2;

        // ---- 必要な火力と重み（月コンと同じ） ----
        const sumHp = es => es.reduce((s, e) => s + Math.max(0, e.hp), 0);
        const etaOf = e => Math.max(0, TRACK - e.pos) / Math.max(e.speed, 0.01);
        const bossMul = t => (o.bossNeedMul && t && o.bossNeedMul[t] != null) ? o.bossNeedMul[t] : 1;
        const bossPred = (w, absorbed) => tableHP(w, spawnSteps(w)) * o.bossHpMul + absorbed;
        const inflow = (w, H) => o.inflowMul * (1 + o.sendFactor) / waveDt(w) * H;
        const Hahead = (w, el) => {
          const t = el + o.lookAhead;
          if (t < waveT(w)) return tableHP(w, clamp(Math.floor(t / waveDt(w)) + 1, 1, spawnSteps(w)));
          return tableHP(w + 1, 1);
        };
        let w = obs.wave, H, needZ, needB, wz, wb;
        const nextType = obs.nextBoss ? obs.nextBoss.type : null;
        const bossNow = obs.phase === 'boss' && obs.boss;
        if (obs.phase === 'wave') {
          const T = waveT(w), el = T - (obs.timeLeft || 0);
          H = Hahead(w, el);
          const backlog = sumHp(obs.enemies) / Math.max(obs.front && obs.front.eta != null ? obs.front.eta : 10, 2);
          needZ = inflow(w, H) + backlog;
          needB = bossPred(w, sumHp(obs.enemies)) / (bossTravel(w) * o.bossKillFrac) * bossMul(nextType);
          wz = 1; wb = o.bossWeightMin + (1 - o.bossWeightMin) * clamp(el / T, 0, 1);
        } else if (bossNow) {
          const be = obs.enemies.find(e => e.id === obs.boss.id) || obs.enemies.find(e => e.bossLike);
          const others = obs.enemies.filter(e => !e.bossLike);
          H = tableHP(w + 1, 1);
          needB = Math.max(0, obs.boss.hp) / Math.max(be ? etaOf(be) : 10, 1) * bossMul(obs.boss.type);
          needZ = inflow(w + 1, H) + (others.length ? sumHp(others) / Math.max(Math.min(...others.map(etaOf)), 2) : 0);
          wb = 1; wz = 0.5;
        } else if (obs.phase === 'cleanup') {
          H = tableHP(w + 1, 1);
          needZ = inflow(w + 1, H) + sumHp(obs.enemies) / Math.max(obs.front && obs.front.eta != null ? obs.front.eta : 10, 2);
          needB = 1; wz = 1; wb = 0;
        } else { // intro・roll・wait
          if (obs.phase !== 'intro') w = obs.wave + 1;
          H = tableHP(w, 1);
          needZ = inflow(w, H);
          needB = bossPred(w, 0) / (bossTravel(w) * o.bossKillFrac) * bossMul(nextType);
          wz = 1; wb = obs.phase === 'intro' ? 1 : o.bossWeightMin;
        }
        needZ = Math.max(needZ, 1); needB = Math.max(needB, 1);
        const nEnemy = Math.max(obs.enemies.length, 2);

        const tl = obs.phase === 'wave' ? (obs.timeLeft || 0) : Infinity;
        const leonPre = nextType === 'leon' && tl <= o.leonLead;
        const leonStop = leonPre && obs.wave >= o.leonStopFromWave;
        let knight = (nextType === 'knight' && !bossNow) || !!(bossNow && obs.boss.type === 'knight' && obs.boss.cast === 0);

        // ---- 盤面の表現と予告スキル ----
        const rep = d => d ? { type: d.type, pips: d.pips, sealed: !!d.sealed, hacked: !!d.hacked,
          grow: d.type === 'growth' && d.state && d.state.growLeft != null ? d.state.growLeft : null } : null;
        const cur = obs.board.map(rep);
        const pend = (obs.pending || []).filter(q => q.kind === 'meteor');
        const early = new Set();
        for (const q of pend) if (q.in <= drag + 0.05) q.cells.forEach(i => early.add(i));
        const future = b => { if (!pend.length) return b; const f = b.slice(); for (const q of pend) for (const i of q.cells) f[i] = null; return f; };
        const mk = (t, p) => ({ type: t, pips: p, sealed: false, hacked: false, grow: t === 'growth' && p < 7 ? 99 : null });

        const canPair = (x, y) => {
          if (x.pips !== y.pips || x.sealed || y.sealed) return false;
          if (x.type === 'joker' && y.type !== 'joker') return true;
          if (y.type === 'joker' && x.type !== 'joker') return true;
          if (x.pips >= 7) return false;
          if (x.type === y.type) return true;
          if (adaptFx && (x.type === BD || y.type === BD)) return true; // ミシック「適応の効果」
          return x.type === 'adaptive' || y.type === 'adaptive';
        };
        const room = b => {
          let pairs = 0, empty = 0;
          for (let i = 0; i < 15; i++) {
            if (!b[i]) { empty++; continue; }
            for (let j = i + 1; j < 15; j++) if (b[j] && canPair(b[i], b[j])) pairs++;
          }
          return pairs + o.emptyW * empty;
        };
        const base0 = future(cur);
        const tau = clamp(1 - room(base0) / o.Lref, 0, 1);

        // ---- 火力 ----
        const moonCnt = b => { let c = 0; for (const d of b) if (d && d.type === 'moon') c++; return c; };
        const isAct = b => AC.includes(moonCnt(b));
        // 本当の活性 act で数えた火力 [ボス, 雑魚]（1秒あたり）
        const fireRaw = (b, n, act, K) => {
          const A = blessAtk(n);
          let fb = 0, fz = 0;
          for (let i = 0; i < 15; i++) {
            const d = b[i];
            if (!d || d.sealed || !(d.type === BD || OTH[d.type])) continue;
            let m = 0; for (const j of nb[i]) if (b[j] && b[j].type === 'moon' && !b[j].sealed) m = Math.max(m, b[j].pips);
            const S = m ? (MOON_CLS * m + 2 * (K.L - 1)) / 100 * (act ? 1.03 : 1) : 0;
            const V = 1 / Math.max(0.05, 1 - Math.min(0.95, S - tSlow));
            const P = act && m ? 1 + 0.1 * m : 1;
            const isB = d.type === BD;
            const c = Math.min(1, C0 + (act ? 0.05 * m : 0) + (isB ? BLS.crit : 0));
            const cdx = isB ? BLS.cd : CD;
            const ot = isB ? null : OTH[d.type];
            const Ap = (ot ? ot.atk : A) * P, Kc = (1 - c) + c * cdx;
            const rate = d.pips * V * (ot ? 1 / ot.spd : BLS.spd); // 1秒あたりの発数（祝福は1.0秒）
            const e = (1 - c) * Math.min(Ap, H) + c * Math.min(Ap * cdx, H);
            const ex = isB && BLS.extra ? 1 + BLS.extraP * Math.min(BLS.extra, nEnemy - 1) : 1;
            const sg = d.hacked ? -1 : 1;
            fb += sg * rate * Ap * Kc;
            fz += sg * rate * e * ex;
          }
          return [fb, fz];
        };
        // 活性の保険：活性していなければ、次の1手で戻した後の火力×戻しやすさ との大きいほう
        const fireEff = (b, n, K) => {
          if (isAct(b)) return fireRaw(b, n, true, K);
          let best = fireRaw(b, n, false, K);
          const mc = moonCnt(b);
          const take = (f, r) => { const v = [f[0] * r, f[1] * r]; if (v[0] + v[1] > best[0] + best[1]) best = v; };
          let copyDone = false, adDone = false, mmDone = false;
          for (let i = 0; i < 15 && !(copyDone && adDone && mmDone); i++) {
            const d = b[i]; if (!d || d.sealed) continue;
            if (!copyDone && d.type === 'joker' && AC.includes(mc + 1)) {
              for (let j = 0; j < 15; j++) if (b[j] && b[j].type === 'moon' && b[j].pips === d.pips) {
                const b2 = b.slice(); b2[i] = mk('moon', d.pips); take(fireRaw(b2, n, true, K), o.repairCopy); copyDone = true; break;
              }
            }
            if (d.type === 'adaptive' && d.pips < 7 && !adDone && AC.includes(mc - 1)) {
              for (let j = 0; j < 15; j++) if (b[j] && b[j].type === 'moon' && b[j].pips === d.pips && !b[j].sealed) {
                let f = [0, 0];
                deckTypes.forEach((t, ti) => { const b2 = b.slice(); b2[i] = null; b2[j] = mk(t, d.pips + 1);
                  const r = t === 'moon' ? fireRaw(b2, n, false, K) : fireRaw(b2, n, true, K); f[0] += deckW[ti] * r[0]; f[1] += deckW[ti] * r[1]; });
                take(f, o.repairMerge); adDone = true; break;
              }
            }
            if (d.type === 'moon' && d.pips < 7 && !mmDone && (AC.includes(mc - 2) || AC.includes(mc - 1))) {
              for (let j = i + 1; j < 15; j++) if (b[j] && b[j].type === 'moon' && b[j].pips === d.pips && !b[j].sealed) {
                let f = [0, 0];
                deckTypes.forEach((t, ti) => { const b2 = b.slice(); b2[i] = null; b2[j] = mk(t, d.pips + 1);
                  const r = fireRaw(b2, n, isAct(b2), K); f[0] += deckW[ti] * r[0]; f[1] += deckW[ti] * r[1]; });
                take(f, o.repairMerge); mmDone = true; break;
              }
            }
          }
          return best;
        };
        // 成長の予測：残りが growH 秒以下の成長（いちばん早いもの）が変わった後の盤面で平均
        const fireG = (b, n, K) => {
          let gi = -1, gl = Infinity;
          for (let i = 0; i < 15; i++) { const d = b[i]; if (d && d.type === 'growth' && !d.sealed && d.grow != null && d.grow <= o.growH && d.grow < gl) { gl = d.grow; gi = i; } }
          if (gi < 0) return fireEff(b, n, K);
          const f = [0, 0];
          deckTypes.forEach((t, ti) => { const b2 = b.slice(); b2[gi] = mk(t, b[gi].pips + 1); const r = fireEff(b2, n, K); f[0] += deckW[ti] * r[0]; f[1] += deckW[ti] * r[1]; });
          return f;
        };
        const fire = (b, n, K) => {
          let [fb, fz] = fireG(b, n, K);
          if (knight) { // ナイト：スキルで種類が変わる。ボス火力は「どのダイスも祝福の重みで祝福になる」として数える（月のバフは入れない）
            const A = blessAtk(n);
            let fr = 0;
            for (let i = 0; i < 15; i++) { const d = b[i]; if (!d || d.sealed) continue; const c = Math.min(1, C0 + BLS.crit); fr += wB * d.pips * BLS.spd * A * ((1 - c) + c * BLS.cd); }
            fb = o.knightActual * fb + (1 - o.knightActual) * fr;
          }
          return [fb, fz];
        };

        // ---- 盤面の値 Φ ----
        const phi = (b, n, K) => {
          K = K || K0;
          let v = o.kL * tau * room(b) / o.Lref;
          const bls = {}, jokers = {};
          let W = 0, tok = 0, star = 0, grow = 0, dead7 = 0, starB = 0, moonHi = 0;
          for (let i = 0; i < 15; i++) {
            const d = b[i]; if (!d) continue;
            W += Math.pow(2, d.pips - 1);
            if (d.type === BD && !d.sealed && !d.hacked) bls[d.pips] = (bls[d.pips] || 0) + 1;
            if (d.type === BD && d.pips === 7) starB++;
            if (d.type === 'joker') jokers[d.pips] = (jokers[d.pips] || 0) + 1;
            if (d.type === 'moon' && d.pips === 7) star = Math.max(star, i === o.b2Cell ? o.b2Mul : 1);
            if (d.type === 'moon' && d.pips < 7) moonHi = Math.max(moonHi, o.moonVal[d.pips] || 0);
            if (d.type === 'growth' && d.pips < 7) grow += d.pips / 6;
            if (d.pips === 7 && (d.type === 'adaptive' || d.type === 'growth' || d.type === 'joker')) dead7++;
            if (!d.sealed && (d.type === 'joker' || d.type === 'adaptive'))
              tok += (d.type === 'joker' ? o.tokJoker : o.tokAdaptive) * (0.5 + 0.5 * Math.pow(2, -(d.pips - 1)));
          }
          let seed = 0;
          for (const k in bls) if (+k <= o.seedMaxPips) { let h = 0; for (let j = 1; j <= bls[k]; j++) h += 1 / j; seed += Math.pow(2, -(k - 1)) * (+k === 1 && nextType !== 'leon' ? o.seed1Mul : 1) * h; }
          v += o.kSeed * (1 - tau) * seed;
          let wait = 0; for (const k in jokers) if (!bls[k]) wait += jokers[k];
          v -= o.kJoker * tau * wait;
          v -= o.kW * (0.5 + tau) * W / 64;
          v += o.kTok * (1 - 0.5 * tau) * tok;
          v += o.kStar * star + (star ? 0 : moonHi) + o.kStarBless * starB + o.kGrow * grow - o.kDead7 * dead7;
          const [fb, fz] = fire(b, n, K);
          const u = r => o.marginHi * (1 - Math.exp(-Math.max(r, 0) / o.marginHi));
          v += o.kFire * (wz * u(fz / needZ) + wb * u(fb / needB));
          v += o.kShort * (wz * Math.min(0, fz / needZ - 1) + wb * Math.min(0, fb / needB - 1));
          return v;
        };

        let [fb0, fz0] = fire(base0, n0, K0);
        if (knight) { // スキルまでに倒しきれそうなら、変換後の期待値では数えない
          const kOff = knight; knight = false; const fbr = fire(base0, n0, K0)[0]; knight = kOff;
          const hp = bossNow ? obs.boss.hp : bossPred(obs.wave, sumHp(obs.enemies));
          const pierceT = bossNow ? Math.max(0.5, obs.boss.skillIn || 0) : 2 + (info.cfg.bossIntro || 0);
          if (fbr * pierceT >= hp * o.knightPierce) { knight = false; [fb0, fz0] = fire(base0, n0, K0); }
        }
        if (knight) wb *= o.knightBossMul;
        const phiNow = phi(base0, n0);
        const act0 = isAct(base0);
        const hasStar = cur.some(d => d && d.type === 'moon' && d.pips === 7);
        if (hasStar) ST.hadStar = true;
        if (n0 > ST.nEff + 1e-9) { ST.nEff = n0; ST.nT = obs.t; }

        // ---- PU（月だけ） ----
        const fe = obs.front;
        const danger = bossNow ? (obs.enemies.find(e => e.bossLike) || { progress: 0 }).progress >= o.bossDangerProg
                               : !!(fe && fe.progress >= o.dangerProg);
        const tryPu = why => {
          const d = mn; if (!d || d.puCost == null || obs.sp < d.puCost) return null;
          const [b1, z1] = fire(base0, n0, { L: d.lv + 1 });
          if (b1 * wb + z1 * wz > (fb0 * wb + fz0 * wz) * 1.001) return { ops: [{ op: 'powerUp', type: 'moon' }], more: true, note: `PU（${why}）月 Lv${d.lv}→${d.lv + 1}` };
          return null;
        };
        const full = obs.board.every(Boolean);
        const frozen = o.bossFreezeStar && bossNow && hasStar && act0;

        // ---- 召喚 ----
        const leonForce = leonPre && obs.wave <= o.leonForceToWave;
        const toAdaptive = a => { // 出目1の祝福どうしは、出目1の適応があれば祝福＋適応に変える
          const X = obs.board[a.from], Y = obs.board[a.to];
          if (a.result !== 'merge' || X.type !== BD || Y.type !== BD || X.pips !== 1 || !o.bless1UseAdaptive) return a;
          const alt = obs.legal.acts.filter(q => q.result === 'merge' && obs.board[q.from].pips === 1 && !early.has(q.from) && !early.has(q.to)
            && ((obs.board[q.from].type === 'adaptive' && obs.board[q.to].type === BD) || (obs.board[q.from].type === BD && obs.board[q.to].type === 'adaptive')) && !banned(q.from, q.to, 'merge'));
          if (!alt.length) return a;
          const rank = q => (q.to === a.to ? 0 : [q.from, q.to].includes(a.to) || [q.from, q.to].includes(a.from) ? 1 : 2);
          return alt.reduce((p, q) => rank(q) < rank(p) ? q : p);
        };
        if (!frozen && leonForce && !ctl.dragging && !(ctl.actReadyIn > 0)) {
          const f = obs.legal.acts.filter(a => a.result === 'merge' && obs.board[a.from].pips === 1
            && (obs.board[a.from].type === BD || obs.board[a.to].type === BD) && !early.has(a.from) && !early.has(a.to) && !banned(a.from, a.to, 'merge'));
          if (f.length) {
            const a = toAdaptive(f[0]);
            return { ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: 'merge' }], more: true, note: 'レオン前（2Wまで）：出目1の祝福を合成' };
          }
        }
        const summonEV = (b, cell) => { let ev = 0; deckTypes.forEach((t, ti) => { const b2 = b.slice(); b2[cell] = mk(t, 1); ev += deckW[ti] * phi(future(b2), n0); }); return ev; };
        // 召喚：SPがあればいつでも（0.2.1〜。SPを貯める動きはしない）。レオン前（5W〜）は止める
        if (!frozen && obs.legal.summon && !(ctl.summonReadyIn > 0) && !leonStop) return { ops: [{ op: 'summon' }], more: true, note: '召喚' };

        // ---- 重ねる操作 ----
        if (frozen) { if (o.puMode !== 'never' && danger) return tryPu('ボス戦'); return null; }
        if (ctl.dragging || ctl.actReadyIn > 0) return null;
        const acts = obs.legal.acts.filter(a => a.result === 'merge' || a.result === 'copy');
        let best = null;
        const okKeys = obs.wave >= o.fullOnlyFromWave ? o.notFullKeys : o.notFullKeysEarly;
        const pendCells = new Set(pend.flatMap(q => q.cells));
        const shortNow = fz0 / needZ < o.notFullShort || fb0 / needB < o.notFullShortBoss * (bossNow ? 1 : 0);
        const dbg = [];
        for (const a of acts) {
          if (early.has(a.from) || early.has(a.to)) continue;
          const x = cur[a.from], y = cur[a.to];
          if (!x || !y) continue;
          if (banned(a.from, a.to, a.result === 'copy' ? 'copy' : 'merge')) continue; // 主力の火力が下がる手
          const isMerge = a.result === 'merge';
          const blessM = isMerge && (x.type === BD || y.type === BD); // ゲージがたまる合成（祝福どうし・適応と・適応の効果）
          const bless1 = leonStop && blessM && x.pips === 1;
          let bonus = 0;
          if (bless1) bonus += o.kLeon1;
          const j1 = d => d.type === 'joker' && d.pips === 1;
          if ((j1(x) && !(a.result === 'copy' && y.type === BD)) || (isMerge && j1(y))) bonus -= o.joker1Pen;
          if (a.result === 'copy' && y.type === 'adaptive') bonus -= o.jokerToAdaptivePen;
          let key, ev = 0, E, actAfter = 0;
          if (a.result === 'copy') {
            key = 'joker>' + y.type;
            const b = cur.slice(); b[a.from] = mk(y.type, x.pips);
            ev = phi(future(b), n0); actAfter = isAct(b) ? 1 : 0;
            E = key === 'joker>moon' ? (x.pips <= o.moonCopy.splitPips ? o.moonCopy.lo : o.moonCopy.hi) : ((o.eff && o.eff[key]) || 0);
          } else {
            key = pairKey(x.type, y.type);
            const dn = blessM ? gainN(x.pips) : 0;
            const fx = blessM && summonFx; // ミシック「召喚の効果」：空きマスに出目1が1個（位置は空いた from のマスで代用）
            deckTypes.forEach((t, ti) => {
              const b = cur.slice(); b[a.from] = null; b[a.to] = mk(t, x.pips + 1);
              if (fx) deckTypes.forEach((t2, tj) => { const b2 = b.slice(); b2[a.from] = mk(t2, 1); ev += deckW[ti] * deckW[tj] * phi(future(b2), n0 + dn); });
              else ev += deckW[ti] * phi(future(b), n0 + dn);
              actAfter += deckW[ti] * (isAct(b) ? 1 : 0);
            });
            E = (o.eff && o.eff[key]) || 0;
          }
          const repair = !act0 && actAfter >= 0.79;
          const fxOk = o.summonFxNotFull && summonFx && blessM;
          if (!full && !repair && !shortNow && !fxOk && !pendCells.has(a.from) && !pendCells.has(a.to) && !x.hacked && !y.hacked && !bless1
            && !(okKeys || []).includes(a.result === 'copy' ? 'joker>' + y.type : key)) continue;
          const S = E - o.lowFirst * x.pips + ev - phiNow + bonus;
          if (o.debugActs) dbg.push(`${key}${x.pips} ${a.from}→${a.to} E${E.toFixed(2)} Δ${(ev - phiNow).toFixed(2)} b${bonus.toFixed(2)} S${S.toFixed(2)}`);
          if (!best || S > best.S) best = { a, S, key, repair };
        }
        // ---- 祝福ホール：盤面が埋まって詰んだら1個消す（クールダウン0秒なら得なときはいつでも） ----
        const holes = (obs.legal.holes || []).filter(h => cur[h.from] && !early.has(h.from) && !banned(h.from, HOLE, 'hole'));
        if (full && holes.length) {
          const free = !!(MP && MP.legend && MP.legend.holeMaxed) && o.holeFreeUse;
          const stuck = !best || best.S <= o.stuckS;
          if (stuck || free) {
            const canSum = obs.sp >= obs.summonCost;
            let hb = null;
            for (const h of holes) {
              const b = cur.slice(); b[h.from] = null;
              const v = canSum ? summonEV(b, h.from) : phi(future(b), n0);
              const S = v - phiNow;
              if (!hb || S > hb.S) hb = { h, S };
            }
            if (hb && hb.S > o.holeMinS && (stuck || hb.S > best.S)) {
              const d = obs.board[hb.h.from];
              return { ops: [{ op: 'act', from: hb.h.from, to: HOLE, fromId: d.id, expect: 'blessHole' }], more: true,
                note: `祝福ホール：${d.type}${d.pips}（${hb.h.from}）を消す S=${hb.S.toFixed(2)}${stuck ? ' 詰み' : ''}` };
            }
          }
        }
        // 緊急のPU：危ないときに、詰んでいる（埋まっていて良い手がない）か星の月を失った
        if (o.puMode !== 'never') {
          const stuck = full && (!best || best.S <= o.stuckS) && !obs.legal.summon;
          const starLost = ST.hadStar && !hasStar;
          if (danger && (stuck || starLost)) { const r = tryPu(stuck ? '詰み' : '星の月を失った'); if (r) return r; }
          if (o.puMode === 'free' && full && !obs.legal.summon) { const r = tryPu('空きなし'); if (r) return r; }
        }
        if (o.debugActs && dbg.length) ctx.log(`候補 ${dbg.join(' | ')}`);
        if (!best) return null;
        if (!full && !(best.S > o.minScoreNotFull)) return null;
        // 星の月が活性していて良い手がなければ動かさない。ただし祝福の回数が stagT 秒増えていなければ、損が stagMaxLoss までの手は打つ
        const stag = obs.t - ST.nT >= o.stagT && !bossNow && !danger && obs.phase === 'wave';
        if (full && best.S <= o.stuckS && !best.repair && act0 && hasStar && !(stag && best.S > -o.stagMaxLoss)) return null;
        const a = toAdaptive(best.a);
        return {
          ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }],
          more: true,
          note: `${best.key} 出目${obs.board[a.from].pips} ${a.from}→${a.to} S=${best.S.toFixed(2)} 雑魚${(fz0 / needZ).toFixed(2)} ボス${(fb0 / needB).toFixed(2)} 祝福${n0.toFixed(1)}${act0 ? '' : ' 非活性'}${best.repair ? ' 活性に戻す' : ''}${hasStar ? ' 星' : ''}${knight ? ' ナイト' : ''}`,
        };
      } };
    },
  });
})();
