// ===== コンボ・独占 衛星汎用AI 0.3.0 =====
// AI API v1／AnotherRD 1.8.1 で確認
// 登録ID：combo_bless_sat
//
// 想定デッキ（汎用）：主力 ＋ 衛星 ＋ 適応・成長・ジョーカー
//   主力：コンボ（どの版でも。盤面では type 'combo'）・祝福のダイス（特性「祝福の独占」）・RD2コンボ（0.3.0〜）のどれか、または複数
//   衛星：月（表・裏どちらも）・ブラッドムーン（BM）・彗星 のどれか（0〜2種でも動く）
//   例：月コンボ適応成長ジョーカー／楽園、コンボ月成長ジョーカー適応／祝福、コンボ彗星成長ジョーカー適応／祝福、
//       月独占適応成長ジョーカー／楽園、独占月成長ジョーカー適応／祝福、彗星独占適応成長ジョーカー、BM独占適応成長ジョーカー など
//   デッキに知らないダイス（スコープ・召喚など）があっても止まらない（攻撃するものは火力に数え、合成の効率は低めの既定値）
//   特性なしの祝福のダイスは主力に数えない（ふつうのダイスとして扱う）
//
// 土台：楽園月コンAI 1.0.0（moon_combo_paradise）と月祝AI 0.2.3（moon_bless_mono）。どちらも「手すべてに点数を付けて最も高い手を打つ」方式。
//   この2つを1つの核にまとめ、月の部分を「衛星」に、コンボ／祝福の部分を「主力」に一般化した。
//   ・主力の伸び：コンボはコンボ数 nC（コンボが関わる合成1回で+1）、独占は祝福の回数 nB（ゲージの端数込み。祝福が関わる合成で 出目×倍率の期待値÷最大 増える）
//   ・火力：主力・ほかの攻撃ダイスの1秒あたりの火力 [ボス, 雑魚] を、隣の衛星のバフ込みで数える（エンジンと同じ式）
//       月  ：攻撃速度 (0.07+0.01(クラス−7))×出目＋0.02(Lv−1)、活性で×1.03・会心率＋5%×出目・攻撃力＋10%×出目
//       彗星：攻撃速度は月の式でクラス−3、活性で×(1＋0.035×出目)。先頭へ 出目×10% で出目の数の追加弾（活性中の会心率は(出目²＋Lv)%と大きいほう）、
//             先頭以外へも 出目×10% で出目の数の敵まで1発ずつ（雑魚火力だけに入れる）
//       BM  ：攻撃回数×出目（活性で×(1＋クラス÷20)）、活性で攻撃力×出目（スプラッシュは入れない）
//       速さのバフは隣の衛星のうち最も大きいもの1つ（エンジンと同じ。上限95%）。会心率は 基本＋max(月の会心, 楽園マス)
//   ・活性：衛星の種類ごとに、本当の個数（ctx.info.deck[].activeCounts。月の裏も入る）で数える。
//       活性していない衛星は「次の1手で戻せるなら、その手の後の火力×戻しやすさ」との大きいほう（活性の保険。月コンAIの形を種類ごとに）
//   ・盤面の値 Φ ＝ 盤面の余裕（合成できる組・空き）＋受け皿（低い出目の主力）−待ちジョーカー−総数＋札（ジョーカー・適応）
//                 ＋衛星の星（月・彗星は崖型なので星を高く、BMは比例型なので低め）＋成長の見込み＋火力（雑魚とボス。必要な火力に対する割合）
//   ・点数 S ＝ 手の効率 E（役割の組み合わせの表）＋（手の後の Φ の期待値 − 今の Φ）＋加点。合成の結果はデッキの種類で平均（祝福スキンなら重み）
//
// 1回の判断の順
//   1) レオン前（2Wまで）：出目1の主力を合成（総数を減らす）
//   2) 召喚：SPがあればいつでも（月祝AI 0.2.1 と同じ。SPを貯めない）。レオン前（5W〜）は止める
//   3) 重ねる操作：候補すべてに点数。盤面が埋まっていないときは「ジョーカーで主力をコピー」（1Wは「適応＋主力」も）・活性に戻す手・
//      火力が足りないときの手・メテオ予告マスの手だけ
//   4) 祝福ホール（独占）：盤面が埋まって良い手がなければ1個消す。クールダウン0秒なら得なときはいつでも
//   5) PU：危なくて詰んでいる・星の衛星を失った、または盤面が埋まって召喚できないとき。コンボ・衛星のうち火力が最も上がるもの
//   6) 星の衛星が活性していて良い手がなければ動かさない（主力の伸びが stagT 秒止まっていれば、損の小さい手は打つ）
// 主力を守る禁止：最も火力の出ている主力1個（隣の衛星の最高出目が topMinSat 以上になってから）の火力が下がる手は打たない（月祝AI 0.2.3 の形）
// ボス：ナイト（倒しきれなければ変換後の期待値でボス火力を数える）・レオン（出目1の主力の合成）・メテオ（予告マスへの合成を許す）
//
// 私が決めたところ（options で変えられる）
//   ・デッキの読み方：主力（コンボ／独占）＋衛星（月・BM・彗星）＋適応・成長・ジョーカーの5枠。衛星が0〜2種・知らないダイス入りでも動く
//   ・コンボのデッキは楽園月コンAIの決まり（召喚の見送り summonTol・楽園マスの減点・星の衛星 kStar 1.5・星でない衛星は数えない）、
//     独占だけのデッキは月祝AIの決まり（SPがあればいつでも召喚・kStarBless 2.0・星でない衛星の価値 satVal）
//   ・主力を守る禁止（最も火力の出ている主力1個）はコンボ・独占どちらのデッキにもかける（banTopFor 'any'。月コンでも強くなった）
//   ・彗星の追加弾は、先頭へは「出目×10%で出目の数」をボス火力に、先頭以外へは雑魚火力だけに入れた。BMのスプラッシュは入れていない
//   ・暗殺入りの相手には間隔を0.1秒にするだけ（暗殺をよける専用の動きはない）
//
// 試験（対戦。AnotherRD 1.8.1・複合・HP表6.0.5、クラス 主力11・衛星12・適応15・ほか既定、CD2300%、相手も同じ条件・スキンLv20。
//       1試合の上限はゲーム内2500秒で、届いたら引き分け。かっこ内は同じシードでの既存の専用AIの成績）
//   月コン（コンボ・月の裏・成長・ジョーカー・適応／楽園）
//     対 楽園月コンAI 1.0.0（同じデッキ）30試合：14勝9敗7分
//     対 楽園スココンAI 1.6.11 30試合：11勝8敗11分（楽園月コンAI 17勝8敗5分）
//     対 月太陽ロイヤル基本AI（航海日記）40試合：19勝21敗（楽園月コンAI 20勝20敗）
//     対 台風地獄核基本AI 1.15.1（航海日記）20試合：7勝13敗（楽園月コンAI 6勝14敗）
//   月独占（祝福の独占・月の裏・成長・ジョーカー・適応／祝福）
//     対 月祝AI 0.2.3（同じデッキ）30試合：8勝5敗17分
//     対 楽園スココン 30試合：22勝5敗3分（月祝AI 18勝7敗5分）
//     対 月太陽ロイヤル 20試合：15勝5敗（月祝AI 15勝5敗）／対 台風地獄核 20試合：7勝13敗（月祝AI 7勝13敗）
//   彗星コン（コンボ・彗星・成長・ジョーカー・適応／祝福）対 楽園スココン 30試合：21勝0敗9分
//   BM独占（祝福の独占・BM・成長・ジョーカー・適応／祝福）対 楽園スココン 30試合：24勝0敗6分
//   エラー0・同じシードの再現性の不一致0
//
// 変更履歴
//   0.1.0（2026-12-20）：初版
//   0.2.0（2026-12-20）：自由枠ダイスへの対応（ユーザー指定。資料「自由枠ダイス_理解資料」の型ごとの部品）
//     ・合成で撃つ妨害（ロイヤル〔7.1.0版も〕・沈黙・転移・咲夜）：ふだんは撃たずにためておき（D どうしの合成は減点）、撃つ時だけ D が関わる合成に加点
//         ロイヤル・沈黙：disFromWave 以降・雑魚火力の余裕が disSafe 以上・危なくない・ボス戦でない・相手の先頭が disOppMax より手前
//         転移：上と同じ条件で、前に撃ってから trGap 秒（相手に核があれば trGapNuke 秒）。相手のボス戦中は撃たない
//         咲夜：自分のボスのスキルの前（skillIn ≤ sakuyaSkillIn）か、危ないとき
//         撃つ時は、同じ出目の相方がいないなら、ジョーカーで D をコピーする手にも加点
//     ・置いて効くダイス（盾・吹雪・雪玉・フロー・砂・死・光の剣・亀裂・スコープ）：盤面に残す価値（盾・雪玉は個数、ほかは出目の合計）を Φ に足し、消す合成を嫌う
//     ・火力の見積もりに足したもの：スコープの追加弾（隣のダイスの雑魚火力）、亀裂（盤面の最も高い出目の亀裂×3段で全ダイスの火力に掛ける。ボスは全部、雑魚は半分）、
//         死（雑魚に1発9%の即死）、光の剣（雑魚に1発ごと確率で現在HPの50%）、特性なしの祝福のダイスの祝福効果（全ダイスに）。PUの候補に亀裂・スコープも入れた
//     ・盤面をいじる：スイッチ（入れ替えた後の Φ で点数。swapCost を引き、埋まっていないときは swapMin を超える手だけ）、
//         養分（重ねた先の種類のまま出目+1。衛星・主力に与える手を高く）、召喚のダイス（合成でダイスが1個増える分を効率に入れた）
//     ・成長の仲間（ランダム成長・壊れた成長）は成長と同じ役割（G）
//     ・沈黙されているダイスは封印と同じく合成にも火力にも数えない
//   0.3.0（2026-12-21）：RD2コンボを主力に追加・月コンToAの決まりの一部を取り込み（ユーザー指定）
//     ・RD2コンボ（超越前は rd2combo、超越後は極限 kyokugen。どちらも主力 M）
//         超越前：コンボ数 nR。RD2どうし・RD2＋適応の合成で+2（1〜3の平均）、ほかの合成で+0.3、出目7のRD2ができたら+20
//         超越後：スタック。極限どうし・適応との合成で+2（超越時のコンボ数200以上で3、777以上で6）、ほかで+0.3、出目7で+20
//         火力：RD2＝50＋50(Lv−1)＋50(出目−1)＋(8(Lv−1)＋5(出目−1)＋12(クラス−3))×nR、0.8秒÷出目
//               極限＝(1000＋100(Lv−1)＋300(出目−1))×(1＋総スタック×(10＋(Lv−1)＋(出目−1))%)、0.7秒÷出目
//               総スタック＝base×(1.5＋0.1×クラス)＋スタック（出目7は＋base）。base300以上でボスに3倍（777以上6倍）、400以上で別の敵にも（777以上2体）
//     ・超越（ユーザー：火力がしんどいときに、できるだけ遅く）：超越できて、次のどれかのとき
//         押し返せない：衛星がすべて活性（衛星なしならいつも）なのに、雑魚火力÷必要 が transZ 未満で、先頭が transProg を越えている
//         危ない：先頭が通路の dangerProg（ボスは bossDangerProg）を越えた・ライフを失った直後（transLifeT 秒）
//         ボスに足りない：ボス前（ボス前 transLead 秒・演出中・ボス戦）で、ボス火力÷必要 が transB 未満
//         ただし超越しても火力（ボス・雑魚の重み付き）が transGain 倍以上にならないならしない
//     ・月コンToA 1.1.0〜1.4.3 の決まり（衛星に読み替え。toa* で切れる）
//         衛星の守り（1.4.2〜1.4.3）：盤面で最も出目の高い衛星（出目 satLockPips 以上）1個は合成に使わない（同じ出目なら隣の主力の出目の合計が多いもの）
//         活性を気にしない（1.1.0）：出目 careSatPips 以上の衛星に出目 careMainPips 以上の主力が隣接するまでは、活性を数えない（いつも活性として火力を見る）
//         1Wのジョーカー（1.2.0）：1ウェーブのジョーカーは主力のコピーだけ（出目2以上で同じ出目の主力がなければ成長のコピーもよい）
//         成長どうし（1.2.0）：強い盤面（strongFromWave 以降で、出目 strongSatPips 以上の衛星の隣に主力）になるまで、ほかに手がないとき以外は合成しない
//     試験（対戦30試合ずつ・同じシード。こちらは祝福Lv20・並び 主力/衛星/成長/ジョーカー/適応。相手の月太陽ロイヤルはロイヤル7.1.0、
//           楽園月コンToA 1.4.3 は 月/コンボ/適応/成長/ジョーカー・楽園。上限2500秒で引き分け。0.2.0 → 0.3.0）
//       月コン：対スココン 12勝12敗6分 → 18勝6敗6分、対月太陽ロイヤル 19勝11敗 → 23勝6敗1分、対ToA 18勝6敗6分 → 21勝5敗4分
//       月独占：対月太陽ロイヤル 19勝9敗2分 → 24勝6敗、対スココン（60試合）48勝8敗4分 → 40勝8敗12分（負けは同じ。引き分けが増えた）
//       RD2月（RD2コンボ・月の裏・成長・ジョーカー・適応）：対スココン 15勝1敗14分、対月太陽ロイヤル 30勝0敗、対ToA 21勝0敗9分
//         超越の時期：できたらすぐ超越する形と比べると、相手に対しては差が出なかった（どちらもほぼ負けない）。
//         RD2どうし（すぐ超越 対 この判断、上限4000秒）45試合は 5勝3敗37分 で、どちらもW57前後まで届き差は誤差の範囲
//       RD2コンボ＋自由枠20種の練習でエラー0・再現性の不一致0
//     試験（対戦30試合ずつ・同じシード、相手の月太陽ロイヤルはロイヤル7.1.0版。0.1.0 → 0.2.0。ほかの条件は 0.1.0 の試験と同じ）
//       月コンロイヤル（コンボ・月の裏・成長・ジョーカー・ロイヤル7.1.0／祝福）対スココン 8勝19敗3分 → 14勝15敗1分、対月太陽ロイヤル 18勝12敗 → 15勝15敗
//       コンボ月成長ジョーカースコープ／祝福　対スココン 14勝6敗10分 → 19勝7敗4分、対月太陽ロイヤル 25勝5敗 → 25勝5敗
//       最終兵器（独占・召喚・適応・ジョーカー・月の裏／祝福）対スココン 13勝15敗2分 → 16勝13敗1分、対月太陽ロイヤル 11勝19敗 → 11勝19敗
//       赤独（独占・BM・成長・ジョーカー・養分／祝福）対スココン 18勝5敗7分 → 25勝1敗4分、対月太陽ロイヤル 29勝1敗 → 26勝2敗2分
//       ロイヤルの撃ち始め disFromWave 6・相手の先頭の条件なし（disOppMax 1.01）も試したが、月コンロイヤルでは差が出なかった（誤差の範囲）
//       自由枠20種（ロイヤル7.1.0・沈黙・転移・咲夜・スコープ・亀裂・死・光の剣・盾・吹雪・雪玉・フロー・砂嵐の砂・スイッチ・養分・ランダム成長・
//       壊れた成長・召喚・祝福のダイス・彗星）×主力2種の練習でエラー0・再現性の不一致0
(() => {
  const ID = 'combo_bless_sat';
  const BD = 'blessdice', CB = 'combo';
  const SAT_TYPES = ['moon', 'bloodmoon', 'ax_comet'];
  const HOLE = 15;

  RD.defineAgent(ID, {
    name: 'コンボ・独占 衛星汎用AI 0.3.0',
    desc: '主力（コンボ／祝福の独占）＋衛星（月・BM・彗星）＋適応・成長・ジョーカーの汎用AI。手すべてに点数（効率＋盤面の値の変化）を付けて最も高い手を打つ。衛星の活性・星、主力の受け皿、ジョーカー・適応の札、火力の余裕を見る。',
    options: {
      // 手の効率（役割で書く。M＝主力・S＝衛星・A＝適応・G＝成長・J＝ジョーカー・X＝そのほか。合成は記号を並べた順で「+」、コピーは「J>」）
      eff: {
        'J>M': 1.00, 'A+M': 0.90, 'M+M': 0.70, 'S+S': 0.45, 'J>G': 0.40,
        'G+G': 0.30, 'A+G': 0.30, 'A+S': 0.30,
        'A+A': 0.15, 'J>A': 0.10, 'J+J': 0.10, 'A+J': 0.05,
        'G+M': 0.50, 'J+M': 0.50, 'M+S': 0.40, 'M+X': 0.40, // ミシック「適応の効果」のあとの祝福の合成
        'X+X': 0.20, 'A+X': 0.20, 'J>X': 0.15, 'G+X': 0.0, 'G+S': 0.0, 'J>S': 0.30,
        // 自由枠（0.2.0〜）。D＝合成で撃つ妨害・B＝特性なしの祝福のダイス・U＝召喚・N＝養分・W＝スイッチ
        'D+D': -0.5, 'A+D': -0.5, 'J>D': 0.05,
        'B+B': 0.60, 'A+B': 0.55, 'J>B': 0.40,
        'U+U': 0.60, 'A+U': 0.45, 'J>U': 0.35,
        'N+N': 0.20, 'A+N': 0.10, 'J>N': 0.10, 'N>S': 0.50, 'N>M': 0.40, 'N>G': 0.15,
        'W+W': 0.10, 'A+W': 0.10, 'J>W': 0.05,
      },
      // ---- RD2コンボ・超越（0.3.0〜） ----
      transZ: 1.0, transProg: 0.5, transB: 0.8, transLead: 15, transLifeT: 3, transGain: 1.2, transMinCombo: 111,
      rd2Gain: 2, rd2Other: 0.3, rd2Star: 20,
      // ---- 月コンToAの決まり（0.3.0〜） ----
      toaSatLock: true, satLockPips: 4,
      toaCare: true, careSatPips: 3, careMainPips: 2,
      toaW1Joker: true, jokerGrowthMinPips: 2,
      toaNoGrowthPair: true, strongFromWave: 3, strongSatPips: 5,
      // ---- 自由枠（0.2.0〜） ----
      disFromWave: 3, disSafe: 1.3, disOppMax: 0.6, kDisFire: 3.0, kDisCopy: 1.0,
      trGap: 3, trGapNuke: 7, sakuyaSkillIn: 1.5,
      kAmmo: 0.3,                // 合成で撃つ妨害のダイス（出目ごとの数）を残す価値
      kPlace: 1.0, placeQ: { shield: 1.5, snowball: 1.5, blizzard: 4, flow: 4, sand: 4, death: 3, lightsword: 3, crack: 4, scope: 4 },
      swapCost: 0.1, swapMin: 0.3, notFullFeed: ['N>S', 'N>M'],
      satCopy: { splitPips: 4, lo: 0.275, hi: 0.325 }, // ジョーカーで衛星をコピー（出目 splitPips 以下は lo、上は hi）
      lowFirst: 0.01, minScoreNotFull: 0,
      Lref: 30, emptyW: 3,
      kL: 1.0, kSeed: 0.8, seedMaxPips: 4, kJoker: 0.3, kW: 0.5,
      kTok: 1.0, tokJoker: 1.5, tokAdaptive: 0.7,
      kFire: 4.0, kShort: 2.0, marginHi: 2.5, bossWeightMin: 0.3,
      bossHpMul: 8, bossKillFrac: 0.8,
      bossNeedMul: { leon: 0.5 },
      sendFactor: 1.0, inflowMul: 1.2, lookAhead: 20,
      leonLead: 15, leonStopFromWave: 5, kLeon1: 1.5, main1UseAdaptive: true, leonForceToWave: 2, seed1Mul: 1.5,
      knightBossMul: 2.0, knightActual: 0.1, knightPierce: 1.0,
      joker1Pen: 0.4, jokerToAdaptivePen: 5.0,
      repairCopy: 0.95, repairMerge: 0.9,
      growH: 2.0, kGrow: 0.15,
      // 衛星の星・高い出目の価値（添字＝出目）。崖型（月・彗星）は星を高く、比例型（BM）は出目に沿って
      // コンボのデッキ（kStar・satValCombo）と独占だけのデッキ（kStarBless・satVal）で分ける
      kStar: { moon: 1.5, ax_comet: 1.5, bloodmoon: 1.0 }, kStarBless: { moon: 2.0, ax_comet: 2.0, bloodmoon: 1.0 }, b2Cell: 6, b2Mul: 1.3,
      satValCombo: false,       // コンボのデッキでも星でない衛星の価値を数えるか（数えると月コンで弱くなったので切ってある）
      satVal: { moon: [0, 0, 0, 0, 0.05, 0.15, 0.4], ax_comet: [0, 0, 0, 0, 0.05, 0.15, 0.4], bloodmoon: [0, 0, 0, 0.05, 0.15, 0.3, 0.5] },
      kStarBlessDie: 0.4,       // 星の祝福のダイス1個の価値（20秒ごとにゲージ+1）
      gaugeMulExp: 2.6,         // 独占の合成のゲージ倍率の期待値（40%で3倍・20%で5倍）。5倍確定のあとは5
      banTopDrop: true, topMinSat: 3, topOrder: [6, 7],
      holeMinS: 0, holeFreeUse: true, summonFxNotFull: true,
      puMode: 'free',           // 'free'＝SPの使い道がないときと緊急のとき／'emergency'＝緊急のときだけ／'never'＝しない
      dangerProg: 0.75, bossDangerProg: 0.5, stuckS: 0,
      stagT: 60, stagMaxLoss: 2.0,
      notFullShort: 1.0, notFullShortBoss: 0,
      notFullKeys: ['J>M'], notFullKeysEarly: ['J>M', 'A+M'], fullOnlyFromWave: 2,
      // 召喚：コンボのデッキでは、活性していて雑魚火力が足りているときに盤面の値が summonTol より下がる召喚をしない（楽園月コンAIと同じ）。
      //       独占だけのデッキでは使わない（月祝AI 0.2.1：SPを貯めない方が強かった）
      summonTol: 0.3, summonTolCombo: true, summonTolBless: false,
      // 楽園マス（楽園月コンAIと同じ）：critOpsOffWave より前のウェーブだけ、楽園マスに高い出目を作るのを減点・楽園マスの出目3以上のコンボを合成に使うのを減点
      kCrit: 1.0, critPen: [0, 0, 0, 0.05, 0.1, 0.2, 1.5, 3.0], critRelaxW: 64, critOpsOffWave: 10, critMaxPips: 7,
      critComboMinPips: 3, critComboPen: 0.8,
      banTopFor: 'any',          // 主力を守る禁止をかけるデッキ：'any'／'bless'（独占があるときだけ）／'combo'
      asnFast: true,            // 相手のデッキに暗殺があれば、判断・操作の間隔を0.1秒に
      debugActs: false,
    },
    limits: (options, info) => {
      const asn = options && options.asnFast !== false && info && info.opponentDeck && info.opponentDeck.some(d => d.type === 'assassin');
      return asn ? { interval: 0.1, actInterval: 0.1, dragTime: 0.1, summonInterval: 0.1 } : { interval: 0.5, actInterval: 0.2, dragTime: 0.2 };
    },
    create(ctx) {
      if (ctx.info.v !== 1) ctx.log(`想定していない版 v${ctx.info.v}`);
      const o = ctx.options, info = ctx.info, nb = info.board.neighbors, CD = info.cfg.cd / 100;
      const TRACK = info.trackLength || 12;
      const C0 = info.baseCrit != null ? info.baseCrit : 0.05;
      const DECK = info.deck;
      const dinfo = t => DECK.find(d => d.type === t);
      const bInfo = dinfo(BD);
      const MONO = !!(bInfo && bInfo.trait && bInfo.trait.id === 'monopoly');
      const HAS_C = !!dinfo(CB), HAS_B = MONO, HAS_R = !!dinfo('rd2combo');
      const MAIN = new Set([HAS_C ? CB : null, HAS_B ? BD : null, HAS_R ? 'rd2combo' : null, HAS_R ? 'kyokugen' : null].filter(Boolean));
      const r2Info = dinfo('rd2combo'), R2C = r2Info ? r2Info.cls : 10;
      const SATS = SAT_TYPES.filter(t => dinfo(t));
      const DIS = new Set(['royal', 'silence', 'transfer', 'ax_sakuya'].filter(t => dinfo(t)));
      const GROWS = new Set(['growth', 'randomgrowth', 'brokengrowth']);
      const PLACE = { shield: 'count', snowball: 'count', blizzard: 'pips', flow: 'pips', sand: 'pips', death: 'pips', lightsword: 'pips', crack: 'pips', scope: 'pips' };
      const BLESS_BUFF = !!bInfo && !MONO;  // 特性なしの祝福のダイス：祝福効果は全ダイスに
      const oppNuke = !!(info.opponentDeck && info.opponentDeck.some(d => d.type === 'nuke'));
      const SAT = new Set(SATS);
      const AC = {}; for (const t of SATS) AC[t] = dinfo(t).activeCounts || (RD.DICE[t] && RD.DICE[t].activeCounts) || [];
      const CLS = {}; for (const d of DECK) CLS[d.type] = d.cls;
      const role = t => MAIN.has(t) ? 'M' : SAT.has(t) ? 'S' : t === 'adaptive' ? 'A' : GROWS.has(t) ? 'G' : t === 'joker' ? 'J'
        : DIS.has(t) ? 'D' : (t === BD && BLESS_BUFF) ? 'B' : t === 'summon' ? 'U' : t === 'nutrient' ? 'N' : t === 'switch' ? 'W' : 'X';
      const ROLE_ORDER = 'JAGMSDBUNWX';
      const keyOf = (x, y) => [role(x), role(y)].sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b)).join('+');
      // ステータス（エンジンの登録を読むだけ）：arr[0]＋arr[1]×(クラス−初期クラス)＋arr[2]×(Lv−1)
      const sv = (d, key, lv) => {
        const D = RD.DICE[d.id] || RD.DICE[d.type]; if (!D || !D[key]) return null;
        const a = D[key], ic = (RD.INIT_CLASS && RD.INIT_CLASS[D.rar]) != null ? RD.INIT_CLASS[D.rar] : (D.rar === 'H' ? 5 : 7);
        if (!Array.isArray(a)) return a;
        return a[0] + (a[1] || 0) * (d.cls - ic) + (a[2] || 0) * (lv - 1);
      };
      const ATTACK = {}; // 攻撃するダイス（主力以外）の 攻撃力(Lv)・間隔
      for (const d of DECK) {
        if (MAIN.has(d.type) || d.attacks === false) continue;
        const D = RD.DICE[d.id] || RD.DICE[d.type]; if (!D || !D.atk || !D.spd) continue;
        ATTACK[d.type] = { d, spd: Array.isArray(D.spd) ? D.spd[0] : D.spd };
      }
      const cbInfo = dinfo(CB);
      const CRACK = !!dinfo('crack');
      const cbSpd = cbInfo ? ((RD.DICE[cbInfo.id] || RD.DICE.combo).spd || [1.2])[0] : 1.2;

      // ---- HP表 ----
      const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
      const dHP = info.hpSpec !== '6.0.5' ? (w => w === 1 ? 100 : 20 * (w - 1) * (w + 4) * (w + 6))
                                          : (w => w === 1 ? 100 : 100 * (w - 1) * (w + 6));
      const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
      const spawnSteps = w => Math.ceil(waveT(w) / waveDt(w));
      const bc = [0, 0];
      const baseHP = w => { while (bc.length <= w) { const pw = bc.length - 1; bc.push(bc[pw] + waveK(pw) * dHP(pw)); } return bc[w]; };
      const tableHP = (w, k) => baseHP(w) + k * dHP(w);
      const deathOn = w => info.cfg.deathWave != null && info.hpSpec !== '6.0.5' && w >= info.cfg.deathWave;
      const bossTravel = w => TRACK / (0.6 * (deathOn(w) ? 1 + (info.cfg.deathSpeedUp || 0) : 1));

      const atkMulAt = n => { const f = Math.floor(n); let m = 1; for (let k = 1; k <= f; k++) m += 1 / Math.ceil(k / 10); return m + (n - f) / Math.ceil((f + 1) / 10); };
      const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
      const KSTAR = (HAS_C || HAS_R) ? o.kStar : o.kStarBless;
      const SATVAL = !(HAS_C || HAS_R) || o.satValCombo;
      const ST = { hadStar: false, prog: -1, progT: 0 };

      return { decide(obs) {
        if (obs.call > 0 && obs.results.some(r => r.reason === 'limit')) return null;
        const ctl = obs.control || {};
        const RS = HAS_R ? (obs.deck.find(d => d.type === 'rd2combo') || {}) : {};
        const TR = !!RS.transcended, R2OWN = TR ? 'kyokugen' : 'rd2combo';
        const deckTypes = obs.deck.map(d => d.type === 'rd2combo' && TR ? 'kyokugen' : d.type);
        const bw = obs.field && obs.field.blessing && obs.field.blessing.weights;
        const deckW = bw && bw.length === deckTypes.length ? bw.slice() : deckTypes.map(() => 1 / deckTypes.length);
        const st = t => obs.deck.find(d => d.type === t);
        const LV = {}; for (const d of obs.deck) LV[d.type] = d.lv || 1;
        const paraCrit = {}; for (const q of (obs.field && obs.field.paradise) || []) paraCrit[q.cell] = q.crit;
        const critOps = obs.wave < o.critOpsOffWave;
        const isCrit = i => critOps && paraCrit[i] != null;

        // ---- 主力の状態 ----
        const nC0 = HAS_C ? (obs.combo || 0) : 0;
        const bd = HAS_B ? st(BD) : null;
        const MP = (bd && bd.ax && bd.ax.monopoly) || null;
        const tot = (bd && bd.total) || { dmg: 0, spd: 0, cd: 0, crit: 0, sp: 0, shots: 0 };
        const myth = (MP && MP.mythic) || {};
        const adaptFx = !!myth.adapt, summonFx = !!myth.summon;
        const gMax = (bd && bd.gaugeMax) || 10;
        const gMul = myth.five ? 5 : o.gaugeMulExp;
        const nB0 = bd ? bd.blessings + (bd.gauge || 0) / gMax : 0;
        const gainB = pips => pips * gMul / gMax;
        const skinUp = obs.field && obs.field.blessing && obs.field.blessing.up === BD ? 1 + (obs.field.blessing.atkUp || 0.1) : 1;
        const BLS = {
          dmg: 1 + ((MP ? MP.baseDmg : 200) + (tot.dmg || 0)) / 100,
          spd: 1 + (tot.spd || 0) / 100,
          cd: CD + (tot.cd || 0) / 100,
          crit: (MP ? MP.critAdd : 0) / 100,
          extra: (bd && bd.extraShots) || 0, extraP: (bd && bd.extraProb) || 0.2 };
        const bdN = BLESS_BUFF ? st(BD) : null, totN = (bdN && bdN.total) || null;
        const GB = totN ? { dmg: 1 + (totN.dmg || 0) / 100, spd: 1 + (totN.spd || 0) / 100, cd: (totN.cd || 0) / 100, crit: (totN.crit || 0) / 100,
          extra: bdN.extraShots || 0, extraP: bdN.extraProb || 0.2 } : null;
        const blessAtk = n => 60 * atkMulAt(Math.max(0, n)) * skinUp * BLS.dmg;
        const comboAtk = (n, lv) => { const B = sv(cbInfo, 'atk', lv) || 50, Dv = sv(cbInfo, 'D', lv) || 16; return B + Dv * n * (n + 1) / 2; };
        const N = (nC, nB, nR) => ({ c: nC, b: nB, r: nR == null ? nR0 : nR });
        const nR0 = HAS_R ? (TR ? (RS.stack || 0) : (RS.combo || 0)) : 0;
        const R2BASE = RS.base || 0;
        const n0 = N(nC0, nB0, nR0);
        const progOf = n => n.c + n.b + n.r;
        // RD2・極限の1発と間隔。trans/base を渡すと超越後として数える（超越の判断用）
        const rd2Atk = (n, lv, p, trans, base) => {
          if (!trans) return 50 + 50 * (lv - 1) + 50 * (p - 1) + (8 * (lv - 1) + 5 * (p - 1) + 12 * (R2C - 3)) * n;
          const T = base * (1.5 + 0.1 * R2C) + n + (p === 7 ? base : 0);
          return (1000 + 100 * (lv - 1) + 300 * (p - 1)) * (1 + T * (10 + (lv - 1) + (p - 1)) / 100);
        };
        const R2V = { trans: TR, base: R2BASE }; // 火力の計算で使う超越の状態（超越の判断のときだけ書き換える）
        const rd2Gain = () => R2V.trans ? (R2V.base >= 777 ? 6 : R2V.base >= 200 ? 3 : o.rd2Gain) : o.rd2Gain;

        const drag = ctl.dragTime || 0;
        const tSlow = obs.board.reduce((m, d) => Math.max(m, d && d.timeSlow ? d.timeSlow : 0), 0);

        // ---- 必要な火力と重み ----
        const sumHp = es => es.reduce((s, e) => s + Math.max(0, e.hp), 0);
        const etaOf = e => Math.max(0, TRACK - e.pos) / Math.max(e.speed, 0.01);
        const bossMul = t => (o.bossNeedMul && t && o.bossNeedMul[t] != null) ? o.bossNeedMul[t] : 1;
        const bossPred = (w, absorbed) => tableHP(w, spawnSteps(w)) * o.bossHpMul + absorbed;
        const inflow = (w, H) => o.inflowMul * (1 + o.sendFactor) / waveDt(w) * H;
        const Hahead = (w, el) => { const t = el + o.lookAhead; if (t < waveT(w)) return tableHP(w, clamp(Math.floor(t / waveDt(w)) + 1, 1, spawnSteps(w))); return tableHP(w + 1, 1); };
        let w = obs.wave, H, needZ, needB, wz, wb;
        const nextType = obs.nextBoss ? obs.nextBoss.type : null;
        const bossNow = obs.phase === 'boss' && obs.boss;
        const tLeft = obs.timeLeft == null ? 0 : obs.timeLeft;
        if (obs.phase === 'wave') {
          const T = waveT(w), el = T - tLeft;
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
        } else {
          if (obs.phase !== 'intro') w = obs.wave + 1;
          H = tableHP(w, 1);
          needZ = inflow(w, H);
          needB = bossPred(w, 0) / (bossTravel(w) * o.bossKillFrac) * bossMul(nextType);
          wz = 1; wb = obs.phase === 'intro' ? 1 : o.bossWeightMin;
        }
        needZ = Math.max(needZ, 1); needB = Math.max(needB, 1);
        const nEnemy = Math.max(obs.enemies.length, 2);

        const tl = obs.phase === 'wave' ? tLeft : Infinity;
        const leonPre = nextType === 'leon' && tl <= o.leonLead;
        const leonStop = leonPre && obs.wave >= o.leonStopFromWave;
        let knight = (nextType === 'knight' && !bossNow) || !!(bossNow && obs.boss.type === 'knight' && obs.boss.cast === 0);

        // ---- 盤面の表現と予告 ----
        const rep = d => d ? { type: d.type, pips: d.pips, sealed: !!d.sealed || (d.silenceLeft || 0) > 0, hacked: !!d.hacked,
          grow: d.type === 'growth' && d.state && d.state.growLeft != null ? d.state.growLeft : null } : null;
        const cur = obs.board.map(rep);
        const pend = (obs.pending || []).filter(q => q.kind === 'meteor' && q.from !== 'partner');
        const early = new Set();
        for (const q of pend) if (q.in <= drag + 0.05) (q.cells || []).forEach(i => early.add(i));
        const future = b => { if (!pend.length) return b; const f = b.slice(); for (const q of pend) for (const i of (q.cells || [])) f[i] = null; return f; };
        const mk = (t, p) => ({ type: t, pips: p, sealed: false, hacked: false, grow: t === 'growth' && p < 7 ? 99 : null });

        const canPair = (x, y) => {
          if (x.pips !== y.pips || x.sealed || y.sealed) return false;
          if (x.type === 'joker' && y.type !== 'joker') return true;
          if (y.type === 'joker' && x.type !== 'joker') return true;
          if (x.pips >= 7) return false;
          if (x.type === y.type) return true;
          if (adaptFx && (x.type === BD || y.type === BD)) return true;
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
        // ToA 1.1.0：出目 careSatPips 以上の衛星に出目 careMainPips 以上の主力が隣接するまでは、活性を気にしない
        const careNow = !o.toaCare || !SATS.length || base0.some((d, i) => d && SAT.has(d.type) && d.pips >= o.careSatPips
          && nb[i].some(j => base0[j] && MAIN.has(base0[j].type) && base0[j].pips >= o.careMainPips));
        const tau = clamp(1 - room(base0) / o.Lref, 0, 1);

        // ---- 衛星 ----
        const cnt = (b, t) => { let c = 0; for (const d of b) if (d && d.type === t) c++; return c; };
        const actMap = b => { const m = {}; for (const t of SATS) m[t] = AC[t].includes(cnt(b, t)); return m; };
        const allAct = m => SATS.every(t => m[t]);
        // マス i のダイスが隣の衛星から受けるバフ
        const satBuff = (b, i, act, K) => {
          let spd = 0, crit = 0, atkAdd = 0, atkMul = 1, cp = 0, cAct = false, cCrit = 0, sat = 0;
          for (const j of nb[i]) {
            const n = b[j]; if (!n || n.sealed || !SAT.has(n.type)) continue;
            const p = n.pips, L = K[n.type] || 1, c = CLS[n.type] || 10, a = !!act[n.type];
            sat = Math.max(sat, p);
            if (n.type === 'moon') {
              let r = (0.07 + 0.01 * (c - 7)) * p + 0.02 * (L - 1); if (a) { r *= 1.03; crit = Math.max(crit, 0.05 * p); atkAdd = Math.max(atkAdd, 0.1 * p); }
              spd = Math.max(spd, r);
            } else if (n.type === 'ax_comet') {
              let r = (0.07 + 0.01 * (c - 10)) * p + 0.02 * (L - 1); if (a) r *= 1 + 0.035 * p;
              spd = Math.max(spd, r);
              if (p > cp) { cp = p; cAct = a; cCrit = a ? 0.01 * p * p + 0.01 * L : 0; }
            } else if (n.type === 'bloodmoon') {
              const mult = (a ? 1 + c / 20 : 1) * p;
              spd = Math.max(spd, mult > 1 ? 1 - 1 / mult : 0);
              if (a) atkMul = Math.max(atkMul, p);
            }
          }
          let sc = 0; for (const j of nb[i]) { const n = b[j]; if (n && !n.sealed && n.type === 'scope') sc = Math.max(sc, n.pips); }
          return { spd: Math.min(0.95, spd), crit, atkAdd, atkMul, cp, cAct, cCrit, sat, sc };
        };
        // マス i のダイスの火力 [ボス, 雑魚]
        const cellFire = (b, i, n, act, K) => {
          const d = b[i];
          if (!d || d.sealed) return [0, 0];
          const isB = d.type === BD && HAS_B, isC = d.type === CB && HAS_C, isR = HAS_R && (d.type === 'rd2combo' || d.type === 'kyokugen');
          const ot = (!isB && !isC && !isR) ? ATTACK[d.type] : null;
          if (!isB && !isC && !isR && !ot) return [0, 0];
          const bf = satBuff(b, i, act, K);
          const V = 1 / Math.max(0.05, 1 - Math.min(0.95, bf.spd - tSlow));
          const rT = isR && (R2V.trans || d.type === 'kyokugen');
          const base = isB ? blessAtk(n.b) : isC ? comboAtk(n.c, K[CB] || 1) : isR ? rd2Atk(n.r, K.rd2combo || 1, d.pips, rT, R2V.base) : (sv(ot.d, 'atk', K[d.type] || 1) || 20);
          const interval = isB ? 1.0 : isC ? cbSpd : isR ? (rT ? 0.7 : 0.8) : ot.spd;
          const gb = !isB && GB;
          const Ap = base * (1 + bf.atkAdd) * bf.atkMul * (gb ? GB.dmg : 1);
          const c = Math.min(1, C0 + Math.max(bf.crit, paraCrit[i] || 0) + (isB ? BLS.crit : gb ? GB.crit : 0));
          const cdx = isB ? BLS.cd : CD + (gb ? GB.cd : 0);
          const Kc = (1 - c) + c * cdx;
          const rate = d.pips * V / interval * (isB ? BLS.spd : gb ? GB.spd : 1);
          let e = (1 - c) * Math.min(Ap, H) + c * Math.min(Ap * cdx, H);
          const e0 = e;
          if (d.type === 'death') e += 0.09 * H;                                    // 死：1発9%で即死
          if (d.type === 'lightsword') e += (sv(dinfo('lightsword'), 'prob', K.lightsword || 1) || 0.079) * 0.5 * H; // 光の剣：現在HPの50%
          // 彗星の追加弾
          let fB = 1, fZ = 1;
          if (bf.cp) {
            const pf = Math.min(1, 0.1 * bf.cp), cc = Math.max(c, bf.cAct ? Math.min(1, bf.cCrit) : 0);
            const Kf = (1 - cc) + cc * cdx, ef = (1 - cc) * Math.min(Ap, H) + cc * Math.min(Ap * cdx, H);
            fB += pf * bf.cp * Kf / Kc;
            fZ += (pf * bf.cp * ef + pf * Math.min(bf.cp, nEnemy - 1) * e) / Math.max(e, 1e-9);
          }
          if (bf.sc) { // スコープ：攻撃のたびに確率で、先頭以外の敵へ出目の数まで追加弾（会心率50%以上）
            const ps = Math.min(1, 0.20 + 0.03 * ((CLS.scope || 10) - 7) + 0.03 * ((K.scope || 1) - 1)), cs = Math.max(c, 0.5);
            const es = (1 - cs) * Math.min(Ap, H) + cs * Math.min(Ap * cdx, H);
            fZ += ps * Math.min(bf.sc, nEnemy - 1) * es / Math.max(e0, 1e-9);
          }
          const ex = isB && BLS.extra ? 1 + BLS.extraP * Math.min(BLS.extra, nEnemy - 1) : gb && GB.extra ? 1 + GB.extraP * Math.min(GB.extra, nEnemy - 1) : 1;
          const sg = d.hacked ? -1 : 1;
          if (rT) { const k = R2V.base >= 777 ? 2 : 1; if (R2V.base >= 300) fB *= 3 * k; if (R2V.base >= 400) fZ *= 1 + k * Math.min(1, (nEnemy - 1) / 2); }
          return [sg * rate * Ap * Kc * fB, sg * rate * e * ex * fZ];
        };
        const fireRaw = (b, n, act, K) => {
          let fb = 0, fz = 0;
          for (let i = 0; i < 15; i++) { const f = cellFire(b, i, n, act, K); fb += f[0]; fz += f[1]; }
          if (CRACK) { // 亀裂：盤面の最も高い出目の亀裂×3段（ボスは全部、雑魚は半分）
            let cp = 0; for (const d of b) if (d && d.type === 'crack' && !d.sealed) cp = Math.max(cp, d.pips);
            if (cp) { const m = 3 * (sv(dinfo('crack'), 'pct', K.crack || 1) || 0.044) * cp; fb *= 1 + m; fz *= 1 + 0.5 * m; }
          }
          return [fb, fz];
        };
        // 活性の保険：活性していない衛星があれば、次の1手で戻した後の火力×戻しやすさ との大きいほう
        const fireEff = (b, n, K) => {
          const act = actMap(b);
          if (!careNow) { const all = {}; for (const t of SATS) all[t] = true; return fireRaw(b, n, all, K); }
          if (allAct(act)) return fireRaw(b, n, act, K);
          let best = fireRaw(b, n, act, K);
          const take = (f, r) => { const v = [f[0] * r, f[1] * r]; if (v[0] + v[1] > best[0] + best[1]) best = v; };
          const avg = (bb, i, j, p) => { let f = [0, 0]; deckTypes.forEach((t, ti) => { const b2 = bb.slice(); b2[i] = null; b2[j] = mk(t, p); const r = fireRaw(b2, n, actMap(b2), K); f[0] += deckW[ti] * r[0]; f[1] += deckW[ti] * r[1]; }); return f; };
          for (const t of SATS) {
            if (act[t]) continue;
            const mc = cnt(b, t), A = AC[t];
            let copyDone = false, adDone = false, mmDone = false;
            for (let i = 0; i < 15 && !(copyDone && adDone && mmDone); i++) {
              const d = b[i]; if (!d || d.sealed) continue;
              if (!copyDone && d.type === 'joker' && A.includes(mc + 1)) {
                for (let j = 0; j < 15; j++) if (b[j] && b[j].type === t && b[j].pips === d.pips) {
                  const b2 = b.slice(); b2[i] = mk(t, d.pips); take(fireRaw(b2, n, actMap(b2), K), o.repairCopy); copyDone = true; break;
                }
              }
              if (!adDone && d.type === 'adaptive' && d.pips < 7 && A.includes(mc - 1)) {
                for (let j = 0; j < 15; j++) if (b[j] && b[j].type === t && b[j].pips === d.pips && !b[j].sealed) { take(avg(b, i, j, d.pips + 1), o.repairMerge); adDone = true; break; }
              }
              if (!mmDone && d.type === t && d.pips < 7 && (A.includes(mc - 2) || A.includes(mc - 1))) {
                for (let j = i + 1; j < 15; j++) if (b[j] && b[j].type === t && b[j].pips === d.pips && !b[j].sealed) { take(avg(b, i, j, d.pips + 1), o.repairMerge); mmDone = true; break; }
              }
            }
          }
          return best;
        };
        const fireG = (b, n, K) => {
          let gi = -1, gl = Infinity;
          for (let i = 0; i < 15; i++) { const d = b[i]; if (d && d.type === 'growth' && !d.sealed && d.grow != null && d.grow <= o.growH && d.grow < gl) { gl = d.grow; gi = i; } }
          if (gi < 0) return fireEff(b, n, K);
          const f = [0, 0];
          deckTypes.forEach((t, ti) => { const b2 = b.slice(); b2[gi] = mk(t, b[gi].pips + 1); const r = fireEff(b2, n, K); f[0] += deckW[ti] * r[0]; f[1] += deckW[ti] * r[1]; });
          return f;
        };
        // ナイト：変換後は「各ダイスが主力になる確率×主力の素の火力」（衛星のバフは入れない）
        const mainPip = (n, K) => {
          let s = 0;
          deckTypes.forEach((t, ti) => {
            if (t === BD && HAS_B) { const c = Math.min(1, C0 + BLS.crit); s += deckW[ti] * BLS.spd * blessAtk(n.b) * ((1 - c) + c * BLS.cd); }
            if (t === CB && HAS_C) { s += deckW[ti] / cbSpd * comboAtk(n.c, K[CB] || 1) * ((1 - C0) + C0 * CD); }
            if ((t === 'rd2combo' || t === 'kyokugen') && HAS_R) { s += deckW[ti] / (R2V.trans ? 0.7 : 0.8) * rd2Atk(n.r, K.rd2combo || 1, 1, R2V.trans, R2V.base) * ((1 - C0) + C0 * CD); }
          });
          return s;
        };
        const fire = (b, n, K) => {
          let [fb, fz] = fireG(b, n, K);
          if (knight) {
            const mp = mainPip(n, K); let fr = 0;
            for (let i = 0; i < 15; i++) { const d = b[i]; if (d && !d.sealed) fr += d.pips * mp; }
            fb = o.knightActual * fb + (1 - o.knightActual) * fr;
          }
          return [fb, fz];
        };

        // ---- 盤面の値 Φ ----
        const phi = (b, n, K) => {
          K = K || LV;
          let v = o.kL * tau * room(b) / o.Lref;
          const mains = {}, jokers = {};
          let W = 0, tok = 0, star = 0, grow = 0, starB = 0, satHi = 0, critP = 0;
          const plq = {}, ammo = {};
          for (let i = 0; i < 15; i++) {
            const d = b[i]; if (!d) continue;
            W += Math.pow(2, d.pips - 1);
            if (isCrit(i)) critP += o.critPen[d.pips] || 0;
            if (MAIN.has(d.type) && !d.sealed && !d.hacked) { const k = d.type + '|' + d.pips; mains[k] = (mains[k] || 0) + 1; }
            if (d.type === BD && HAS_B && d.pips === 7) starB++;
            if (d.type === 'joker') jokers[d.pips] = (jokers[d.pips] || 0) + 1;
            if (SAT.has(d.type)) {
              if (d.pips === 7) star = Math.max(star, (KSTAR[d.type] != null ? KSTAR[d.type] : 1) * (i === o.b2Cell ? o.b2Mul : 1));
              else if (SATVAL) satHi = Math.max(satHi, (o.satVal[d.type] || [])[d.pips] || 0);
            }
            if (d.type === 'growth' && d.pips < 7) grow += d.pips / 6;
            if (PLACE[d.type] && !d.sealed) plq[d.type] = (plq[d.type] || 0) + (PLACE[d.type] === 'count' ? 1 : d.pips);
            if (DIS.has(d.type) && d.pips < 7) ammo[d.pips] = (ammo[d.pips] || 0) + 1;
            if (!d.sealed && (d.type === 'joker' || d.type === 'adaptive'))
              tok += (d.type === 'joker' ? o.tokJoker : o.tokAdaptive) * (0.5 + 0.5 * Math.pow(2, -(d.pips - 1)));
          }
          let seed = 0;
          for (const k in mains) {
            const p = +k.split('|')[1]; if (p > o.seedMaxPips) continue;
            let h = 0; for (let j = 1; j <= mains[k]; j++) h += 1 / j;
            seed += Math.pow(2, -(p - 1)) * (p === 1 && nextType !== 'leon' ? o.seed1Mul : 1) * h / Math.max(1, MAIN.size);
          }
          v += o.kSeed * (1 - tau) * seed;
          let wait = 0; for (const k in jokers) { let has = false; for (const t of MAIN) if (mains[t + '|' + k]) has = true; if (!has) wait += jokers[k]; }
          v -= o.kJoker * tau * wait;
          if (critOps && critP) v -= o.kCrit * critP * o.critRelaxW / (o.critRelaxW + W);
          v -= o.kW * (0.5 + tau) * W / 64;
          v += o.kTok * (1 - 0.5 * tau) * tok;
          for (const t in plq) v += o.kPlace * (1 - Math.exp(-plq[t] / ((o.placeQ && o.placeQ[t]) || 3)));
          for (const k in ammo) v += o.kAmmo * Math.min(ammo[k], 2) / 2;
          v += star + (star ? 0 : satHi) + o.kStarBlessDie * starB + o.kGrow * grow;
          const [fb, fz] = fire(b, n, K);
          const u = r => o.marginHi * (1 - Math.exp(-Math.max(r, 0) / o.marginHi));
          v += o.kFire * (wz * u(fz / needZ) + wb * u(fb / needB));
          v += o.kShort * (wz * Math.min(0, fz / needZ - 1) + wb * Math.min(0, fb / needB - 1));
          return v;
        };

        let [fb0, fz0] = fire(base0, n0, LV);
        if (knight) {
          knight = false; const fbr = fire(base0, n0, LV)[0]; knight = true;
          const hp = bossNow ? obs.boss.hp : bossPred(obs.wave, sumHp(obs.enemies));
          const pierceT = bossNow ? Math.max(0.5, obs.boss.skillIn || 0) : 2 + (info.cfg.bossIntro || 0);
          if (fbr * pierceT >= hp * o.knightPierce) { knight = false; [fb0, fz0] = fire(base0, n0, LV); }
        }
        if (knight) wb *= o.knightBossMul;
        const phiNow = phi(base0, n0);
        const act0 = !careNow || allAct(actMap(base0));
        const hasStar = cur.some(d => d && SAT.has(d.type) && d.pips === 7 && (d.type !== 'bloodmoon'));
        if (hasStar) ST.hadStar = true;
        const prog0 = progOf(n0);
        if (prog0 > ST.prog + 1e-9) { ST.prog = prog0; ST.progT = obs.t; }

        // ---- 主力を守る禁止：最も火力の出ている主力1個 ----
        const actAll = {}; for (const t of SATS) actAll[t] = true;
        const fOne = (b, i) => { const d = b[i]; if (!d || !MAIN.has(d.type) || d.sealed) return 0; return cellFire(b, i, n0, actAll, LV)[0]; };
        const rankCell = i => { const k = o.topOrder.indexOf(i); return k >= 0 ? k : o.topOrder.length + (i % 5) * 3 + Math.floor(i / 5); };
        const topCells = (() => {
          if (!o.banTopDrop || !SATS.length) return [];
          if ((o.banTopFor === 'bless' && !HAS_B) || (o.banTopFor === 'combo' && !HAS_C && !HAS_R)) return [];
          let best = -1, bv = 0;
          for (let i = 0; i < 15; i++) { const v = fOne(obs.board, i); if (v <= 0) continue;
            if (v > bv * (1 + 1e-9) || (Math.abs(v - bv) <= bv * 1e-9 && rankCell(i) < rankCell(best))) { bv = v; best = i; } }
          if (best < 0 || satBuff(obs.board, best, actAll, LV).sat < o.topMinSat) return [];
          return [[best, bv]];
        })();
        const banned = (from, to, kind) => {
          if (!topCells.length) return false;
          const b = obs.board.slice();
          if (kind === 'hole') b[from] = null;
          else if (kind === 'copy') b[from] = { type: b[to].type, pips: b[from].pips, sealed: false };
          else if (kind === 'swap') { const t = b[from]; b[from] = b[to]; b[to] = t; }
          else if (kind === 'feed') { b[from] = null; b[to] = { type: b[to].type, pips: b[to].pips + 1, sealed: false }; }
          else { b[from] = null; b[to] = { type: '?', pips: b[to].pips + 1, sealed: false }; }
          if (kind === 'swap') { let mx = 0; for (let k = 0; k < 15; k++) mx = Math.max(mx, fOne(b, k)); return mx < topCells[0][1] * (1 - 1e-9); }
          for (const [i, v] of topCells) if (fOne(b, i) < v * (1 - 1e-9)) return true;
          return false;
        };

        // ---- PU：コンボ・衛星のうち火力が最も上がるもの ----
        const fe = obs.front;
        const danger = bossNow ? (obs.enemies.find(e => e.bossLike) || { progress: 0 }).progress >= o.bossDangerProg
                               : !!(fe && fe.progress >= o.dangerProg);
        const puTypes = [...(HAS_C ? [CB] : []), ...(HAS_R ? ['rd2combo'] : []), ...SATS, ...['crack', 'scope', 'lightsword'].filter(t => dinfo(t))];
        const tryPu = why => {
          let bestT = null, bestV = (fb0 * wb + fz0 * wz) * 1.001;
          for (const t of puTypes) {
            const d = st(t); if (!d || d.puCost == null || obs.sp < d.puCost || d.lv >= (d.puMax || 5)) continue;
            const K = Object.assign({}, LV, { [t]: d.lv + 1 });
            const [b1, z1] = fire(base0, n0, K);
            const v = b1 * wb + z1 * wz;
            if (v > bestV) { bestV = v; bestT = t; }
          }
          if (!bestT) return null;
          return { ops: [{ op: 'powerUp', type: bestT }], more: true, note: `PU（${why}）${bestT} Lv${LV[bestT]}→${LV[bestT] + 1}` };
        };
        const full = obs.board.every(Boolean);

        // ---- 超越（RD2コンボ） ----
        if (ST.life != null && obs.life < ST.life) ST.lifeT = obs.t;
        ST.life = obs.life;
        if (HAS_R && RS.canTranscend && !TR && (RS.combo || 0) >= o.transMinCombo) {
          const satsAct = !SATS.length || allAct(actMap(base0));
          const front = fe ? fe.progress || 0 : 0;
          const pushFail = satsAct && fz0 / needZ < o.transZ && front >= o.transProg;
          const lifeHit = ST.lifeT != null && obs.t - ST.lifeT <= o.transLifeT;
          const bossSoon = bossNow || obs.phase === 'intro' || (obs.phase === 'wave' && tl <= o.transLead);
          const bossShort = bossSoon && fb0 / needB < o.transB;
          if (pushFail || danger || lifeHit || bossShort) {
            R2V.trans = true; R2V.base = RS.combo;
            const bt = base0.map(d => d && d.type === 'rd2combo' ? Object.assign({}, d, { type: 'kyokugen' }) : d);
            const [fb1, fz1] = fire(bt, N(nC0, nB0, 0), LV);
            R2V.trans = false; R2V.base = 0;
            const w0 = fb0 * wb / needB + fz0 * wz / needZ, w1 = fb1 * wb / needB + fz1 * wz / needZ;
            if (w1 >= w0 * o.transGain)
              return { ops: [{ op: 'special', type: 'rd2combo' }], more: true,
                note: `超越（コンボ${RS.combo}・${pushFail ? '押し返せない' : danger ? '危ない' : lifeHit ? 'ライフを失った' : 'ボスに足りない'}・火力×${(w1 / Math.max(w0, 1e-9)).toFixed(1)}）` };
          }
        }
        // ---- レオン前（2Wまで）：出目1の主力を合成 ----
        const leonForce = leonPre && obs.wave <= o.leonForceToWave;
        const toAdaptive = a => {
          const X = obs.board[a.from], Y = obs.board[a.to];
          if (a.result !== 'merge' || !MAIN.has(X.type) || X.type !== Y.type || X.pips !== 1 || !o.main1UseAdaptive) return a;
          const alt = obs.legal.acts.filter(q => q.result === 'merge' && obs.board[q.from].pips === 1 && !early.has(q.from) && !early.has(q.to)
            && ((obs.board[q.from].type === 'adaptive' && obs.board[q.to].type === X.type) || (obs.board[q.from].type === X.type && obs.board[q.to].type === 'adaptive')) && !banned(q.from, q.to, 'merge'));
          if (!alt.length) return a;
          const rank = q => (q.to === a.to ? 0 : [q.from, q.to].includes(a.to) || [q.from, q.to].includes(a.from) ? 1 : 2);
          return alt.reduce((p, q) => rank(q) < rank(p) ? q : p);
        };
        if (leonForce && !ctl.dragging && !(ctl.actReadyIn > 0)) {
          const f = obs.legal.acts.filter(a => a.result === 'merge' && obs.board[a.from].pips === 1
            && (MAIN.has(obs.board[a.from].type) || MAIN.has(obs.board[a.to].type)) && !early.has(a.from) && !early.has(a.to) && !banned(a.from, a.to, 'merge'));
          if (f.length) {
            const a = toAdaptive(f[0]);
            return { ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: 'merge' }], more: true, note: 'レオン前（2Wまで）：出目1の主力を合成' };
          }
        }
        // ---- 召喚 ----
        const summonEV = (b, cell) => { let ev = 0; deckTypes.forEach((t, ti) => { const b2 = b.slice(); b2[cell] = mk(t, 1); ev += deckW[ti] * phi(future(b2), n0); }); return ev; };
        const useTol = ((HAS_C || HAS_R) && o.summonTolCombo) || (!HAS_C && !HAS_R && HAS_B && o.summonTolBless);
        if (obs.legal.summon && !(ctl.summonReadyIn > 0) && !leonStop) {
          if (!useTol || !act0 || fz0 / needZ < 1) return { ops: [{ op: 'summon' }], more: true, note: '召喚' };
          const empt = []; for (let i = 0; i < 15; i++) if (!cur[i]) empt.push(i);
          let ev = 0;
          for (const i of empt) deckTypes.forEach((t, ti) => { const b = cur.slice(); b[i] = mk(t, 1); ev += deckW[ti] * phi(future(b), n0) / empt.length; });
          if (ev - phiNow > -o.summonTol) return { ops: [{ op: 'summon' }], more: true, note: `召喚 ΔΦ=${(ev - phiNow).toFixed(2)}` };
        }

        // ---- 重ねる操作 ----
        if (ctl.dragging || ctl.actReadyIn > 0) return null;
        const acts = obs.legal.acts.filter(a => a.result === 'merge' || a.result === 'copy' || a.result === 'swap' || a.result === 'feed');
        // ---- 合成で撃つ妨害の撃ち時 ----
        const opp = obs.opponent;
        const oppFront = opp && opp.front ? (opp.front.progress || 0) : 0;
        const oppBoss = !!(opp && (opp.boss || opp.phase === 'boss'));
        const safeZ = fz0 / needZ >= o.disSafe && !danger;
        const disOpen = {};
        for (const t of DIS) {
          if (t === 'ax_sakuya') { disOpen[t] = !!(bossNow && obs.boss.skillIn != null && obs.boss.skillIn <= o.sakuyaSkillIn && obs.boss.skillIn > 0) || danger; continue; }
          if (!opp) { disOpen[t] = false; continue; }
          const base = obs.wave >= o.disFromWave && safeZ && !bossNow && obs.phase !== 'intro';
          if (t === 'transfer') disOpen[t] = base && !oppBoss && obs.t - (ST.trT || -99) >= (oppNuke ? o.trGapNuke : o.trGap);
          else disOpen[t] = base && oppFront < o.disOppMax;
        }
        let best = null;
        const okKeys = obs.wave >= o.fullOnlyFromWave ? o.notFullKeys : o.notFullKeysEarly;
        const pendCells = new Set(pend.flatMap(q => q.cells || []));
        const shortNow = fz0 / needZ < o.notFullShort || fb0 / needB < o.notFullShortBoss * (bossNow ? 1 : 0);
        const dbg = [];
        // ToA 1.4.2〜1.4.3：最も出目の高い衛星（出目 satLockPips 以上）1個は合成に使わない
        const adjMain = i => nb[i].reduce((s2, j) => s2 + (cur[j] && MAIN.has(cur[j].type) ? cur[j].pips : 0), 0);
        let lockCell = -1;
        if (o.toaSatLock) for (let i = 0; i < 15; i++) { const d = cur[i]; if (!d || !SAT.has(d.type) || d.sealed || d.pips < o.satLockPips) continue;
          const L0 = cur[lockCell]; if (lockCell < 0 || d.pips > L0.pips || (d.pips === L0.pips && adjMain(i) > adjMain(lockCell))) lockCell = i; }
        const strong = obs.wave >= o.strongFromWave && cur.some((d, i) => d && SAT.has(d.type) && d.pips >= o.strongSatPips && nb[i].some(j => cur[j] && MAIN.has(cur[j].type)));
        const hasMainP = p => cur.some(d => d && MAIN.has(d.type) && d.pips === p);
        let bestGG = null;
        for (const a of acts) {
          if (early.has(a.from) || early.has(a.to)) continue;
          if (lockCell >= 0 && a.result === 'merge' && (a.from === lockCell || a.to === lockCell)) continue;
          if (o.toaW1Joker && obs.wave === 1 && cur[a.from] && cur[a.to] && (cur[a.from].type === 'joker' || cur[a.to].type === 'joker')) {
            const yt = cur[a.to].type, xp = cur[a.from].pips;
            if (!(a.result === 'copy' && (MAIN.has(yt) || (GROWS.has(yt) && xp >= o.jokerGrowthMinPips && !hasMainP(xp))))) continue;
          }
          const ggSkip = o.toaNoGrowthPair && !strong && a.result === 'merge' && cur[a.from] && cur[a.to] && GROWS.has(cur[a.from].type) && GROWS.has(cur[a.to].type);
          const x = cur[a.from], y = cur[a.to];
          if (!x || !y) continue;
          if (banned(a.from, a.to, a.result === 'merge' ? 'merge' : a.result)) continue;
          if (critOps && a.result === 'merge' && paraCrit[a.to] != null && paraCrit[a.from] == null && !pendCells.has(a.to) && x.pips + 1 > o.critMaxPips
            && acts.some(q => q.from === a.to && q.to === a.from)) continue;
          const isMerge = a.result === 'merge';
          const cM = isMerge && HAS_C && (x.type === CB || y.type === CB);
          const rOwn = isMerge && HAS_R && (x.type === R2OWN || y.type === R2OWN) && [x.type, y.type].every(t => t === R2OWN || t === 'adaptive');
          const rG = !isMerge || !HAS_R ? 0 : rOwn ? rd2Gain() : o.rd2Other;
          const bM = isMerge && HAS_B && (x.type === BD || y.type === BD);
          const main1 = leonStop && (cM || bM) && x.pips === 1;
          let bonus = 0;
          if (main1) bonus += o.kLeon1;
          const j1 = d => d.type === 'joker' && d.pips === 1;
          if ((j1(x) && !(a.result === 'copy' && MAIN.has(y.type))) || (isMerge && j1(y))) bonus -= o.joker1Pen;
          if (a.result === 'copy' && y.type === 'adaptive') bonus -= o.jokerToAdaptivePen;
          if (isMerge && critOps) for (const i of [a.from, a.to]) {
            const d = cur[i];
            if (paraCrit[i] == null || !MAIN.has(d.type) || d.pips < o.critComboMinPips) continue;
            bonus -= o.critComboPen;
          }
          let key, ev = 0, E, actAfter = 0, disFire = null;
          if (a.result === 'swap') {
            key = 'swap';
            const b = cur.slice(); b[a.from] = y; b[a.to] = x;
            ev = phi(future(b), n0); actAfter = allAct(actMap(b)) ? 1 : 0;
            E = -o.swapCost;
            const S0 = E + ev - phiNow;
            if (!full && S0 <= o.swapMin) continue;
          } else if (a.result === 'feed') {
            key = 'N>' + role(y.type);
            const b = cur.slice(); b[a.from] = null; b[a.to] = mk(y.type, y.pips + 1);
            ev = phi(future(b), n0); actAfter = allAct(actMap(b)) ? 1 : 0;
            E = (o.eff && o.eff[key]) != null ? o.eff[key] : 0.1;
          } else if (a.result === 'copy') {
            key = 'J>' + role(y.type);
            if (DIS.has(y.type) && disOpen[y.type] && !cur.some((d, k) => d && k !== a.to && d.type === y.type && d.pips === y.pips && !d.sealed)) bonus += o.kDisCopy;
            const b = cur.slice(); b[a.from] = mk(y.type, x.pips);
            ev = phi(future(b), n0); actAfter = allAct(actMap(b)) ? 1 : 0;
            E = key === 'J>S' ? (x.pips <= o.satCopy.splitPips ? o.satCopy.lo : o.satCopy.hi) : ((o.eff && o.eff[key]) || 0);
          } else {
            key = keyOf(x.type, y.type);
            const n1 = N(nC0 + (cM ? 1 : 0), nB0 + (bM ? gainB(x.pips) : 0), nR0 + rG);
            const fx = bM && summonFx;
            deckTypes.forEach((t, ti) => {
              const b = cur.slice(); b[a.from] = null; b[a.to] = mk(t, x.pips + 1);
              const nn = (HAS_R && t === R2OWN && x.pips + 1 === 7) ? N(n1.c, n1.b, n1.r + o.rd2Star) : n1;
              if (fx) deckTypes.forEach((t2, tj) => { const b2 = b.slice(); b2[a.from] = mk(t2, 1); ev += deckW[ti] * deckW[tj] * phi(future(b2), nn); });
              else ev += deckW[ti] * phi(future(b), nn);
              actAfter += deckW[ti] * (allAct(actMap(b)) ? 1 : 0);
            });
            E = (o.eff && o.eff[key]) != null ? o.eff[key] : 0.1;
            const dT = DIS.has(x.type) ? x.type : DIS.has(y.type) ? y.type : null;
            if (dT && disOpen[dT]) { bonus += o.kDisFire - Math.min(0, E); disFire = dT; }
          }
          const repair = careNow && !act0 && actAfter >= 0.79;
          const fxOk = o.summonFxNotFull && summonFx && bM;
          const k2 = key;
          if (!full && !repair && !shortNow && !fxOk && !pendCells.has(a.from) && !pendCells.has(a.to) && !x.hacked && !y.hacked && !main1 && !disFire
            && key !== 'swap' && !(okKeys || []).includes(k2) && !(o.notFullFeed || []).includes(k2) && !(DIS.has(y.type) && a.result === 'copy' && bonus > 0)) continue;
          const S = E - o.lowFirst * x.pips + ev - phiNow + bonus;
          if (o.debugActs) dbg.push(`${key}${x.pips} ${a.from}→${a.to} E${E.toFixed(2)} Δ${(ev - phiNow).toFixed(2)} b${bonus.toFixed(2)} S${S.toFixed(2)}`);
          if (ggSkip) { if (!bestGG || S > bestGG.S) bestGG = { a, S, key, repair, disFire }; continue; }
          if (!best || S > best.S) best = { a, S, key, repair, disFire };
        }
        if (!best && full && bestGG) best = bestGG; // ほかに手がないときだけ成長どうし
        // ---- 祝福ホール（独占） ----
        const holes = HAS_B ? (obs.legal.holes || []).filter(h => cur[h.from] && !early.has(h.from) && !banned(h.from, HOLE, 'hole')) : [];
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
        // ---- PU ----
        if (o.puMode !== 'never') {
          const stuck = full && (!best || best.S <= o.stuckS) && !obs.legal.summon;
          const starLost = ST.hadStar && !hasStar;
          if (danger && (stuck || starLost)) { const r = tryPu(stuck ? '詰み' : '星の衛星を失った'); if (r) return r; }
          if (o.puMode === 'free' && full && !obs.legal.summon) { const r = tryPu('空きなし'); if (r) return r; }
        }
        if (o.debugActs && dbg.length) ctx.log(`候補 ${dbg.join(' | ')}`);
        if (!best) return null;
        if (!full && !(best.S > o.minScoreNotFull)) return null;
        const stag = obs.t - ST.progT >= o.stagT && !bossNow && !danger && obs.phase === 'wave';
        if (full && best.S <= o.stuckS && !best.repair && act0 && hasStar && !(stag && best.S > -o.stagMaxLoss)) return null;
        const a = best.disFire ? best.a : toAdaptive(best.a);
        if (best.disFire === 'transfer') ST.trT = obs.t;
        return {
          ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }],
          more: true,
          note: `${best.key} 出目${obs.board[a.from].pips} ${a.from}→${a.to} S=${best.S.toFixed(2)} 雑魚${(fz0 / needZ).toFixed(2)} ボス${(fb0 / needB).toFixed(2)}${HAS_C ? ' コンボ' + nC0 : ''}${HAS_B ? ' 祝福' + nB0.toFixed(1) : ''}${HAS_R ? (TR ? ` 極限${R2BASE}+${nR0}` : ' RD2コンボ' + nR0) : ''}${act0 ? '' : ' 非活性'}${best.repair ? ' 活性に戻す' : ''}${best.disFire ? ' 撃つ:' + best.disFire : ''}${hasStar ? ' 星' : ''}${knight ? ' ナイト' : ''}`,
        };
      } };
    },
  });
})();
