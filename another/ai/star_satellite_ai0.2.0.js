// 恒星衛星AI（汎用）0.2.0（AI API v1）  RD.defineAgent('star_satellite', ...)
//
// 0.2.0（2026-12-20）自由枠への対応（資料「自由枠ダイス_理解資料」の型ごとの部品）。自由枠＝デッキのうち衛星・恒星・成長・ジョーカー以外の1種（freeType で指定も可）
//   合成で撃つ（ロイヤル〔7.1.0 は royal_710〕・沈黙・転移・咲夜）：月太陽ロイヤル基本AIのロイヤル攻撃と同じ手順で連打（freeAttack）。
//     W3から・残り60〜15秒・召喚10回分のSPで始め、5回分に差し掛かったらやめる。自分の先頭がレーンの真ん中の手前・活性しているときだけ。
//     相手の先頭の移動平均で、相手がこのウェーブを止められていそうなとき（D≥0）だけ撃つ。転移はボス転移のペアを先に。撃つ自由枠のペアは出目上げで合成しない
//   咲夜：自分の先頭が9.5を越えたら・ボスのスキルの1秒前なら、咲夜のペアで時を止める（sakuyaGuard）
//   砂（砂嵐）：ボス出現の演出中に砂のペアを合成して、相手の先頭のボスに砂埃を重ねる
//   祝福のダイス：W2からペアは早めに合成してゲージを回す
//   置いて効く（盾・死・フロー・砂・雪玉・スコープ・光の剣・亀裂）：1個は守る（keepFree）。死は衛星の隣、スコープは恒星の隣、光の剣は天上の剣を優先して残す。吹雪は守らない（月太陽基本AIと同じ）
//   スイッチ：衛星の隣のスイッチと同じ出目の恒星を入れ替えて、恒星を衛星の隣へ運ぶ。暗殺の予告が守りのダイスに来たら入れ替えてよける
//   養分：主力の衛星・守る恒星へ重ねて、種類を保ったまま出目+1（feed）
//   亀裂：W3から先にLv5までPU。壊れた成長：成長と同じく育つものとして評価する
//   月・太陽・吹雪のときの動きは 0.1.0 と同じ（練習100試合 平均W11.53 のまま）
//   試験（対戦。相手は月太陽基本AI〔月12・太陽11・吹雪〕。こちらは衛星12・恒星11。0.1.0 → 0.2.0 の勝率）
//     月太陽（60試合）：養分 17→32%・光の剣 27→40%・咲夜 40→48%・フロー 58→68%・砂 78→87%・ロイヤル 38→43%・沈黙 35→40%。ほかは誤差
//     彗星アンドロメダ（40試合）：咲夜 73→88%・砂 75→95%・養分 35→63%。赤月α・白穴太陽も悪化なし（白穴太陽の盾だけ 63→50%、誤差の範囲）
//     自由枠のロイヤル・沈黙・転移は、試合がW5前後で決まることが多く、撃つ前に終わる試合が多い（ロイヤル専用の既存AI 月太陽妨害AIも同条件で30%）
//
// エンジン：AnotherRD 1.8.1（version 'mix'。本家バージョンでも月・太陽なら動く）／対戦（PvP）用。練習でも動く
// デッキ前提：衛星1種＋恒星1種＋成長＋ジョーカー＋自由枠1種（どのダイスでも可。フィールド〔スキン〕も何でも可）
//   衛星：月 moon・彗星 ax_comet・ブラッドムーン bloodmoon・ホワイトホール ax_whitehole
//   恒星：太陽 sun・シリウス sirius・アンドロメダ ax_andromeda・ブラックホールα ax_blackhole_a
//   どれが衛星・恒星かはデッキから自動で決める（AIの設定 star / satellite で指定も可）
//
// 土台：月太陽基本AI（moonsun_ai.js、2026-11-17 版）の判断の流れをそのまま使い、
//   「月」→ 衛星、「太陽」→ 恒星 に読み替えた。月・太陽を持たせると、月太陽基本AIと同じシードでまったく同じ試合になる
//   （練習100試合・月12・太陽11・CD2000・複合：どちらも平均W11.53）。
// 月太陽基本AIから変えたところ
//   ・活性になる個数：エンジンの activeCounts（月3・5・7／太陽1・4・7／シリウス3・5・8／アンドロメダ1・3・6／彗星1・3・5・6／
//     ブラッドムーン2・3・5）。αは1・4・7。ホワイトホールは主力（最高出目）の出目ごとの表（WH_ACT）。活性の判定は盤面の active か state.active
//   ・恒星の目標の個数＝活性になる2個以上の最小（太陽4・シリウス3・アンドロメダ3・α4）。「太陽5個以上は太陽どうしを合成」「7個」なども同じく読み替え
//   ・W1：1個で活性しない恒星（シリウス）は、活性の個数まで召喚してから貯める（w1StarFull）
//   ・PU：シリウス（PUごと攻撃力+100）は先にLv5まで（starPuFirst）
//   ・ホワイトホールのドラッグ（種類の再抽選・出目−1）は使わない（合成・コピーだけを使う）
//   ・（0.1.0）自由枠は数合わせとして扱っていた → 0.2.0 で対応
//
// 0.1.0 の試験（AnotherRD 1.8.1・複合・CD2000・衛星12・恒星11・自由枠 吹雪・相手は月太陽基本AI〔月12・太陽11・吹雪〕・各60試合の勝率）
//            太陽   シリウス  アンドロメダ  α
//   月        58%    18%      48%          78%
//   彗星      58%    27%      70%          88%
//   赤月      68%    60%      83%          88%
//   白穴      55%    28%      53%          80%
//   月太陽どうしは同じ判断なので約5割（ホストの差・シードの揺れ）。シリウスは赤月以外と組むとW4前後で押し負ける
//   （単体攻撃で序盤の数に弱い。目標の個数・PU・W1の手順を変えても誤差だった）
//   自由枠22種・フィールド12種でエラー0
'use strict';
(() => {
// 恒星（攻撃の主役）と衛星（バフ役）
const STAR_TYPES = ['sun', 'sirius', 'ax_andromeda', 'ax_blackhole_a'];
const SAT_TYPES = ['moon', 'ax_comet', 'bloodmoon', 'ax_whitehole'];
// エンジンが activeCounts を出さないダイスの、活性になる個数（αは1・4・7）
const STAR_AC = { sun: [1, 4, 7], sirius: [3, 5, 8], ax_andromeda: [1, 3, 6], ax_blackhole_a: [1, 4, 7] };
const STAR_PU_FIRST = ['sirius'];
const SAT_AC = { moon: [3, 5, 7], ax_comet: [1, 3, 5, 6], bloodmoon: [2, 3, 5], ax_whitehole: [1, 2, 3] };
// ホワイトホール：出目ごとの活性になる個数（主力の出目で決まる）
const WH_ACT = { 1: [1, 2, 3], 2: [1, 3, 5], 3: [2, 3, 5], 4: [2, 3, 6], 5: [3, 5, 7], 6: [3, 4, 6], 7: [3, 4, 5] };

// 暗殺対面の判定：相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがすべて入っている
const MS_ASN_DECK = ['bounty', 'assassin', 'sacrifice', 'adaptive', 'joker'];
function msIsAsn(info) {
  const od = info && info.opponentDeck; if (!od) return false;
  const ts = new Set(od.map(d => d.type));
  return MS_ASN_DECK.every(t => ts.has(t));
}

RD.defineAgent('star_satellite', {
  name: '恒星衛星（汎用）',
  desc: '衛星（月・彗星・ブラッドムーン・ホワイトホール）＋恒星（太陽・シリウス・アンドロメダ・ブラックホールα）＋成長・ジョーカー・自由枠。月太陽基本AIの判断を役割で一般化',
  // 暗殺対面では操作速度・判断速度を asnSpeed 秒に
  limits: (o, info) => (o.asnMode && o.asnSpeed && msIsAsn(info)) ? { interval: o.asnSpeed, actInterval: o.asnSpeed, summonInterval: o.asnSpeed, dragTime: o.asnSpeed } : null,
  options: {
    prepLine: 6.0,      // 活性準備に入る先頭の雑魚の位置（レーンの真ん中＝全長12の半分）。W3以降
    earlyLine: 8.5,     // W1〜W2の活性準備（太陽4つにする）位置＝2つ目の角
    corner1: 3.5,       // 1つ目の角
    w1GoLeft: 55,       // W1：残りがこの秒数になったら（35秒経過）、角に来ていなくても盤面を広げ始める
    w2Spare: 3,         // W2：召喚この回数分のSPがあれば動かす（盤面を広げる）。なければ動かさない
    tsumiLimit: 4,      // 動かせないダイス（星＋守る太陽）がこの数を超えたら作り込みを止める
    horizon: 10,        // 太陽の火力を比べるときの撃ち続ける秒数
    leonIdleKill: 2.0,  // 直前のボスをこの秒数以内に倒せていれば、レオン前は放置
    knightEatKill: 3.0, // （月の星も他の星もなくW4以降）直前のボスをこの秒数以内に倒せていればナイトを受ける
    puReserve: 0,       // PU後に残すSP
    freePuGoal: { shield: 5, blizzard: 3 }, // 自由枠のPU：W4の終わりからSPが余っていればこのLvまで（ほかの自由枠は従来どおり）
    growthW: 2.5,       // 成長のダイスの評価の上乗せ（出目の価値に対する倍率）
    keepJokers: 2,      // 調整用に取っておくジョーカーの数（出目3以下から）
    growthFirst: true,  // 調整用以外のジョーカーは、合成より先に成長のコピーへ回す
    resumeGap: 0,       // 活性して止めた後、先頭がラインよりこれだけ手前に戻ったら作り込みを再開（0なら再開しない）
    weakWave: 5,        // このウェーブ以降、押し返したときに火力を判定する（0で判定しない）
    resumeLine: 3.5,    // 火力の判定をする押し返しの位置（1つ目の角＝最初の縦レーンの終わり）
    weakMargin: 1.0,    // 必要な火力に掛ける係数（大きいほど作りに行きやすい。シミュレータで調整）
    capMinTime: 3,      // 火力の実測に使う最短の秒数（これより短ければ判定しない）
    startSummons: 10,   // startWave以降：召喚この回数分のSPがあるときだけ出目上げを始める（0で制限なし）
    startWave: 3,       // 上の「召喚◯回分のSPで出目上げを始める」を適用し始めるウェーブ
    keepSummons: 5,     // W3以降の出目上げ中：召喚この回数分のSPは残す（0で制限なし）
    pairFallback: 'copy', // 出目上げで良い手がないとき：'copy'＝ジョーカーで合成の組を作り、次に合成する／'off'
    pairUseReserved: false, // 上で調整用ジョーカーも使う
    pairOnlyFull: true,   // 上を盤面が埋まっているときだけにする（空きがあるときは召喚のSP待ちが正しい）
    w12GrowthCopy: true,  // W1〜W2の盤面展開：ジョーカーは成長をコピーできるなら全部コピーする
    dangerRelax: true,    // 危ない場面（下記）で守りのせいで立て直しがないときは、守りを外してもう一度探す
    idleRepair: false,    // W3以降：作り込みで打つ手がなく両活性していなければ立て直す（true＝守りを外してでも／'normal'＝守りは外さない）。試験で悪化したので切ってある
    starSunMin: 3,        // 月の星の隣の太陽を守る最低の出目（3＝出目3以上は守る。1にすると出目に関係なく守る）
    topSunMode: 'potential', // 最高火力の太陽の決め方：'potential'＝隣の月のバフ（月・太陽のクラスとLv、活性時の速度・会心・攻撃）込みで計算／'observed'＝今のバフで計算
    fpMoonGuard: false,   // 立て直しで「出目4以上の太陽の隣の月」も守る（false＝守る月は最高火力の組の月と最大出目の月だけ）
    growthMergeLine: 8.5, // 成長どうしの合成：出目上げでは使わない。立て直しでは使う。活性の手順では先頭がこの位置（2つ目の角）を越えてから
    noBuildLeft: 15,      // W3以降：通常ウェーブの残りがこの秒数以下なら出目上げを（再）開しない
    activateLeft: 10,     // W4以降：通常ウェーブの残りがこの秒数以下なら両活性させる
    jokerLast: true,      // 出目上げのジョーカーどうしの合成は、ほかに手がないときだけ。そのときも片方は残し、コピーして合成する手を先に探す
    repairMode: 'simple', // 立て直し・活性の手順：'simple'＝ユーザーの手順（下記）／'old'＝期待距離で1手ずつ選ぶ旧版
    lowSummons: 5,        // 'simple'：SPが召喚この回数分を切ったら「SPが少ない」（片方が活性していればジョーカーを使う）
    sevenTarget: false,   // 先頭が2つ目の角を越えたら太陽7個も目標にする（false＝目標は4個だけ。すでに7個なら崩さない）
    moonNeedsUse: false,  // 出目4以上の月が盤面にないときは月の活性を求めない（試験で効果なし）
    simpleDangerOld: true, // 'simple'でも、危ない場面（ボス戦・ボス後の残り・2つ目の角を越えた）は旧版の立て直しを使う（ジョーカーで即活性を優先）
    startOnce: false,     // true＝召喚startSummons回分のSPで出目上げを始めるのは試合で最初の1回だけ（false＝ウェーブごとに10回分を待つ）
    summonHyst: true,     // 出目上げの召喚：召喚startSummons回分たまったら、keepSummons回分まで続けて使う。使い切ったら、またstartSummons回分たまるまで召喚しない（ポツポツ出しを防ぐ）
    over7: false,         // 太陽が8個以上なら7個に戻すのも立て直しの目標にする
    highJokerGrowth: 3,   // 月の星がなければ、危ない場面以外はいつでも、この出目以上のジョーカーで成長をコピーする（0で切る）
    sunWaitFix: true,     // SPを貯めていて動かさないとき、太陽が活性していなければ太陽どうしの合成（5個以上）・出目1・2のジョーカーで太陽をコピー
    knightRules: true,    // ナイトの変換後：1回目は合成の禁止つきでユーザーの手順（月の星が出ていれば何としてでも）。2回目でライフ3なら合成の禁止つき
    pairMaxUrg: 1,        // 上を urgency がこの値以下のときだけにする（0＝先頭がレーンの真ん中の1.5手前まで）
    // ---- 2026-11-12 追加（月太陽ロイヤル基本AIから） ----
    repairJokerFallback: true, // 立て直しの手がないとき（守りを外す前）：ジョーカーで太陽だけ活性 → ジョーカーで守り以外をコピーして組を作り合成
    sunIdleFix: true,       // 何も打つ手がないとき、太陽が活性していなければ 召喚（空きがあれば）→ 太陽5個以上は守りでない太陽どうし／3個以下は太陽以外を合成。そろったら止める
    sunIdleFromWave: 3,     // 上をこのウェーブから行う（W1〜W2の「太陽1個で止めてSPを貯める」を崩さないため3）
    sun7MergeWave: 6,       // このウェーブまで：太陽7個・召喚sun7Summons回分のSP・先頭がレーンの真ん中の手前で、打つ手がないなら守りでない同じ出目の太陽どうしを合成（0で切る）
    sun7Summons: 5,
    w12GrowthAlways: true,  // W1〜W2：いかなるときも、先頭が2つ目の角を越えるまでは、ジョーカーで成長をコピーできれば全部コピーする（守りのジョーカーも）
    w12SpFix: true,         // W1〜W2のSPに余裕がない放置中：太陽が活性（1・4・7個）していなければ、3個以下は自由枠・月どうし、5個以上は太陽どうしを合成（召喚しない）
    moonAdjMin: 3,          // 太陽に隣接している月の中にこの出目以上がなければ、月の活性は求めない（0で切る）
    // ---- 2026-11-14 追加 ----
    sunOneActive: false,    // 太陽1個の活性も活性に数える（false＝W3以降の判断では数えない）
    reservedGrowth: 3,      // 調整用ジョーカーも、先頭がレーンの真ん中の手前なら、この出目以上の成長をコピーする（0で切る）
    alwaysBuildWave: 5,     // このウェーブ以降は、押し返したら火力に関係なく出目上げを再開する（0で切る＝火力の判定を使う）
    freeMerge: true,        // 出目上げ：召喚より先に、同じ出目の「守るダイスと太陽」以外のダイスどうしを合成
    pairPreferMoon: true,   // 出目上げのジョーカーの組づくり：守りでない月を優先してコピーする
    puAdjSun: 2,            // 月・太陽をLv5まで上げる条件：出目4以上の月に、この出目以上の太陽が隣接し、両活性していること（0で条件なし）
    w1MoonMerge: true,      // W1：先頭がレーンの真ん中を越えていたら、出目1の月どうしを合成
    mergeDir: true,         // 合成の向き：真ん中の列の中央3マス → 4隅以外 → 4隅（同じなら左、次に上）
    // ---- 2026-11-17 追加（暗殺対面） ----
    asnMode: true,          // 相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがあれば、暗殺対面の動きにする
    asnSpeed: 0.1,          // 暗殺対面の操作速度・判断速度（秒）
    asnCorner: 8.5,         // 暗殺対面：こちらの先頭のモンスターがこの位置（2つ目の角）を越えたら縛りを外す
    asnSunOneEarly: false,  // 暗殺対面：W1〜W2は太陽1個の活性も活性に数える（false＝数えない。試験で悪化したので切ってある）
    asnPu: false,           // 暗殺対面：太陽が活性して止めている間にPUする
    // ---- 恒星衛星（汎用） ----
    starTarget: {},         // 恒星の目標の個数（種類ごと。空なら活性になる2個以上の最小）
    starKeep: {},           // 恒星がこの個数以下なら恒星どうしを合成しない（種類ごと。空なら目標の個数）
    starTargets: {},        // 立て直しの目標の個数（種類ごと）
    // ---- 自由枠（0.2.0〜） ----
    freeType: null,         // 自由枠のダイス（null なら、デッキのうち衛星・恒星・成長・ジョーカー以外の1種）
    freeFire: true,         // 合成で撃つ自由枠（ロイヤル・沈黙・転移・咲夜）を連打する
    fireFromWave: 3,        // このウェーブから撃つ
    fireStartMax: 60,       // ウェーブの残りがこの秒数より多ければ始めない
    fireStartMin: 15,       // ウェーブの残りがこの秒数を切っていれば始めない
    fireStartSummons: 10,   // 召喚この回数分のSPがなければ始めない
    fireStopSummons: 5,     // 召喚この回数分のSPに差し掛かったらやめる（そのウェーブは再開しない）
    fireInPractice: false,  // 練習（相手なし）でも撃つ
    oppFrontLine: 12,       // 相手の先頭がこの位置を越えていたら始めない（相手の火力が十分なときに崩す）
    dSkip: 5, dWindow: 5, stopPastPos: 8.5, reachCheck: false, normalSpeed: 0.6, // 相手の判定（月太陽ロイヤル基本AIと同じ）
    keepFree: {},           // 置いて効く自由枠を盤面に残す個数（種類ごと。既定は盾2・死・フローなど1）
    sakuyaGuard: true,      // 咲夜：自分のレーンが危ないとき・ボスのスキルの直前にペアを合成して時を止める
    sakuyaLine: 9.5,        // 咲夜：先頭がこの位置を越えたら止める
    sakuyaSkill: 1.0,       // 咲夜：ボスのスキルまでこの秒数を切ったら遅らせる
    w1StarFull: true,       // W1：1個で活性しない恒星は、活性の個数まで召喚してから貯める
    starPuWave: 0,          // このウェーブより前はPUしない
    starPuFirst: true,      // PUで攻撃力が大きく上がる恒星（シリウス）は先にLv5まで上げる
  },

  create(ctx) {
    const O = ctx.options;
    const NB = ctx.info.board.neighbors;
    const ASN = !!(O.asnMode && msIsAsn(ctx.info));   // 暗殺対面
    const INFO = {};
    for (const d of ctx.info.deck) INFO[d.type] = d;
    const DECK = ctx.info.deck.map(d => d.type);
    // 役割：恒星（攻撃の主役）と衛星（隣にバフを配る）。デッキから自動で決める（options.star / options.satellite で指定も可）
    const ST = (O.star && DECK.includes(O.star)) ? O.star : (STAR_TYPES.find(t => DECK.includes(t)) || 'sun');
    const SA = (O.satellite && DECK.includes(O.satellite)) ? O.satellite : (SAT_TYPES.find(t => DECK.includes(t)) || 'moon');
    const IS_WH = SA === 'ax_whitehole';
    const CD = (ctx.info.cfg && ctx.info.cfg.cd) || 1600;
    // 活性になる個数：エンジンの activeCounts（月の裏などの特性も反映済み）
    const AC = t => (INFO[t] && Array.isArray(INFO[t].activeCounts) && INFO[t].activeCounts.length ? INFO[t].activeCounts.slice() : null);
    const SUN_ALL = AC(ST) || (STAR_AC[ST] || [1, 4, 7]).slice();
    const STAR_T = (O.starTarget && O.starTarget[ST]) || SUN_ALL.find(n => n >= 2) || 4;                     // 恒星の目標の個数（太陽4・シリウス3・アンドロメダ3・α4）
    const SUN_MAX = Math.max(...SUN_ALL);
    const STAR_KEEP = (O.starKeep && O.starKeep[ST]) || STAR_T;        // 恒星がこの個数以下なら恒星どうしを合成しない
    const STAR_TS = (O.starTargets && O.starTargets[ST]) || [STAR_T];  // 立て直しの目標の個数
    const SUN_OK = SUN_ALL.filter(n => O.sunOneActive || n !== 1);   // 太陽の活性（1個の活性は弱いので数えない）
    // 立て直しの目標：基本は4個。7個を目指すのは、先頭の雑魚が2つ目の角を越えていて、7個のほうが手数が少ないときだけ
    let sunTargets = STAR_TS;
    let over7Now = false;   // 動かさない判断の前の立て直しだけ：太陽8個以上は7個に戻すのも目標
    let dangerNow = false;  // repairDanger の中（simpleDangerOld のとき旧版の立て直しを使う）
    let leadPos = 0;        // 先頭（ボス戦中はボス）の位置。成長どうしの合成の解禁に使う
    let banPairs = null;    // 立て直しで合成を禁止する種類（ナイトの変換後：成長どうし・ジョーカーどうし）
    const banned = (b, a) => !!(banPairs && b[a.from] && b[a.to] && b[a.from].type === b[a.to].type && banPairs.has(b[a.from].type));
    // 成長どうしの合成：出目上げ・盤面展開・隣接づくりでは使わない（ジョーカーで成長をコピーするのはよい）。
    //   立て直しでは使ってよい。活性の手順では先頭（ボス戦はボス）が2つ目の角を越えてから
    const jokerPair = (b, a) => b[a.from] && b[a.from].type === 'joker' && b[a.to] && b[a.to].type === 'joker';
    const isGrowthPair = (b, a) => !!(b[a.from] && b[a.from].type === 'growth' && b[a.to] && b[a.to].type === 'growth');
    // 立て直しでの成長どうしの合成：立て直しはいつでもよい。活性の手順（activation）は2つ目の角を越えてから
    const growthOkInRepair = activation => !activation || leadPos >= O.growthMergeLine;
    const MOON_OK = AC(SA) || (SAT_AC[SA] || [3, 5, 7]).slice();
    // 衛星が活性になる個数（ホワイトホールは主力の出目で変わる）
    const satOK = b => { if (!IS_WH) return MOON_OK; const m = mainMoon(b); return WH_ACT[m ? m.pips : 1] || MOON_OK; };

    // HP表（仕様書の式。エンジンの RD.tableHP と同じ）
    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = w => (w === 1 ? 100 : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const baseHP = w => { let s = 0; for (let k = 1; k < w; k++) s += waveK(k) * dHP(k); return s; };
    const tableHP = (w, k) => baseHP(w) + k * dHP(w);

    // 試合中に持つ状態
    const S = {
      wave: 0,
      frozenWave: 0,       // このウェーブは活性して止めた
      lastBossKill: 99,    // 直前のボスを倒すのにかかった秒
      fire: { wave: 0, started: false, stopped: false, gaveUp: false }, fHist: [], firedWave: 0, // 自由枠の連打（0.2.0〜）
      bossSeen: null,      // ボス戦中のボスID
      bossElapsed: 0,
      eatKnight: null,     // このウェーブのナイトを受けるか（決めたら固定）
      idleReason: null,    // 直前に出した「何もしない理由」
      buildWave: 0,        // 出目上げを始めたウェーブ
      started: false,      // 出目上げを一度始めた（startOnce）
      spending: false,     // 召喚10回分たまって、5回分まで使っている途中（summonHyst）
      pair: null,          // ジョーカーで作った合成の組（ダイスID）。次の判断で合成する
      fixPair: null,       // 立て直しの手がないときにジョーカーで作った組（次の判断で合成する）
      introWave: 0,        // ボス出現の演出があったウェーブ
      knightPlanWave: 0, knightPlan: null, // 演出中に決めた「ナイトを受けるか」
      asnDone: new Map(),  // 暗殺対面：避けた暗殺（予告のキー → 避けたときの対象のダイスID）
      weakWave: 0,         // このウェーブは火力不足と判定して作り込みを再開した
      judgedAt: -1,        // 火力を判定した時刻（同じ押し返しで何度も判定しない）
      // 火力の実測：活性して止めている間に、敵のHPがどれだけ減ったか
      prevHp: new Map(), prevT: null, prevLife: null,
      cap: { dmg: 0, time: 0 },
      // 到着の実測：このウェーブに出てきた雑魚の数
      seen: new Set(), waveT0: 0,
    };

    // ---------- 盤面の道具 ----------
    const count = (b, t) => b.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
    const dist = (c, set) => Math.min(...set.map(x => Math.abs(c - x)));
    const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };

    function moonRate(obs, pips, active) {
      // 月の速度バフ（月仕様書の式）
      const c = (INFO[SA] && INFO[SA].cls) || 10;
      let r = (0.07 + 0.01 * (c - 7)) * pips + 0.02 * (lv(obs, SA) - 1);
      if (active) r *= 1.03;
      return Math.min(0.95, r);
    }
    function mainMoon(b) {
      let best = null;
      b.forEach((d, i) => { if (d && d.type === SA && (!best || d.pips > best.pips)) best = { i, pips: d.pips }; });
      return best;
    }
    // 主力の月のマス（守る月）：
    //   ・最高火力の太陽に接している月のうち、出目が最大のもの（今の火力を支えている月）
    //   ・盤面で出目が最大の月（次に太陽を隣に置きたい月）
    //   それ以外の月は数合わせとして合成してよい
    function mainMoonCells(b, obs) {
      const m = mainMoon(b); if (!m) return [];
      const out = new Set([m.i]);
      // 同じ出目の最大の月が複数あるなら、太陽が隣にいるものを優先
      let bs = -1;
      b.forEach((d, i) => {
        if (!d || d.type !== SA || d.pips !== m.pips) return;
        const sc = NB[i].reduce((a, j) => a + (b[j] && b[j].type === ST ? b[j].pips * b[j].pips : 0), 0);
        if (sc > bs) { bs = sc; out.clear(); out.add(i); }
      });
      if (obs) {
        const t = topSun(obs, b);
        if (t >= 0) {
          let sup = -1;
          for (const j of NB[t]) if (b[j] && b[j].type === SA && (sup < 0 || b[j].pips > b[sup].pips)) sup = j;
          if (sup >= 0) out.add(sup);
        }
      }
      return [...out];
    }
    // 太陽1つの火力（horizon秒撃ち続けたときの累積ダメージの目安）
    function sunPower(obs, d, b) {
      const sunAct = SUN_ALL.includes(count(b, ST));
      const buf = d.buffs || { spd: 0, atk: 0, crit: 0.05 };
      const iv = (sunAct ? 0.4 : 1.2) / d.pips * (1 - Math.min(0.95, buf.spd));
      const N = O.horizon / iv;
      const s = (d.state && d.state.stage) || 0;
      const hits = N + 0.55 * (N * s + N * N / 2);
      const base = 1 + 0.2 * (lv(obs, ST) - 1);
      const crit = buf.crit || 0.05;
      return hits * base * (1 + (buf.atk || 0)) * ((1 - crit) + crit * CD / 100);
    }
    // 太陽1つの火力（活性させた後の見込み）：隣の月のうち出目が最大のものからバフを受けるとして計算する
    //   月の速度バフは月のクラスとLv（活性時×1.03、上限95%）、会心率＋5%×出目、攻撃力＋10%×出目（活性時）
    //   太陽は活性時の基礎間隔0.4秒、攻撃力は太陽のクラスとLvから。horizon秒撃ち続けたときの累積ダメージ
    function sunPotential(obs, b, i) {
      const d = b[i];
      let mp = 0;
      for (const j of NB[i]) if (b[j] && b[j].type === SA) mp = Math.max(mp, b[j].pips);
      const spd = mp ? moonRate(obs, mp, true) : 0;
      const crit = 0.05 + 0.05 * mp, atkB = 0.10 * mp;
      const sc = (INFO[ST] && INFO[ST].cls) || 10;
      const atk = 35 + 5 * (sc - 7) + 11 * (lv(obs, ST) - 1);
      const iv = 0.4 / d.pips * (1 - spd);
      const N = O.horizon / iv;
      const hits = N + 0.55 * N * N / 2;
      return hits * atk * (1 + atkB) * ((1 - crit) + crit * CD / 100);
    }
    function topSun(obs, b) {
      let best = -1, bp = -1;
      b.forEach((d, i) => { if (d && d.type === ST) { const p = O.topSunMode === 'observed' ? sunPower(obs, d, b) : sunPotential(obs, b, i); if (p > bp) { bp = p; best = i; } } });
      return best;
    }
    // 守る太陽：最高火力の太陽＋主力の月（出目4以上）に接する出目4以上の太陽
    function protectedSuns(obs, b, forTsumi = false) {
      const set = new Set();
      const t = topSun(obs, b); if (t >= 0) set.add(t);
      const m = mainMoon(b);
      if (m && m.pips >= 4) for (const mi of mainMoonCells(b, obs)) for (const j of NB[mi]) {
        const d = b[j]; if (d && d.type === ST && d.pips >= 4) set.add(j);
      }
      // 月の星の隣の太陽は、出目に関係なく守る（隣接づくりで置いた太陽を立て直しで消さない）
      if (!forTsumi) b.forEach((d, i) => { if (d && d.type === SA && d.pips === 7) for (const j of NB[i]) if (b[j] && b[j].type === ST && b[j].pips >= O.starSunMin) set.add(j); });
      return set;
    }
    // 調整用ジョーカー：出目の低いもの（3以下）から n 個。出目の高いジョーカーは成長・隣接づくりに回す
    function reservedJokers(b, n, preferPips) {
      const js = b.map((d, i) => (d && d.type === 'joker' && d.pips <= 3 ? i : -1)).filter(i => i >= 0);
      js.sort((x, y) => {
        const px = preferPips && preferPips.has(b[x].pips) ? 0 : 1, py = preferPips && preferPips.has(b[y].pips) ? 0 : 1;
        return px - py || b[x].pips - b[y].pips;
      });
      return new Set(js.slice(0, n));
    }
    function guard(obs, b) {
      // 守るダイス：主力の月・守る太陽・調整用ジョーカー
      const g = protectedSuns(obs, b);
      const m = mainMoon(b); if (m && m.pips >= 4) for (const i of mainMoonCells(b, obs)) g.add(i);
      const sunPips = new Set(b.filter(d => d && d.type === ST).map(d => d.pips));
      const nKeep = O.keepJokers;
      for (const i of reservedJokers(b, nKeep, obs.wave <= 2 ? sunPips : null)) g.add(i);
      for (const i of freeKeepCells(b)) g.add(i);   // 置いて効く自由枠（0.2.0〜）
      return g;
    }
    // 詰み：動かせないダイス（星＋守る太陽、重複は1つ）が上限を超えた
    function tsumi(obs, b) {
      const s = protectedSuns(obs, b, true);
      b.forEach((d, i) => { if (d && d.pips === 7) s.add(i); });
      return s.size > O.tsumiLimit;
    }

    // ---------- 盤面の評価（作り込み用） ----------
    // urgency：0（ウェーブ序盤）〜1（先頭がレーンの真ん中）。活性が崩れる減点の重さ
    function evalBoard(obs, b, urgency) {
      const m = mainMoon(b);
      const mp = m ? m.pips : 0;
      let v = 0;
      if (mp >= 4) {
        // 作り込みでは「活性させた後の強さ」で比べる（崩れる心配は urgency の減点だけで見る）
        const Vm = p => 1 / (1 - moonRate(obs, p, true));
        v += 2 * Vm(mp) * Vm(mp);                        // 最高出目の月（隣に太陽が来れば2乗で効く）
        b.forEach((d, i) => {                             // 太陽ごとに、隣の月（出目4以上）のうち最も強いもの
          if (!d || d.type !== ST) return;
          let best = 0;
          for (const j of NB[i]) if (b[j] && b[j].type === SA && b[j].pips >= 4) best = Math.max(best, b[j].pips);
          if (best) { const V = Vm(best); v += V * V * d.pips * d.pips * (d.pips >= 4 ? 1 : 0.3); }
        });
      } else if (mp > 0) v += 1.5 * mp * mp;
      for (const d of b) {
        if (!d) { v += 0.4; continue; }                   // 空きマス＝次の召喚の余地
        v += 0.3 * Math.pow(2, d.pips - 1) * (1 + 0.15 * (d.pips - 1)); // 高い出目ほど少し得（合成すると上がる）
        if ((d.type === 'growth' || d.type === 'brokengrowth') && d.pips < 7) v += O.growthW * Math.pow(2, d.pips - 1); // 成長は先で育つ（召喚なしで出目が上がる）
        if (d.type === ST && mp < 4) v += 0.5 * d.pips * d.pips;
      }
      return v;
    }
    const clone = b => b.map(d => (d ? Object.assign({}, d) : null));

    // ---------- 操作の候補 ----------
    function mergeCands(obs, g) {
      return obs.legal.acts.filter(a => a.result === 'merge' && !g.has(a.from) && !g.has(a.to));
    }
    // 出目7（星）のジョーカーは、太陽か月しかコピーしない（すべての場面）
    const starJokerOk = (b, a) => !(b[a.from] && b[a.from].type === 'joker' && b[a.from].pips === 7 && b[a.to] && ![ST, SA].includes(b[a.to].type));
    function copyCands(obs) { return obs.legal.acts.filter(a => a.result === 'copy' && starJokerOk(obs.board, a)); }
    const opAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
    const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });
    const fixDir = r => { if (r) r.dirFixed = true; return r; };   // 向きに目的がある合成（向きの優先を使わない）
    // 合成の向きの優先：真ん中の列の中央3マス → 4隅以外 → 4隅。同じなら左、次に上（合成の結果は重ねた先のマスに出る）
    const CORNERS = new Set([0, 4, 10, 14]);
    const cellRank = i => { const r = Math.floor(i / 5), c = i % 5; return (r === 1 && c >= 1 && c <= 3 ? 0 : CORNERS.has(i) ? 2 : 1) * 100 + c * 10 + r; };

    // 合成・召喚の結果は種類がランダム（デッキから均等）。期待値で評価する
    function expMerge(obs, b, a, f) {
      let s = 0;
      for (const t of DECK) { const nb = clone(b); nb[a.from] = null; nb[a.to] = { type: t, pips: b[a.to].pips + 1 }; s += f(nb); }
      return s / DECK.length;
    }
    // 結果の分布（活性までの距離が0になる確率つき）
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

    // ---------- 活性 ----------
    function actDist(b, needMoon) {
      const sc = count(b, ST);
      // すでに4か7で活性していれば崩さない。8個以上は7個に戻すのが最短なので7も目標に入れる
      const ds = SUN_OK.includes(sc) ? 0 : dist(sc, sc > SUN_MAX && (O.over7 || over7Now) ? [STAR_T, SUN_MAX] : sunTargets);
      return ds + (needMoon ? dist(count(b, SA), satOK(b)) : 0);
    }
    // 今の盤面が活性しているか：エンジンが渡す活性状態（各ダイスの active）で判断する。
    //   active が無い盤面（読み筋で作った盤面）だけ、個数とエンジンの activeCounts で判断する
    function engineActive(b, type) {
      if (type === SA && IS_WH) { const m = mainMoon(b); if (!m) return null; const d = b[m.i]; return d.state && typeof d.state.active === 'boolean' ? d.state.active : null; }
      const d = b.find(x => x && x.type === type); if (!d) return null;
      if (typeof d.active === 'boolean') return d.active;
      return d.state && typeof d.state.active === 'boolean' ? d.state.active : null;
    }
    function sunActive(b) {
      const sc = count(b, ST), ea = engineActive(b, ST);
      if (ea == null) return SUN_OK.includes(sc);
      return ea && (O.sunOneActive || sc !== 1);
    }
    function moonActive(b) { const ea = engineActive(b, SA); return ea == null ? satOK(b).includes(count(b, SA)) : ea; }
    function isActive(b, needMoon) { return sunActive(b) && (!needMoon || moonActive(b)); }

    // 活性の立て直し：期待距離が最も小さくなる操作を1つ選ぶ
    //   コピーで確定して活性になるなら最優先（「最後をコピーにすると安心」）
    //   それ以外は 召喚 → 合成 → コピー の順で、期待距離が下がるもの
    // 盤面からコピーできる組（ジョーカー → 同じ出目の別種）
    function copiesOn(b) {
      const out = [];
      b.forEach((a, i) => { if (a && a.type === 'joker') b.forEach((c, j) => { if (c && c.type !== 'joker' && c.pips === a.pips && (a.pips !== 7 || [ST, SA].includes(c.type))) out.push({ from: i, to: j, result: 'copy' }); }); });
      return out;
    }
    // urgent=false のときはジョーカーのコピーを使わない（ジョーカーは成長・隣接づくりに回す）
    // ユーザーの手順（repairMode 'simple'）
    //   目標は太陽4・月3か5（すでに7で活性していれば崩さない）
    //   ジョーカーは「SPが召喚lowSummons回分（5回分）を切った」かつ「月か太陽の片方が活性している」ときだけ使う
    //   1) ジョーカーを使ってよいとき：もう片方をジョーカーでそろえる
    //   2) 太陽が5個以上：太陽どうしを合成（出目の低い組から）
    //   3) 空きがあれば召喚 → 4) 埋まったら合成（太陽が4個以下なら太陽どうしは合成しない）→ 3) に戻る
    //   5) ジョーカーを使ってよいときだけ、ジョーカーでコピーして合成の組を作る
    function repairSimple(obs, needMoon, tag, relax, activation) {
      const b = obs.board;
      const f1 = nb => actDist(nb, needMoon);
      const cur = f1(b);
      if (cur === 0) return null;
      const sc = count(b, ST), mc = count(b, SA);
      const sunOk = sunActive(b), moonOk = !needMoon || moonActive(b);
      const full = !b.some(d => !d);
      // SPが少ない＝召喚lowSummons回分（5回分）のラインを切った（召喚できないときも含む）
      const low = !obs.legal.summon || obs.sp < costN(obs.summonCost, O.lowSummons);
      // ジョーカーを使ってよいのは「SPが少ない」かつ「月か太陽の片方が活性している」ときだけ
      const jokerOk = low && (sunOk || moonOk);
      const g2 = new Set(relax ? [] : [...protectedSuns(obs, b)]);
      const m = mainMoon(b); if (!relax && m && m.pips >= 4) for (const i of mainMoonCells(b, obs)) g2.add(i);
      // 召喚 → 合成の流れでは、ジョーカーどうしは合成しない
      const merges = obs.legal.acts.filter(a => a.result === 'merge' && !g2.has(a.from) && !g2.has(a.to) && !jokerPair(b, a) && !banned(b, a) && (!isGrowthPair(b, a) || (growthOkInRepair(activation) && !banned(b, a))));
      // 1) SPが少なく、片方が活性している：ジョーカーでもう片方をそろえる
      if (jokerOk) {
        let bc = null;
        for (const a of copyCands(obs)) {
          if (![ST, SA].includes(b[a.to].type)) continue;
          const v = f1(applyCopy(b, a));
          if (v < cur && (!bc || v < bc.v || (v === bc.v && b[a.from].pips < b[bc.a.from].pips))) bc = { a, v };
        }
        if (bc) return opAct(bc.a, obs, `${tag}：SPが少なく片方が活性しているので、ジョーカーで${b[bc.a.to].type === ST ? '太陽' : '月'}をそろえる`);
      }
      // 2) 太陽が5個以上：太陽どうしを合成（出目の低い組から）
      if (!sunOk && sc > STAR_KEEP) {
        let bs = null;
        for (const a of merges) if (b[a.from].type === ST && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
        if (bs) return opAct(bs, obs, `${tag}：太陽が${sc}個なので太陽どうしを合成`);
      }
      // 3) 空きがあれば召喚
      if (!full && obs.legal.summon) return opSummon(`${tag}：召喚`);
      // 4) 埋まっていれば（または召喚できなければ）合成：活性までの距離の期待値が下がるもの。太陽が4個以下なら太陽どうしは合成しない
      let bm = null;
      for (const a of merges) {
        if (b[a.from].type === ST && sc <= STAR_KEEP) continue;
        const r = distMerge(b, a, f1);
        if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
        const scv = r.e - r.p0;
        if (!bm || scv < bm.sc - 1e-9 || (Math.abs(scv - bm.sc) < 1e-9 && b[a.to].pips < b[bm.a.to].pips)) bm = { a, sc: scv };
      }
      if (bm) return opAct(bm.a, obs, `${tag}：合成`);
      // 期待値が下がる合成がなくても、埋まっていて召喚できるなら空きを作る合成（活性までの距離が悪くならないもの）
      if (full && obs.legal.summon) {
        let bz = null;
        for (const a of merges) {
          if (b[a.from].type === ST && sc <= STAR_KEEP) continue;
          if ([ST, SA].includes(b[a.from].type)) continue;
          const r = distMerge(b, a, f1);
          if (r.e > cur + 1e-9) continue;
          if (!bz || b[a.to].pips < b[bz.to].pips) bz = a;
        }
        if (bz) return opAct(bz, obs, `${tag}：埋まっているので合成して空ける`);
      }
      // 5) ジョーカーで合成の組を作る（ジョーカーを使ってよいときだけ）
      if (!jokerOk) return null;
      let bf = null;
      for (const a of copyCands(obs)) {
        if (g2.has(a.to)) continue;
        if (b[a.to].type === 'growth' && (!growthOkInRepair(activation) || (banPairs && banPairs.has('growth')))) continue;
        const r = distMerge(applyCopy(b, a), { from: a.from, to: a.to }, f1);
        if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
        if (!bf || r.e - r.p0 < bf.sc) bf = { a, sc: r.e - r.p0 };
      }
      return bf ? opAct(bf.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bf.a.to].type}${b[bf.a.to].pips}）`) : null;
    }
    // 立て直しの手がすべてないとき（守りを外す前）：
    //   ア) 月が活性していなくても、ジョーカー（守りのジョーカーも）で太陽だけ活性させる（太陽4か7個になるコピー）
    //   イ) それも無理なら、ジョーカーで守りのダイス以外（太陽・月・ジョーカー以外。自由枠を優先、次に成長）をコピーし、次の判断でその組を合成する
    const CORE = [SA, ST, 'growth', 'joker'];
    function repairFallback(obs, needMoon, tag, activation) {
      const b = obs.board;
      if (!O.repairJokerFallback || isActive(b, needMoon)) return null;
      // 前の判断で作った組があれば合成する
      if (S.fixPair) {
        const P = S.fixPair; S.fixPair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === P.from && x.to === P.to && b[x.to] && b[x.to].id === P.toId && b[x.from] && b[x.from].id === P.fromId);
        if (a && !banned(b, a)) return opAct(a, obs, `${tag}：ジョーカーで作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
      }
      const sc = count(b, ST);
      if (!SUN_OK.includes(sc)) {
        let bc = null;
        for (const a of copyCands(obs)) if (b[a.from].type === 'joker' && b[a.to].type === ST && SUN_OK.includes(count(applyCopy(b, a), ST)) && (!bc || b[a.from].pips < b[bc.from].pips)) bc = a;
        if (bc) return opAct(bc, obs, `${tag}：手がないので、ジョーカー${b[bc.from].pips}で太陽だけ活性させる`);
      }
      const g = guard(obs, b);
      const rank = t => (CORE.includes(t) ? 1 : 0);   // 自由枠を先に、次に成長
      let bp = null;
      for (const a of copyCands(obs)) {
        if (b[a.from].type !== 'joker' || g.has(a.to)) continue;
        const t = b[a.to].type;
        if (t === ST || t === SA || t === 'joker') continue;
        if (t === 'growth' && (!growthOkInRepair(activation) || (banPairs && banPairs.has('growth')))) continue;
        if (!bp || rank(t) < rank(b[bp.to].type) || (rank(t) === rank(b[bp.to].type) && b[a.to].pips < b[bp.to].pips)) bp = a;
      }
      if (!bp) return null;
      S.fixPair = { from: bp.from, to: bp.to, fromId: b[bp.from].id, toId: b[bp.to].id };
      return opAct(bp, obs, `${tag}：手がないので、ジョーカー${b[bp.from].pips}で${b[bp.to].type}${b[bp.to].pips}をコピーして組を作る（次に合成）`);
    }
    function repair(obs, needMoon, tag, urgent = true, relax = false, activation = false) {
      const r = repair0(obs, needMoon, tag, urgent, relax, activation);
      if (r || relax) return r;   // 守りを外した立て直しの後には入れない（守りを外す前に行う）
      return repairFallback(obs, needMoon, tag, activation);
    }
    function repair0(obs, needMoon, tag, urgent = true, relax = false, activation = false) {
      if (O.repairMode === 'simple' && !dangerNow) return repairSimple(obs, needMoon, tag, relax, activation);
      const b = obs.board;
      const f1 = nb => actDist(nb, needMoon);
      // 2手目にコピーで合わせられる分まで見る（「片方を召喚か合成で、もう片方をコピーで」）
      // コピーは2回まで先読み
      const f = (nb, depth = 2) => {
        let m = f1(nb); if (m === 0 || depth === 0) return m;
        for (const a of copiesOn(nb)) if ([ST, SA].includes(nb[a.to].type)) m = Math.min(m, f(applyCopy(nb, a), depth - 1));
        return m;
      };
      if (f1(b) === 0) return null;
      const copies = urgent ? copyCands(obs).filter(a => [ST, SA].includes(b[a.to].type)) : [];
      for (const a of copies) if (f1(applyCopy(b, a)) === 0) return opAct(a, obs, `${tag}：コピーで活性`);
      const cands = [];
      if (obs.legal.summon) { const r = distSummon(b, f); if (r) cands.push(Object.assign(r, { pr: 0, r: opSummon(`${tag}：召喚`) })); }
      // 守る太陽・主力の月・火力になっている月（出目4以上の太陽の隣の月）は崩さない。調整用ジョーカーは合成に使ってよい
      const g2 = new Set(relax ? [] : [...protectedSuns(obs, b)]);
      const m = mainMoon(b); if (!relax && m && m.pips >= 4) for (const i of mainMoonCells(b, obs)) g2.add(i);
      if (!relax && O.fpMoonGuard) b.forEach((d, i) => { if (d && d.type === SA && NB[i].some(j => b[j] && b[j].type === ST && b[j].pips >= 4)) g2.add(i); });
      for (const a of obs.legal.acts.filter(a => a.result === 'merge' && !g2.has(a.from) && !g2.has(a.to) && !banned(b, a) && (!isGrowthPair(b, a) || growthOkInRepair(activation))))
        cands.push(Object.assign(distMerge(b, a, f), { pr: b[a.from].type === SA ? 0.5 : 1, r: opAct(a, obs, `${tag}：合成`) }));
      for (const a of copies) { const v = f(applyCopy(b, a)); cands.push({ e: v, p0: v === 0 ? 1 : 0, pr: 2, r: opAct(a, obs, `${tag}：コピー`) }); }
      // 期待距離が下がるもの、または（悪くならずに）活性できる確率があるもの
      const good = cands.filter(c => c.e < f1(b) - 1e-9 || (c.e <= f1(b) + 1e-9 && c.p0 > 0));
      if (!good.length) {
        // 打てる手がないとき：ジョーカーで同じ出目のダイス（種類は問わない）をコピーして合成できる組を作る。
        // 次の判断で、その組の合成を含めて立て直しの手順を最初から探し直す
        if (!urgent) return null;
        let bf = null;
        for (const a of copyCands(obs)) {
          if (g2.has(a.to)) continue;                      // 守るダイスとは組にしない
          if (b[a.to].type === 'growth' && (!growthOkInRepair(activation) || (banPairs && banPairs.has('growth')))) continue; // 活性の手順では成長の組は2つ目の角まで作らない
          const nb = applyCopy(b, a);
          const r = distMerge(nb, { from: a.from, to: a.to }, f);
          if (!(r.e < f1(b) - 1e-9 || (r.e <= f1(b) + 1e-9 && r.p0 > 0))) continue;
          const sc = r.e - r.p0;
          if (!bf || sc < bf.sc) bf = { a, sc };
        }
        return bf ? opAct(bf.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bf.a.to].type}${b[bf.a.to].pips}）`) : null;
      }
      // ランダムな手（月どうしの合成→その他の合成・召喚）を先に、確定するコピーは最後に
      good.forEach(c => { c.score = c.e - c.p0; });
      good.sort((x, y) => (x.score - y.score) || (x.pr - y.pr));
      const best = good[0];
      if (best.pr === 2) { const alt = good.find(c => c.pr < 2 && c.score <= best.score + 1e-9); if (alt) return alt.r; }
      return good[0].r;
    }

    // 活性を切る（ナイトを受けるため）。確実に太陽の活性を崩せる操作
    function breakActive(obs) {
      const b = obs.board, sc = count(b, ST);
      if (!SUN_ALL.includes(sc)) return null;
      for (const a of copyCands(obs)) {
        const nb = applyCopy(b, a);
        if (!SUN_ALL.includes(count(nb, ST))) return opAct(a, obs, 'ナイトを受ける：活性を切る（コピー）');
      }
      const ps = protectedSuns(obs, b);
      for (const a of obs.legal.acts.filter(a => a.result === 'merge' && b[a.from].type === ST && !ps.has(a.from) && !ps.has(a.to))) {
        // 太陽−2、+1は1/5。4→2か3、7→5か6で必ず崩れる
        return opAct(a, obs, 'ナイトを受ける：活性を切る（太陽どうしを合成）');
      }
      if (obs.legal.summon) return opSummon('ナイトを受ける：活性を切る（召喚）'); // 確実ではない
      return null;
    }

    // ---------- より高い月への隣接づくり ----------
    // 最高火力の太陽が接している月より出目の高い月（出目4以上）があれば、その月の隣に太陽を作る
    function seekAdjacency(obs, g, tag, inBuild) {
      const b = obs.board;
      const m = mainMoon(b); if (!m || m.pips < 4) return null;
      const t = topSun(obs, b);
      let support = 0;
      if (t >= 0) for (const j of NB[t]) if (b[j] && b[j].type === SA) support = Math.max(support, b[j].pips);
      if (m.pips <= support) return null;
      // 隣に出目4以上の太陽がすでにいる最高出目の月があれば、それで足りている
      const targets = b.map((d, i) => (d && d.type === SA && d.pips === m.pips ? i : -1)).filter(i => i >= 0);
      if (targets.some(i => NB[i].some(j => b[j] && b[j].type === ST && b[j].pips >= 4))) return null;
      const adj = new Set(); for (const i of targets) for (const j of NB[i]) adj.add(j);
      const note = s => `${tag}：月${m.pips}の隣に太陽を作る（${s}）`;
      // ア) 隣のジョーカーで太陽をコピー（出目の高いものから）
      let bc = null;
      for (const a of copyCands(obs)) if (adj.has(a.from) && b[a.to].type === ST && (!bc || b[a.from].pips > b[bc.from].pips)) bc = a;
      if (bc) return opAct(bc, obs, note('コピー'));
      // イ) 隣が空いていれば召喚（空きマスのどこかに出るので、隣に出る確率は 隣の空き÷全部の空き）
      if ((inBuild ? canSummonBuild(obs) : obs.legal.summon) && [...adj].some(j => !b[j])) return opSummon(note('召喚'));
      // ウ) 隣のマスに向けて合成（1/5で太陽。出目の高い組から）
      let bm = null;
      for (const a of mergeCands(obs, g)) if (adj.has(a.to) && b[a.to].type !== SA && !isGrowthPair(b, a) && (!bm || b[a.to].pips > b[bm.to].pips)) bm = a;
      if (bm) return fixDir(opAct(bm, obs, note('合成')));
      // エ) 隣のマスの太陽以外を、別のマスへ合成して空ける
      for (const a of mergeCands(obs, g)) if (adj.has(a.from) && !adj.has(a.to) && b[a.from].type !== ST && b[a.from].type !== SA && !isGrowthPair(b, a)) return fixDir(opAct(a, obs, note('隣を空ける')));
      return null;
    }

    // ---------- SPの貯金（W3以降の作り込みだけ） ----------
    // 今の召喚コスト c から、あと5回召喚できる分（c + (c+10) + … + (c+40) = 5c + 100）を残す
    const costN = (c, n) => n * c + 5 * n * (n - 1);   // 今のコスト c から n 回召喚する合計（c + (c+10) + …）
    const reserve5 = obs => obs.wave >= 3 ? costN(obs.summonCost, O.keepSummons) : 0;
    // 出目上げを始める条件：召喚10回分（c + … + (c+90) = 10c + 450）のSPがある
    const need10 = obs => costN(obs.summonCost, O.startSummons);
    const canSummonBuild0 = obs => obs.legal.summon && obs.sp - obs.summonCost >= reserve5(Object.assign({}, obs, { summonCost: obs.summonCost + 10 }));
    // ヒステリシス：10回分たまったら使い始め、5回分を切るところまで続けて使う。切ったら、また10回分たまるまで召喚しない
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
      // 0) より高い月（特に月の星）への隣接づくり（最優先）。スイッチがあれば入れ替えで運ぶ
      if (urgency < 0.5) { const r = switchAdjacency(obs); if (r) return r; }
      if (urgency < 0.5) { const r = seekAdjacency(obs, g, tag, true); if (r) return r; }
      // 0.5) 直前にジョーカーで作った組があれば、それを合成する
      if (S.pair) {
        const P = S.pair; S.pair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === P.from && x.to === P.to && b[x.to].id === P.toId);
        if (a) return opAct(a, obs, `${tag}：作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
      }
      // 0.7) 同じ出目の「守るダイスと太陽」以外のダイスどうしを合成（成長どうし・ジョーカーどうしは除く。出目の低い組から）
      if (O.freeMerge) {
        let bf = null;
        for (const a of mergeCands(obs, g)) {
          if (b[a.from].type === ST || b[a.to].type === ST) continue;
          if (isGrowthPair(b, a) || jokerPair(b, a)) continue;
          if ((FIRE || FREE === 'sand' || FREE === 'blessdice') && isFreePair(b, a)) continue; // 撃つ自由枠のペアは取っておく
          if (!bf || b[a.to].pips < b[bf.to].pips) bf = a;
        }
        if (bf) return opAct(bf, obs, `${tag}：守り・太陽以外の${b[bf.to].type}${b[bf.to].pips}どうしを合成`);
      }
      // 1) 召喚：期待値が下がらなければ（活性が崩れる心配が小さいうちは）出す。W3以降は5回分のSPを残す
      if (canSummonBuild(obs)) {
        const e = expSummon(obs, b, ev);
        if (e != null && e - base > -0.5) return opSummon(`${tag}：召喚`);
      }
      // 1.5) 成長のコピー（人のログで一番多い使い方）
      if (O.growthFirst) {
        let bg = null;
        for (const a of copyCands(obs)) if (!g.has(a.from) && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
        if (bg) return opAct(bg, obs, `${tag}：コピー→成長${b[bg.to].pips}`);
      }
      // 2) 合成：盤面が埋まっているとき。ただし評価が大きく上がる合成（隣接づくりなど）はいつでも
      //    W1〜W2は盤面が埋まってからだけ（評価が大きく上がる合成も待つ）
      let best = null;
      for (const a of mergeCands(obs, g)) {
        if (early && b[a.from].type === ST) continue; // W1〜W2は活性している太陽に触らない
        if (isGrowthPair(b, a)) continue;               // 出目上げ・盤面展開では成長どうしは合成しない
        if (O.jokerLast && jokerPair(b, a)) continue;   // ジョーカーどうしは最後（下の 5）
        const e = expMerge(obs, b, a, ev) - base;
        if (e > 0 && (full || (!early && e >= 5)) && (!best || e > best.e)) best = { a, e };
      }
      // 3) コピー：主力の月の隣のジョーカーを太陽に／成長のコピー（出目の高いジョーカー）
      //    月へのコピーは、最高火力の太陽の隣の月が強くなるときだけ（それ以外は月の個数を崩すだけ）
      //    W1〜W2は太陽を作るためにジョーカーを使わない
      const ts = topSun(obs, b);
      const supPips = ts < 0 ? 0 : Math.max(0, ...NB[ts].map(j => (b[j] && b[j].type === SA ? b[j].pips : 0)));
      let bestC = null;
      for (const a of copyCands(obs)) {
        if (g.has(a.from)) continue; // 調整用ジョーカーは使わない
        const tt = b[a.to].type;
        if (![ST, SA, 'growth'].includes(tt)) continue;
        if (early && tt === ST) continue;
        if (tt === SA && !(ts >= 0 && NB[ts].includes(a.from) && b[a.from].pips >= 4 && b[a.from].pips > supPips)) continue;
        const e = ev(applyCopy(b, a)) - base;
        if (e > 0 && (!bestC || e > bestC.e)) bestC = { a, e };
      }
      // 合成を優先。ただしコピーの方が明らかに良い（2倍超）ならコピー
      if (bestC && (!best || bestC.e > 2 * best.e)) return opAct(bestC.a, obs, `${tag}：コピー→${b[bestC.a.to].type}（評価+${bestC.e.toFixed(1)}）`);
      if (best) return opAct(best.a, obs, `${tag}：合成（評価+${best.e.toFixed(1)}）`);
      // 4) 良い手がないとき：
      //   ア)（'merge'/'both'のみ・試験用）空きマスがあっても評価が上がる合成をする
      //   イ) 盤面が埋まっていれば、ジョーカーで同じ出目のダイス（種類は問わない）をコピーして合成の組を作る。
      //       次の判断で 0.5) がその組を合成する
      const PF = O.pairFallback === true ? 'copy' : O.pairFallback;
      if (PF === 'merge' || PF === 'both') {
        let bm = null;
        for (const a of mergeCands(obs, g)) {
          if (early && b[a.from].type === ST) continue;
          if (isGrowthPair(b, a)) continue;
          const e = expMerge(obs, b, a, ev) - base;
          if (e > 0 && (!bm || e > bm.e)) bm = { a, e };
        }
        if (bm) return opAct(bm.a, obs, `${tag}：合成（評価+${bm.e.toFixed(1)}）`);
      }
      const pfOk = (!O.pairOnlyFull || full) && urgency <= O.pairMaxUrg;
      if (pfOk && (PF === 'copy' || PF === 'both')) {
        let bp = null, bpm = null;
        for (const a of copyCands(obs)) {
          if (g.has(a.to)) continue;                       // 守るダイスとは組にしない
          if (g.has(a.from) && !O.pairUseReserved) continue; // 調整用ジョーカーは（設定しない限り）使わない
          if (early && b[a.to].type === ST) continue;
          if (b[a.to].type === 'growth') continue;         // 成長どうしの組は作らない（成長のコピーだけなら 1.5 で行う）
          const e = expMerge(obs, applyCopy(b, a), { from: a.from, to: a.to }, ev) - base;
          if (O.pairPreferMoon && b[a.to].type === SA && (!bpm || e > bpm.e)) bpm = { a, e };   // 守りでない月を優先
          if (e > 0 && (!bp || e > bp.e)) bp = { a, e };
        }
        if (bpm) bp = bpm;
        if (bp) S.pair = { from: bp.a.from, to: bp.a.to, toId: obs.board[bp.a.to].id };
        if (bp) return opAct(bp.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bp.a.to].type}${b[bp.a.to].pips}）`);
      }
      // 5) ジョーカーどうしの合成しか残っていないとき：片方は残し、もう片方で守るダイス以外をコピーして合成する。
      //    コピーできるダイスがなければ、ジョーカーどうしを合成する（盤面が埋まっているときだけ）
      if (O.jokerLast && full) {
        const jp = obs.legal.acts.filter(a => a.result === 'merge' && jokerPair(b, a));
        if (jp.length) {
          const inPair = new Set(); for (const a of jp) { inPair.add(a.from); inPair.add(a.to); }
          let bc = null;
          for (const a of copyCands(obs)) {
            if (!inPair.has(a.from) || g.has(a.to)) continue;
            const tt = b[a.to].type;
            if (tt === 'growth' || (early && tt === ST)) continue; // 成長どうしの組は作らない
            const e = expMerge(obs, applyCopy(b, a), { from: a.from, to: a.to }, ev) - base;
            if (!bc || e > bc.e) bc = { a, e };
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

    // W1〜W2：盤面を広げる。埋まるまでは召喚だけ、埋まってから合成（太陽には触らない・ジョーカーで太陽を作らない）
    function expand(obs, tag) {
      // ジョーカーは成長をコピーできるなら全部コピーする（調整用も含む。出目の高いジョーカーから）
      if (O.w12GrowthCopy) {
        let bg = null;
        for (const a of copyCands(obs)) if (obs.board[a.to].type === 'growth' && obs.board[a.to].pips < 7 && (!bg || obs.board[a.from].pips > obs.board[bg.from].pips)) bg = a;
        if (bg) return opAct(bg, obs, `${tag}：ジョーカーで成長${obs.board[bg.to].pips}をコピー`);
      }
      const full = !obs.board.some(d => !d);
      if (!full) return obs.legal.summon ? opSummon(`${tag}：召喚`) : null;
      return build(obs, tag, 0);
    }

    // ---------- 火力の判定（W5以降） ----------
    // 毎回の観測で、雑魚のHPの減り（倒した雑魚は残りHPを全部）と、新しく出てきた雑魚を数える
    function track(obs) {
      if (obs.wave !== S.wave) return; // 切り替わりは decideInner で
      const now = new Map();
      for (const e of obs.enemies) if (!e.bossLike) {
        now.set(e.id, e.hp);
        if (!S.seen.has(e.id)) S.seen.add(e.id);
      }
      if (obs.phase === 'wave' && S.frozenWave === obs.wave && S.prevT != null) {
        // 活性して止めている間だけ、火力の実測に入れる（ゴールした雑魚がいた区間は入れない）
        if (obs.life === S.prevLife) {
          let d = 0;
          for (const [id, hp] of S.prevHp) { const h = now.get(id); d += h == null ? hp : Math.max(0, hp - h); }
          S.cap.dmg += d; S.cap.time += obs.t - S.prevT;
        }
      }
      S.prevHp = now; S.prevT = obs.t; S.prevLife = obs.life;
    }
    // 次のウェーブを今の盤面で耐えられるか
    //   実測の火力（止めている間の、1秒あたりに削ったHP）と、
    //   必要な火力（次のウェーブ終盤の雑魚1体のHP × このウェーブの1秒あたりの到着数 × 係数）を比べる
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
      if (obs.wave < O.starPuWave) return null;
      if (FREE === 'crack' && lv(obs, 'crack') < 5 && ok('crack') && obs.wave >= 3) return 'crack'; // 亀裂はPUで倍率が約3倍変わる
      if (lv(obs, ST) < 3 && ok(ST)) return ST;
      // PUで攻撃力が大きく上がる恒星（シリウス：PUごと+100）は、先にLv5まで
      if (O.starPuFirst && STAR_PU_FIRST.includes(ST) && lv(obs, ST) < 5 && ok(ST)) return ST;
      // 月・太陽をLv5まで：出目4以上の月に出目 puAdjSun 以上の太陽が隣接し、太陽も月も活性しているときだけ
      const puPair = !O.puAdjSun || (isActive(b, true) && b.some((d, i) => d && d.type === SA && d.pips >= 4 && NB[i].some(j => b[j] && b[j].type === ST && b[j].pips >= O.puAdjSun)));
      if (m && m.pips >= 4 && puPair) {
        if (lv(obs, SA) < 5 && ok(SA)) return SA;
        if (lv(obs, ST) < 5 && ok(ST)) return ST;
      }
      // 自由枠：盾・吹雪は W4 の終わり（ボス戦以降）から、SPが余っていれば（召喚5回分を残して）目標Lvまで
      const w4End = obs.wave >= 5 || (obs.wave === 4 && obs.phase !== 'wave');
      if (w4End) for (const t of DECK) {
        const goal = (O.freePuGoal || {})[t]; if (!goal) continue;
        if (lv(obs, t) < goal && ok(t) && obs.sp - cost(t) >= costN(obs.summonCost, O.keepSummons)) return t;
      }
      if (m && m.pips >= 4)
        for (const t of DECK) if (![SA, ST, 'growth', 'joker'].includes(t) && lv(obs, t) < 5 && ok(t) && obs.sp > 5000) return t;
      return null;
    }

    // ---------- 判断 ----------
    // 何もしないときは理由をメモに出す（同じ理由が続く間は1回だけ）
    function idle(reason) {
      if (S.idleReason === reason) return null;
      S.idleReason = reason;
      return { ops: [], note: reason };
    }
    function pu(o, reserve = 0) {
      const t = powerUp(o, reserve);
      return t ? { ops: [{ op: 'powerUp', type: t }], more: true, note: `PU ${t}` } : null;
    }

    // 危ない場面の立て直し：ふつうの立て直しがなければ、守り（守る太陽・主力の月）を外してもう一度探す
    //   危ない場面＝ボス戦（わざと受けるナイト以外）／通常ウェーブで先頭が2つ目の角（8.5）を越えた
    function repairDanger(obs, needMoon, tag, activation = false) {
      dangerNow = !!O.simpleDangerOld;
      try { return repair(obs, needMoon, tag, true, false, activation) || (O.dangerRelax ? repair(obs, needMoon, tag + '（守りを外す）', true, true, activation) : null); }
      finally { dangerNow = false; }
    }
    // ナイトの変換後の立て直し
    //   変換で月の星が出ている：何としてでも活性させる（危ない場面の立て直し、禁止なし）
    //   1回目の変換：ユーザーの手順で、成長どうし・ジョーカーどうしの合成は禁止
    //   2回目以降の変換：ライフが3なら成長どうし・ジョーカーどうしの合成は禁止（立て直しは危ない場面のもの）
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
    // SPを貯めていて動かさないとき（召喚10回分待ち・停止中）：太陽が活性していなければ
    //   ア) 太陽が5個以上で、守る太陽以外の太陽どうしの組があれば合成（出目の低い組から）
    //   イ) 出目1・2のジョーカー1個のコピーで太陽が活性するならコピー
    function sunWaitFix(obs) {
      if (!O.sunWaitFix) return null;
      const b = obs.board, sc = count(b, ST);
      if (SUN_OK.includes(sc)) return null;
      if (sc > STAR_T) {
        const ps = protectedSuns(obs, b);
        let bs = null;
        for (const a of obs.legal.acts) if (a.result === 'merge' && b[a.from].type === ST && !ps.has(a.from) && !ps.has(a.to) && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
        if (bs) return opAct(bs, obs, `SP待ち：太陽が${sc}個なので守る太陽以外の太陽どうしを合成`);
      }
      let bc = null;
      for (const a of copyCands(obs)) if (b[a.from].pips <= 2 && b[a.to].type === ST && SUN_OK.includes(count(applyCopy(b, a), ST)) && (!bc || b[a.from].pips < b[bc.from].pips)) bc = a;
      return bc ? opAct(bc, obs, `SP待ち：ジョーカー${b[bc.from].pips}で太陽をコピーして活性`) : null;
    }
    // 月の星がないとき：出目4以上のジョーカーは成長をコピーする（危ない場面以外はいつでも）
    function highJokerGrowthCopy(obs, moonStar) {
      if (!O.highJokerGrowth || moonStar) return null;
      const b = obs.board;
      let bg = null;
      for (const a of copyCands(obs)) if (b[a.from].pips >= O.highJokerGrowth && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
      return bg ? opAct(bg, obs, `ジョーカー${b[bg.from].pips}で成長をコピー（月の星なし）`) : null;
    }

    // 調整用ジョーカー（守るダイスの活性用）も、先頭がレーンの真ん中の手前なら、出目 reservedGrowth 以上の成長をコピーする
    function reservedGrowthCopy(obs) {
      if (!O.reservedGrowth) return null;
      const b = obs.board, res = reservedJokers(b, O.keepJokers, null);
      let bg = null;
      for (const a of copyCands(obs)) if (res.has(a.from) && b[a.from].pips >= O.reservedGrowth && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
      return bg ? opAct(bg, obs, `調整用のジョーカー${b[bg.from].pips}で成長をコピー（先頭が真ん中の手前）`) : null;
    }
    // W6まで：太陽が7個あり、召喚5回分のSPがあり、先頭のモンスターがレーンの真ん中まで行っておらず、それでも打つ手がないなら、
    //   守りでない同じ出目の太陽どうしを合成する（出目の低い組から）
    function sun7Merge(obs) {
      if (!O.sun7MergeWave || obs.over || obs.phase !== 'wave' || obs.wave > O.sun7MergeWave) return null;
      const b = obs.board;
      if (count(b, ST) !== SUN_MAX) return null;
      if (obs.sp < costN(obs.summonCost, O.sun7Summons)) return null;
      const front = obs.enemies.find(e => e.kind !== 'boss');
      if (front && front.pos >= O.prepLine) return null;
      const ps = protectedSuns(obs, b);
      let bs = null;
      for (const a of obs.legal.acts) if (a.result === 'merge' && b[a.from].type === ST && b[a.to].type === ST && !ps.has(a.from) && !ps.has(a.to) && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
      return bs ? opAct(bs, obs, `待機中：太陽が7個なので守りでない太陽${b[bs.to].pips}どうしを合成`) : null;
    }
    // 何も打つ手がないとき、太陽が活性していなければ（通常ウェーブ・sunIdleFromWave以降）。太陽がそろった（4か7個）ところで止める
    //   ア) 盤面が空いていれば1個ずつ召喚
    //   イ) 太陽が5個以上：守りでない太陽どうしを合成（出目の低い組から）
    //   ウ) 太陽が3個以下：太陽以外の、守りでないダイスどうしを合成（出目の低い組から）
    function sunIdleFix(obs) {
      if (!O.sunIdleFix || obs.over || obs.phase !== 'wave' || obs.wave < O.sunIdleFromWave) return null;
      const b = obs.board, sc = count(b, ST);
      if (SUN_OK.includes(sc)) return null;
      if (b.some(d => !d)) return obs.legal.summon ? opSummon(`打つ手なし：太陽が${sc}個で活性していないので召喚`) : null;
      if (sc > STAR_T) {
        const ps = protectedSuns(obs, b);
        let bs = null;
        for (const a of obs.legal.acts) if (a.result === 'merge' && b[a.from].type === ST && b[a.to].type === ST && !ps.has(a.from) && !ps.has(a.to) && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
        return bs ? opAct(bs, obs, `打つ手なし：太陽が${sc}個なので守りでない太陽${b[bs.to].pips}どうしを合成`) : null;
      }
      if (sc < STAR_T) {
        const g = guard(obs, b);
        let bm = null;
        for (const a of mergeCands(obs, g)) if (b[a.from].type !== ST && b[a.to].type !== ST && (!bm || b[a.to].pips < b[bm.to].pips)) bm = a;
        return bm ? opAct(bm, obs, `打つ手なし：太陽が${sc}個なので${b[bm.to].type}${b[bm.to].pips}どうしを合成（太陽を出す）`) : null;
      }
      return null;
    }
    // W1〜W2：SPに余裕がなく放置しているとき、太陽が活性していなければ合成だけで太陽をそろえる（召喚はしない）。
    //   太陽が活性（1・4・7個）したら止める
    //   ア) 太陽が3個以下：盤面の自由枠どうし・月どうしを合成（出目の低い組から）
    //   イ) 太陽が5個以上：太陽どうしを合成（出目の低い組から）
    function w12SpFix(obs, tag) {
      if (!O.w12SpFix) return null;
      const b = obs.board, sc = count(b, ST);
      if (SUN_ALL.includes(sc)) return null;
      const g = guard(obs, b);
      let bm = null;
      for (const a of mergeCands(obs, g)) {
        const t = b[a.from].type;
        if (b[a.to].type !== t) continue;
        if (sc < STAR_T ? !(t === SA || !CORE.includes(t)) : t !== ST) continue;
        if (!bm || b[a.to].pips < b[bm.to].pips) bm = a;
      }
      if (!bm) return null;
      const t = b[bm.to].type, nm = t === SA ? '月' : t === ST ? '太陽' : t;
      return opAct(bm, obs, `${tag}：SPに余裕がないので、太陽が${sc}個のうちに${nm}${b[bm.to].pips}どうしを合成（召喚はしない）`);
    }

    // W1（1個で活性しない恒星）：盤面が埋まっていれば、恒星以外どうしを合成して空ける（出目の低い組から）
    function w1Fold(obs) {
      const b = obs.board; if (b.some(d => !d)) return null;
      let bm = null;
      for (const a of obs.legal.acts) if (a.result === 'merge' && b[a.from].type !== ST && b[a.to].type !== ST && (!bm || b[a.to].pips < b[bm.to].pips)) bm = a;
      return bm ? opAct(bm, obs, `W1：恒星を${STAR_T}個にするため、${b[bm.to].type}${b[bm.to].pips}どうしを合成して空ける`) : null;
    }
    // ---------- 暗殺対面 ----------
    // 太陽の活性：エンジンの状態。太陽1個はW1〜W2だけ数える（asnSunOneEarly）
    function asnSunOn(obs) {
      const b = obs.board, sc = count(b, ST);
      if (sc === 1) { const ea = engineActive(b, ST); return !!(O.asnSunOneEarly && obs.wave <= 2 && (ea == null ? SUN_ALL.includes(1) : ea)); }
      return sunActive(b);
    }
    const SUN_GOAL = SUN_OK.filter(n => n > 1).length ? SUN_OK.filter(n => n > 1) : [4];
    const asnDist = nb => { const c = count(nb, ST); return SUN_OK.includes(c) ? 0 : dist(c, SUN_GOAL); };
    const hasBounty = d => !!(d && d.bounty > 0);
    // 暗殺を避ける（対象マス cell）
    function asnDodge(obs, cell, late, sunOn) {
      const b = obs.board, d = b[cell], sc = count(b, ST);
      if (!d || d.type === ST) return null;
      if (d.type === 'joker') {
        const cps = copyCands(obs).filter(a => a.from === cell);
        const pick = f => cps.filter(f).sort((x, y) => b[y.to].pips - b[x.to].pips || x.to - y.to)[0] || null;
        const isT = (a, t) => b[a.to].type === t;
        let a = null;
        if (sc === 2 || sc === 3) a = pick(x => isT(x, ST));
        else if (sc === 1 || sc === 4) a = pick(x => !isT(x, SA) && !isT(x, ST)) || (sc === 1 ? pick(x => isT(x, ST)) : null);
        else a = (SUN_OK.includes(sc + 1) ? pick(x => isT(x, ST)) : null) || pick(x => !isT(x, SA) && !isT(x, ST)) || pick(x => !isT(x, SA));
        if (a) return fixDir(opAct(a, obs, `暗殺対面：ジョーカーに暗殺。${b[a.to].type}${b[a.to].pips}をコピーして避ける（太陽${sc}個）`));
        const m = obs.legal.acts.find(x => x.from === cell && x.result === 'merge');
        return m ? fixDir(opAct(m, obs, '暗殺対面：ジョーカーに暗殺。ジョーカーどうしを合成して避ける')) : null;
      }
      let ok;
      if (!late) ok = obs.sp >= costN(obs.summonCost, 2) || b.some(j => j && j.type === 'joker' && b.some(s => s && s.type === ST && s.pips === j.pips));
      else ok = !sunOn;
      if (!ok) return null;
      const cand = obs.legal.acts.filter(x => x.from === cell && x.result === 'merge' && b[x.to].type === d.type && (late || !hasBounty(b[x.to])))
        .sort((x, y) => cellRank(x.to) - cellRank(y.to));
      return cand.length ? fixDir(opAct(cand[0], obs, `暗殺対面：${d.type}${d.pips}に暗殺。同じ種類へ合成して避ける${late ? '（懸賞金の縛りなし）' : ''}`)) : null;
    }
    function asnDecide(obs) {
      if (obs.over) return null;
      const b = obs.board;
      const fpos = obs.front ? obs.front.pos : 0;
      const late = fpos >= O.asnCorner;
      const sunOn = asnSunOn(obs);
      // 1. 暗殺が飛んできた
      const pend = (obs.pending || []).filter(p => p.kind === 'assassin' && p.cells && p.cells.length).sort((x, y) => x.in - y.in);
      for (const p of pend) {
        const cell = p.cells[0], d = b[cell]; if (!d) continue;
        const key = cell + ':' + Math.round((obs.t + p.in) * 10);
        if (S.asnDone.has(key) && S.asnDone.get(key) !== d.id) continue;   // もう避けた（対象のダイスが変わった）
        const r = asnDodge(obs, cell, late, sunOn);
        if (r) { S.asnDone.set(key, d.id); return r; }
      }
      // 2. 太陽が活性していれば止める
      if (sunOn) return (O.asnPu ? pu(obs) : null) || idle('暗殺対面：太陽が活性しているので止める');
      // 3. 召喚して活性を狙う
      if (obs.legal.summon) return opSummon('暗殺対面：太陽が活性していないので召喚');
      // 4. 召喚できない：ジョーカーで太陽をコピー → ジョーカー・成長以外のダイスどうしを合成（2つ目の角の手前は、相手の盤面に暗殺がないときだけ・懸賞金の付いていないダイスだけ）
      const oppAsn = !!(obs.opponent && obs.opponent.board && obs.opponent.board.some(x => x && x.type === 'assassin'));
      const freeOk = i => late || !hasBounty(b[i]);
      const cur = asnDist(b);
      if (late || !oppAsn) {
        let bc = null;
        for (const a of copyCands(obs)) {
          if (b[a.from].type !== 'joker' || b[a.to].type !== ST || !freeOk(a.from)) continue;
          const v = asnDist(applyCopy(b, a));
          if (v < cur && (!bc || v < bc.v || (v === bc.v && b[a.from].pips < b[bc.a.from].pips))) bc = { a, v };
        }
        if (bc) return opAct(bc.a, obs, `暗殺対面：ジョーカー${b[bc.a.from].pips}で太陽をコピー${late ? '（2つ目の角を越えた）' : ''}`);
        let bm = null;
        for (const a of obs.legal.acts) {
          if (a.result !== 'merge' || !freeOk(a.from) || !freeOk(a.to)) continue;
          const t = b[a.from].type;
          if (t === 'joker' || t === 'growth' || b[a.to].type === 'joker' || b[a.to].type === 'growth') continue;
          const r = distMerge(b, a, asnDist);
          if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
          const sc = r.e - r.p0;
          if (!bm || sc < bm.sc - 1e-9 || (Math.abs(sc - bm.sc) < 1e-9 && b[a.to].pips < b[bm.a.to].pips)) bm = { a, sc };
        }
        if (bm) return opAct(bm.a, obs, `暗殺対面：${b[bm.a.to].type}${b[bm.a.to].pips}どうしを合成して太陽を狙う${late ? '（2つ目の角を越えた）' : ''}`);
      }
      if (late) {
        // ジョーカーでほかのダイスをコピーして合成の組を作る（次の判断で上の合成が拾う）
        let bf = null;
        for (const a of copyCands(obs)) {
          if (b[a.from].type !== 'joker') continue;
          const t = b[a.to].type; if (t === 'growth' || t === SA) continue;
          const r = distMerge(applyCopy(b, a), { from: a.from, to: a.to }, asnDist);
          if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
          if (!bf || r.e - r.p0 < bf.sc) bf = { a, sc: r.e - r.p0 };
        }
        if (bf) return opAct(bf.a, obs, `暗殺対面：ジョーカーで${b[bf.a.to].type}${b[bf.a.to].pips}をコピーして合成の組を作る`);
        const jj = obs.legal.acts.find(a => a.result === 'merge' && jokerPair(b, a));
        if (jj) return opAct(jj, obs, '暗殺対面：ジョーカーどうしを合成して太陽を狙う');
      }
      return idle(late ? '暗殺対面：活性の手がない' : oppAsn ? '暗殺対面：召喚できない（相手の盤面に暗殺があるので動かない）' : '暗殺対面：召喚できない（打つ手なし）');
    }

    // =====================================================================
    // 自由枠（0.2.0〜）。資料「自由枠ダイス_理解資料」の型ごとの部品
    //   合成で撃つ：ロイヤル・沈黙・転移・咲夜（妨害の連打）／砂（ボス出現の演出中）／祝福のダイス（ペアは早めに合成）
    //   置いて効く：死・盾・フロー・砂・吹雪・雪玉・スコープ・光の剣・亀裂・ほかの衛星（守る個数と置き場所）
    //   盤面をいじる：スイッチ（恒星を衛星の隣へ・暗殺をよける）・養分（主力の衛星・恒星の出目+1）
    //   時間で変わる：壊れた成長（成長と同じく育つものとして数える）・ランダム成長（出目5以上は素材に）
    // =====================================================================
    const FREE = O.freeType || DECK.find(t => ![ST, SA, 'growth', 'joker'].includes(t)) || null;
    const FIRE_TYPES = ['royal', 'silence', 'transfer', 'ax_sakuya'];
    const FIRE = !!(FREE && O.freeFire && FIRE_TYPES.includes(FREE));
    const FN = FREE ? ((INFO[FREE] && INFO[FREE].name) || FREE) : '';
    const TL = ctx.info.trackLength || 12;
    // 置いて効く自由枠：盤面に残す個数（守る）
    const KEEP_FREE = Object.assign({ shield: 1, death: 1, flow: 1, sand: 1, blizzard: 0, snowball: 1, scope: 1, lightsword: 1, crack: 1,
      moon: 0, ax_comet: 0, bloodmoon: 0, ax_whitehole: 0 }, O.keepFree || {});
    const isFreePair = (b, a) => a.result === 'merge' && b[a.from] && b[a.to] && b[a.from].type === FREE && b[a.to].type === FREE;
    // 守る自由枠のマス（置いて効くもの）。死は衛星の隣、スコープは恒星の隣、光の剣は天上の剣、ほかは出目の高いもの
    function freeKeepCells(b) {
      const n = FREE ? (KEEP_FREE[FREE] || 0) : 0; if (!n) return [];
      const score = i => {
        const d = b[i]; let s = d.pips;
        if (FREE === 'death') s += 10 * Math.max(0, ...NB[i].map(j => (b[j] && b[j].type === SA ? b[j].pips : 0)));
        if (FREE === 'scope') s += 10 * Math.max(0, ...NB[i].map(j => (b[j] && b[j].type === ST ? b[j].pips : 0)));
        if (FREE === 'lightsword' && (d.celestial || (d.state && d.state.celestial))) s += 100;
        return s;
      };
      return b.map((d, i) => (d && d.type === FREE && !d.sealed ? i : -1)).filter(i => i >= 0).sort((x, y) => score(y) - score(x)).slice(0, n);
    }
    // 相手の先頭の位置の記録（月太陽ロイヤル基本AIと同じ判定）
    function trackOpp(obs) {
      const opp = obs.opponent;
      if (opp && obs.phase === 'wave' && opp.phase === 'wave' && obs.timeLeft != null) {
        S.fHist.push({ t: obs.t, pos: opp.front ? opp.front.progress * TL : 0 });
        while (S.fHist.length && S.fHist[0].t < obs.t - O.dWindow) S.fHist.shift();
      } else if (obs.phase !== 'wave') S.fHist = [];
    }
    // D＝(相手の先頭からゴールまで)−(残り秒×先頭の移動平均の速さ)。D≥0 なら打つ（相手がこのウェーブを止められている）
    function oppCheck(obs) {
      const opp = obs.opponent;
      if (!opp) return { ok: !!O.fireInPractice, txt: '' };
      if (obs.t - S.waveT0 < O.dSkip) return { ok: false };
      const pos = opp.front ? opp.front.progress * TL : 0;
      if (opp.front && pos > O.stopPastPos) return { ok: false };
      if (opp.phase !== 'wave' || S.fHist.length < 2) return { ok: false };
      const h0 = S.fHist[0], h1 = S.fHist[S.fHist.length - 1];
      const v = (h1.pos - h0.pos) / Math.max(1e-6, h1.t - h0.t);
      const D = (TL - pos) - obs.timeLeft * v;
      const R = (TL - pos) - obs.timeLeft * O.normalSpeed;
      const txt = `D=${D.toFixed(1)} R=${R.toFixed(1)}`;
      if (D < 0) return { ok: false, txt };
      if (O.reachCheck && R > 0 && S.firedWave !== obs.wave) return { ok: false, txt };
      return { ok: true, txt };
    }
    const fireStopLine = obs => obs.sp - obs.summonCost < costN(obs.summonCost + 10, O.fireStopSummons);
    // 合成で撃つ自由枠の連打（月太陽ロイヤル基本AIのロイヤル攻撃と同じ手順）
    function freeAttack(obs, needMoon, tag) {
      if (!FIRE) return null;
      const R = S.fire, b = obs.board, tl = obs.timeLeft;
      if (R.wave !== obs.wave) { R.wave = obs.wave; R.started = false; R.stopped = false; R.gaveUp = false; }
      if (R.stopped || R.gaveUp || obs.phase !== 'wave' || tl == null || obs.wave < O.fireFromWave) return null;
      if (tsumi(obs, b)) return null;
      if (!R.started) {
        if (tl > O.fireStartMax || tl < O.fireStartMin) return null;
        if (obs.sp < costN(obs.summonCost, O.fireStartSummons)) return null;
      } else if (fireStopLine(obs)) { R.stopped = true; ctx.log(`W${obs.wave}：召喚${O.fireStopSummons}回分のSPに差し掛かったので${FN}をやめる`); return null; }
      if (obs.wave >= 4 && tl <= O.activateLeft) return null;
      if (!isActive(obs.board, needMoon)) return null;
      const front = obs.enemies.find(e => e.kind !== 'boss');
      if (front && front.pos >= O.prepLine) return null;   // 自分のレーンが危なければ撃たない
      const opp0 = obs.opponent;
      if (!R.started && opp0 && opp0.front && opp0.front.progress * TL > O.oppFrontLine) return null;
      const oc = oppCheck(obs); if (!oc.ok) return null;
      const g = guard(obs, b);
      const note = s => `${FN}（${tag}）：${s}${oc.txt ? `（${oc.txt}）` : ''}`;
      const begin = () => { S.firedWave = obs.wave; if (!R.started) { R.started = true; ctx.log(`W${obs.wave} 残り${tl.toFixed(0)}秒：${FN}を撃ち始める（${tag}${oc.txt ? ' ' + oc.txt : ''}）`); } };
      const freeCopy = useReserved => {
        let bc = null;
        for (const a of copyCands(obs)) {
          if (b[a.from].type !== 'joker' || b[a.to].type !== FREE || g.has(a.from) !== useReserved) continue;
          if (!bc || (useReserved ? b[a.from].pips > b[bc.from].pips : b[a.to].pips > b[bc.to].pips)) bc = a;
        }
        return bc;
      };
      let a = freeCopy(false);
      if (a) { begin(); return opAct(a, obs, note(`ジョーカー${b[a.from].pips}で${FN}をコピー`)); }
      const pairs = freePairs(obs);
      if (pairs.length) { begin(); return fixDir(opAct(pairs[0], obs, note(`${FN}${b[pairs[0].from].pips}のペアを合成`))); }
      if (b.some(d => !d)) { if (!obs.legal.summon) return null; begin(); return opSummon(note('召喚')); }
      a = freeCopy(true);
      if (a) { begin(); return opAct(a, obs, note(`守りのジョーカー${b[a.from].pips}で${FN}をコピー`)); }
      let bm = null;
      for (const x of mergeCands(obs, g)) if (b[x.from].type === SA && b[x.to].type === SA && (!bm || b[x.to].pips < b[bm.to].pips)) bm = x;
      if (bm && SAT_FOLD_OK(b, bm)) { begin(); return opAct(bm, obs, note(`守り以外の衛星${b[bm.to].pips}どうしを合成`)); }
      R.gaveUp = true; ctx.log(`W${obs.wave}：${FN}の手がないので、このウェーブは諦める`);
      return null;
    }
    // 衛星どうしを合成しても衛星の活性が崩れないか（崩れるなら使わない）
    const SAT_FOLD_OK = (b, a) => { const nb = clone(b); nb[a.from] = null; nb[a.to] = { type: 'x', pips: b[a.to].pips + 1 }; return satOK(nb).includes(count(nb, SA)) || !moonActive(b); };
    // 自由枠のペア：高い出目から。転移はボス転移を含むペアを先に
    function freePairs(obs) {
      const b = obs.board, bt = i => !!(b[i].bossTransfer || (b[i].state && b[i].state.bossTransfer));
      return obs.legal.acts.filter(a => isFreePair(b, a)).sort((p, q) => (FREE === 'transfer' ? (bt(q.from) || bt(q.to)) - (bt(p.from) || bt(p.to)) : 0) || b[q.from].pips - b[p.from].pips);
    }
    // 撃つためにPUで使わずに残すSP
    function fireReserve(obs) {
      const R = S.fire;
      if (!FIRE || obs.phase !== 'wave' || obs.wave < O.fireFromWave || (R.wave === obs.wave && (R.stopped || R.gaveUp))) return 0;
      if (R.wave === obs.wave && R.started) return obs.summonCost + costN(obs.summonCost + 10, O.fireStopSummons);
      if (obs.timeLeft != null && obs.timeLeft < O.fireStartMin) return 0;
      return costN(obs.summonCost, O.fireStartSummons);
    }
    // どの場面でも先に見る自由枠の手（危ない場面の守り・暗殺よけ・演出中の砂・咲夜でボスのスキルを遅らせる・養分・祝福のペア）
    function freeEarly(obs, needMoon) {
      if (!FREE || obs.over) return null;
      const b = obs.board;
      if (obs.control && obs.control.actReadyIn > 1e-9) return null;
      // 暗殺の予告：狙われた守りのダイスを、スイッチで入れ替えて（なければ同じ種類へ合成して）よける
      const pend = (obs.pending || []).filter(p => p.kind === 'assassin' && p.cells && p.cells.length && p.in > 0.3);
      if (pend.length) {
        const g = guard(obs, b);
        for (const p of pend) { const c = p.cells[0]; if (!b[c] || !g.has(c)) continue;
          const sw = obs.legal.acts.find(a => a.result === 'swap' && (a.from === c || a.to === c));
          if (sw) return fixDir(opAct(sw, obs, `暗殺の予告：${b[c].type}${b[c].pips}をスイッチで入れ替えてよける`)); }
      }
      const front = obs.enemies.find(e => e.kind !== 'boss');
      const fpos = front ? front.pos : 0;
      const pairs = () => freePairs(obs);
      // 咲夜：自分のレーンが危ない（先頭が dangerLine を越えた）／ボスのスキルの直前なら、咲夜のペアを合成して時を止める
      if (FREE === 'ax_sakuya' && O.sakuyaGuard) {
        const st = b.find(d => d && d.type === 'ax_sakuya' && d.state);
        const laneStop = st ? st.state.laneStop || 0 : 0, bossStop = st ? st.state.bossStop || 0 : 0;
        const lead = obs.enemies.length ? obs.enemies[0] : null;
        if (laneStop < 0.5 && lead && lead.pos >= O.sakuyaLine) { const p = pairs(); if (p.length) return fixDir(opAct(p[p.length - 1], obs, `咲夜：先頭が${lead.pos.toFixed(1)}まで来たので、咲夜${b[p[p.length - 1].from].pips}で時を止める`)); }
        if (obs.phase === 'boss' && obs.boss && obs.boss.skillIn != null && obs.boss.skillIn < O.sakuyaSkill && bossStop < 0.2) {
          const p = pairs(); if (p.length) return fixDir(opAct(p[p.length - 1], obs, `咲夜：ボスのスキルの直前なので、咲夜${b[p[p.length - 1].from].pips}で遅らせる`)); }
      }
      // 砂（砂嵐）：ボス出現の演出中に砂のペアを合成して、相手の先頭（ボス）に砂埃を重ねる
      if (FREE === 'sand' && obs.phase === 'intro' && obs.opponent) {
        const p = pairs(); if (p.length) return fixDir(opAct(p[0], obs, `砂：ボス出現の演出中に砂${b[p[0].from].pips}のペアを合成（相手の先頭に砂埃）`)); }
      if (obs.phase === 'intro' || fpos >= O.prepLine) return null;
      // 養分：主力の衛星・守る恒星へ重ねて、種類を保ったまま出目+1
      if (FREE === 'nutrient') {
        const g = guard(obs, b);
        let bf = null;
        for (const a of obs.legal.acts) {
          if (a.result !== 'feed' || !b[a.to] || b[a.to].pips >= 7) continue;
          const t = b[a.to].type; if (!(g.has(a.to) && (t === SA || t === ST))) continue;
          if (!bf || b[a.to].pips > b[bf.to].pips || (b[a.to].pips === b[bf.to].pips && t === SA)) bf = a;
        }
        if (bf) return fixDir(opAct(bf, obs, `養分：${b[bf.to].type}${b[bf.to].pips}の出目を上げる`));
      }
      // 祝福のダイス：ペアは早めに合成してゲージを回す（活性が崩れないとき）
      if (FREE === 'blessdice' && obs.wave >= 2) {
        const p = pairs(); if (p.length) return opAct(p[0], obs, `祝福のダイス${b[p[0].from].pips}のペアを合成（ゲージ）`); }
      return null;
    }
    // スイッチ：衛星の隣にいる出目の高いスイッチと、同じ出目の恒星を入れ替えて、恒星を衛星の隣へ運ぶ
    function switchAdjacency(obs) {
      if (FREE !== 'switch') return null;
      const b = obs.board, m = mainMoon(b); if (!m || m.pips < 3) return null;
      const t = topSun(obs, b);
      const sup = t >= 0 ? Math.max(0, ...NB[t].map(j => (b[j] && b[j].type === SA ? b[j].pips : 0))) : 0;
      if (sup >= m.pips) return null;
      const adj = new Set(NB[m.i]);
      let bs = null;
      for (const a of obs.legal.acts) {
        if (a.result !== 'swap') continue;
        const [sw, st] = b[a.from].type === 'switch' ? [a.from, a.to] : [a.to, a.from];
        if (!adj.has(sw) || !b[st] || b[st].type !== ST || adj.has(st) || b[st].pips < 2) continue;
        if (!bs || b[st].pips > b[bs.st].pips) bs = { a, st };
      }
      return bs ? fixDir(opAct(bs.a, obs, `スイッチ：恒星${b[bs.st].pips}を衛星${m.pips}の隣へ入れ替える`)) : null;
    }

    function decideInner(obs) {
      if (obs.over) return null;
      const b = obs.board;
      // 月の活性：太陽に隣接している月に出目 moonAdjMin 以上がなければ求めない（すべての場面）
      const moonNextToSun = b.some((d, i) => d && d.type === SA && d.pips >= O.moonAdjMin && NB[i].some(j => b[j] && b[j].type === ST));
      const needMoon = obs.wave >= 3 && (!O.moonNeedsUse || b.some(d => d && d.type === SA && d.pips >= 4)) && (!O.moonAdjMin || moonNextToSun);
      const front = obs.enemies.find(e => e.kind !== 'boss');
      const frontPos = front ? front.pos : 0;
      const moonStar = b.some(d => d && d.type === SA && d.pips === 7);
      // 完成した月の星：月の星の隣に出目4以上の太陽がいる
      const starDone = b.some((d, i) => d && d.type === SA && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === ST && b[j].pips >= 4));
      const otherStar = b.some(d => d && d.type !== SA && d.pips === 7);
      // 先頭（ボス戦中はボス）が2つ目の角を越えていれば、太陽7個の活性も目標に入れる
      const lead = obs.enemies.length ? obs.enemies[0].pos : 0;
      sunTargets = O.sevenTarget && lead >= 8.5 ? [...STAR_TS, SUN_MAX] : STAR_TS;
      leadPos = lead;

      // ウェーブの切り替わり
      if (obs.wave !== S.wave) {
        S.wave = obs.wave; S.frozenWave = 0; S.weakWave = 0; S.judgedAt = -1;
        S.seen = new Set(); S.waveT0 = obs.t; S.cap = { dmg: 0, time: 0 }; S.prevHp = new Map(); S.prevT = null;
        S.spending = false;
      }
      track(obs);
      // ボスの記録
      if (obs.boss) {
        if (S.bossSeen !== obs.boss.id) { S.bossSeen = obs.boss.id; S.eatKnight = S.knightPlanWave === obs.wave ? S.knightPlan : null; }
        S.bossElapsed = obs.boss.elapsed;
      } else if (S.bossSeen != null) { S.lastBossKill = S.bossElapsed; S.bossSeen = null; }
      trackOpp(obs);
      { const fe = freeEarly(obs, needMoon); if (fe) return fe; }

      // 0. W1〜W2：いかなるときも、先頭（ボス戦はボス）が2つ目の角を越えるまでは、ジョーカーで成長をコピーできれば全部コピーする
      if (O.w12GrowthAlways && obs.wave <= 2 && lead < O.earlyLine) {
        let bg = null;
        for (const a of copyCands(obs)) if (b[a.from].type === 'joker' && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
        if (bg) return opAct(bg, obs, `W${obs.wave}：2つ目の角を越えるまではジョーカー${b[bg.from].pips}で成長をコピー`);
      }

      // 0.5 ボス出現の演出中（phase 'intro'）：ナイトを受けるなら、ここで活性を切る
      const eatJudge = () => obs.wave <= 3 || otherStar || moonStar || S.lastBossKill <= O.knightEatKill;
      if (obs.phase === 'intro') {
        S.introWave = obs.wave;
        if (obs.nextBoss && obs.nextBoss.type === 'knight' && !starDone) {
          if (S.knightPlanWave !== obs.wave) {
            S.knightPlanWave = obs.wave; S.knightPlan = eatJudge();
            ctx.log(`ナイト：${S.knightPlan ? '受ける' : '受けない'}（演出中に判断。W${obs.wave} 星${otherStar || moonStar} 直前のボス${S.lastBossKill.toFixed(1)}s）`);
          }
          if (S.knightPlan) return breakActive(obs) || idle('ナイトを受ける：演出中に活性を切った。スキルを待つ');
        }
        return pu(obs) || idle('ボス出現の演出');
      }

      // 1. ボス戦
      if (obs.phase === 'boss' && obs.boss) {
        const B = obs.boss;
        // 月の星（太陽隣接済み）がなければナイトを受ける候補。隣に太陽がいない月の星は「星がある」扱い
        if (B.type === 'knight' && !starDone) {
          if (S.eatKnight == null) {
            S.eatKnight = eatJudge();
            ctx.log(`ナイト：${S.eatKnight ? '受ける' : '受けない'}（W${obs.wave} 星${otherStar || moonStar} 直前のボス${S.lastBossKill.toFixed(1)}s）`);
          }
          // 演出中に切っている。演出がなかった（または切れなかった）ときだけ、スキルの前に切る
          if (S.eatKnight && B.cast === 0) return (S.introWave === obs.wave && !isActive(b, needMoon) ? null : breakActive(obs)) || idle('ナイトを受ける：スキルを待つ');
          if (S.eatKnight && B.cast >= 1) return repairKnight(obs, needMoon, 'ナイト後の立て直し', moonStar) || idle('ナイト後：打てる立て直しなし');
        }
        if (B.type === 'knight' && B.cast >= 1 && !isActive(b, needMoon)) return repairKnight(obs, needMoon, 'ナイト後の立て直し', moonStar) || idle('ナイト後：打てる立て直しなし');
        if (!isActive(b, needMoon)) return repairDanger(obs, needMoon, 'ボス戦の立て直し') || idle('ボス戦：打てる立て直しなし'); // 活性していないときはPUしない
        return pu(obs) || idle('ボス戦：活性を保って待つ');
      }
      // ボス後の残り（スネークの召喚・小ボスなど）：活性していなければ立て直す
      if (obs.phase === 'cleanup') return repairDanger(obs, needMoon, 'ボス後の残りの立て直し') || pu(obs) || idle('ボス後の残りの敵を待つ');
      if (obs.phase !== 'wave') return pu(obs) || idle('ボス抽選・相手待ち');
      // 月の星がなければ、出目4以上のジョーカーは成長をコピー（危ない場面＝先頭が2つ目の角を越えた、は除く）
      if (frontPos < 8.5) { const r = highJokerGrowthCopy(obs, moonStar); if (r) return r; }
      // 調整用ジョーカーも、先頭がレーンの真ん中の手前なら出目3以上の成長をコピー
      if (frontPos < O.prepLine) { const r = reservedGrowthCopy(obs); if (r) return r; }
      // W1：先頭がレーンの真ん中を越えていたら、出目1の月どうしを合成
      if (O.w1MoonMerge && obs.wave === 1 && frontPos >= O.prepLine) {
        const a = obs.legal.acts.find(x => x.result === 'merge' && b[x.from].type === SA && b[x.to].type === SA && b[x.to].pips === 1);
        if (a) return opAct(a, obs, 'W1：先頭が真ん中を越えたので出目1の月どうしを合成');
      }

      // 2. 活性準備（W3〜：レーンの真ん中を越えた／W1〜W2：2つ目の角を越えた）
      const line = obs.wave <= 2 ? O.earlyLine : O.prepLine;
      if (frontPos >= line) {
        const tag = obs.wave <= 2 ? '活性準備（2つ目の角）' : '活性準備';
        const r = frontPos >= 8.5 ? repairDanger(obs, needMoon, tag, true) : repair(obs, needMoon, tag, true, false, true); // 活性の手順
        if (r) return r;
        if (isActive(b, needMoon)) { S.frozenWave = obs.wave; return pu(obs) || idle(`${tag}：活性済み。このウェーブは止めてSPを貯める`); }
        // 活性していないときはPUしない（立て直しの召喚に使うSPを残す）
        return idle(`${tag}：打てる立て直しなし`);
      }
      // 押し返したら（先頭がラインより resumeGap 手前まで戻ったら）作り込みを再開する
      if (S.frozenWave === obs.wave && O.resumeGap > 0 && frontPos < O.prepLine - O.resumeGap && obs.wave >= 3) S.frozenWave = 0;
      // 2.4 alwaysBuildWave以降：1つ目の角まで押し返したら、火力に関係なく出目上げを再開する（詰むまで）
      if (S.frozenWave === obs.wave && O.alwaysBuildWave && obs.wave >= O.alwaysBuildWave && frontPos <= O.resumeLine && S.judgedAt < 0) {
        S.judgedAt = obs.t; S.frozenWave = 0; S.weakWave = obs.wave; S.buildWave = obs.wave;
        ctx.log(`W${obs.wave}：押し返したので、火力に関係なく出目上げを再開`);
      }
      // 2.5 W5以降：1つ目の角まで押し返したら火力を判定。次のウェーブに足りなければ作り込みを再開する
      if (S.frozenWave === obs.wave && O.weakWave > 0 && obs.wave >= O.weakWave && frontPos <= O.resumeLine && S.judgedAt < 0) {
        const j = judgePower(obs);
        if (j) {
          S.judgedAt = obs.t;
          const msg = `火力の判定：実測${fmt(j.have)}/秒 必要${fmt(j.need)}/秒（W${obs.wave + 1}終盤の1体×到着${j.rate.toFixed(2)}体/秒×${O.weakMargin}）`;
          if (j.weak) {
            S.frozenWave = 0; S.weakWave = obs.wave; S.buildWave = obs.wave;
            ctx.log(msg + '→ 足りないので作り込みを再開');
          } else ctx.log(msg + '→ 足りているので止めたまま');
        }
      }
      if (S.frozenWave === obs.wave) {
        // 止めている間も、崩れたら（成長などで）立て直す
        const r = sunWaitFix(obs) || repair(obs, needMoon, '停止中の立て直し'); if (r) return r;
        // 月の星の隣に太陽がいなければ、止めている間でも隣接づくりは行う（最優先）
        if (moonStar && !starDone) { const a = seekAdjacency(obs, guard(obs, b), '停止中', false); if (a) return a; }
        { const fa = freeAttack(obs, needMoon, '停止中'); if (fa) return fa; }
        const why = S.judgedAt >= 0 ? '火力は足りている' : obs.wave >= O.weakWave && O.weakWave > 0 ? '押し返し待ち' : 'レーンの真ん中を越えた';
        return pu(obs, fireReserve(obs)) || idle(`停止中：活性を保ってSPを貯める（${why}）`);
      }
      // 火力不足で再開した後、先頭がまた真ん中を越えて止めたら、次の押し返しでもう一度判定する
      if (S.weakWave === obs.wave && S.judgedAt >= 0 && frontPos > O.resumeLine) S.judgedAt = -1;

      // 3. W1
      if (obs.wave === 1) {
        const sc = count(b, ST);
        const go = frontPos >= O.corner1 || (obs.timeLeft != null && obs.timeLeft <= O.w1GoLeft);
        const w1Need = SUN_ALL.includes(1) || !O.w1StarFull ? 1 : STAR_T;   // 1個で活性しない恒星（シリウス）は活性の個数まで
        if (sc < w1Need && !go) return obs.legal.summon && b.some(d => !d) ? opSummon('W1：恒星が出るまで召喚') : (w1Need > 1 ? w1Fold(obs) : null) || (w12SpFix(obs, 'W1') || idle('W1：SP待ち'));
        if (!go) return w12SpFix(obs, 'W1') || idle('W1：1つ目の角（または35秒）まで貯める');
        return expand(obs, 'W1：盤面を広げる') || pu(obs) || idle('W1：2つ目の角まで広げて待つ');
      }
      // 3.5 W2
      if (obs.wave === 2) {
        // W2中盤で太陽が活性していたら止める
        if (obs.timeLeft != null && obs.timeLeft <= 40 && isActive(b, false)) { S.frozenWave = 2; return pu(obs) || idle('W2中盤：太陽が活性したので止める'); }
        if (obs.sp < costN(obs.summonCost, O.w2Spare)) return w12SpFix(obs, 'W2') || pu(obs) || idle(`W2：SPに余裕がない（召喚${O.w2Spare}回分未満）ので動かさない`);
        return expand(obs, 'W2：盤面を広げる') || pu(obs) || idle('W2：2つ目の角まで広げて待つ');
      }

      // 3.9 W3以降のウェーブ終盤：残り15秒以下では出目上げを（再）開しない。W4以降の残り10秒以下は両活性させる
      if (obs.wave >= 3 && obs.timeLeft != null && obs.timeLeft <= O.noBuildLeft) {
        const late = obs.wave >= 4 && obs.timeLeft <= O.activateLeft;
        if (late && !isActive(b, needMoon)) return repair(obs, needMoon, `残り${O.activateLeft}秒：両活性`, true, false, true) || idle(`残り${O.activateLeft}秒：打てる立て直しなし`); // 活性していないのでPUしない
        return sunWaitFix(obs) || pu(obs, reserve5(obs)) || idle(late ? `残り${O.activateLeft}秒：両活性を保ってボスを待つ` : `残り${O.noBuildLeft}秒以下なので出目上げを始めない`);
      }

      // 4. 作り込み（W3〜）
      const res = reserve5(obs);
      const weak = S.weakWave === obs.wave; // 火力不足：放置・SP待ちの止めを飛ばす（詰みは残す）
      // 動かさない判断（詰み・月の星の守り）でも、両活性していなければ立て直しを先にする
      //   動かさないのは月の星を残してボスを倒すため。活性していなければ倒せない
      const repair7 = tag => { over7Now = true; try { return repair(obs, needMoon, tag); } finally { over7Now = false; } };
      if (tsumi(obs, b)) return repair7('詰み：活性の立て直し') || pu(obs) || idle('詰み：作り込みをやめた');
      if (!weak && starDone && ['leon', 'knight'].includes(obs.bossType))
        return repair7('月の星（太陽隣接済み）：レオン・ナイト前の両活性') || pu(obs) || idle('月の星（太陽隣接済み）：レオン・ナイト前は動かさない（両活性済み）');
      if (!weak && obs.bossType === 'leon' && !(moonStar && !starDone) && isActive(b, needMoon) && S.lastBossKill <= O.leonIdleKill && obs.wave >= 3) return pu(obs) || idle('レオン前：火力に余裕があるので放置');
      // W5以降（startWave）：召喚10回分のSPがなければ出目上げを始めない（活性を保つ。月の星の隣接づくりはSPを使わない手だけ行う）
      if (!weak && obs.wave >= O.startWave && S.buildWave !== obs.wave && !(O.startOnce && S.started)) {
        if (obs.sp >= need10(obs)) { S.buildWave = obs.wave; S.started = true; S.spending = true; }
        else {
          const r = sunWaitFix(obs) || (O.idleRepair === true ? repairDanger(obs, needMoon, '活性の立て直し（出目上げ前）') : repair(obs, needMoon, '活性の立て直し（出目上げ前）')); if (r) return r;
          if (moonStar && !starDone) { const a = seekAdjacency(obs, guard(obs, b), '出目上げ前', false); if (a && a.ops[0].op !== 'summon') return a; }
          return pu(obs, need10(obs)) || idle(`出目上げ：召喚${O.startSummons}回分のSPが貯まるまで始めない`);
        }
      }
      { const fa = freeAttack(obs, needMoon, '出目上げ中'); if (fa) return fa; }
      const urgency = Math.max(0, Math.min(1, (frontPos - (O.prepLine - 1.5)) / 1.5));
      return build(obs, weak ? '出目上げ（火力不足）' : '出目上げ', urgency)
        || (O.idleRepair && !isActive(b, needMoon) ? (O.idleRepair === true ? repairDanger : repair)(obs, needMoon, '出目上げの手がないので両活性に戻す') : null)
        || (obs.legal.summon && !canSummonBuild(obs) ? sunWaitFix(obs) : null)
        || pu(obs, res)
        || idle(obs.legal.summon && !canSummonBuild(obs) ? (O.summonHyst ? `出目上げ：召喚${O.startSummons}回分のSPがたまるまで召喚しない` : `出目上げ：召喚${O.keepSummons}回分のSPを貯金中`) : '出目上げ：良い手なし');
    }

    return {
      decide(obs) {
        const savedPair = S.pair, savedFix = S.fixPair;
        let r;
        if (ASN) r = asnDecide(obs);   // 暗殺対面：通常の動きは使わない
        else {
          r = decideInner(obs);
          // 何も打つ手がないとき：W6まで太陽7個の待機なら太陽どうしを合成。太陽が活性していなければ太陽をそろえる（W3以降）
          if (!(r && r.ops && r.ops.length)) { const m = sun7Merge(obs) || sunIdleFix(obs); if (m) r = m; }
        }
        // 合成の向き：向きに目的がない合成は、結果が優先度の高いマスに出る向きにする
        if (O.mergeDir && r && r.ops && r.ops.length && r.ops[0].op === 'act' && r.ops[0].expect === 'merge' && !r.dirFixed) {
          const op = r.ops[0];
          const rev = obs.legal.acts.find(x => x.result === 'merge' && x.from === op.to && x.to === op.from);
          if (rev && cellRank(op.from) < cellRank(op.to)) {
            const P = S.pair, F = S.fixPair;
            r.ops[0] = Object.assign({}, op, { from: op.to, to: op.from, fromId: op.toId, toId: op.fromId });
            // 作った組の記録は向きに関係なく同じ組
            if (P && P.from === op.from && P.to === op.to) S.pair = Object.assign({}, P, { from: op.to, to: op.from, toId: op.fromId });
            if (F && F.from === op.from && F.to === op.to) S.fixPair = Object.assign({}, F, { from: op.to, to: op.from, toId: op.fromId, fromId: op.toId });
          }
        }
        // 重ねる操作のドラッグ中・間隔待ちなら、重ねる操作は出さずに待つ（盤面が変わってから決め直す）
        //   作った組の記録は、この判断の前の状態に戻す（組の合成を待つだけなら記録は残す）
        if (r && r.ops && r.ops.length && r.ops[0].op === 'act' && obs.control && obs.control.actReadyIn > 1e-9) { S.pair = savedPair; S.fixPair = savedFix; return null; }
        if (r && r.ops && r.ops.length) S.idleReason = null;
        return r;
      },
    };
  },
});
})();
