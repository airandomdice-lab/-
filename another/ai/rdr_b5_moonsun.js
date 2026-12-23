// 帯5 月太陽の系統のAI（AI API v1）  rdr_b5_moonsun 0.2.0
// リリース版対戦AI作成プロジェクト「帯5 月太陽」のチャット（2026-12-18）。対戦トロフィークラス19・20の相手用。
// エンジン：AnotherRD 1.6.0（変えない）。乱数は ctx.rng だけ。
// 0.2.0（2026-12-18）：推し対面（月11太陽ロイヤル・スイッチ・盾11）は、判断・重ねる・召喚・ドラッグの間隔をすべて0.5秒に。月11太陽ロイヤルのロイヤルは召喚5回分のSPで打つ（ユーザー）。
//
// AIのID（1デッキに1つ。推し対面と通常の対面は別のAI）… 下の DECKS を見る。
// 土台のAIの本文は手を加えずに下に入れた（変えたのは HP の補正 1行だけ）。帯5で足したことは外側の包み（ファイルの最後）。
'use strict';
(function () {

const BASE = {};
const CAP = { defineAgent(id, def) { if (!BASE[id]) BASE[id] = def; }, tableHP: RD.tableHP };

// ======== 土台：ランカー月太陽スイッチAI 1.2.1（moonsun_switch_ranker_ai1.2.1.js）。本文はそのまま ========
(function (RD) {
// ランカー月太陽スイッチAI 1.2.1（AI API v1）  RD.defineAgent('moonsun_switch_ranker', ...)
//
// ===== 1.2.1（2026-11-17） =====
// ・スイッチ絞りをしない対面とウェーブ（ユーザー指定）
//     核対面（相手のデッキに核）：相手のスキンが祝福なら絞らない（sqNoField）。それ以外も8ウェーブ以降は絞らない（sqUntil）
//     コンボ対面（相手のデッキにコンボ。核はない）：15ウェーブ以降は絞らない
//   ボスを倒した後（ボス後の残り・ボス抽選）は、次のウェーブで判断する。絞っている途中で当てはまったら元に戻す
//
// ===== 1.2.0（2026-11-17） =====
// スイッチ絞りの「戻す」と「ウェーブ終盤のON」を、通路の敵のHP合計と月太陽の火力から決めるようにした
// ・戻した後の火力 F（HP/秒）＝ 補正係数 k × 式の火力（太陽ごとの見込み火力の合計）÷ horizon
//     k＝実測のダメージ÷式の火力×秒。絞っていない・太陽が活性・通路に敵3体以上・先頭が1つ目の角を越えている区間で測る。
//     測れるまで（5秒）は sqK0（0.05。実測で0.03〜0.10）
// ・戻す秒 T＝残りの入れ替えの手数×操作の間隔（＋太陽が活性していなければ2秒）
// ・戻す：通路の敵を先頭から順に、余裕＝ゴールまでの秒 − 余裕係数×（その敵までのHP合計÷F）。最小の余裕−T が2秒を切ったら戻す。
//     2つ目の角（8.5）を越えたら、計算に関係なく戻す（最後の安全）
// ・また絞る：先頭が中央より入口側で、絞っても余裕−（絞る手数×操作の間隔）が5秒以上あるとき
// ・ウェーブ終盤のON：入ってくる速さ I＝直近10秒に新しく出てきた敵のHP÷10。
//     残り秒 ≤ 余裕係数×通路のHP合計÷（F−I）＋T になったらON（遅くとも残り5秒）。F≦I なら空にできないのですぐON
// ・余裕係数（案A）：初期1.0。1つ目の角まで押し返せなかったら×1.25、押し返せたら÷1.25（1.0より下げない）。
//     これまでの「5秒早める・1単位寄せる」と、残り15秒・20秒の固定値はやめた
//
// ===== 1.1.2（2026-11-17） =====
// ・ファイル全体を (() => { … })(); で包んだ（ほかのAIファイルと一番外の const の名前がぶつからないように。1.1.1 と同じ）
// ・スイッチ絞り：ウェーブ終盤のONのときの「1つ目の角まで押し返せたか」の判定を、そのウェーブで実際に絞ったときだけにした
//   （これまではボスを倒した後なら、条件がそろわず一度も絞らなかったウェーブでも判定していた）
//
// ===== 1.1.0（2026-11-17） =====
// ・操作速度・判断速度（判断の間隔・重ねる操作の間隔・召喚の間隔・ドラッグ時間）を0.4秒に（aiSpeed。暗殺対面は asnSpeed の0.1秒のまま）
// ・スイッチ調整（switchAdjust）：いつでも（下の「スイッチ調整OFF」の間を除く）、スイッチの入れ替えで盤面の火力が上がるなら入れ替える。
//     火力＝太陽ごとの見込み火力（隣の月のバフ込み）の合計。ハッキングされた太陽は引く。ハッキングの予告マスにいるダイスは
//     ハッキングされるものとして数える（＝予告マスの太陽をスイッチと入れ替えて逃がす＝ハッキング避け）。2手先まで読む。
//     暗殺・メテオの予告マスでは入れ替えない。暗殺対面では暗殺避けの後に行う
// ・ナイト前の火力下げ（knightIntroLower）：月の星がなく、ナイトを受けるとき、ボス出現の演出中に、
//     スイッチの入れ替え（3手まで）で盤面の火力が最も下がるようにする（演出がなければスキルの前）。ナイトのスキルまでスイッチ調整OFF
// ・スイッチ絞り（相手のデッキにコンボか核があるとき。sqDice）
//     ボスを倒したら、出目6以上の月に出目3以上の太陽が隣接していれば、すぐにスイッチの入れ替え（3手まで）で火力が最も下がるようにする（絞る）。
//     こちらの先頭のモンスターが2つ目の角（8.5）を越えたら、絞った入れ替えを逆の順に戻す。絞ってから戻し終わるまではスイッチ調整OFF。
//     戻した後、先頭が中央（6）より入口側に戻ったら、また絞る（くり返し）。
//     ウェーブ終盤：月の星があり次のボスがナイト・レオンなら残り20秒、それ以外は残り15秒で強制的に戻して盤面調整ON（次のボスを倒すまで絞らない）。
//     このとき先頭を1つ目の角（3.5）の手前まで押し返せたかを覚えておき、
//       押し返せなかった → 次のウェーブは、終盤のONを5秒早め、戻す位置を1単位入口側へ
//       押し返せた → 逆に、5秒遅らせ、1単位先へ（初期値より遅く・先にはしない）
//     ※ 戻す位置が入口側に寄ったときは、また絞る位置を「中央」と「戻す位置−1」の手前のほうにする（すぐ絞り直してしまわないため）。
//       戻す位置は1つ目の角より入口側にはしない
//
// ===== 1.0.0 =====
// 月太陽AI（2026-11-17版）をもとにしたもの。月太陽AI・月太陽スイッチAIと同時に読み込めるよう、登録IDを分けている
// デッキ前提：月・太陽・成長・ジョーカー・スイッチ
//
// ===== ランカー月太陽スイッチの追加分（2026-11-17） =====
// 暗殺対面（asnMode）だけ変える。通常の対面は月太陽AIのまま
//   ・盤面の出目1のスイッチが asnSwitchKeep 個（2個）以下のときは、スイッチどうしの合成をしない（暗殺対面のすべての手で）
//   ・暗殺が飛んできたとき、スイッチで入れ替えられるなら入れ替えて避ける（太陽・ジョーカーも含めて、狙われたダイスすべて）
//       狙われたのがスイッチ以外：同じ出目のスイッチと入れ替える（狙われたダイスはスイッチのいたマスへ）
//       狙われたのがスイッチ：同じ出目のほかのダイスと入れ替える
//     ほかの暗殺の予告マスとは入れ替えない。ドラッグが着弾までに終わらないときは入れ替えない。
//     候補が複数あれば、入れ替えた後の火力（太陽の見込み火力の合計）が最も高いもの → 月・太陽を動かさないもの → 合成の向きの優先順のマス
//   ・入れ替えられない（同じ出目の相手がいない・スイッチがない）ときは、月太陽AIの暗殺対面の避け方
//
// ===== 以下は月太陽AIの説明 =====
// 方針：プロジェクト資料「月太陽AIの判断分岐（言語化案）」「月太陽の組み立て手順（プレイヤー視点）」
// デッキ前提：月・太陽・成長・ジョーカー・（吹雪などの数合わせ1種）
//
// 1回の decide で操作は1つだけ返し、more:true で結果を見てから次を決める。
// 判断の順番（最初に当てはまったものを行う）
//   1. ボス戦（ナイトを受ける／活性の立て直し）
//   2. 活性準備（W3〜：先頭の雑魚がレーンの真ん中を越えた／W1〜W2：2つ目の角を越えた）
//   2.5 停止中（W5〜：押し返したときに次のウェーブの火力が足りなければ、作り込みを再開）
//   3. W1（太陽1つで止めて貯める → 1つ目の角で盤面を広げる → 2つ目の角で太陽4つ）
//   3.5 W2（SPに余裕があれば盤面を広げる。なければ動かさない → 2つ目の角で太陽4つ）
//   4. 作り込み（W3〜：出目上げ・隣接づくり）
//   5. パワーアップ
//
// 2026-11-07 改訂
//   ・W1〜W2：太陽4つを強制しない。1つ目の角（W1）／SPの余裕（W2）から召喚で盤面を広げ、合成は埋まってから。
//     太陽を作るためにジョーカーを使わない。太陽4つへの立て直しは先頭が2つ目の角（earlyLine）を越えてから
//   ・W5〜（weakWave）：活性して止めた後、先頭が1つ目の角（resumeLine）まで押し返したら火力を判定し、
//     次のウェーブに足りなければ作り込みを再開する（レオン・ナイト前の放置、召喚10回分の待ちは飛ばす。詰みは残す）
//   ・W1〜W2の盤面展開：ジョーカーは成長をコピーできるなら全部コピーする（w12GrowthCopy）
//   ・危ない場面（ボス戦〔わざと受けるナイト以外〕・ボス後の残り・通常ウェーブで先頭が2つ目の角を越えた）：
//     守り（守る太陽・主力の月）のせいで立て直しがなければ、守りを外してもう一度探す（dangerRelax）
//   ・活性準備で活性していないときはPUしない（立て直しの召喚に使うSPを残す）
//   ・ボス後の残りの敵がいる間も、活性していなければ立て直す
//   ・重ねる操作のドラッグ中・間隔待ち（1.9.0のAIコントローラ）は、重ねる操作を出さずに待つ
// 2026-11-08 改訂
//   ・月の星の隣の太陽は、出目3以上を守る（starSunMin。出目1・2の太陽は合成してよい）
//   ・最高火力の太陽は、隣の月のバフ込みの見込み火力で決める（topSunMode。月・太陽のクラスとLvを使う。月のクラスは12を想定）
//   ・立て直しで守る月は、最高火力の組（太陽＋隣の月）の月と最大出目の月だけ（fpMoonGuard: false）
//   ・成長どうしの合成は、出目上げ・盤面展開・隣接づくりでは使わない（ジョーカーで成長のコピーはよい）。
//     立て直しでは使ってよい。活性の手順（活性準備・残り10秒の活性）では先頭が2つ目の角を越えてから（growthMergeLine）
//   ・W3以降：残り15秒以下では出目上げを（再）開しない（noBuildLeft）。W4以降：残り10秒以下では両活性させる（activateLeft）
//   ・出目上げのジョーカーどうしの合成は、ほかに手がないときだけ。片方は残し、守るダイス以外をコピーして合成する手を先に（jokerLast）
//   ・立て直し・活性の手順をユーザーの手順に（repairMode 'simple'）：目標は太陽4・月3か5。
//     ジョーカーは召喚5回分のラインを切って、かつ片方が活性しているときだけ（もう片方をそろえる）。
//     太陽5個以上は太陽どうしを合成。あとは召喚 → 埋まったら合成 の繰り返し。危ない場面は旧版（simpleDangerOld）
//   ・太陽7個を目標にしない（sevenTarget: false。すでに7個なら崩さない）
//   ・出目上げの召喚（W3以降・ウェーブごと）：召喚10回分たまったら5回分を残すところまで続けて使う。
//     使い切ったら、また10回分たまるまで召喚しない（合成・コピーの出目上げは続ける）。新しいウェーブでは10回分の待ちから（summonHyst）
//   ・立て直しの召喚 → 合成の流れでは、ジョーカーどうしを合成しない
//   ・月の星がなければ、危ない場面以外はいつでも、出目4以上のジョーカーで成長をコピーする（highJokerGrowth）
//   ・ナイトの変換後（knightRules）：1回目はユーザーの手順で、成長どうし・ジョーカーどうしの合成を禁止。
//     変換で月の星が出ていれば何としてでも活性（禁止なし）。2回目以降はライフ3なら成長どうし・ジョーカーどうしの合成を禁止
//   ・SPを貯めていて動かさないとき（召喚10回分待ち・停止中・残り15秒以下）：太陽が活性していなければ、
//     太陽5個以上なら守る太陽以外の太陽どうしを合成。出目1・2のジョーカー1個のコピーで太陽が活性するならコピー（sunWaitFix）
// 2026-11-12 改訂（月太陽ロイヤル基本AIから、ロイヤルに関係ない動きを取り入れた）
//   ・立て直しの手がすべてないとき（守りを外す前）：月が活性していなくてもジョーカーで太陽だけ活性。
//     無理ならジョーカーで守り以外（太陽・月・ジョーカー以外。自由枠を優先、次に成長）をコピーして組を作り、次の判断で合成（repairJokerFallback）
//   ・W3以降、何も打つ手がなく太陽が活性していなければ、そろうまで 召喚 → 太陽5個以上は守りでない太陽どうし／3個以下は太陽以外を合成（sunIdleFix）
//   ・W6まで：太陽7個・召喚5回分のSP・先頭がレーンの真ん中の手前で、それでも何も打つ手がないなら、守りでない同じ出目の太陽どうしを合成（sun7Merge）
//   ・W1〜W2：いかなるときも、先頭が2つ目の角を越えるまでは、ジョーカーで成長をコピーできれば全部コピーする（守りのジョーカーも）（w12GrowthAlways）
//   ・W1〜W2のSPに余裕がない放置中、太陽が活性していなければ、合成だけで太陽をそろえる
//     （3個以下は自由枠どうし・月どうし、5個以上は太陽どうし。召喚しない）（w12SpFix）
//   ・すべての場面で、太陽に隣接している月に出目3以上がなければ月の活性は求めない（moonAdjMin）
// 2026-11-14 改訂
//   ・活性しているかは、エンジンが渡す活性状態（盤面の active）で判断する。活性になる個数もエンジンの activeCounts を使う（月の裏などにも対応）。
//     ただしW3以降の太陽1個は、これまでどおり活性に数えない（sunOneActive: false）
//   ・ナイトを受けるときは、スキルの前ではなくボス出現の演出中（phase 'intro'）に活性を切る。演出がない設定のときだけ、従来どおりスキルの前に切る
//   ・出目3以上のジョーカーで成長をコピーする（highJokerGrowth 4→3。月の星がないとき）
//   ・守るダイスの活性用のジョーカー（調整用）も、先頭がレーンの真ん中を越えていなければ、出目3以上の成長があればコピーを優先する（reservedGrowth）
//   ・W5以降は、押し返したら火力に関係なく出目上げを再開する（詰むまで）（alwaysBuildWave）
//   ・出目上げの手の順：隣接づくり → 同じ出目の「守るダイスと太陽」以外のダイスどうしを合成 → 召喚 → 成長のコピー →
//     評価が上がる合成・コピー → ジョーカーで組を作って合成（守りでない月を優先）
//   ・PU：月・太陽をLv5まで上げるのは、出目4以上の月に出目2以上の太陽が隣接し、太陽も月も活性しているときだけ
//   ・W1：先頭がレーンの真ん中を越えていたら、出目1の月どうしは合成する
//   ・合成の向き（向きに目的があるとき＝隣接づくり以外）：真ん中の列の中央3マス → 4隅以外 → 4隅。同じなら左、次に上
// 2026-11-17 改訂：暗殺対面（相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカー）。動きは通常とまったく別（asnMode）
//   ・操作速度・判断速度を0.1秒に（判断の間隔・重ねる操作の間隔・召喚の間隔・ドラッグ時間）（asnSpeed）
//   ・太陽が活性していれば止める。活性していなければ召喚して活性を狙う
//   ・召喚できず太陽が活性していないとき：相手の盤面に暗殺がなければ、懸賞金の付いていないジョーカーで太陽をコピー →
//     それでも活性しなければ、懸賞金の付いていない（ジョーカー・成長以外の）ダイスどうしを合成。それでも無理なら止まる
//   ・こちらの先頭のモンスターが2つ目の角を越えたら、懸賞金の縛りを外して活性を試みる（相手の暗殺の有無も見ない）。
//     それでも無理なら、ジョーカーでほかのダイスをコピーして合成。それでも無理ならジョーカーどうしを合成
//   ・暗殺が飛んできたとき
//     ジョーカー：太陽が2・3個なら太陽をコピー。1・4個なら月以外をコピー（4個のときは太陽も避ける）
//     太陽：何もしない
//     ほかのダイス：先頭が2つ目の角の手前なら、召喚2回分のSPがあるか、盤面の太陽と同じ出目のジョーカーがあれば、
//       懸賞金の付いていない同じ種類のダイスへ合成して避ける。2つ目の角を越えていて太陽が活性していれば何もしない。
//       2つ目の角を越えていて太陽が活性していなければ、懸賞金の縛りなしで同じ種類のダイスへ合成して避ける
// 2026-11-17 改訂：出目7（星）のジョーカーは、太陽か月以外をコピーしない（すべての場面）
(() => {
'use strict';

// 暗殺対面の判定：相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがすべて入っている
const MS_ASN_DECK = ['bounty', 'assassin', 'sacrifice', 'adaptive', 'joker'];
function msIsAsn(info) {
  const od = info && info.opponentDeck; if (!od) return false;
  const ts = new Set(od.map(d => d.type));
  return MS_ASN_DECK.every(t => ts.has(t));
}

RD.defineAgent('moonsun_switch_ranker', {
  name: 'ランカー月太陽スイッチ',
  desc: '月太陽AIに、スイッチの入れ替え（いつでも火力を上げる調整・ハッキング避け・ナイト前の火力下げ・コンボ／核対面のスイッチ絞り・暗殺避け）を足したもの（月・太陽・成長・ジョーカー・スイッチ）',
  // 暗殺対面では操作速度・判断速度を asnSpeed 秒に
  //   それ以外は aiSpeed 秒（判断の間隔・重ねる操作の間隔・召喚の間隔・ドラッグ時間。null でシミュレータの設定のまま）
  limits: (o, info) => {
    const v = (o.asnMode && o.asnSpeed && msIsAsn(info)) ? o.asnSpeed : o.aiSpeed;
    return v ? { interval: v, actInterval: v, summonInterval: v, dragTime: v } : null;
  },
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
    // ---- 2026-11-17 追加（ランカー月太陽スイッチ） ----
    asnSwap: true,          // 暗殺対面：暗殺をスイッチの入れ替えで避ける（入れ替えられなければ月太陽AIの避け方）
    asnSwitchKeep: 2,       // 暗殺対面：出目1のスイッチがこの個数以下なら、スイッチどうしの合成をしない（-1で切る）
    // ---- 1.1.0 追加 ----
    aiSpeed: 0.4,           // 暗殺対面以外の操作速度・判断速度（秒）。null でシミュレータの設定のまま
    switchAdjust: true,     // スイッチ調整：いつでも、スイッチの入れ替えで盤面の火力が上がるなら入れ替える（ハッキングの予告マスの太陽を逃がすのも含む）
    adjustGain: 0.02,       // スイッチ調整をする火力の伸びの下限（今の火力に対する割合）
    adjustDepth: 2,         // スイッチ調整で先読みする入れ替えの手数（1か2）
    knightIntroLower: true, // 月の星がなくナイトを受けるとき、ボス出現の演出中にスイッチで火力を下げる（ナイトのスキルまでスイッチ調整OFF）
    lowerMoves: 3,          // 火力を下げるときの入れ替えの手数の上限（4手未満）
    sqDice: ['combo', 'nuke'], // スイッチ絞り：相手のデッキにこのどれかがあれば行う（空で切る）
    sqMoon: 6, sqSun: 3,    // スイッチ絞りの条件：出目 sqMoon 以上の月に出目 sqSun 以上の太陽が隣接
    sqUntil: { nuke: 8, combo: 15 },  // スイッチ絞り：このウェーブ以降は絞らない（相手のデッキに核があれば nuke、なければ combo の値）
    sqNoField: { nuke: ['blessing'] }, // スイッチ絞り：相手のスキンがこれなら、その対面は絞らない
    sqRestoreLine: 8.5,     // スイッチ絞り：先頭がこの位置（2つ目の角）を越えたら、計算に関係なく元に戻す（最後の安全）
    sqCenter: 6.0,          // スイッチ絞り：元に戻した後、先頭がこの位置（中央）より入口側に戻ったらまた絞る
    sqSafe: 2,              // スイッチ絞り：間に合う余裕（秒）−戻す秒 がこれを切ったら戻す
    sqHyst: 3,              // また絞るのは、絞っても余裕が sqSafe＋これ 秒以上あるときだけ
    sqMargin: 1.0,          // 余裕係数の初期値（削る秒・空にする秒に掛ける）。これより下げない
    sqMarginUp: 1.25,       // 1つ目の角まで押し返せなかったら余裕係数を ×これ、押し返せたら ÷これ
    sqOnMin: 5,             // ウェーブ終盤の盤面調整ONは、遅くとも残りこの秒数で
    sqRepairSec: 2,         // 戻すとき太陽が活性していなければ、立て直しにかかる秒として足す
    sqInWin: 10,            // 入ってくる速さを測る秒
    sqK0: 0.05,             // 火力の補正係数（実測÷式）の初期値（実測で0.03〜0.10）
    sqCalibMin: 5,          // 補正係数を実測に切り替える、実測した秒数の下限
    sqCalibEnemies: 3,      // 補正の実測に使うのは、通路に敵がこの数以上いる区間だけ
    sqCalibFront: 3.5,      // さらに、先頭がこの位置（1つ目の角）を越えている区間だけ（敵が足りなくて火力を低く測らないように）
  },

  create(ctx) {
    const O = ctx.options;
    const NB = ctx.info.board.neighbors;
    const ASN = !!(O.asnMode && msIsAsn(ctx.info));   // 暗殺対面
    const INFO = {};
    for (const d of ctx.info.deck) INFO[d.type] = d;
    const DECK = ctx.info.deck.map(d => d.type);
    const CD = (ctx.info.cfg && ctx.info.cfg.cd) || 1600;
    // 活性になる個数：エンジンの activeCounts（月の裏などの特性も反映済み）
    const AC = t => (INFO[t] && Array.isArray(INFO[t].activeCounts) && INFO[t].activeCounts.length ? INFO[t].activeCounts.slice() : null);
    const SUN_ALL = AC('sun') || [1, 4, 7];
    const SUN_OK = SUN_ALL.filter(n => O.sunOneActive || n !== 1);   // 太陽の活性（1個の活性は弱いので数えない）
    // 立て直しの目標：基本は4個。7個を目指すのは、先頭の雑魚が2つ目の角を越えていて、7個のほうが手数が少ないときだけ
    let sunTargets = [4];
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
    const MOON_OK = AC('moon') || [3, 5, 7];

    // HP表（仕様書の式。エンジンの RD.tableHP と同じ）
    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = w => (w === 1 ? 100 : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const baseHP = w => { let s = 0; for (let k = 1; k < w; k++) s += waveK(k) * dHP(k); return s; };
    const HPS_ = (ctx.options.useHpScale && ctx.info.cfg && ctx.info.cfg.hpScale != null) ? ctx.info.cfg.hpScale : 1; /* 帯5：HPの補正 */ const tableHP = (w, k) => (baseHP(w) + k * dHP(w)) * HPS_;

    // 試合中に持つ状態
    const S = {
      wave: 0,
      frozenWave: 0,       // このウェーブは活性して止めた
      lastBossKill: 99,    // 直前のボスを倒すのにかかった秒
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
      const c = (INFO.moon && INFO.moon.cls) || 10;
      let r = (0.07 + 0.01 * (c - 7)) * pips + 0.02 * (lv(obs, 'moon') - 1);
      if (active) r *= 1.03;
      return Math.min(0.95, r);
    }
    function mainMoon(b) {
      let best = null;
      b.forEach((d, i) => { if (d && d.type === 'moon' && (!best || d.pips > best.pips)) best = { i, pips: d.pips }; });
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
        if (!d || d.type !== 'moon' || d.pips !== m.pips) return;
        const sc = NB[i].reduce((a, j) => a + (b[j] && b[j].type === 'sun' ? b[j].pips * b[j].pips : 0), 0);
        if (sc > bs) { bs = sc; out.clear(); out.add(i); }
      });
      if (obs) {
        const t = topSun(obs, b);
        if (t >= 0) {
          let sup = -1;
          for (const j of NB[t]) if (b[j] && b[j].type === 'moon' && (sup < 0 || b[j].pips > b[sup].pips)) sup = j;
          if (sup >= 0) out.add(sup);
        }
      }
      return [...out];
    }
    // 太陽1つの火力（horizon秒撃ち続けたときの累積ダメージの目安）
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
    // 太陽1つの火力（活性させた後の見込み）：隣の月のうち出目が最大のものからバフを受けるとして計算する
    //   月の速度バフは月のクラスとLv（活性時×1.03、上限95%）、会心率＋5%×出目、攻撃力＋10%×出目（活性時）
    //   太陽は活性時の基礎間隔0.4秒、攻撃力は太陽のクラスとLvから。horizon秒撃ち続けたときの累積ダメージ
    function sunPotential(obs, b, i) {
      const d = b[i];
      let mp = 0;
      for (const j of NB[i]) if (b[j] && b[j].type === 'moon') mp = Math.max(mp, b[j].pips);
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
    // 守る太陽：最高火力の太陽＋主力の月（出目4以上）に接する出目4以上の太陽
    function protectedSuns(obs, b, forTsumi = false) {
      const set = new Set();
      const t = topSun(obs, b); if (t >= 0) set.add(t);
      const m = mainMoon(b);
      if (m && m.pips >= 4) for (const mi of mainMoonCells(b, obs)) for (const j of NB[mi]) {
        const d = b[j]; if (d && d.type === 'sun' && d.pips >= 4) set.add(j);
      }
      // 月の星の隣の太陽は、出目に関係なく守る（隣接づくりで置いた太陽を立て直しで消さない）
      if (!forTsumi) b.forEach((d, i) => { if (d && d.type === 'moon' && d.pips === 7) for (const j of NB[i]) if (b[j] && b[j].type === 'sun' && b[j].pips >= O.starSunMin) set.add(j); });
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
      const sunPips = new Set(b.filter(d => d && d.type === 'sun').map(d => d.pips));
      const nKeep = O.keepJokers;
      for (const i of reservedJokers(b, nKeep, obs.wave <= 2 ? sunPips : null)) g.add(i);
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
          if (!d || d.type !== 'sun') return;
          let best = 0;
          for (const j of NB[i]) if (b[j] && b[j].type === 'moon' && b[j].pips >= 4) best = Math.max(best, b[j].pips);
          if (best) { const V = Vm(best); v += V * V * d.pips * d.pips * (d.pips >= 4 ? 1 : 0.3); }
        });
      } else if (mp > 0) v += 1.5 * mp * mp;
      for (const d of b) {
        if (!d) { v += 0.4; continue; }                   // 空きマス＝次の召喚の余地
        v += 0.3 * Math.pow(2, d.pips - 1) * (1 + 0.15 * (d.pips - 1)); // 高い出目ほど少し得（合成すると上がる）
        if (d.type === 'growth' && d.pips < 7) v += O.growthW * Math.pow(2, d.pips - 1); // 成長は先で育つ（召喚なしで出目が上がる）
        if (d.type === 'sun' && mp < 4) v += 0.5 * d.pips * d.pips;
      }
      return v;
    }
    const clone = b => b.map(d => (d ? Object.assign({}, d) : null));

    // ---------- 操作の候補 ----------
    function mergeCands(obs, g) {
      return obs.legal.acts.filter(a => a.result === 'merge' && !g.has(a.from) && !g.has(a.to));
    }
    // 出目7（星）のジョーカーは、太陽か月しかコピーしない（すべての場面）
    const starJokerOk = (b, a) => !(b[a.from] && b[a.from].type === 'joker' && b[a.from].pips === 7 && b[a.to] && !['sun', 'moon'].includes(b[a.to].type));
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
      const sc = count(b, 'sun');
      // すでに4か7で活性していれば崩さない。8個以上は7個に戻すのが最短なので7も目標に入れる
      const ds = SUN_OK.includes(sc) ? 0 : dist(sc, sc > 7 && (O.over7 || over7Now) ? [4, 7] : sunTargets);
      return ds + (needMoon ? dist(count(b, 'moon'), MOON_OK) : 0);
    }
    // 今の盤面が活性しているか：エンジンが渡す活性状態（各ダイスの active）で判断する。
    //   active が無い盤面（読み筋で作った盤面）だけ、個数とエンジンの activeCounts で判断する
    function engineActive(b, type) { const d = b.find(x => x && x.type === type); return d && typeof d.active === 'boolean' ? d.active : null; }
    function sunActive(b) {
      const sc = count(b, 'sun'), ea = engineActive(b, 'sun');
      if (ea == null) return SUN_OK.includes(sc);
      return ea && (O.sunOneActive || sc !== 1);
    }
    function moonActive(b) { const ea = engineActive(b, 'moon'); return ea == null ? MOON_OK.includes(count(b, 'moon')) : ea; }
    function isActive(b, needMoon) { return sunActive(b) && (!needMoon || moonActive(b)); }

    // 活性の立て直し：期待距離が最も小さくなる操作を1つ選ぶ
    //   コピーで確定して活性になるなら最優先（「最後をコピーにすると安心」）
    //   それ以外は 召喚 → 合成 → コピー の順で、期待距離が下がるもの
    // 盤面からコピーできる組（ジョーカー → 同じ出目の別種）
    function copiesOn(b) {
      const out = [];
      b.forEach((a, i) => { if (a && a.type === 'joker') b.forEach((c, j) => { if (c && c.type !== 'joker' && c.pips === a.pips && (a.pips !== 7 || ['sun', 'moon'].includes(c.type))) out.push({ from: i, to: j, result: 'copy' }); }); });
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
      const sc = count(b, 'sun'), mc = count(b, 'moon');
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
          if (!['sun', 'moon'].includes(b[a.to].type)) continue;
          const v = f1(applyCopy(b, a));
          if (v < cur && (!bc || v < bc.v || (v === bc.v && b[a.from].pips < b[bc.a.from].pips))) bc = { a, v };
        }
        if (bc) return opAct(bc.a, obs, `${tag}：SPが少なく片方が活性しているので、ジョーカーで${b[bc.a.to].type === 'sun' ? '太陽' : '月'}をそろえる`);
      }
      // 2) 太陽が5個以上：太陽どうしを合成（出目の低い組から）
      if (!sunOk && sc > 4) {
        let bs = null;
        for (const a of merges) if (b[a.from].type === 'sun' && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
        if (bs) return opAct(bs, obs, `${tag}：太陽が${sc}個なので太陽どうしを合成`);
      }
      // 3) 空きがあれば召喚
      if (!full && obs.legal.summon) return opSummon(`${tag}：召喚`);
      // 4) 埋まっていれば（または召喚できなければ）合成：活性までの距離の期待値が下がるもの。太陽が4個以下なら太陽どうしは合成しない
      let bm = null;
      for (const a of merges) {
        if (b[a.from].type === 'sun' && sc <= 4) continue;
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
          if (b[a.from].type === 'sun' && sc <= 4) continue;
          if (['sun', 'moon'].includes(b[a.from].type)) continue;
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
    const CORE = ['moon', 'sun', 'growth', 'joker'];
    function repairFallback(obs, needMoon, tag, activation) {
      const b = obs.board;
      if (!O.repairJokerFallback || isActive(b, needMoon)) return null;
      // 前の判断で作った組があれば合成する
      if (S.fixPair) {
        const P = S.fixPair; S.fixPair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === P.from && x.to === P.to && b[x.to] && b[x.to].id === P.toId && b[x.from] && b[x.from].id === P.fromId);
        if (a && !banned(b, a)) return opAct(a, obs, `${tag}：ジョーカーで作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
      }
      const sc = count(b, 'sun');
      if (!SUN_OK.includes(sc)) {
        let bc = null;
        for (const a of copyCands(obs)) if (b[a.from].type === 'joker' && b[a.to].type === 'sun' && SUN_OK.includes(count(applyCopy(b, a), 'sun')) && (!bc || b[a.from].pips < b[bc.from].pips)) bc = a;
        if (bc) return opAct(bc, obs, `${tag}：手がないので、ジョーカー${b[bc.from].pips}で太陽だけ活性させる`);
      }
      const g = guard(obs, b);
      const rank = t => (CORE.includes(t) ? 1 : 0);   // 自由枠を先に、次に成長
      let bp = null;
      for (const a of copyCands(obs)) {
        if (b[a.from].type !== 'joker' || g.has(a.to)) continue;
        const t = b[a.to].type;
        if (t === 'sun' || t === 'moon' || t === 'joker') continue;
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
        for (const a of copiesOn(nb)) if (['sun', 'moon'].includes(nb[a.to].type)) m = Math.min(m, f(applyCopy(nb, a), depth - 1));
        return m;
      };
      if (f1(b) === 0) return null;
      const copies = urgent ? copyCands(obs).filter(a => ['sun', 'moon'].includes(b[a.to].type)) : [];
      for (const a of copies) if (f1(applyCopy(b, a)) === 0) return opAct(a, obs, `${tag}：コピーで活性`);
      const cands = [];
      if (obs.legal.summon) { const r = distSummon(b, f); if (r) cands.push(Object.assign(r, { pr: 0, r: opSummon(`${tag}：召喚`) })); }
      // 守る太陽・主力の月・火力になっている月（出目4以上の太陽の隣の月）は崩さない。調整用ジョーカーは合成に使ってよい
      const g2 = new Set(relax ? [] : [...protectedSuns(obs, b)]);
      const m = mainMoon(b); if (!relax && m && m.pips >= 4) for (const i of mainMoonCells(b, obs)) g2.add(i);
      if (!relax && O.fpMoonGuard) b.forEach((d, i) => { if (d && d.type === 'moon' && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4)) g2.add(i); });
      for (const a of obs.legal.acts.filter(a => a.result === 'merge' && !g2.has(a.from) && !g2.has(a.to) && !banned(b, a) && (!isGrowthPair(b, a) || growthOkInRepair(activation))))
        cands.push(Object.assign(distMerge(b, a, f), { pr: b[a.from].type === 'moon' ? 0.5 : 1, r: opAct(a, obs, `${tag}：合成`) }));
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
      const b = obs.board, sc = count(b, 'sun');
      if (!SUN_ALL.includes(sc)) return null;
      for (const a of copyCands(obs)) {
        const nb = applyCopy(b, a);
        if (!SUN_ALL.includes(count(nb, 'sun'))) return opAct(a, obs, 'ナイトを受ける：活性を切る（コピー）');
      }
      const ps = protectedSuns(obs, b);
      for (const a of obs.legal.acts.filter(a => a.result === 'merge' && b[a.from].type === 'sun' && !ps.has(a.from) && !ps.has(a.to))) {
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
      if (t >= 0) for (const j of NB[t]) if (b[j] && b[j].type === 'moon') support = Math.max(support, b[j].pips);
      if (m.pips <= support) return null;
      // 隣に出目4以上の太陽がすでにいる最高出目の月があれば、それで足りている
      const targets = b.map((d, i) => (d && d.type === 'moon' && d.pips === m.pips ? i : -1)).filter(i => i >= 0);
      if (targets.some(i => NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4))) return null;
      const adj = new Set(); for (const i of targets) for (const j of NB[i]) adj.add(j);
      const note = s => `${tag}：月${m.pips}の隣に太陽を作る（${s}）`;
      // ア) 隣のジョーカーで太陽をコピー（出目の高いものから）
      let bc = null;
      for (const a of copyCands(obs)) if (adj.has(a.from) && b[a.to].type === 'sun' && (!bc || b[a.from].pips > b[bc.from].pips)) bc = a;
      if (bc) return opAct(bc, obs, note('コピー'));
      // イ) 隣が空いていれば召喚（空きマスのどこかに出るので、隣に出る確率は 隣の空き÷全部の空き）
      if ((inBuild ? canSummonBuild(obs) : obs.legal.summon) && [...adj].some(j => !b[j])) return opSummon(note('召喚'));
      // ウ) 隣のマスに向けて合成（1/5で太陽。出目の高い組から）
      let bm = null;
      for (const a of mergeCands(obs, g)) if (adj.has(a.to) && b[a.to].type !== 'moon' && !isGrowthPair(b, a) && (!bm || b[a.to].pips > b[bm.to].pips)) bm = a;
      if (bm) return fixDir(opAct(bm, obs, note('合成')));
      // エ) 隣のマスの太陽以外を、別のマスへ合成して空ける
      for (const a of mergeCands(obs, g)) if (adj.has(a.from) && !adj.has(a.to) && b[a.from].type !== 'sun' && b[a.from].type !== 'moon' && !isGrowthPair(b, a)) return fixDir(opAct(a, obs, note('隣を空ける')));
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
      // 0) より高い月（特に月の星）への隣接づくり（最優先）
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
          if (b[a.from].type === 'sun' || b[a.to].type === 'sun') continue;
          if (isGrowthPair(b, a) || jokerPair(b, a)) continue;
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
        if (early && b[a.from].type === 'sun') continue; // W1〜W2は活性している太陽に触らない
        if (isGrowthPair(b, a)) continue;               // 出目上げ・盤面展開では成長どうしは合成しない
        if (O.jokerLast && jokerPair(b, a)) continue;   // ジョーカーどうしは最後（下の 5）
        const e = expMerge(obs, b, a, ev) - base;
        if (e > 0 && (full || (!early && e >= 5)) && (!best || e > best.e)) best = { a, e };
      }
      // 3) コピー：主力の月の隣のジョーカーを太陽に／成長のコピー（出目の高いジョーカー）
      //    月へのコピーは、最高火力の太陽の隣の月が強くなるときだけ（それ以外は月の個数を崩すだけ）
      //    W1〜W2は太陽を作るためにジョーカーを使わない
      const ts = topSun(obs, b);
      const supPips = ts < 0 ? 0 : Math.max(0, ...NB[ts].map(j => (b[j] && b[j].type === 'moon' ? b[j].pips : 0)));
      let bestC = null;
      for (const a of copyCands(obs)) {
        if (g.has(a.from)) continue; // 調整用ジョーカーは使わない
        const tt = b[a.to].type;
        if (!['sun', 'moon', 'growth'].includes(tt)) continue;
        if (early && tt === 'sun') continue;
        if (tt === 'moon' && !(ts >= 0 && NB[ts].includes(a.from) && b[a.from].pips >= 4 && b[a.from].pips > supPips)) continue;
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
          if (early && b[a.from].type === 'sun') continue;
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
          if (early && b[a.to].type === 'sun') continue;
          if (b[a.to].type === 'growth') continue;         // 成長どうしの組は作らない（成長のコピーだけなら 1.5 で行う）
          const e = expMerge(obs, applyCopy(b, a), { from: a.from, to: a.to }, ev) - base;
          if (O.pairPreferMoon && b[a.to].type === 'moon' && (!bpm || e > bpm.e)) bpm = { a, e };   // 守りでない月を優先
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
            if (tt === 'growth' || (early && tt === 'sun')) continue; // 成長どうしの組は作らない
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
      if (lv(obs, 'sun') < 3 && ok('sun')) return 'sun';
      // 月・太陽をLv5まで：出目4以上の月に出目 puAdjSun 以上の太陽が隣接し、太陽も月も活性しているときだけ
      const puPair = !O.puAdjSun || (isActive(b, true) && b.some((d, i) => d && d.type === 'moon' && d.pips >= 4 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= O.puAdjSun)));
      if (m && m.pips >= 4 && puPair) {
        if (lv(obs, 'moon') < 5 && ok('moon')) return 'moon';
        if (lv(obs, 'sun') < 5 && ok('sun')) return 'sun';
      }
      // 自由枠：盾・吹雪は W4 の終わり（ボス戦以降）から、SPが余っていれば（召喚5回分を残して）目標Lvまで
      const w4End = obs.wave >= 5 || (obs.wave === 4 && obs.phase !== 'wave');
      if (w4End) for (const t of DECK) {
        const goal = (O.freePuGoal || {})[t]; if (!goal) continue;
        if (lv(obs, t) < goal && ok(t) && obs.sp - cost(t) >= costN(obs.summonCost, O.keepSummons)) return t;
      }
      if (m && m.pips >= 4)
        for (const t of DECK) if (!['moon', 'sun', 'growth', 'joker'].includes(t) && lv(obs, t) < 5 && ok(t) && obs.sp > 5000) return t;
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
      if (count(b, 'sun') !== 7) return null;
      if (obs.sp < costN(obs.summonCost, O.sun7Summons)) return null;
      const front = obs.enemies.find(e => e.kind !== 'boss');
      if (front && front.pos >= O.prepLine) return null;
      const ps = protectedSuns(obs, b);
      let bs = null;
      for (const a of obs.legal.acts) if (a.result === 'merge' && b[a.from].type === 'sun' && b[a.to].type === 'sun' && !ps.has(a.from) && !ps.has(a.to) && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
      return bs ? opAct(bs, obs, `待機中：太陽が7個なので守りでない太陽${b[bs.to].pips}どうしを合成`) : null;
    }
    // 何も打つ手がないとき、太陽が活性していなければ（通常ウェーブ・sunIdleFromWave以降）。太陽がそろった（4か7個）ところで止める
    //   ア) 盤面が空いていれば1個ずつ召喚
    //   イ) 太陽が5個以上：守りでない太陽どうしを合成（出目の低い組から）
    //   ウ) 太陽が3個以下：太陽以外の、守りでないダイスどうしを合成（出目の低い組から）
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
    // W1〜W2：SPに余裕がなく放置しているとき、太陽が活性していなければ合成だけで太陽をそろえる（召喚はしない）。
    //   太陽が活性（1・4・7個）したら止める
    //   ア) 太陽が3個以下：盤面の自由枠どうし・月どうしを合成（出目の低い組から）
    //   イ) 太陽が5個以上：太陽どうしを合成（出目の低い組から）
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
      const t = b[bm.to].type, nm = t === 'moon' ? '月' : t === 'sun' ? '太陽' : t;
      return opAct(bm, obs, `${tag}：SPに余裕がないので、太陽が${sc}個のうちに${nm}${b[bm.to].pips}どうしを合成（召喚はしない）`);
    }

    // ---------- 暗殺対面 ----------
    // 太陽の活性：エンジンの状態。太陽1個はW1〜W2だけ数える（asnSunOneEarly）
    function asnSunOn(obs) {
      const b = obs.board, sc = count(b, 'sun');
      if (sc === 1) { const ea = engineActive(b, 'sun'); return !!(O.asnSunOneEarly && obs.wave <= 2 && (ea == null ? SUN_ALL.includes(1) : ea)); }
      return sunActive(b);
    }
    const SUN_GOAL = SUN_OK.filter(n => n > 1).length ? SUN_OK.filter(n => n > 1) : [4];
    const asnDist = nb => { const c = count(nb, 'sun'); return SUN_OK.includes(c) ? 0 : dist(c, SUN_GOAL); };
    const hasBounty = d => !!(d && d.bounty > 0);
    // 暗殺を避ける（対象マス cell）
    function asnDodge(obs, cell, late, sunOn) {
      const b = obs.board, d = b[cell], sc = count(b, 'sun');
      if (!d || d.type === 'sun') return null;
      if (d.type === 'joker') {
        const cps = copyCands(obs).filter(a => a.from === cell);
        const pick = f => cps.filter(f).sort((x, y) => b[y.to].pips - b[x.to].pips || x.to - y.to)[0] || null;
        const isT = (a, t) => b[a.to].type === t;
        let a = null;
        if (sc === 2 || sc === 3) a = pick(x => isT(x, 'sun'));
        else if (sc === 1 || sc === 4) a = pick(x => !isT(x, 'moon') && !isT(x, 'sun')) || (sc === 1 ? pick(x => isT(x, 'sun')) : null);
        else a = (SUN_OK.includes(sc + 1) ? pick(x => isT(x, 'sun')) : null) || pick(x => !isT(x, 'moon') && !isT(x, 'sun')) || pick(x => !isT(x, 'moon'));
        if (a) return fixDir(opAct(a, obs, `暗殺対面：ジョーカーに暗殺。${b[a.to].type}${b[a.to].pips}をコピーして避ける（太陽${sc}個）`));
        const m = obs.legal.acts.find(x => x.from === cell && x.result === 'merge');
        return m ? fixDir(opAct(m, obs, '暗殺対面：ジョーカーに暗殺。ジョーカーどうしを合成して避ける')) : null;
      }
      let ok;
      if (!late) ok = obs.sp >= costN(obs.summonCost, 2) || b.some(j => j && j.type === 'joker' && b.some(s => s && s.type === 'sun' && s.pips === j.pips));
      else ok = !sunOn;
      if (!ok) return null;
      const cand = obs.legal.acts.filter(x => x.from === cell && x.result === 'merge' && b[x.to].type === d.type && (late || !hasBounty(b[x.to])))
        .sort((x, y) => cellRank(x.to) - cellRank(y.to));
      return cand.length ? fixDir(opAct(cand[0], obs, `暗殺対面：${d.type}${d.pips}に暗殺。同じ種類へ合成して避ける${late ? '（懸賞金の縛りなし）' : ''}`)) : null;
    }
    // ---------- スイッチの入れ替え（ランカー月太陽スイッチ） ----------
    const applySwap = (b, s, t) => { const nb = clone(b); const x = nb[s]; nb[s] = nb[t]; nb[t] = x; return nb; };
    // 盤面の火力：太陽ごとの見込み火力（隣の月のバフ込み）の合計
    const fire = (obs, b) => b.reduce((v, d, i) => v + (d && d.type === 'sun' ? sunPotential(obs, b, i) : 0), 0);
    // 暗殺をスイッチの入れ替えで避ける（対象マス cell。avoid＝ほかの暗殺の予告マス）
    //   狙われたのがスイッチ以外：同じ出目のスイッチ（from）を狙われたダイス（to＝cell）に重ねる
    //   狙われたのがスイッチ：そのスイッチ（from＝cell）を同じ出目のほかのダイス（to）に重ねる
    function asnSwapDodge(obs, cell, p, avoid) {
      if (!O.asnSwap) return null;
      const b = obs.board, d = b[cell];
      if (!d || d.sealed) return null;
      const dt = (obs.control && obs.control.dragTime) || 0;
      if (p.in <= dt + 0.02) return null;                     // ドラッグが着弾までに終わらない
      const sw = d.type === 'switch';
      const cands = obs.legal.acts.filter(a => a.result === 'swap' && b[a.from] && b[a.to] && !b[a.from].sealed && !b[a.to].sealed
        && (sw ? (a.from === cell && !avoid.has(a.to)) : (a.to === cell && !avoid.has(a.from))));
      if (!cands.length) return null;
      const partner = a => (sw ? a.to : a.from);
      const smRank = a => (['sun', 'moon'].includes(b[partner(a)].type) ? 1 : 0);
      let best = null;
      for (const a of cands) {
        const k = [-fire(obs, applySwap(b, a.from, a.to)), smRank(a), cellRank(partner(a))];
        if (!best || k[0] < best.k[0] - 1e-9 || (Math.abs(k[0] - best.k[0]) <= 1e-9 && (k[1] < best.k[1] || (k[1] === best.k[1] && k[2] < best.k[2])))) best = { a, k };
      }
      const a = best.a, nm = t => ({ sun: '太陽', moon: '月', growth: '成長', joker: 'ジョーカー', switch: 'スイッチ' })[t] || t;
      const r = opAct(a, obs, sw
        ? `暗殺対面：スイッチ${d.pips}に暗殺。${nm(b[a.to].type)}${b[a.to].pips}と入れ替えて避ける`
        : `暗殺対面：${nm(d.type)}${d.pips}に暗殺。スイッチと入れ替えて避ける`);
      return fixDir(r);
    }
    // 出目1のスイッチが asnSwitchKeep 個以下なら、スイッチどうしの合成を候補から外した観測を返す
    function asnFilterObs(obs) {
      if (!(O.asnSwitchKeep >= 0)) return obs;
      const b = obs.board;
      const n1 = b.reduce((n, d) => n + (d && d.type === 'switch' && d.pips === 1 ? 1 : 0), 0);
      if (n1 > O.asnSwitchKeep) return obs;
      const acts = obs.legal.acts.filter(a => !(a.result === 'merge' && b[a.from] && b[a.to] && b[a.from].type === 'switch' && b[a.to].type === 'switch'));
      if (acts.length === obs.legal.acts.length) return obs;
      return Object.assign({}, obs, { legal: Object.assign({}, obs.legal, { acts }) });
    }

    // mode：'dodge'＝暗殺避けだけ／'rest'＝暗殺避けの後の動きだけ／なし＝全部
    function asnDecide(obs0, mode) {
      if (obs0.over) return null;
      const obs = asnFilterObs(obs0);   // 出目1のスイッチが少ないときは、スイッチどうしの合成をしない
      const b = obs.board;
      const fpos = obs.front ? obs.front.pos : 0;
      const late = fpos >= O.asnCorner;
      const sunOn = asnSunOn(obs);
      // 1. 暗殺が飛んできた（スイッチで入れ替えられるなら入れ替え。できなければ月太陽AIの避け方）
      const pend = (obs.pending || []).filter(p => p.kind === 'assassin' && p.cells && p.cells.length).sort((x, y) => x.in - y.in);
      const pendCells = new Set(pend.flatMap(p => p.cells));
      if (mode !== 'rest') for (const p of pend) {
        const cell = p.cells[0], d = b[cell]; if (!d) continue;
        const key = cell + ':' + Math.round((obs.t + p.in) * 10);
        if (S.asnDone.has(key) && S.asnDone.get(key) !== d.id) continue;   // もう避けた（対象のダイスが変わった）
        const avoid = new Set([...pendCells].filter(i => i !== cell));
        const r = asnSwapDodge(obs, cell, p, avoid) || asnDodge(obs, cell, late, sunOn);
        if (r) { S.asnDone.set(key, d.id); return r; }
      }
      if (mode === 'dodge') return null;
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
          if (b[a.from].type !== 'joker' || b[a.to].type !== 'sun' || !freeOk(a.from)) continue;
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
          const t = b[a.to].type; if (t === 'growth' || t === 'moon') continue;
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

    // ---------- スイッチ（1.1.0）：スイッチ調整・ナイト前の火力下げ・スイッチ絞り ----------
    const swActReady = obs => { const c = obs.control || {}; return !c.dragging && !(c.actReadyIn > 1e-9); };
    const hasMoonStar = b => b.some(d => d && d.type === 'moon' && d.pips === 7);
    const frontOf = obs => { const f = obs.enemies.find(e => e.kind !== 'boss'); return f ? f.pos : 0; };
    // 盤面の火力：太陽ごとの見込み火力（隣の月のバフ込み）の合計。ハッキングされた太陽は敵の回復なので引く
    const fireH = (obs, b) => b.reduce((v, d, i) => v + (d && d.type === 'sun' ? (d.hacked ? -1 : 1) * sunPotential(obs, b, i) : 0), 0);
    // 入れ替えに使わないマス：暗殺・メテオの予告マス（ハッキングの予告マスは使う＝太陽を逃がす）
    const noSwapCells = obs => new Set((obs.pending || []).filter(p => p.kind !== 'hack').flatMap(p => p.cells || []));
    // ハッキングの予告が着弾した後の盤面（予告マスにいるダイスがハッキングされる。間に合わないものは今のマスのまま）
    function hackFuture(obs, b) {
      const dt = (obs.control && obs.control.dragTime) || 0;
      const hk = (obs.pending || []).filter(p => p.kind === 'hack' && p.in > dt + 0.02).flatMap(p => p.cells || []);
      if (!hk.length) return b;
      const nb = clone(b); for (const c of hk) if (nb[c]) nb[c].hacked = true;
      return nb;
    }
    // 先読み用の入れ替えの組（スイッチ s → 同じ出目の別種 t。封印・使わないマスは除く）
    function swapsOn2(b, ban) {
      const out = [];
      b.forEach((s, i) => { if (s && s.type === 'switch' && !s.sealed && !ban.has(i)) b.forEach((t, j) => { if (t && j !== i && t.type !== 'switch' && t.pips === s.pips && !t.sealed && !ban.has(j)) out.push({ from: i, to: j }); }); });
      return out;
    }
    const swName = t => ({ sun: '太陽', moon: '月', growth: '成長', joker: 'ジョーカー', switch: 'スイッチ' })[t] || t;
    const cellNm = i => `${Math.floor(i / 5) + 1}-${i % 5 + 1}`;
    // スイッチ調整：最も火力が上がる入れ替え（adjustDepth 手先まで読む）
    function adjust(obs) {
      const b = obs.board, ban = noSwapCells(obs), f = nb => fireH(obs, hackFuture(obs, nb));
      const cur = f(b);
      let best = null;
      for (const a of obs.legal.acts) {
        if (a.result !== 'swap' || !b[a.from] || !b[a.to] || b[a.from].sealed || b[a.to].sealed || ban.has(a.from) || ban.has(a.to)) continue;
        const nb = applySwap(b, a.from, a.to), v1 = f(nb);
        let v = v1;
        if (O.adjustDepth >= 2) for (const a2 of swapsOn2(nb, ban)) v = Math.max(v, f(applySwap(nb, a2.from, a2.to)));
        if (!best || v > best.v + 1e-9 || (Math.abs(v - best.v) <= 1e-9 && v1 > best.v1)) best = { a, v, v1 };
      }
      if (!best || best.v <= cur + Math.max(1e-6, Math.abs(cur) * O.adjustGain)) return null;
      const a = best.a;
      return opAct(a, obs, `スイッチ調整：${swName(b[a.to].type)}${b[a.to].pips}（${cellNm(a.to)}）を${cellNm(a.from)}へ（火力${fmt(cur)}→${fmt(best.v)}${best.v > best.v1 + 1e-9 ? '、2手で' : ''}）`);
    }
    // 火力が最も下がる入れ替えの手順（lowerMoves 手まで）。ダイスIDの組 {swId, toId} の並びで返す
    function planLower(obs) {
      const b0 = obs.board, ban = noSwapCells(obs), f = nb => fireH(obs, nb);
      const cur = f(b0);
      let best = { v: cur, seq: [] };
      const dfs = (b, seq, depth) => {
        for (const a of swapsOn2(b, ban)) {
          const nb = applySwap(b, a.from, a.to), v = f(nb), s2 = seq.concat([{ swId: b[a.from].id, toId: b[a.to].id }]);
          if (v < best.v - 1e-9) best = { v, seq: s2 };
          if (depth > 1) dfs(nb, s2, depth - 1);
        }
      };
      if (O.lowerMoves > 0) dfs(b0, [], O.lowerMoves);
      return { seq: best.seq, from: cur, to: best.v };
    }
    // 入れ替えの手順の1手を出す（ダイスIDで探す。打てなければ null）
    function swapStep(obs, st, tag) {
      const b = obs.board;
      const s = b.findIndex(d => d && d.id === st.swId), t = b.findIndex(d => d && d.id === st.toId);
      if (s < 0 || t < 0) return null;
      const a = obs.legal.acts.find(x => x.result === 'swap' && x.from === s && x.to === t);
      return a ? opAct(a, obs, `${tag}：${swName(b[t].type)}${b[t].pips}（${cellNm(t)}）をスイッチと入れ替え`) : null;
    }
    // 手順を前から打つ（打てない手は飛ばす）。打った手は done に積む
    function runSeq(obs, q, done, tag) {
      while (q.length) { const st = q.shift(); const r = swapStep(obs, st, tag); if (r) { if (done) done.push(st); return r; } }
      return null;
    }

    // ナイト前の火力下げ：月の星がなくナイトを受けるとき、演出中（演出がなければスキルの前）にスイッチで火力を下げる
    const KL = { wave: 0, seq: null };
    function knightLowerNow(obs) {
      if (!O.knightIntroLower || hasMoonStar(obs.board)) return false;
      if (obs.phase === 'intro') return !!(obs.nextBoss && obs.nextBoss.type === 'knight' && S.knightPlanWave === obs.wave && S.knightPlan);
      return !!(obs.phase === 'boss' && obs.boss && obs.boss.type === 'knight' && obs.boss.cast < 1 && S.eatKnight);
    }
    function knightLower(obs) {
      if (!knightLowerNow(obs)) return null;
      if (KL.wave !== obs.wave) {
        const p = planLower(obs); KL.wave = obs.wave; KL.seq = p.seq.slice();
        ctx.log(`ナイトを受ける：スイッチで火力を下げる（${p.seq.length}手、火力${fmt(p.from)}→${fmt(p.to)}）`);
      }
      return runSeq(obs, KL.seq, null, 'ナイトを受ける：火力を下げる');
    }

    // スイッチ絞り（相手のデッキにコンボか核があるとき）
    //   state：'idle'（絞らない。ボスを倒すまで）／'up'（盤面調整ON。条件と位置がそろえば絞る）／'low'（絞っている＝盤面調整OFF）
    const SQ_ON = !ASN && (O.sqDice || []).some(t => (ctx.info.opponentDeck || []).some(d => d.type === t));
    const SQ = { state: 'idle', seq: null, done: [], undo: null, bossId: null, onWave: 0, judge: false, pushed: false, lowWave: 0,
      margin: O.sqMargin,                 // 余裕係数（押し返せなかったら ×sqMarginUp、押し返せたら ÷sqMarginUp。sqMargin より下げない）
      prevHp: null, prevT: null, prevLife: null, dmg: 0, model: 0, calT: 0,  // 火力の補正：実測のダメージと、式の火力×秒の合計
      seen: new Set(), arr: [] };         // 入ってくる速さ：新しく出てきた敵 {t, hp}（直近 sqInWin 秒）
    const sqCond = b => b.some((d, i) => d && d.type === 'moon' && d.pips >= O.sqMoon && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= O.sqSun));
    function sqStartUndo(why) {
      SQ.undo = SQ.done.slice().reverse(); SQ.done = []; SQ.seq = null;
      ctx.log(`スイッチ絞り：元に戻す（${why}。${SQ.undo.length}手）`);
    }
    const TRACK_LEN = ctx.info.trackLength || 12;
    const laneOf = obs => obs.enemies.filter(e => e.hp > 0);
    // 戻した後の盤面（絞った入れ替えを逆の順にやり直した盤面）
    function boardRestored(b) {
      let nb = b;
      const q = (SQ.undo || []).concat(SQ.done.slice().reverse());
      for (const st of q) {
        const s = nb.findIndex(d => d && d.id === st.swId), t = nb.findIndex(d => d && d.id === st.toId);
        if (s >= 0 && t >= 0) nb = applySwap(nb, s, t);
      }
      return nb;
    }
    // 補正係数 k（実測のダメージ÷式の火力×秒）。実測が sqCalibMin 秒分たまるまでは sqK0
    const sqK = () => SQ.calT >= O.sqCalibMin && SQ.model > 0 ? SQ.dmg / SQ.model : O.sqK0;
    // 戻した後（盤面調整ON）の火力（HP/秒）＝ k × 式の火力 ÷ horizon
    const sqFire = obs => sqK() * Math.max(0, fireH(obs, boardRestored(obs.board))) / O.horizon;
    // 戻すのにかかる秒：残りの入れ替えの手数×操作の間隔＋（太陽が活性していなければ）立て直しの秒
    const sqRestoreTime = obs => {
      const n = (SQ.undo ? SQ.undo.length : 0) + (SQ.state === 'low' ? SQ.done.length : 0);
      const iv = Math.max((obs.control && obs.control.actInterval) || 0, (obs.control && obs.control.interval) || 0);
      return n * iv + (sunActive(obs.board) ? 0 : O.sqRepairSec);
    };
    // 入ってくる速さ（HP/秒）：直近 sqInWin 秒に新しく出てきた敵のHP
    const sqInflow = obs => SQ.arr.reduce((s, x) => s + x.hp, 0) / O.sqInWin;   // いつも sqInWin 秒で割る（ウェーブの始まりに出てくる敵で大きく見積もらないように）
    // 間に合うかの余裕（秒）：先頭から順に、その敵までのHP合計を削る秒×余裕係数と、ゴールまでの秒を比べた最小
    function sqSlack(obs, F) {
      if (!(F > 0)) return -Infinity;
      let cum = 0, slack = Infinity;
      for (const e of laneOf(obs).slice().sort((x, y) => y.pos - x.pos)) {
        cum += e.hp;
        const eta = e.speed > 0 ? (TRACK_LEN - e.pos) / e.speed : Infinity;
        slack = Math.min(slack, eta - SQ.margin * cum / F);
      }
      return slack;
    }
    // 実測（毎回の判断）：火力の補正と入ってくる速さ
    function sqMeasure(obs) {
      const now = new Map(); for (const e of laneOf(obs)) now.set(e.id, e.hp);
      if (obs.phase === 'wave') {
        for (const e of laneOf(obs)) if (!SQ.seen.has(e.id)) { SQ.seen.add(e.id); SQ.arr.push({ t0: obs.t, hp: e.hp }); }
        SQ.arr = SQ.arr.filter(x => obs.t - x.t0 <= O.sqInWin);
        // 補正：絞っていない・戻している途中でない・太陽が活性・通路に敵が sqCalibEnemies 体以上・先頭が sqCalibFront を越えている・ライフが減っていない区間
        const dt = SQ.prevT == null ? 0 : obs.t - SQ.prevT;
        if (dt > 0 && dt < 2 && SQ.prevHp && SQ.state !== 'low' && !SQ.undo && sunActive(obs.board) && SQ.prevHp.size >= O.sqCalibEnemies && frontOf(obs) >= O.sqCalibFront && obs.life === SQ.prevLife) {
          let d = 0; for (const [id, hp] of SQ.prevHp) { const h = now.get(id); d += h == null ? hp : Math.max(0, hp - h); }
          SQ.dmg += d; SQ.model += dt * Math.max(0, fireH(obs, obs.board)) / O.horizon; SQ.calT += dt;
        }
      } else { SQ.seen = new Set(); SQ.arr = []; }
      SQ.prevHp = obs.phase === 'wave' ? now : null; SQ.prevT = obs.t; SQ.prevLife = obs.life;
    }
    // この対面・このウェーブで絞ってよいか（ボスを倒した後は次のウェーブで見る）
    const OPP_TYPES = (ctx.info.opponentDeck || []).map(d => d.type);
    const SQ_KIND = OPP_TYPES.includes('nuke') ? 'nuke' : OPP_TYPES.includes('combo') ? 'combo' : null;
    function sqAllowed(obs) {
      if (!SQ_KIND) return true;
      const f = obs.opponent && obs.opponent.field, fid = f && typeof f === 'object' ? f.id : f;
      if (fid && ((O.sqNoField || {})[SQ_KIND] || []).includes(fid)) return false;
      const until = (O.sqUntil || {})[SQ_KIND];
      const tw = obs.phase === 'wave' || obs.phase === 'intro' || obs.phase === 'boss' ? obs.wave : obs.wave + 1;
      return !(until != null && tw >= until);
    }
    // 毎回の判断で状態を進める（重ねる操作ができないときも）
    function sqTrack(obs) {
      if (!SQ_ON || obs.over) return;
      sqMeasure(obs);
      if (!sqAllowed(obs)) {
        if (SQ.state === 'low') sqStartUndo('この対面・ウェーブは絞らない');
        if (SQ.state !== 'idle') ctx.log('スイッチ絞り：この対面・ウェーブは絞らない');
        SQ.state = 'idle'; SQ.judge = false; SQ.bossId = obs.boss ? obs.boss.id : null;
        return;
      }
      const fp = frontOf(obs);
      // ボスを倒した → 盤面調整ON（条件がそろえばすぐ絞る）
      if (obs.boss) SQ.bossId = obs.boss.id;
      else if (SQ.bossId != null) { SQ.bossId = null; if (SQ.state === 'idle') { SQ.state = 'up'; ctx.log('スイッチ絞り：ボスを倒したので絞りを始める'); } }
      // ウェーブ終盤：ボスの演出までに通路を空にできるぎりぎりで盤面調整ON
      //   空にする秒＝余裕係数×通路のHP合計÷（戻した後の火力−入ってくる速さ）。残り秒 ≤ それ＋戻す秒 になったらON
      //   火力が入ってくる速さ以下なら空にできないので、すぐON
      if (obs.phase === 'wave' && obs.timeLeft != null && SQ.state !== 'idle' && SQ.onWave !== obs.wave) {
        const F = sqFire(obs), I = sqInflow(obs), H = laneOf(obs).reduce((s, e) => s + e.hp, 0), T = sqRestoreTime(obs);
        const need = F > I ? SQ.margin * H / (F - I) + T : Infinity;
        if (obs.timeLeft <= Math.max(O.sqOnMin, need)) {
          SQ.onWave = obs.wave; SQ.judge = SQ.state === 'low' || SQ.lowWave === obs.wave; SQ.pushed = false;
          const why = F > I ? `残り${obs.timeLeft.toFixed(0)}秒：通路${fmt(H)}を火力${fmt(F)}−流入${fmt(I)}で空にするのに${need.toFixed(1)}秒（余裕×${SQ.margin.toFixed(2)}）`
            : `火力${fmt(F)}が流入${fmt(I)}以下で空にできない`;
          if (SQ.state === 'low') sqStartUndo(why);
          SQ.state = 'idle';
          ctx.log(`スイッチ絞り：${why} → 盤面調整ON（次のボスを倒すまで絞らない）`);
        }
      }
      if (obs.phase === 'wave' && SQ.judge && SQ.onWave === obs.wave && fp < O.corner1) SQ.pushed = true;
      // このウェーブが終わったら、押し返せたかで余裕係数を変える（押し返せなかった ×sqMarginUp／押し返せた ÷sqMarginUp。sqMargin より下げない）
      if (SQ.judge && (obs.wave !== SQ.onWave || obs.phase !== 'wave')) {
        SQ.judge = false;
        SQ.margin = SQ.pushed ? Math.max(O.sqMargin, SQ.margin / O.sqMarginUp) : SQ.margin * O.sqMarginUp;
        ctx.log(`スイッチ絞り：W${SQ.onWave}は1つ目の角まで${SQ.pushed ? '押し返せた' : '押し返せなかった'} → 余裕係数${SQ.margin.toFixed(2)}（火力の補正${sqK().toFixed(3)}）`);
      }
      // 絞っている：間に合わなくなる前（余裕−戻す秒 ＜ sqSafe）／先頭が2つ目の角を越えた／ボス戦に入った → 元に戻す
      if (SQ.state === 'low') {
        let why = null;
        if (obs.phase === 'intro' || obs.phase === 'boss') why = 'ボス戦';
        else if (obs.phase === 'wave') {
          const sl = sqSlack(obs, sqFire(obs)), T = sqRestoreTime(obs);
          if (sl - T < O.sqSafe) why = `余裕${sl.toFixed(1)}秒−戻す${T.toFixed(1)}秒が${O.sqSafe}秒を切った（先頭${fp.toFixed(1)}）`;
          else if (fp >= O.sqRestoreLine) why = `先頭が${O.sqRestoreLine}を越えた`;
        }
        if (why) { sqStartUndo(why); SQ.state = obs.phase === 'wave' ? 'up' : 'idle'; }
      }
    }
    // 重ねる操作ができるとき：戻す → 絞る
    function sqStep(obs) {
      if (!SQ_ON) return null;
      if (SQ.undo) { const r = runSeq(obs, SQ.undo, null, 'スイッチ絞り：元に戻す'); if (r) return r; SQ.undo = null; }
      if (SQ.state === 'low') return SQ.seq ? runSeq(obs, SQ.seq, SQ.done, 'スイッチ絞り：火力を下げる') : null;
      // また絞る：先頭が中央より入口側で、絞っても余裕が sqSafe＋sqHyst 秒以上あるとき（すぐ戻すことにならないように）
      if (SQ.state === 'up' && ['wave', 'cleanup', 'roll'].includes(obs.phase) && frontOf(obs) < O.sqCenter && sqCond(obs.board)) {
        const p = planLower(obs);
        if (!p.seq.length) return null;
        if (obs.phase === 'wave') {
          const T = p.seq.length * Math.max((obs.control && obs.control.actInterval) || 0, (obs.control && obs.control.interval) || 0);
          const sl = sqSlack(obs, sqK() * Math.max(0, fireH(obs, obs.board)) / O.horizon);
          if (sl - T < O.sqSafe + O.sqHyst) return null;
        }
        SQ.state = 'low'; SQ.seq = p.seq.slice(); SQ.done = []; SQ.lowWave = obs.wave;
        ctx.log(`スイッチ絞り：火力を下げる（${p.seq.length}手、火力${fmt(p.from)}→${fmt(p.to)}）`);
        return runSeq(obs, SQ.seq, SQ.done, 'スイッチ絞り：火力を下げる');
      }
      return null;
    }
    // スイッチ調整OFFの間：絞っている・戻している途中・ナイト前の火力下げ（スキルまで）・ナイトを受けるか決める前の演出中
    function adjustOff(obs) {
      if (SQ.state === 'low' || SQ.undo) return true;
      if (knightLowerNow(obs)) return true;
      if (obs.phase === 'intro' && obs.nextBoss && obs.nextBoss.type === 'knight' && S.knightPlanWave !== obs.wave) return true;
      return false;
    }
    // 毎回の判断の最初（暗殺対面では暗殺避けの後）
    function switchFirst(obs) {
      sqTrack(obs);
      if (obs.over || !swActReady(obs)) return null;
      return knightLower(obs) || sqStep(obs) || (O.switchAdjust && !adjustOff(obs) ? adjust(obs) : null);
    }

    function decideInner(obs) {
      if (obs.over) return null;
      const b = obs.board;
      // 月の活性：太陽に隣接している月に出目 moonAdjMin 以上がなければ求めない（すべての場面）
      const moonNextToSun = b.some((d, i) => d && d.type === 'moon' && d.pips >= O.moonAdjMin && NB[i].some(j => b[j] && b[j].type === 'sun'));
      const needMoon = obs.wave >= 3 && (!O.moonNeedsUse || b.some(d => d && d.type === 'moon' && d.pips >= 4)) && (!O.moonAdjMin || moonNextToSun);
      const front = obs.enemies.find(e => e.kind !== 'boss');
      const frontPos = front ? front.pos : 0;
      const moonStar = b.some(d => d && d.type === 'moon' && d.pips === 7);
      // 完成した月の星：月の星の隣に出目4以上の太陽がいる
      const starDone = b.some((d, i) => d && d.type === 'moon' && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4));
      const otherStar = b.some(d => d && d.type !== 'moon' && d.pips === 7);
      // 先頭（ボス戦中はボス）が2つ目の角を越えていれば、太陽7個の活性も目標に入れる
      const lead = obs.enemies.length ? obs.enemies[0].pos : 0;
      sunTargets = O.sevenTarget && lead >= 8.5 ? [4, 7] : [4];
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
        const a = obs.legal.acts.find(x => x.result === 'merge' && b[x.from].type === 'moon' && b[x.to].type === 'moon' && b[x.to].pips === 1);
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
        const why = S.judgedAt >= 0 ? '火力は足りている' : obs.wave >= O.weakWave && O.weakWave > 0 ? '押し返し待ち' : 'レーンの真ん中を越えた';
        return pu(obs) || idle(`停止中：活性を保ってSPを貯める（${why}）`);
      }
      // 火力不足で再開した後、先頭がまた真ん中を越えて止めたら、次の押し返しでもう一度判定する
      if (S.weakWave === obs.wave && S.judgedAt >= 0 && frontPos > O.resumeLine) S.judgedAt = -1;

      // 3. W1
      if (obs.wave === 1) {
        const sc = count(b, 'sun');
        const go = frontPos >= O.corner1 || (obs.timeLeft != null && obs.timeLeft <= O.w1GoLeft);
        if (sc === 0 && !go) return obs.legal.summon ? opSummon('W1：太陽が出るまで召喚') : (w12SpFix(obs, 'W1') || idle('W1：SP待ち'));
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
        // 暗殺対面：暗殺避け → スイッチ（調整） → 暗殺対面の動き（通常の動きは使わない）
        if (ASN) r = asnDecide(obs, 'dodge') || switchFirst(obs) || asnDecide(obs, 'rest');
        else {
          r = switchFirst(obs) || decideInner(obs);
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

})(CAP);

// ======== 土台：月太陽ロイヤル基本AI 1.8speed（moonsun_royal_ai1.8speed.js）。本文はそのまま ========
(function (RD) {
// 月太陽ロイヤル基本AI（AI API v1）  RD.defineAgent('moonsun_royal', ...)
//   月太陽AI（moonsun）をもとに、ロイヤル攻撃を加えたもの。登録IDは別なので月太陽AIと同時に読み込める
// デッキ前提：月・太陽・成長・ジョーカー・ロイヤル（ロイヤルが自由枠）
//
// 2026-11-10 月太陽ロイヤル基本AIとして追加したこと
//   ・詰みの判断の個数の上限を1つ増やす（tsumiLimit 4→5）
//   ・ロイヤル攻撃（royalAttack）。上から順に確認する
//       詰んでいればしない／ウェーブの残りが45秒より多ければ始めない／召喚10回分のSPがなければ始めない（始めたらそのウェーブ中は解除）／
//       召喚5回分のSPに差し掛かったら（次の召喚で5回分を切る）やめて、そのウェーブ中は再開しない／
//       活性判断（活性準備・W4以降の残り10秒の両活性）・立て直し判断があればしない／残り15秒を切っていれば始めない
//     手順：盤面のロイヤルをジョーカー（守りのジョーカー以外）でコピー → ロイヤルのペアを合成 → 空きがあれば召喚 →
//           守りのジョーカーのうちロイヤルをコピーできる出目の高い方でコピー → 守りのダイス以外の月どうしを合成 → どれもできなければそのウェーブは諦める
//     行う場面：
//       A) W5以降、火力の判定で「足りている」として止めているとき
//       B) 月の星の隣に出目4以上の太陽がいるとき（月の星の完成）
//       どちらも、始めるときに相手の先頭のモンスターが1つ目の角（3.5）を越えていないこと（相手の火力が十分＝ロイヤルで崩す。始めた後はこの条件では止めない）、
//       陰陽ロイヤルAIと同じ相手の判定（始めた後も毎回見る）
//       （相手の先頭が2つ目の角を越えていない・5秒窓の移動平均で D≥0・まだ打っていないウェーブで R>0 なら打たない・ウェーブ開始5秒は判断しない）
//   ・ナイトを受ける判断のとき（knightRoyal）：ウェーブの残り5秒で、ロイヤルのペアを1組ずつ合成し、太陽の活性が切れていなければ次のペアへ（召喚しない）。
//     ペアを打ち切っても太陽が活性していれば、活性が切れるまで召喚する。活性が切れたら何もせずナイトを待つ
//   ・月の星の隣に出目4以上の太陽がいる間は、出目上げ・盤面づくり（隣接づくり）をしない。いなくなれば通常どおり
//   ・ロイヤルはパワーアップしない
//   ・W6まで：太陽7個・召喚5回分のSP・先頭がレーンの真ん中の手前で、それでも待機しているなら、守りでない同じ出目の太陽どうしを合成（sun7Merge）
//   ・すべての場面で、太陽に隣接している月に出目3以上がなければ月の活性は求めない（moonAdjMin）
//   ・W1〜W2のSPに余裕がない放置中、太陽が活性していなければ、合成だけで太陽をそろえる（3個以下はロイヤル・月どうし、5個以上は太陽どうし。召喚しない）（w12SpFix）
//   ・月の星ができた後は、守るのは月の星と、月の星に隣接している最高出目の太陽だけ（starGuardOnly）
//   ・立て直しの手がすべてないとき（守りを外す前）：月が活性していなくてもジョーカーで太陽だけ活性。無理ならジョーカーで守り以外（ロイヤル優先）をコピーして合成（repairJokerFallback）
//   ・月の星に出目4以上の太陽が隣接して両活性しているなら、6.0.5はW10まで・6.5.0はW8まで何もしない（ロイヤル攻撃もしない。PUはする）（starIdleUntil）
//   ・相手のデッキに月・太陽・成長・ジョーカーがあれば、両活性でないときはロイヤル攻撃をしない（oppMoonsunBoth）
//   ・月の星の隣接が完了した後：相手のデッキに月があれば、相手の盤面に出目5以上の月がないときはロイヤル攻撃をしない（20ウェーブ以降は除く）（oppMoonPipsMin）。
//     相手が月太陽なら、相手の盤面に攻撃速度バフ90%以上の月がないときはロイヤル攻撃をしない（oppMoonSpdMin）
//   ・いかなるときも、モンスター（ボスも含む）が2つ目の角を越えていなければ、成長どうしの合成を禁止（growthPairLine）
//   ・2026-11-15：立て直しの手がすべてない（ジョーカーもない）とき、空きがあれば召喚、埋まっていれば守り以外の太陽・月以外のダイスどうし
//     （ロイヤル優先・出目の低い組から）を合成してマスを空ける（repairLastResort）。期待値が変わらない手でも、動かずに流れるよりよい
//   ・2026-11-17：出目7（星）のジョーカーでは、ロイヤルと成長をコピーしない（starJokerNoCopy）
//   ・2026-11-17：暗殺対面（相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカー）。月太陽AI（moonsun_ai.js 2026-11-17）の暗殺対面をそのまま入れた。
//     動きは通常とまったく別（asnMode）。ロイヤル攻撃もしない
//     ・操作速度・判断速度を0.1秒に（判断の間隔・重ねる操作の間隔・召喚の間隔・ドラッグ時間）（asnSpeed）
//     ・太陽が活性していれば止める。活性していなければ召喚して活性を狙う
//     ・召喚できず太陽が活性していないとき：相手の盤面に暗殺がなければ、懸賞金の付いていないジョーカーで太陽をコピー →
//       それでも活性しなければ、懸賞金の付いていない（ジョーカー・成長以外の）ダイスどうしを合成。それでも無理なら止まる
//     ・こちらの先頭のモンスターが2つ目の角を越えたら、懸賞金の縛りを外して活性を試みる（相手の暗殺の有無も見ない）。
//       それでも無理なら、ジョーカーでほかのダイスをコピーして合成。それでも無理ならジョーカーどうしを合成
//     ・暗殺が飛んできたとき
//       ジョーカー：太陽が2・3個なら太陽をコピー。1・4個なら月以外をコピー（4個のときは太陽も避ける）
//       太陽：何もしない
//       ほかのダイス：先頭が2つ目の角の手前なら、召喚2回分のSPがあるか、盤面の太陽と同じ出目のジョーカーがあれば、
//         懸賞金の付いていない同じ種類のダイスへ合成して避ける。2つ目の角を越えていて太陽が活性していれば何もしない。
//         2つ目の角を越えていて太陽が活性していなければ、懸賞金の縛りなしで同じ種類のダイスへ合成して避ける
//   ・AIの速度系（判断の間隔・重ねる操作の間隔・召喚の間隔・ドラッグ時間）を0.3秒にする（limits。オプション aiSpeed）
//   ・W1〜W2：いかなるときも、先頭が2つ目の角を越えるまでは、ジョーカーで成長をコピーできれば全部コピーする（w12GrowthAlways）
//   ・W3以降、何も打つ手がないとき、太陽が活性していなければ、そろうまで 召喚 → 太陽5個以上は守りでない太陽どうし／3個以下は太陽以外を合成（sunIdleFix）
//
// 以下は月太陽AIの説明
// 方針：プロジェクト資料「月太陽AIの判断分岐（言語化案）」「月太陽の組み立て手順（プレイヤー視点）」
// デッキ前提：月・太陽・成長・ジョーカー・（吹雪などの数合わせ1種）
//
// 1回の decide で操作は1つだけ返し、more:true で結果を見てから次を決める。
// 判断の順番（最初に当てはまったものを行う）
//   1. ボス戦（ナイトを受ける／活性の立て直し）
//   2. 活性準備（W3〜：先頭の雑魚がレーンの真ん中を越えた／W1〜W2：2つ目の角を越えた）
//   2.5 停止中（W5〜：押し返したときに次のウェーブの火力が足りなければ、作り込みを再開）
//   3. W1（太陽1つで止めて貯める → 1つ目の角で盤面を広げる → 2つ目の角で太陽4つ）
//   3.5 W2（SPに余裕があれば盤面を広げる。なければ動かさない → 2つ目の角で太陽4つ）
//   4. 作り込み（W3〜：出目上げ・隣接づくり）
//   5. パワーアップ
//
// 2026-11-07 改訂
//   ・W1〜W2：太陽4つを強制しない。1つ目の角（W1）／SPの余裕（W2）から召喚で盤面を広げ、合成は埋まってから。
//     太陽を作るためにジョーカーを使わない。太陽4つへの立て直しは先頭が2つ目の角（earlyLine）を越えてから
//   ・W5〜（weakWave）：活性して止めた後、先頭が1つ目の角（resumeLine）まで押し返したら火力を判定し、
//     次のウェーブに足りなければ作り込みを再開する（レオン・ナイト前の放置、召喚10回分の待ちは飛ばす。詰みは残す）
//   ・W1〜W2の盤面展開：ジョーカーは成長をコピーできるなら全部コピーする（w12GrowthCopy）
//   ・危ない場面（ボス戦〔わざと受けるナイト以外〕・ボス後の残り・通常ウェーブで先頭が2つ目の角を越えた）：
//     守り（守る太陽・主力の月）のせいで立て直しがなければ、守りを外してもう一度探す（dangerRelax）
//   ・活性準備で活性していないときはPUしない（立て直しの召喚に使うSPを残す）
//   ・ボス後の残りの敵がいる間も、活性していなければ立て直す
//   ・重ねる操作のドラッグ中・間隔待ち（1.9.0のAIコントローラ）は、重ねる操作を出さずに待つ
// 2026-11-08 改訂
//   ・月の星の隣の太陽は、出目3以上を守る（starSunMin。出目1・2の太陽は合成してよい）
//   ・最高火力の太陽は、隣の月のバフ込みの見込み火力で決める（topSunMode。月・太陽のクラスとLvを使う。月のクラスは12を想定）
//   ・立て直しで守る月は、最高火力の組（太陽＋隣の月）の月と最大出目の月だけ（fpMoonGuard: false）
//   ・成長どうしの合成は、出目上げ・盤面展開・隣接づくりでは使わない（ジョーカーで成長のコピーはよい）。
//     立て直しでは使ってよい。活性の手順（活性準備・残り10秒の活性）では先頭が2つ目の角を越えてから（growthMergeLine）
//   ・W3以降：残り15秒以下では出目上げを（再）開しない（noBuildLeft）。W4以降：残り10秒以下では両活性させる（activateLeft）
//   ・出目上げのジョーカーどうしの合成は、ほかに手がないときだけ。片方は残し、守るダイス以外をコピーして合成する手を先に（jokerLast）
//   ・立て直し・活性の手順をユーザーの手順に（repairMode 'simple'）：目標は太陽4・月3か5。
//     ジョーカーは召喚5回分のラインを切って、かつ片方が活性しているときだけ（もう片方をそろえる）。
//     太陽5個以上は太陽どうしを合成。あとは召喚 → 埋まったら合成 の繰り返し。危ない場面は旧版（simpleDangerOld）
//   ・太陽7個を目標にしない（sevenTarget: false。すでに7個なら崩さない）
//   ・出目上げの召喚（W3以降・ウェーブごと）：召喚10回分たまったら5回分を残すところまで続けて使う。
//     使い切ったら、また10回分たまるまで召喚しない（合成・コピーの出目上げは続ける）。新しいウェーブでは10回分の待ちから（summonHyst）
//   ・立て直しの召喚 → 合成の流れでは、ジョーカーどうしを合成しない
//   ・月の星がなければ、危ない場面以外はいつでも、出目4以上のジョーカーで成長をコピーする（highJokerGrowth）
//   ・ナイトの変換後（knightRules）：1回目はユーザーの手順で、成長どうし・ジョーカーどうしの合成を禁止。
//     変換で月の星が出ていれば何としてでも活性（禁止なし）。2回目以降はライフ3なら成長どうし・ジョーカーどうしの合成を禁止
//   ・SPを貯めていて動かさないとき（召喚10回分待ち・停止中・残り15秒以下）：太陽が活性していなければ、
//     太陽5個以上なら守る太陽以外の太陽どうしを合成。出目1・2のジョーカー1個のコピーで太陽が活性するならコピー（sunWaitFix）
'use strict';

// 暗殺対面の判定：相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがすべて入っている（月太陽AIと同じ）
const MSR_ASN_DECK = ['bounty', 'assassin', 'sacrifice', 'adaptive', 'joker'];
function msrIsAsn(info) {
  const od = info && info.opponentDeck; if (!od) return false;
  const ts = new Set(od.map(d => d.type));
  return MSR_ASN_DECK.every(t => ts.has(t));
}

RD.defineAgent('moonsun_royal', {
  name: '月太陽ロイヤル基本AI',
  desc: '月太陽AIにロイヤル攻撃を加えたもの。W5以降で火力が足りて止めているとき・月の星の隣に出目4以上の太陽がいるときに、相手の先頭が1つ目の角の手前（相手の火力が十分）で、陰陽ロイヤルAIと同じ相手の判定（D）を満たせばロイヤルを打つ。ナイトを受けるときは残り5秒でロイヤルのペアを打って太陽の活性を切る。月の星が完成したら出目上げを止める。',
  // AIの速度系の制限（判断の間隔・重ねる操作の最短間隔・召喚の最短間隔・ドラッグ時間）を aiSpeed 秒にする（UIの設定より優先）
  //   暗殺対面では asnSpeed 秒（月太陽AIと同じ）
  limits: (o, info) => {
    const v = (o.asnMode && o.asnSpeed && msrIsAsn(info)) ? o.asnSpeed : o.aiSpeed;
    return { interval: v, actInterval: v, summonInterval: v, dragTime: v };
  },
  options: {
    aiSpeed: 0.3,           // AIの速度系（判断の間隔・重ねる操作の間隔・召喚の間隔・ドラッグ時間）の秒数
    // ---- 暗殺対面（2026-11-17、月太陽AIから） ----
    asnMode: true,          // 相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがあれば、暗殺対面の動きにする
    asnSpeed: 0.1,          // 暗殺対面の操作速度・判断速度（秒）
    asnCorner: 8.5,         // 暗殺対面：こちらの先頭のモンスターがこの位置（2つ目の角）を越えたら縛りを外す
    asnSunOneEarly: false,  // 暗殺対面：W1〜W2は太陽1個の活性も活性に数える（false＝数えない）
    asnPu: false,           // 暗殺対面：太陽が活性して止めている間にPUする
    // ---- ロイヤル攻撃（月太陽ロイヤル基本AIで追加） ----
    royalAttack: true,      // ロイヤル攻撃をする
    royalFromWave: 5,       // A)「火力が足りて止めている」でロイヤル攻撃をするのはこのウェーブ以降
    royalStartMax: 45,      // ウェーブの残りがこの秒数より多ければ始めない
    royalStartMin: 15,      // ウェーブの残りがこの秒数を切っていれば始めない
    royalStartSummons: 10,  // 召喚この回数分のSPがなければ始めない（始めたらそのウェーブ中は解除）
    royalStopSummons: 5,    // 召喚この回数分のSPに差し掛かったらやめる（そのウェーブ中は再開しない）
    oppFrontLine: 3.5,      // 相手の先頭のモンスターがこの位置（1つ目の角）を越えていたらロイヤル攻撃を始めない（越えていない＝相手の火力が十分なので、ロイヤルで崩す）。始めた後はこの条件では止めない
    royalSummon: true,      // ロイヤル攻撃中、ペアを打った後に空きがあれば召喚する
    // 陰陽ロイヤルAIと同じ相手の判定（相手がいないとき〔練習〕はしない）
    dSkip: 5,               // ウェーブ開始からこの秒数は判断しない
    dWindow: 5,             // 相手の先頭の位置の移動平均をとる秒数
    stopPastPos: 8.5,       // 相手の先頭の敵がこの位置（2つ目の角）を越えていたら打たない
    reachCheck: true,       // このウェーブでまだ打っていなくて R > 0 なら打たない
    normalSpeed: 0.6,       // 通常モンスターの速さ（R の計算用。エンジンの定義と同じ値）
    // ナイトを受けるとき
    knightRoyal: true,      // ナイトを受ける判断のとき、残り knightRoyalLeft 秒でロイヤルのペアを打って太陽の活性を切る
    knightRoyalLeft: 5,
    knightRoyalMaxFront: 8.5, // 自分の先頭の雑魚がこの位置（2つ目の角）を越えていたらしない（危ない場面では活性を切らない）
    repairLastResort: true, // 立て直しの手がすべてない（ジョーカーもない）とき：召喚、埋まっていれば守り以外の太陽・月以外のダイスどうし（ロイヤル優先）を合成してマスを空ける
    repairJokerFallback: true, // 立て直しの手がないとき（守りを外す前）：ジョーカーで太陽だけ活性 → ジョーカーで守り以外をコピーして組を作り合成
    starIdleUntil: { '6.0.5': 10, '6.5.0': 8 }, // 月の星に出目4以上の太陽が隣接して両活性なら、このウェーブまで何もしない（null で切る）
    starJokerNoCopy: ['royal', 'growth'], // 出目7（星）のジョーカーでコピーしない種類（[] で切る）
    growthPairLine: 8.5,    // いかなるときも、モンスター（ボスも含む）がこの位置（2つ目の角）を越えていなければ成長どうしの合成を禁止（null で切る）
    oppMoonsunBoth: true,
    // 月の星の隣接が完了した後（月の星の隣に出目4以上の太陽）の条件
    oppMoonPipsMin: 5,      // 相手のデッキに月があるとき、相手の盤面に出目この値以上の月がなければロイヤル攻撃をしない（0で切る）
    oppMoonPipsUntil: 19,   // 上の条件はこのウェーブまで（20ウェーブ以降はその限りではない）
    oppMoonSpdMin: 0.90,    // 相手が月太陽のとき、相手の盤面に攻撃速度バフがこの値以上の月がなければロイヤル攻撃をしない（0で切る）   // 相手のデッキに月・太陽・成長・ジョーカーがあれば、両活性でないときはロイヤル攻撃をしない
    starGuardOnly: true,    // 月の星ができた後は、守るダイスを「月の星」と「月の星に隣接している最高出目の太陽」だけにする（ほかの太陽・月は守らない）
    starStopsBuild: true,   // 月の星の隣に出目4以上の太陽がいる間は、出目上げ・盤面づくりをしない
    moonAdjMin: 3,          // 太陽に隣接している月の中にこの出目以上がなければ、月の活性は求めない（0で切る）
    sun7MergeWave: 6,       // このウェーブまで：太陽7個・召喚sun7Summons回分のSP・先頭がレーンの真ん中の手前で、待機しているなら、守りでない同じ出目の太陽どうしを合成（0で切る）
    sun7Summons: 5,
    sunIdleFromWave: 3,     // 下の sunIdleFix をこのウェーブから行う（W1〜W2の「太陽1個で止めてSPを貯める」を崩さないため3）
    w12GrowthAlways: true,  // W1〜W2：いかなるときも、先頭が2つ目の角を越えるまでは、ジョーカーで成長をコピーできれば全部コピーする（守りのジョーカーも）
    w12SpFix: true,         // W1〜W2のSPに余裕がない放置中：太陽が活性（1・4・7個）していなければ、3個以下はロイヤル・月どうし、5個以上は太陽どうしを合成（召喚しない）
    sunIdleFix: true,       // 何も打つ手がないとき、太陽が活性していなければ 召喚（空きがあれば）→ 太陽5個以上は守りでない太陽どうし／3個以下は太陽以外を合成。そろったら止める
    // ---- ここから月太陽AIのオプション ----
    prepLine: 6.0,      // 活性準備に入る先頭の雑魚の位置（レーンの真ん中＝全長12の半分）。W3以降
    earlyLine: 8.5,     // W1〜W2の活性準備（太陽4つにする）位置＝2つ目の角
    corner1: 3.5,       // 1つ目の角
    w1GoLeft: 55,       // W1：残りがこの秒数になったら（35秒経過）、角に来ていなくても盤面を広げ始める
    w2Spare: 3,         // W2：召喚この回数分のSPがあれば動かす（盤面を広げる）。なければ動かさない
    tsumiLimit: 5,      // 動かせないダイス（星＋守る太陽）がこの数を超えたら作り込みを止める（月太陽AIの4から1つ増やした）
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
    highJokerGrowth: 4,   // 月の星がなければ、危ない場面以外はいつでも、この出目以上のジョーカーで成長をコピーする（0で切る）
    sunWaitFix: true,     // SPを貯めていて動かさないとき、太陽が活性していなければ太陽どうしの合成（5個以上）・出目1・2のジョーカーで太陽をコピー
    knightRules: true,    // ナイトの変換後：1回目は合成の禁止つきでユーザーの手順（月の星が出ていれば何としてでも）。2回目でライフ3なら合成の禁止つき
    pairMaxUrg: 1,        // 上を urgency がこの値以下のときだけにする（0＝先頭がレーンの真ん中の1.5手前まで）
  },

  create(ctx) {
    const O = ctx.options;
    const NB = ctx.info.board.neighbors;
    const ASN = !!(O.asnMode && msrIsAsn(ctx.info));   // 暗殺対面
    const INFO = {};
    for (const d of ctx.info.deck) INFO[d.type] = d;
    const DECK = ctx.info.deck.map(d => d.type);
    const CD = (ctx.info.cfg && ctx.info.cfg.cd) || 1600;
    const SUN_OK = [4, 7];   // 太陽の活性（1個の活性は弱いので数えない）
    // 立て直しの目標：基本は4個。7個を目指すのは、先頭の雑魚が2つ目の角を越えていて、7個のほうが手数が少ないときだけ
    let sunTargets = [4];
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
    const MOON_OK = [3, 5, 7];

    // HP表（仕様書の式。エンジンの RD.tableHP と同じ）
    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = w => (w === 1 ? 100 : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const baseHP = w => { let s = 0; for (let k = 1; k < w; k++) s += waveK(k) * dHP(k); return s; };
    const HPS_ = (ctx.options.useHpScale && ctx.info.cfg && ctx.info.cfg.hpScale != null) ? ctx.info.cfg.hpScale : 1; /* 帯5：HPの補正 */ const tableHP = (w, k) => (baseHP(w) + k * dHP(w)) * HPS_;

    // 試合中に持つ状態
    const S = {
      wave: 0,
      frozenWave: 0,       // このウェーブは活性して止めた
      lastBossKill: 99,    // 直前のボスを倒すのにかかった秒
      bossSeen: null,      // ボス戦中のボスID
      bossElapsed: 0,
      eatKnight: null,     // このウェーブのナイトを受けるか（決めたら固定）
      idleReason: null,    // 直前に出した「何もしない理由」
      buildWave: 0,        // 出目上げを始めたウェーブ
      started: false,      // 出目上げを一度始めた（startOnce）
      spending: false,     // 召喚10回分たまって、5回分まで使っている途中（summonHyst）
      pair: null,          // ジョーカーで作った合成の組（ダイスID）。次の判断で合成する
      fixPair: null,       // 立て直しの手がないときにジョーカーで作った組（次の判断で合成する）
      weakWave: 0,         // このウェーブは火力不足と判定して作り込みを再開した
      judgedAt: -1,        // 火力を判定した時刻（同じ押し返しで何度も判定しない）
      // 火力の実測：活性して止めている間に、敵のHPがどれだけ減ったか
      prevHp: new Map(), prevT: null, prevLife: null,
      cap: { dmg: 0, time: 0 },
      // 到着の実測：このウェーブに出てきた雑魚の数
      seen: new Set(), waveT0: 0,
      judgeOk: false,      // このウェーブの最後の火力の判定が「足りている」
      // ロイヤル攻撃（ウェーブごと）：started＝始めた（召喚10回分の条件を解除）／stopped＝SPで終えた／gaveUp＝手がなく諦めた
      royal: { started: false, stopped: false, gaveUp: false },
      firedWave: 0,        // ロイヤルのペアを最後に合成したウェーブ（R の判定用）
      fHist: [],           // 相手の先頭の位置の履歴（D の判定用）
      asnDone: new Map(),  // 暗殺対面：避けた暗殺（予告のキー → 避けたときの対象のダイスID）
    };

    // ---------- 盤面の道具 ----------
    const count = (b, t) => b.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
    const dist = (c, set) => Math.min(...set.map(x => Math.abs(c - x)));
    const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };

    function moonRate(obs, pips, active) {
      // 月の速度バフ（月仕様書の式）
      const c = (INFO.moon && INFO.moon.cls) || 10;
      let r = (0.07 + 0.01 * (c - 7)) * pips + 0.02 * (lv(obs, 'moon') - 1);
      if (active) r *= 1.03;
      return Math.min(0.95, r);
    }
    function mainMoon(b) {
      let best = null;
      b.forEach((d, i) => { if (d && d.type === 'moon' && (!best || d.pips > best.pips)) best = { i, pips: d.pips }; });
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
        if (!d || d.type !== 'moon' || d.pips !== m.pips) return;
        const sc = NB[i].reduce((a, j) => a + (b[j] && b[j].type === 'sun' ? b[j].pips * b[j].pips : 0), 0);
        if (sc > bs) { bs = sc; out.clear(); out.add(i); }
      });
      if (obs) {
        const t = topSun(obs, b);
        if (t >= 0) {
          let sup = -1;
          for (const j of NB[t]) if (b[j] && b[j].type === 'moon' && (sup < 0 || b[j].pips > b[sup].pips)) sup = j;
          if (sup >= 0) out.add(sup);
        }
      }
      return [...out];
    }
    // 太陽1つの火力（horizon秒撃ち続けたときの累積ダメージの目安）
    function sunPower(obs, d, b) {
      const sunAct = SUN_OK.concat([1]).includes(count(b, 'sun'));
      const buf = d.buffs || { spd: 0, atk: 0, crit: 0.05 };
      const iv = (sunAct ? 0.4 : 1.2) / d.pips * (1 - Math.min(0.95, buf.spd));
      const N = O.horizon / iv;
      const s = (d.state && d.state.stage) || 0;
      const hits = N + 0.55 * (N * s + N * N / 2);
      const base = 1 + 0.2 * (lv(obs, 'sun') - 1);
      const crit = buf.crit || 0.05;
      return hits * base * (1 + (buf.atk || 0)) * ((1 - crit) + crit * CD / 100);
    }
    // 太陽1つの火力（活性させた後の見込み）：隣の月のうち出目が最大のものからバフを受けるとして計算する
    //   月の速度バフは月のクラスとLv（活性時×1.03、上限95%）、会心率＋5%×出目、攻撃力＋10%×出目（活性時）
    //   太陽は活性時の基礎間隔0.4秒、攻撃力は太陽のクラスとLvから。horizon秒撃ち続けたときの累積ダメージ
    function sunPotential(obs, b, i) {
      const d = b[i];
      let mp = 0;
      for (const j of NB[i]) if (b[j] && b[j].type === 'moon') mp = Math.max(mp, b[j].pips);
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
    // 守る太陽：最高火力の太陽＋主力の月（出目4以上）に接する出目4以上の太陽
    // 月の星ができた後（starGuardOnly）：守る太陽は「月の星に隣接している最高出目の太陽」1個だけ
    const starCells = b => b.map((d, i) => (d && d.type === 'moon' && d.pips === 7 ? i : -1)).filter(i => i >= 0);
    function starTopSun(b) {
      let best = -1;
      for (const s of starCells(b)) for (const j of NB[s]) if (b[j] && b[j].type === 'sun' && (best < 0 || b[j].pips > b[best].pips)) best = j;
      return best;
    }
    const starMode = b => !!O.starGuardOnly && starCells(b).length > 0;
    function protectedSuns(obs, b, forTsumi = false) {
      if (starMode(b)) { const t = starTopSun(b); return new Set(t >= 0 ? [t] : []); }
      const set = new Set();
      const t = topSun(obs, b); if (t >= 0) set.add(t);
      const m = mainMoon(b);
      if (m && m.pips >= 4) for (const mi of mainMoonCells(b, obs)) for (const j of NB[mi]) {
        const d = b[j]; if (d && d.type === 'sun' && d.pips >= 4) set.add(j);
      }
      // 月の星の隣の太陽は、出目に関係なく守る（隣接づくりで置いた太陽を立て直しで消さない）
      if (!forTsumi) b.forEach((d, i) => { if (d && d.type === 'moon' && d.pips === 7) for (const j of NB[i]) if (b[j] && b[j].type === 'sun' && b[j].pips >= O.starSunMin) set.add(j); });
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
    // 守る月：月の星ができた後は月の星だけ（ほかの月は守らない）。それまでは主力の月（出目4以上のとき）
    function guardMoons(obs, b) {
      if (starMode(b)) return starCells(b);
      const m = mainMoon(b);
      return m && m.pips >= 4 ? mainMoonCells(b, obs) : [];
    }
    function guard(obs, b) {
      // 守るダイス：主力の月・守る太陽・調整用ジョーカー
      const g = protectedSuns(obs, b);
      for (const i of guardMoons(obs, b)) g.add(i);
      const sunPips = new Set(b.filter(d => d && d.type === 'sun').map(d => d.pips));
      const nKeep = O.keepJokers;
      for (const i of reservedJokers(b, nKeep, obs.wave <= 2 ? sunPips : null)) g.add(i);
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
          if (!d || d.type !== 'sun') return;
          let best = 0;
          for (const j of NB[i]) if (b[j] && b[j].type === 'moon' && b[j].pips >= 4) best = Math.max(best, b[j].pips);
          if (best) { const V = Vm(best); v += V * V * d.pips * d.pips * (d.pips >= 4 ? 1 : 0.3); }
        });
      } else if (mp > 0) v += 1.5 * mp * mp;
      for (const d of b) {
        if (!d) { v += 0.4; continue; }                   // 空きマス＝次の召喚の余地
        v += 0.3 * Math.pow(2, d.pips - 1) * (1 + 0.15 * (d.pips - 1)); // 高い出目ほど少し得（合成すると上がる）
        if (d.type === 'growth' && d.pips < 7) v += O.growthW * Math.pow(2, d.pips - 1); // 成長は先で育つ（召喚なしで出目が上がる）
        if (d.type === 'sun' && mp < 4) v += 0.5 * d.pips * d.pips;
      }
      return v;
    }
    const clone = b => b.map(d => (d ? Object.assign({}, d) : null));

    // ---------- 操作の候補 ----------
    function mergeCands(obs, g) {
      return obs.legal.acts.filter(a => a.result === 'merge' && !g.has(a.from) && !g.has(a.to));
    }
    function copyCands(obs) { return obs.legal.acts.filter(a => a.result === 'copy'); }
    const opAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
    const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });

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
      const sc = count(b, 'sun');
      // すでに4か7で活性していれば崩さない。8個以上は7個に戻すのが最短なので7も目標に入れる
      const ds = SUN_OK.includes(sc) ? 0 : dist(sc, sc > 7 && (O.over7 || over7Now) ? [4, 7] : sunTargets);
      return ds + (needMoon ? dist(count(b, 'moon'), MOON_OK) : 0);
    }
    function isActive(b, needMoon) { return actDist(b, needMoon) === 0; }

    // 活性の立て直し：期待距離が最も小さくなる操作を1つ選ぶ
    //   コピーで確定して活性になるなら最優先（「最後をコピーにすると安心」）
    //   それ以外は 召喚 → 合成 → コピー の順で、期待距離が下がるもの
    // 盤面からコピーできる組（ジョーカー → 同じ出目の別種）
    function copiesOn(b) {
      const out = [];
      b.forEach((a, i) => { if (a && a.type === 'joker') b.forEach((c, j) => { if (c && c.type !== 'joker' && c.pips === a.pips) out.push({ from: i, to: j, result: 'copy' }); }); });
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
      const sc = count(b, 'sun'), mc = count(b, 'moon');
      const sunOk = SUN_OK.includes(sc), moonOk = !needMoon || MOON_OK.includes(mc);
      const full = !b.some(d => !d);
      // SPが少ない＝召喚lowSummons回分（5回分）のラインを切った（召喚できないときも含む）
      const low = !obs.legal.summon || obs.sp < costN(obs.summonCost, O.lowSummons);
      // ジョーカーを使ってよいのは「SPが少ない」かつ「月か太陽の片方が活性している」ときだけ
      const jokerOk = low && (sunOk || moonOk);
      const g2 = new Set(relax ? [] : [...protectedSuns(obs, b)]);
      if (!relax) for (const i of guardMoons(obs, b)) g2.add(i);
      // 召喚 → 合成の流れでは、ジョーカーどうしは合成しない
      const merges = obs.legal.acts.filter(a => a.result === 'merge' && !g2.has(a.from) && !g2.has(a.to) && !jokerPair(b, a) && !banned(b, a) && (!isGrowthPair(b, a) || (growthOkInRepair(activation) && !banned(b, a))));
      // 1) SPが少なく、片方が活性している：ジョーカーでもう片方をそろえる
      if (jokerOk) {
        let bc = null;
        for (const a of copyCands(obs)) {
          if (!['sun', 'moon'].includes(b[a.to].type)) continue;
          const v = f1(applyCopy(b, a));
          if (v < cur && (!bc || v < bc.v || (v === bc.v && b[a.from].pips < b[bc.a.from].pips))) bc = { a, v };
        }
        if (bc) return opAct(bc.a, obs, `${tag}：SPが少なく片方が活性しているので、ジョーカーで${b[bc.a.to].type === 'sun' ? '太陽' : '月'}をそろえる`);
      }
      // 2) 太陽が5個以上：太陽どうしを合成（出目の低い組から）
      if (!sunOk && sc > 4) {
        let bs = null;
        for (const a of merges) if (b[a.from].type === 'sun' && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
        if (bs) return opAct(bs, obs, `${tag}：太陽が${sc}個なので太陽どうしを合成`);
      }
      // 3) 空きがあれば召喚
      if (!full && obs.legal.summon) return opSummon(`${tag}：召喚`);
      // 4) 埋まっていれば（または召喚できなければ）合成：活性までの距離の期待値が下がるもの。太陽が4個以下なら太陽どうしは合成しない
      let bm = null;
      for (const a of merges) {
        if (b[a.from].type === 'sun' && sc <= 4) continue;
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
          if (b[a.from].type === 'sun' && sc <= 4) continue;
          if (['sun', 'moon'].includes(b[a.from].type)) continue;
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
    //   イ) それも無理なら、ジョーカーで守りのダイス以外（太陽・月以外。ロイヤル優先）をコピーし、次の判断でその組を合成する
    function repairFallback(obs, needMoon, tag, activation) {
      const b = obs.board;
      if (!O.repairJokerFallback || isActive(b, needMoon)) return null;
      // 前の判断で作った組があれば合成する
      if (S.fixPair) {
        const P = S.fixPair; S.fixPair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === P.from && x.to === P.to && b[x.to] && b[x.to].id === P.toId && b[x.from] && b[x.from].id === P.fromId);
        if (a && !banned(b, a)) return opAct(a, obs, `${tag}：ジョーカーで作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
      }
      const sc = count(b, 'sun');
      if (!SUN_OK.includes(sc)) {
        let bc = null;
        for (const a of copyCands(obs)) if (b[a.from].type === 'joker' && b[a.to].type === 'sun' && SUN_OK.includes(count(applyCopy(b, a), 'sun')) && (!bc || b[a.from].pips < b[bc.from].pips)) bc = a;
        if (bc) return opAct(bc, obs, `${tag}：手がないので、ジョーカー${b[bc.from].pips}で太陽だけ活性させる`);
      }
      const g = guard(obs, b);
      const rank = t => (t === 'royal' ? 0 : 1);
      let bp = null;
      for (const a of copyCands(obs)) {
        if (b[a.from].type !== 'joker' || g.has(a.to)) continue;
        const t = b[a.to].type;
        if (t === 'sun' || t === 'moon' || t === 'joker') continue;
        if (t === 'growth' && (!growthOkInRepair(activation) || (banPairs && banPairs.has('growth')))) continue;
        if (!bp || rank(t) < rank(b[bp.to].type) || (rank(t) === rank(b[bp.to].type) && b[a.to].pips < b[bp.to].pips)) bp = a;
      }
      if (!bp) return lastResort(obs, tag);
      S.fixPair = { from: bp.from, to: bp.to, fromId: b[bp.from].id, toId: b[bp.to].id };
      return opAct(bp, obs, `${tag}：手がないので、ジョーカー${b[bp.from].pips}で${b[bp.to].type}${b[bp.to].pips}をコピーして組を作る（次に合成）`);
    }
    // 立て直しの最後の手（ジョーカーもなく、活性までの距離が縮む手が1つもないとき）：
    //   動かなければ確実に流れるので、期待値が変わらない手でも打つ
    //   ア) 空きがあって召喚できれば召喚（月・同じ出目の太陽が出る見込み）
    //   イ) 埋まっていれば、守りでない太陽・月以外のダイスどうしを合成してマスを空ける（ロイヤル優先、出目の低い組から）
    function lastResort(obs, tag) {
      if (!O.repairLastResort) return null;
      const b = obs.board;
      if (b.some(d => !d)) return obs.legal.summon ? opSummon(`${tag}：手がないので召喚（月・太陽の組が出るのを待つ）`) : null;
      const g = guard(obs, b);
      const rank = t => (t === 'royal' ? 0 : 1);
      let bm = null;
      for (const a of mergeCands(obs, g)) {
        const t = b[a.from].type;
        if (t === 'sun' || t === 'moon' || banned(b, a)) continue;
        if (!bm || rank(t) < rank(b[bm.from].type) || (rank(t) === rank(b[bm.from].type) && b[a.to].pips < b[bm.to].pips)) bm = a;
      }
      return bm ? opAct(bm, obs, `${tag}：手がないので${b[bm.to].type}${b[bm.to].pips}どうしを合成してマスを空ける（次に召喚）`) : null;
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
        for (const a of copiesOn(nb)) if (['sun', 'moon'].includes(nb[a.to].type)) m = Math.min(m, f(applyCopy(nb, a), depth - 1));
        return m;
      };
      if (f1(b) === 0) return null;
      const copies = urgent ? copyCands(obs).filter(a => ['sun', 'moon'].includes(b[a.to].type)) : [];
      for (const a of copies) if (f1(applyCopy(b, a)) === 0) return opAct(a, obs, `${tag}：コピーで活性`);
      const cands = [];
      if (obs.legal.summon) { const r = distSummon(b, f); if (r) cands.push(Object.assign(r, { pr: 0, r: opSummon(`${tag}：召喚`) })); }
      // 守る太陽・主力の月・火力になっている月（出目4以上の太陽の隣の月）は崩さない。調整用ジョーカーは合成に使ってよい
      const g2 = new Set(relax ? [] : [...protectedSuns(obs, b)]);
      if (!relax) for (const i of guardMoons(obs, b)) g2.add(i);
      if (!relax && O.fpMoonGuard) b.forEach((d, i) => { if (d && d.type === 'moon' && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4)) g2.add(i); });
      for (const a of obs.legal.acts.filter(a => a.result === 'merge' && !g2.has(a.from) && !g2.has(a.to) && !banned(b, a) && (!isGrowthPair(b, a) || growthOkInRepair(activation))))
        cands.push(Object.assign(distMerge(b, a, f), { pr: b[a.from].type === 'moon' ? 0.5 : 1, r: opAct(a, obs, `${tag}：合成`) }));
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
      const b = obs.board, sc = count(b, 'sun');
      if (!SUN_OK.concat([1]).includes(sc)) return null;
      for (const a of copyCands(obs)) {
        const nb = applyCopy(b, a);
        if (![1, 4, 7].includes(count(nb, 'sun'))) return opAct(a, obs, 'ナイトを受ける：活性を切る（コピー）');
      }
      const ps = protectedSuns(obs, b);
      for (const a of obs.legal.acts.filter(a => a.result === 'merge' && b[a.from].type === 'sun' && !ps.has(a.from) && !ps.has(a.to))) {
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
      if (t >= 0) for (const j of NB[t]) if (b[j] && b[j].type === 'moon') support = Math.max(support, b[j].pips);
      if (m.pips <= support) return null;
      // 隣に出目4以上の太陽がすでにいる最高出目の月があれば、それで足りている
      const targets = b.map((d, i) => (d && d.type === 'moon' && d.pips === m.pips ? i : -1)).filter(i => i >= 0);
      if (targets.some(i => NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4))) return null;
      const adj = new Set(); for (const i of targets) for (const j of NB[i]) adj.add(j);
      const note = s => `${tag}：月${m.pips}の隣に太陽を作る（${s}）`;
      // ア) 隣のジョーカーで太陽をコピー（出目の高いものから）
      let bc = null;
      for (const a of copyCands(obs)) if (adj.has(a.from) && b[a.to].type === 'sun' && (!bc || b[a.from].pips > b[bc.from].pips)) bc = a;
      if (bc) return opAct(bc, obs, note('コピー'));
      // イ) 隣が空いていれば召喚（空きマスのどこかに出るので、隣に出る確率は 隣の空き÷全部の空き）
      if ((inBuild ? canSummonBuild(obs) : obs.legal.summon) && [...adj].some(j => !b[j])) return opSummon(note('召喚'));
      // ウ) 隣のマスに向けて合成（1/5で太陽。出目の高い組から）
      let bm = null;
      for (const a of mergeCands(obs, g)) if (adj.has(a.to) && b[a.to].type !== 'moon' && !isGrowthPair(b, a) && (!bm || b[a.to].pips > b[bm.to].pips)) bm = a;
      if (bm) return opAct(bm, obs, note('合成'));
      // エ) 隣のマスの太陽以外を、別のマスへ合成して空ける
      for (const a of mergeCands(obs, g)) if (adj.has(a.from) && !adj.has(a.to) && b[a.from].type !== 'sun' && b[a.from].type !== 'moon' && !isGrowthPair(b, a)) return opAct(a, obs, note('隣を空ける'));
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
      // 0) より高い月（特に月の星）への隣接づくり（最優先）
      if (urgency < 0.5) { const r = seekAdjacency(obs, g, tag, true); if (r) return r; }
      // 0.5) 直前にジョーカーで作った組があれば、それを合成する
      if (S.pair) {
        const P = S.pair; S.pair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === P.from && x.to === P.to && b[x.to].id === P.toId);
        if (a) return opAct(a, obs, `${tag}：作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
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
        if (early && b[a.from].type === 'sun') continue; // W1〜W2は活性している太陽に触らない
        if (isGrowthPair(b, a)) continue;               // 出目上げ・盤面展開では成長どうしは合成しない
        if (O.jokerLast && jokerPair(b, a)) continue;   // ジョーカーどうしは最後（下の 5）
        const e = expMerge(obs, b, a, ev) - base;
        if (e > 0 && (full || (!early && e >= 5)) && (!best || e > best.e)) best = { a, e };
      }
      // 3) コピー：主力の月の隣のジョーカーを太陽に／成長のコピー（出目の高いジョーカー）
      //    月へのコピーは、最高火力の太陽の隣の月が強くなるときだけ（それ以外は月の個数を崩すだけ）
      //    W1〜W2は太陽を作るためにジョーカーを使わない
      const ts = topSun(obs, b);
      const supPips = ts < 0 ? 0 : Math.max(0, ...NB[ts].map(j => (b[j] && b[j].type === 'moon' ? b[j].pips : 0)));
      let bestC = null;
      for (const a of copyCands(obs)) {
        if (g.has(a.from)) continue; // 調整用ジョーカーは使わない
        const tt = b[a.to].type;
        if (!['sun', 'moon', 'growth'].includes(tt)) continue;
        if (early && tt === 'sun') continue;
        if (tt === 'moon' && !(ts >= 0 && NB[ts].includes(a.from) && b[a.from].pips >= 4 && b[a.from].pips > supPips)) continue;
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
          if (g.has(a.to)) continue;                       // 守るダイスとは組にしない
          if (g.has(a.from) && !O.pairUseReserved) continue; // 調整用ジョーカーは（設定しない限り）使わない
          if (early && b[a.to].type === 'sun') continue;
          if (b[a.to].type === 'growth') continue;         // 成長どうしの組は作らない（成長のコピーだけなら 1.5 で行う）
          const e = expMerge(obs, applyCopy(b, a), { from: a.from, to: a.to }, ev) - base;
          if (e > 0 && (!bp || e > bp.e)) bp = { a, e };
        }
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
            if (tt === 'growth' || (early && tt === 'sun')) continue; // 成長どうしの組は作らない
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
      if (lv(obs, 'sun') < 3 && ok('sun')) return 'sun';
      if (m && m.pips >= 4) {
        if (lv(obs, 'moon') < 5 && ok('moon')) return 'moon';
        if (lv(obs, 'sun') < 5 && ok('sun')) return 'sun';
      }
      // 自由枠：盾・吹雪は W4 の終わり（ボス戦以降）から、SPが余っていれば（召喚5回分を残して）目標Lvまで
      const w4End = obs.wave >= 5 || (obs.wave === 4 && obs.phase !== 'wave');
      if (w4End) for (const t of DECK) {
        const goal = (O.freePuGoal || {})[t]; if (!goal) continue;
        if (lv(obs, t) < goal && ok(t) && obs.sp - cost(t) >= costN(obs.summonCost, O.keepSummons)) return t;
      }
      if (m && m.pips >= 4)
        for (const t of DECK) if (!['moon', 'sun', 'growth', 'joker', 'royal'].includes(t) && lv(obs, t) < 5 && ok(t) && obs.sp > 5000) return t;
      return null;
    }

    // ---------- 判断 ----------
    // 何もしないときは理由をメモに出す（同じ理由が続く間は1回だけ）
    function idle(reason) {
      if (S.idleReason === reason) return null;
      S.idleReason = reason;
      return { ops: [], note: reason };
    }
    // 何もしないが、後ろの判断（立て直しなど）にも進ませない
    const hold = reason => Object.assign(idle(reason) || { ops: [] }, { hold: true });

    // ---------- ロイヤル攻撃（月太陽ロイヤル基本AIで追加） ----------
    const TL = ctx.info.trackLength || 12;
    const isRoyalPair = (b, a) => a.result === 'merge' && b[a.from] && b[a.to] && b[a.from].type === 'royal' && b[a.to].type === 'royal';
    const royalPairs = obs => obs.legal.acts.filter(a => isRoyalPair(obs.board, a)).sort((p, q) => obs.board[q.from].pips - obs.board[p.from].pips);
    // 相手の先頭の位置を毎回記録する（陰陽ロイヤルAIと同じ）
    function trackOpp(obs) {
      const opp = obs.opponent;
      if (opp && obs.phase === 'wave' && opp.phase === 'wave' && obs.timeLeft != null) {
        S.fHist.push({ t: obs.t, pos: opp.front ? opp.front.progress * TL : 0 });
        while (S.fHist.length && S.fHist[0].t < obs.t - O.dWindow) S.fHist.shift();
      } else if (obs.phase !== 'wave') S.fHist = [];
    }
    // 相手の判定（陰陽ロイヤルAIの 'D' と同じ）
    //   D = (相手の先頭からゴールまでの距離) − (ウェーブの残り時間 × 先頭の位置の5秒の移動平均速度)。D ≥ 0 なら打つ
    //   R = (相手の先頭からゴールまでの距離) − (ウェーブの残り時間 × 通常モンスターの速さ)。このウェーブでまだ打っていなくて R > 0 なら打たない
    //   相手の先頭が2つ目の角を越えていたら打たない。ウェーブ開始5秒は判断しない
    //   相手がいない（練習）ときは判定しない
    function oppCheck(obs) {
      const opp = obs.opponent;
      if (!opp) return { ok: true, txt: '' };
      if (obs.t - S.waveT0 < O.dSkip) return { ok: false };
      const pos = opp.front ? opp.front.progress * TL : 0;
      if (O.stopPastPos != null && opp.front && pos > O.stopPastPos) return { ok: false };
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
    // 月の星に出目4以上の太陽が隣接して両活性しているなら、このウェーブまで何もしない（ロイヤル攻撃もしない）
    //   6.0.5：W10まで／6.5.0：W8まで（複合はHPの仕様のバージョンで決める）
    const VER = ctx.info.version === 'mix' ? (ctx.info.hpSpec || '6.5.0') : (ctx.info.version || '6.0.5');
    const starIdleWave = () => (O.starIdleUntil || {})[VER] ?? (VER === '6.0.5' ? 10 : 8);
    function starIdle(obs, b) {
      if (!O.starIdleUntil || obs.wave > starIdleWave()) return false;
      const done = b.some((d, i) => d && d.type === 'moon' && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4));
      return done && isActive(b, true);
    }
    // 相手のデッキに月・太陽・成長・ジョーカーが入っていれば、こちらが両活性していないときはロイヤル攻撃をしない
    const OPP_MS = (() => { const od = (ctx.info.opponentDeck || []).map(d => d.type); return ['moon', 'sun', 'growth', 'joker'].every(t => od.includes(t)); })();
    // 月の星の隣接が完了した後（月の星の隣に出目4以上の太陽がいる）の、相手の月の条件
    //   ア) 相手のデッキに月があるとき、相手の盤面に出目5以上の月がなければ打たない（20ウェーブ以降はその限りではない）
    //   イ) 相手が月太陽のとき、相手の盤面に攻撃速度バフ90%以上の月がなければ打たない
    //       バフ＝(0.07＋0.01×(クラス−7))×出目＋0.02×(Lv−1)、活性していれば×1.03、上限95%（エンジンの月と同じ式。相手のクラス・Lv・活性で計算）
    const OPP_INFO = Object.fromEntries((ctx.info.opponentDeck || []).map(d => [d.type, d]));
    const OPP_MOON = !!OPP_INFO.moon;
    function oppMoonBlock(obs, b) {
      const starDoneNow = b.some((d, i) => d && d.type === 'moon' && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4));
      const opp = obs.opponent;
      if (!starDoneNow || !opp || !opp.board) return false;
      const moons = opp.board.filter(d => d && d.type === 'moon');
      if (O.oppMoonPipsMin && OPP_MOON && obs.wave <= O.oppMoonPipsUntil && !moons.some(d => d.pips >= O.oppMoonPipsMin)) return true;
      if (O.oppMoonSpdMin && OPP_MS) {
        const c = OPP_INFO.moon.cls || 10;
        const L = ((opp.deck || []).find(d => d.type === 'moon') || {}).lv || 1;
        const act = (OPP_INFO.moon.activeCounts || [3, 5, 7]).includes(moons.length);
        const spd = p => Math.min(0.95, ((0.07 + 0.01 * (c - 7)) * p + 0.02 * (L - 1)) * (act ? 1.03 : 1));
        if (!moons.some(d => spd(d.pips) >= O.oppMoonSpdMin - 1e-9)) return true;
      }
      return false;
    }
    // 次の召喚で、召喚 royalStopSummons 回分のSPを切る
    const royalStopLine = obs => obs.sp - obs.summonCost < costN(obs.summonCost + 10, O.royalStopSummons);
    // ロイヤル攻撃：上から順に確認する
    function royalAttack(obs, needMoon, frontPos, tag) {
      if (!O.royalAttack) return null;
      const R = S.royal, b = obs.board, tl = obs.timeLeft;
      if (R.stopped || R.gaveUp || obs.phase !== 'wave' || tl == null) return null;
      // 1) 詰んでいればしない
      if (tsumi(obs, b)) return null;
      // 2) 残り45秒より多ければ始めない　3) 召喚10回分のSPがなければ始めない（始めたら解除）
      if (!R.started) {
        if (tl > O.royalStartMax) return null;
        if (obs.sp < costN(obs.summonCost, O.royalStartSummons)) return null;
      } else if (royalStopLine(obs)) {
        // 4) 召喚5回分のSPに差し掛かったらやめる（このウェーブ中は再開しない）
        R.stopped = true;
        ctx.log(`W${obs.wave} 残り${tl.toFixed(0)}秒：召喚${O.royalStopSummons}回分のSPに差し掛かったのでロイヤル攻撃をやめる`);
        return null;
      }
      // 5) 活性判断（W4以降の残り10秒の両活性）・立て直し判断（活性していない）があればしない
      if (obs.wave >= 4 && tl <= O.activateLeft) return null;
      if (!isActive(b, needMoon)) return null;
      if (O.oppMoonsunBoth && OPP_MS && !isActive(b, true)) return null;   // 相手が月太陽：両活性のときだけ打つ
      if (starIdle(obs, b)) return null;
      if (oppMoonBlock(obs, b)) return null;
      // 6) 残り15秒を切っていれば始めない
      if (!R.started && tl < O.royalStartMin) return null;
      // 始める条件：相手の先頭が1つ目の角を越えていない（相手の火力が十分）。始めた後はこの条件では止めない
      const opp0 = obs.opponent;
      if (!R.started && opp0 && opp0.front && opp0.front.progress * TL > O.oppFrontLine) return null;
      // 相手の判定（移動平均の D・R、2つ目の角）は始めた後も毎回見る
      const oc = oppCheck(obs); if (!oc.ok) return null;

      const g = guard(obs, b);
      const note = s => `ロイヤル攻撃（${tag}）：${s}${oc.txt ? `（${oc.txt}）` : ''}`;
      const begin = () => { if (!R.started) { R.started = true; ctx.log(`W${obs.wave} 残り${tl.toFixed(0)}秒：ロイヤル攻撃を始める（${tag}${oc.txt ? ' ' + oc.txt : ''}）`); } };
      // ジョーカーでロイヤルをコピーする手（useReserved：守りのジョーカーを使う）
      const royalCopy = useReserved => {
        let bc = null;
        for (const a of copyCands(obs)) {
          if (b[a.from].type !== 'joker' || b[a.to].type !== 'royal' || g.has(a.from) !== useReserved) continue;
          // 守りのジョーカー以外は高い出目のロイヤルから／守りのジョーカーは出目の高い方
          if (!bc || (useReserved ? b[a.from].pips > b[bc.from].pips : b[a.to].pips > b[bc.to].pips)) bc = a;
        }
        return bc;
      };
      // ア) 盤面のロイヤルをジョーカーでコピー
      let a = royalCopy(false);
      if (a) { begin(); return opAct(a, obs, note(`ジョーカー${b[a.from].pips}でロイヤルをコピー`)); }
      // イ) ロイヤルのペアを合成（高い出目から）
      const pairs = royalPairs(obs);
      if (pairs.length) { begin(); return opAct(pairs[0], obs, note(`ロイヤル${b[pairs[0].from].pips}のペアを合成`)); }
      // ウ) 空きがあれば召喚（召喚できるようになるのを待つ）
      if (O.royalSummon && b.some(d => !d)) {
        if (!obs.legal.summon) return null;
        begin(); return opSummon(note('召喚'));
      }
      // エ) 守りのジョーカーのうち、ロイヤルをコピーできる出目の高い方でコピー
      a = royalCopy(true);
      if (a) { begin(); return opAct(a, obs, note(`守りのジョーカー${b[a.from].pips}でロイヤルをコピー`)); }
      // オ) 守りのダイス以外の月どうしを合成（出目の低い組から）
      let bm = null;
      for (const x of mergeCands(obs, g)) if (b[x.from].type === 'moon' && b[x.to].type === 'moon' && (!bm || b[x.to].pips < b[bm.to].pips)) bm = x;
      if (bm) { begin(); return opAct(bm, obs, note(`守り以外の月${b[bm.to].pips}どうしを合成`)); }
      // カ) どれもできなければ、このウェーブは諦める
      R.gaveUp = true;
      ctx.log(`W${obs.wave} 残り${tl.toFixed(0)}秒：ロイヤル攻撃の手がないので、このウェーブは諦める`);
      return null;
    }
    // ロイヤル攻撃のためにPUで使わずに残すSP
    function royalReserve(obs) {
      const R = S.royal;
      if (!O.royalAttack || R.stopped || R.gaveUp || obs.phase !== 'wave') return 0;
      if (R.started) return obs.summonCost + costN(obs.summonCost + 10, O.royalStopSummons);
      if (obs.timeLeft != null && obs.timeLeft < O.royalStartMin) return 0;
      return costN(obs.summonCost, O.royalStartSummons);
    }
    // ナイトを受ける判断（ボス戦の判断と同じ式）
    const willEatKnight = (obs, starDone, moonStar, otherStar) =>
      obs.bossType === 'knight' && !starDone && (obs.wave <= 3 || otherStar || moonStar || S.lastBossKill <= O.knightEatKill);
    // ナイトを受けるとき：残り5秒で、ロイヤルのペアを1組ずつ合成（召喚しない）し、太陽の活性が切れていなければ次のペアへ。
    //   ペアを打ち切っても太陽が活性していれば、活性が切れるまで召喚する。切れたら何もせずナイトを待つ
    function knightRoyal(obs, frontPos, starDone, moonStar, otherStar) {
      if (!O.knightRoyal || obs.phase !== 'wave' || obs.timeLeft == null || obs.timeLeft > O.knightRoyalLeft) return null;
      if (!willEatKnight(obs, starDone, moonStar, otherStar) || frontPos >= O.knightRoyalMaxFront) return null;
      const b = obs.board;
      if (![1, 4, 7].includes(count(b, 'sun'))) return hold('ナイト前：太陽の活性が切れたのでナイトを待つ');
      const pairs = royalPairs(obs);
      if (pairs.length) return opAct(pairs[0], obs, `ナイト前（残り${obs.timeLeft.toFixed(1)}秒）：ロイヤル${b[pairs[0].from].pips}のペアを合成`);
      if (obs.legal.summon && b.some(d => !d)) return opSummon('ナイト前：ロイヤルを打ち切っても太陽が活性しているので召喚');
      return hold('ナイト前：ロイヤルのペアも召喚もないのでボスを待つ');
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
    // 月の星がないとき：出目4以上のジョーカーは成長をコピーする（危ない場面以外はいつでも）
    function highJokerGrowthCopy(obs, moonStar) {
      if (!O.highJokerGrowth || moonStar) return null;
      const b = obs.board;
      let bg = null;
      for (const a of copyCands(obs)) if (b[a.from].pips >= O.highJokerGrowth && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
      return bg ? opAct(bg, obs, `ジョーカー${b[bg.from].pips}で成長をコピー（月の星なし）`) : null;
    }

    // W6まで：太陽が7個あり、召喚5回分のSPがあり、先頭のモンスターがレーンの真ん中まで行っておらず、それでも待機しているなら、
    //   守りでない同じ出目の太陽どうしを合成する（出目の低い組から）
    function sun7Merge(obs) {
      if (!O.sun7MergeWave || obs.over || obs.phase !== 'wave' || obs.wave > O.sun7MergeWave) return null;
      const b = obs.board;
      if (count(b, 'sun') !== 7) return null;
      if (obs.sp < costN(obs.summonCost, O.sun7Summons)) return null;
      const front = obs.enemies.find(e => e.kind !== 'boss');
      if (front && front.pos >= O.prepLine) return null;
      const ps = protectedSuns(obs, b);
      let bs = null;
      for (const a of obs.legal.acts) if (a.result === 'merge' && b[a.from].type === 'sun' && b[a.to].type === 'sun' && !ps.has(a.from) && !ps.has(a.to) && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
      return bs ? opAct(bs, obs, `待機中：太陽が7個なので守りでない太陽${b[bs.to].pips}どうしを合成`) : null;
    }

    // 何も打つ手がないとき、太陽が活性していなければ（通常ウェーブだけ）。太陽がそろった（4か7個）ところで止める
    //   ア) 盤面が空いていれば1個ずつ召喚
    //   イ) 太陽が5個以上：守りでない太陽どうしを合成（出目の低い組から）
    //   ウ) 太陽が3個以下：太陽以外の、守りでないダイスどうしを合成（出目の低い組から）
    // W1〜W2：SPに余裕がなく放置しているとき、太陽が活性していなければ合成だけで太陽をそろえる（召喚はしない）。
    //   太陽が活性（1・4・7個）したら止める
    //   ア) 太陽が3個以下：盤面のロイヤルどうし・月どうしを合成（出目の低い組から）
    //   イ) 太陽が5個以上：太陽どうしを合成（出目の低い組から）
    function w12SpFix(obs, tag) {
      if (!O.w12SpFix) return null;
      const b = obs.board, sc = count(b, 'sun');
      if ([1, 4, 7].includes(sc)) return null;
      const g = guard(obs, b);
      let bm = null;
      for (const a of mergeCands(obs, g)) {
        const t = b[a.from].type;
        if (b[a.to].type !== t) continue;
        if (sc <= 3 ? !['royal', 'moon'].includes(t) : t !== 'sun') continue;
        if (!bm || b[a.to].pips < b[bm.to].pips) bm = a;
      }
      if (!bm) return null;
      const nm = { royal: 'ロイヤル', moon: '月', sun: '太陽' }[b[bm.to].type];
      return opAct(bm, obs, `${tag}：SPに余裕がないので、太陽が${sc}個のうちに${nm}${b[bm.to].pips}どうしを合成（召喚はしない）`);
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

    // ---------- 暗殺対面（月太陽AI 2026-11-17 と同じ） ----------
    // 活性：エンジンが渡す活性状態（各ダイスの active）。無ければ個数で判断
    const SUN_ALL = (INFO.sun && Array.isArray(INFO.sun.activeCounts) && INFO.sun.activeCounts.length) ? INFO.sun.activeCounts.slice() : [1, 4, 7];
    function engineActive(b, type) { const d = b.find(x => x && x.type === type); return d && typeof d.active === 'boolean' ? d.active : null; }
    function asnSunActive(b) {
      const sc = count(b, 'sun'), ea = engineActive(b, 'sun');
      if (ea == null) return SUN_OK.includes(sc);
      return ea && sc !== 1;
    }
    // 太陽の活性：太陽1個はW1〜W2だけ数える（asnSunOneEarly）
    function asnSunOn(obs) {
      const b = obs.board, sc = count(b, 'sun');
      if (sc === 1) { const ea = engineActive(b, 'sun'); return !!(O.asnSunOneEarly && obs.wave <= 2 && (ea == null ? SUN_ALL.includes(1) : ea)); }
      return asnSunActive(b);
    }
    const SUN_GOAL = SUN_OK.filter(n => n > 1).length ? SUN_OK.filter(n => n > 1) : [4];
    const asnDist = nb => { const c = count(nb, 'sun'); return SUN_OK.includes(c) ? 0 : dist(c, SUN_GOAL); };
    const hasBounty = d => !!(d && d.bounty > 0);
    const fixDir = r => r;   // （月太陽AIの合成の向きの印。このAIには合成の向きの優先がないので何もしない）
    // 合成の向きの優先：真ん中の列の中央3マス → 4隅以外 → 4隅。同じなら左、次に上（暗殺避けの合成先の選び方に使う）
    const CORNERS = new Set([0, 4, 10, 14]);
    const cellRank = i => { const r = Math.floor(i / 5), c = i % 5; return (r === 1 && c >= 1 && c <= 3 ? 0 : CORNERS.has(i) ? 2 : 1) * 100 + c * 10 + r; };
    // 暗殺を避ける（対象マス cell）
    function asnDodge(obs, cell, late, sunOn) {
      const b = obs.board, d = b[cell], sc = count(b, 'sun');
      if (!d || d.type === 'sun') return null;
      if (d.type === 'joker') {
        const cps = copyCands(obs).filter(a => a.from === cell);
        const pick = f => cps.filter(f).sort((x, y) => b[y.to].pips - b[x.to].pips || x.to - y.to)[0] || null;
        const isT = (a, t) => b[a.to].type === t;
        let a = null;
        if (sc === 2 || sc === 3) a = pick(x => isT(x, 'sun'));
        else if (sc === 1 || sc === 4) a = pick(x => !isT(x, 'moon') && !isT(x, 'sun')) || (sc === 1 ? pick(x => isT(x, 'sun')) : null);
        else a = (SUN_OK.includes(sc + 1) ? pick(x => isT(x, 'sun')) : null) || pick(x => !isT(x, 'moon') && !isT(x, 'sun')) || pick(x => !isT(x, 'moon'));
        if (a) return fixDir(opAct(a, obs, `暗殺対面：ジョーカーに暗殺。${b[a.to].type}${b[a.to].pips}をコピーして避ける（太陽${sc}個）`));
        const m = obs.legal.acts.find(x => x.from === cell && x.result === 'merge');
        return m ? fixDir(opAct(m, obs, '暗殺対面：ジョーカーに暗殺。ジョーカーどうしを合成して避ける')) : null;
      }
      let ok;
      if (!late) ok = obs.sp >= costN(obs.summonCost, 2) || b.some(j => j && j.type === 'joker' && b.some(s => s && s.type === 'sun' && s.pips === j.pips));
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
          if (b[a.from].type !== 'joker' || b[a.to].type !== 'sun' || !freeOk(a.from)) continue;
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
          const t = b[a.to].type; if (t === 'growth' || t === 'moon') continue;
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

    function decideInner(obs) {
      if (obs.over) return null;
      const b = obs.board;
      // 月の活性：太陽に隣接している月に出目 moonAdjMin 以上がなければ求めない（すべての場面）
      const moonNextToSun = b.some((d, i) => d && d.type === 'moon' && d.pips >= O.moonAdjMin && NB[i].some(j => b[j] && b[j].type === 'sun'));
      const needMoon = obs.wave >= 3 && (!O.moonNeedsUse || b.some(d => d && d.type === 'moon' && d.pips >= 4)) && (!O.moonAdjMin || moonNextToSun);
      const front = obs.enemies.find(e => e.kind !== 'boss');
      const frontPos = front ? front.pos : 0;
      const moonStar = b.some(d => d && d.type === 'moon' && d.pips === 7);
      // 完成した月の星：月の星の隣に出目4以上の太陽がいる
      const starDone = b.some((d, i) => d && d.type === 'moon' && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4));
      const otherStar = b.some(d => d && d.type !== 'moon' && d.pips === 7);
      // 先頭（ボス戦中はボス）が2つ目の角を越えていれば、太陽7個の活性も目標に入れる
      const lead = obs.enemies.length ? obs.enemies[0].pos : 0;
      sunTargets = O.sevenTarget && lead >= 8.5 ? [4, 7] : [4];
      leadPos = lead;

      // ウェーブの切り替わり
      if (obs.wave !== S.wave) {
        S.wave = obs.wave; S.frozenWave = 0; S.weakWave = 0; S.judgedAt = -1;
        S.seen = new Set(); S.waveT0 = obs.t; S.cap = { dmg: 0, time: 0 }; S.prevHp = new Map(); S.prevT = null;
        S.spending = false;
        S.judgeOk = false; S.royal = { started: false, stopped: false, gaveUp: false }; S.fHist = [];
      }
      track(obs);
      trackOpp(obs);
      // ボスの記録
      if (obs.boss) {
        if (S.bossSeen !== obs.boss.id) { S.bossSeen = obs.boss.id; S.eatKnight = null; }
        S.bossElapsed = obs.boss.elapsed;
      } else if (S.bossSeen != null) { S.lastBossKill = S.bossElapsed; S.bossSeen = null; }

      // 0. W1〜W2：いかなるときも、先頭（ボス戦はボス）が2つ目の角を越えるまでは、ジョーカーで成長をコピーできれば全部コピーする
      if (O.w12GrowthAlways && obs.wave <= 2 && lead < O.earlyLine) {
        let bg = null;
        for (const a of copyCands(obs)) if (b[a.from].type === 'joker' && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
        if (bg) return opAct(bg, obs, `W${obs.wave}：2つ目の角を越えるまではジョーカー${b[bg.from].pips}で成長をコピー`);
      }

      // 1. ボス戦
      if (obs.phase === 'boss' && obs.boss) {
        const B = obs.boss;
        // 月の星（太陽隣接済み）がなければナイトを受ける候補。隣に太陽がいない月の星は「星がある」扱い
        if (B.type === 'knight' && !starDone) {
          if (S.eatKnight == null) {
            S.eatKnight = obs.wave <= 3 || otherStar || moonStar || S.lastBossKill <= O.knightEatKill;
            ctx.log(`ナイト：${S.eatKnight ? '受ける' : '受けない'}（W${obs.wave} 星${otherStar || moonStar} 直前のボス${S.lastBossKill.toFixed(1)}s）`);
          }
          if (S.eatKnight && B.cast === 0) return breakActive(obs) || idle('ナイトを受ける：スキルを待つ');
          if (S.eatKnight && B.cast >= 1) return repairKnight(obs, needMoon, 'ナイト後の立て直し', moonStar) || idle('ナイト後：打てる立て直しなし');
        }
        if (B.type === 'knight' && B.cast >= 1 && !isActive(b, needMoon)) return repairKnight(obs, needMoon, 'ナイト後の立て直し', moonStar) || idle('ナイト後：打てる立て直しなし');
        if (!isActive(b, needMoon)) return repairDanger(obs, needMoon, 'ボス戦の立て直し') || idle('ボス戦：打てる立て直しなし'); // 活性していないときはPUしない
        return pu(obs) || idle('ボス戦：活性を保って待つ');
      }
      // ボス後の残り（スネークの召喚・小ボスなど）：活性していなければ立て直す
      if (obs.phase === 'cleanup') return repairDanger(obs, needMoon, 'ボス後の残りの立て直し') || pu(obs) || idle('ボス後の残りの敵を待つ');
      if (obs.phase !== 'wave') return pu(obs) || idle('ボス抽選・相手待ち');
      // ナイトを受けるとき：残り5秒でロイヤルのペアを打って太陽の活性を切る
      { const r = knightRoyal(obs, frontPos, starDone, moonStar, otherStar); if (r) return r; }
      // 月の星がなければ、出目4以上のジョーカーは成長をコピー（危ない場面＝先頭が2つ目の角を越えた、は除く）
      if (frontPos < 8.5) { const r = highJokerGrowthCopy(obs, moonStar); if (r) return r; }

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
      // 2.5 W5以降：1つ目の角まで押し返したら火力を判定。次のウェーブに足りなければ作り込みを再開する
      if (S.frozenWave === obs.wave && O.weakWave > 0 && obs.wave >= O.weakWave && frontPos <= O.resumeLine && S.judgedAt < 0) {
        const j = judgePower(obs);
        if (j) {
          S.judgedAt = obs.t; S.judgeOk = !j.weak;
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
        // ロイヤル攻撃：W5以降で火力が足りていると判定して止めているとき／月の星の隣に出目4以上の太陽がいるとき
        const okA = obs.wave >= O.royalFromWave && S.judgedAt >= 0 && S.judgeOk;
        if ((okA || starDone) && !starIdle(obs, b)) {
          const ra = royalAttack(obs, needMoon, frontPos, okA ? '火力が足りて停止中' : '月の星'); if (ra) return ra;
        }
        const why = S.judgedAt >= 0 ? (S.judgeOk ? '火力は足りている' : '火力不足の再判定待ち') : obs.wave >= O.weakWave && O.weakWave > 0 ? '押し返し待ち' : 'レーンの真ん中を越えた';
        return pu(obs, okA || starDone ? royalReserve(obs) : 0) || idle(`停止中：活性を保ってSPを貯める（${why}）`);
      }
      // 火力不足で再開した後、先頭がまた真ん中を越えて止めたら、次の押し返しでもう一度判定する
      if (S.weakWave === obs.wave && S.judgedAt >= 0 && frontPos > O.resumeLine) S.judgedAt = -1;

      // 3. W1
      if (obs.wave === 1) {
        const sc = count(b, 'sun');
        const go = frontPos >= O.corner1 || (obs.timeLeft != null && obs.timeLeft <= O.w1GoLeft);
        if (sc === 0 && !go) return obs.legal.summon ? opSummon('W1：太陽が出るまで召喚') : (w12SpFix(obs, 'W1') || idle('W1：SP待ち'));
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
        // 月の星（太陽隣接済み）：始めていたロイヤル攻撃は続ける（残り15秒を切ってからは始めない。W4以降の残り10秒でやめる）
        if (starDone && O.starStopsBuild) {
          const r = sunWaitFix(obs) || repair(obs, needMoon, '月の星（太陽隣接済み）：両活性'); if (r) return r;
          if (starIdle(obs, b)) return pu(obs, reserve5(obs)) || idle(`月の星（太陽隣接済み）・両活性：W${starIdleWave()}までは何もしない`);
          const ra = royalAttack(obs, needMoon, frontPos, '月の星'); if (ra) return ra;
        }
        return sunWaitFix(obs) || pu(obs, Math.max(reserve5(obs), starDone ? royalReserve(obs) : 0)) || idle(late ? `残り${O.activateLeft}秒：両活性を保ってボスを待つ` : `残り${O.noBuildLeft}秒以下なので出目上げを始めない`);
      }

      // 4. 作り込み（W3〜）
      const res = reserve5(obs);
      const weak = S.weakWave === obs.wave; // 火力不足：放置・SP待ちの止めを飛ばす（詰みは残す）
      // 動かさない判断（詰み・月の星の守り）でも、両活性していなければ立て直しを先にする
      //   動かさないのは月の星を残してボスを倒すため。活性していなければ倒せない
      const repair7 = tag => { over7Now = true; try { return repair(obs, needMoon, tag); } finally { over7Now = false; } };
      if (tsumi(obs, b)) return repair7('詰み：活性の立て直し') || pu(obs) || idle('詰み：作り込みをやめた');
      // 月の星の隣に出目4以上の太陽がいる間：出目上げ・盤面づくりはしない。両活性を保ち、ロイヤル攻撃をする
      if (starDone && O.starStopsBuild) {
        const r = sunWaitFix(obs) || repair7('月の星（太陽隣接済み）：両活性'); if (r) return r;
        if (starIdle(obs, b)) return pu(obs, res) || idle(`月の星（太陽隣接済み）・両活性：W${starIdleWave()}までは何もしない`);
        const ra = royalAttack(obs, needMoon, frontPos, '月の星'); if (ra) return ra;
        return pu(obs, Math.max(res, royalReserve(obs))) || idle('月の星（太陽隣接済み）：出目上げ・盤面づくりを止める（両活性済み）');
      }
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
      const urgency = Math.max(0, Math.min(1, (frontPos - (O.prepLine - 1.5)) / 1.5));
      return build(obs, weak ? '出目上げ（火力不足）' : '出目上げ', urgency)
        || (O.idleRepair && !isActive(b, needMoon) ? (O.idleRepair === true ? repairDanger : repair)(obs, needMoon, '出目上げの手がないので両活性に戻す') : null)
        || (obs.legal.summon && !canSummonBuild(obs) ? sunWaitFix(obs) : null)
        || pu(obs, res)
        || idle(obs.legal.summon && !canSummonBuild(obs) ? (O.summonHyst ? `出目上げ：召喚${O.startSummons}回分のSPがたまるまで召喚しない` : `出目上げ：召喚${O.keepSummons}回分のSPを貯金中`) : '出目上げ：良い手なし');
    }

    return {
      decide(obs) {
        // いかなるときも、モンスター（ボスも含む）が2つ目の角を越えていなければ、成長どうしの合成を禁止する
        //   合法手から成長どうしの合成を外してから判断する（どの判断にも効く）
        if (O.growthPairLine != null && obs.legal && obs.legal.acts) {
          const lead = obs.enemies && obs.enemies.length ? Math.max(...obs.enemies.map(e => e.pos)) : 0;
          if (lead < O.growthPairLine) {
            const b0 = obs.board;
            obs = Object.assign({}, obs, { legal: Object.assign({}, obs.legal, { acts: obs.legal.acts.filter(a => !(a.result === 'merge' && b0[a.from] && b0[a.to] && b0[a.from].type === 'growth' && b0[a.to].type === 'growth')) }) });
          }
        }
        // 出目7（星）のジョーカーでは、ロイヤルと成長をコピーしない（合法手から外す。どの判断にも効く）
        if (O.starJokerNoCopy && O.starJokerNoCopy.length && obs.legal && obs.legal.acts) {
          const b1 = obs.board;
          obs = Object.assign({}, obs, { legal: Object.assign({}, obs.legal, { acts: obs.legal.acts.filter(a => !(a.result === 'copy' && b1[a.from] && b1[a.to] && b1[a.from].type === 'joker' && b1[a.from].pips === 7 && O.starJokerNoCopy.includes(b1[a.to].type))) }) });
        }
        const savedPair = S.pair, savedFix = S.fixPair;
        let r;
        if (ASN) r = asnDecide(obs);   // 暗殺対面：通常の動き（ロイヤル攻撃も）は使わない
        else {
          r = decideInner(obs);
          // 待機しているとき（W6まで・太陽7個・召喚5回分のSP・先頭がレーンの真ん中の手前）：守りでない同じ出目の太陽どうしを合成
          if (!(r && r.ops && r.ops.length)) { const m = sun7Merge(obs); if (m) r = m; }
          // 何も打つ手がないとき、太陽が活性していなければ太陽をそろえる（ナイトを受けるための待機は除く）
          if (!(r && r.ops && r.ops.length) && !(r && r.hold)) { const m = sunIdleFix(obs); if (m) r = m; }
        }
        if (r) delete r.hold;
        // 重ねる操作のドラッグ中・間隔待ちなら、重ねる操作は出さずに待つ（盤面が変わってから決め直す）
        //   作った組の記録は、この判断の前の状態に戻す（組の合成を待つだけなら記録は残す）
        if (r && r.ops && r.ops.length && r.ops[0].op === 'act' && obs.control && obs.control.actReadyIn > 1e-9) { S.pair = savedPair; S.fixPair = savedFix; return null; }
        if (r && r.ops && r.ops.length) S.idleReason = null;
        // ロイヤルのペアを合成した（＝ロイヤルを打った）ウェーブを覚える（R の判定は、まだ打っていないウェーブだけ）
        if (r && r.ops && r.ops.length && r.ops[0].op === 'act' && obs.phase === 'wave') {
          const o0 = r.ops[0], b = obs.board;
          if (o0.expect === 'merge' && b[o0.from] && b[o0.to] && b[o0.from].type === 'royal' && b[o0.to].type === 'royal') S.firedWave = obs.wave;
        }
        return r;
      },
    };
  },
});

})(CAP);

// ======== 土台：ランカー月ロイ 0.3.31（moonsun_royal_ranker_ai0.3.31.js）。本文はそのまま ========
(function (RD) {
// ランカー月ロイ（moonsun_royal_ranker）0.3.31
// デッキ：月・太陽・ロイヤル・成長・ジョーカー（推奨：月クラス12・その他10以上、クリダメ2500、スキン プラズマシールド＞水晶＞航海日記）
// 0.1.0：ノーマル対面の W1・W2 だけ（W3以降はまだ何もしない）
// 0.1.1：太陽が崩れたとき、太陽が3個以下なら太陽どうしを合成しない（5個以上のときだけ）
// 0.1.2：①は盤面に出目3以下の成長がある間だけ。①が終わり（出目3以下の成長がなくなり）太陽が活性したら、7回分貯めて1回召喚に戻る
// 0.1.3：SPがなく太陽が活性しないとき、まず出目2以下の月どうしを合成。ジョーカーで太陽をコピーするのはモンスターが中央を越えてから
// 0.1.4：7回分貯めて召喚したいのに空きがないとき、ロイヤル3→月2→ロイヤル2→月1→ロイヤル1→太陽1 の順に同じものどうしを合成して空ける
// 0.1.5：不具合の修正。「SPがあるか」を legal.summon（空きがないと false になる）で見ていたため、盤面が埋まると「SPなし」扱いになり、空けるための合成をしていなかった
// 0.1.6：SPがなく太陽が活性しないとき、モンスターが2角を越えたら ロイヤルどうし→月どうし→ジョーカーでロイヤルをコピー→ジョーカーで月をコピー→ジョーカーどうし で太陽を狙う
// 0.1.7：モンスターが2角を越えて太陽が活性していなければ、①より先に活性を取りに行く（空きとSPがあれば召喚→空けるときと同じ順で合成〔太陽は5個以上のときだけ〕→ジョーカー）
// 0.1.8：「1角を越えるまでSPを貯める」はW1だけ。W2は最初から7回分貯めて1回召喚
// 0.1.9：W2でモンスターが中央を越えたとき太陽が1個なら、活性を崩してでもロイヤル・月どうしを合成して太陽4個を狙い、それでも4個にならなければジョーカーで太陽をコピー（コピーできる太陽がなければジョーカーでロイヤル・月をコピーして合成、それもなければジョーカーどうし）
// 0.1.10：上の太陽4個狙いで、空きとSPがあれば召喚もする。成長が残り1秒を切っていれば待つ
// 0.1.11：①で太陽どうしを合成するのは「太陽が活性していないとき」から「太陽が5個以上のとき」に変更
// 0.1.12：太陽4個狙いの「成長があと1秒なら待つ」をやめる
// 0.1.13：太陽4個狙いは一度始めたら（太陽4個になって終わったあとも）二度と始めない
// 0.2.0：星のジョーカー（出目7）でロイヤル・成長をコピーしない（全ウェーブ）。W1・W2の合成の向き（上→横は中央→左）。
//        W3以降のノーマル対面：出目上げ・太陽が消えたとき・中央越え・2角越え・ウェーブ残り10秒（ナイト前の活性切り）
// 0.2.1：出目上げで、ジョーカーで成長以外をコピーする前に召喚。召喚できる回数が4回を切って太陽が活性していたら、9回分になるまで出目上げを止める
// 0.2.2：優先度は数字が小さいほど強い。太陽が消えたとき（優先度4）は中央越え（優先度5）より先に動く
// 0.2.3：レオン前も出目上げをする。太陽が消えたとき（3個以下）・中央越え・2角越え・残り10秒に召喚を入れる。一手で両活性（2角越え）＝優先度2、残り10秒＝優先度3
// 0.2.4：優先度はタイトルの隣に書いたものだけ。優先度2は「一手で両活性」だけで、2角越えの残りの手順は番号なし（太陽が消えた〔優先度4〕のあと）
// 0.2.5：パワーアップ。太陽はW2でLv2、W3以降は残り10秒で活性を取るときに。月は出目4があればLv3、出目5以上があればLv5。どれもSPに余裕があるとき（パワーアップ後に召喚4回分が残る）
// 0.2.6：W3以降はすべての手で火力の半減を禁止（月の星に隣接する出目3以上の太陽を1個以上残せる手は除く）。太陽が消えたとき、5個以上で先頭が1角を越えていればジョーカーで太陽と合成
// 0.2.7：W1でモンスターが中央を越えたら月どうしを合成。最初の4個で太陽が出なかったら月どうしを合成
// 0.2.8：W2でモンスターが1角を越えていて太陽が活性していないときは、一番出目の低い太陽をコピーできるジョーカーを1個残す（太陽のコピー以外に使わない）
// 0.2.9：W1・W2でも、出目4以上の成長をジョーカーでコピーできるときはコピー
// 0.3.0：出目上げを止めたあと再開するのは7回分（9回分から緩和）。出目4以上の一番高い月を0個にする合成を禁止（全ウェーブ）。W3以降、そのウェーブを生き残る火力がなければ（優先度2）召喚→ロイヤルどうし→月どうし→ジョーカーでロイヤル→ジョーカーで月→ジョーカーどうし
// 0.3.1：生き残る火力がないときの合成・ジョーカーは出目の高いものから
// 0.3.2：生き残る火力がないときの合成の向きを出目上げと同じに（一番出目の高い月の隣→一番出目の高い太陽の隣→B2→中央→B3→左→上）
// 0.3.3：優先度は、ぶつかる（競合する）ときだけ上が勝つ。ぶつからなければ下の動きも行う。残り10秒のナイト待ち・手がないときは下の動きに進む。「両活性なので止める」は出目上げだけを止める
// 0.3.4：出目上げで「火力は足りている」で止まるとき、W5以降なら中央越えと同じ手順で月を活性させる
// 0.3.5：先頭が2角とゴールの間の中央（laneMid）を越えたら、両活性に戻す手がないとき 成長どうしの合成→ジョーカーで成長をコピー→火力を8割まで減らす手（減りの少ない手から）も使う。
//        「何ウェーブ先の1角火力を見るか」（aheadWaves）は数か、ウェーブごとの表（{3:2, 10:1} のように。書いたウェーブ以降に効く）で指定できる
// 0.3.6：aheadWaves をハイブリッドに（W5までは1ウェーブ先、W6は2ウェーブ先、W7以降は3ウェーブ先）
// 0.3.7：W6以降、盤面で一番出目の高いダイスが月（同じ出目のほかのダイスがあっても月が含まれていれば）のときは、ナイト前の活性切りをしない
//        W3以降はすべての合成の向きを出目上げの向き（一番出目の高い月の隣→一番出目の高い太陽の隣→B2→中央→B3→左→上）に
// 0.3.8：W6以降も、先頭が1角を越えていて太陽が活性していなければ、一番出目の低い太陽をコピーできるジョーカーを1個残す（W2と同じ）
// 0.3.9：残すジョーカーは「どれかの太陽と同じ出目のジョーカー」のうち一番出目の低いもの。活性のためのジョーカーは使えるものの中で一番出目の低いもの。
//        W7以降は残り10秒の動きを残り15秒から。月の星が出たら、成長をコピーしない・出目上げで月の星の隣にダイスを合成しに行く（出目5以上は星の隣でない方に残す）
// 0.3.10：月の星の隣への合成は、出目上げが止まっているとき（火力は足りている・SPを貯める・成長待ち）も動かす
// 0.3.11：出目上げのボーダー（aheadWaves）をすべてのウェーブで3ウェーブ先に
// 0.3.12：ロイヤル攻撃の手順（優先度6）。フラグの条件はまだ（royalFlag：既定はオフ）
// 0.3.13：ロイヤル攻撃フラグ（対月太陽・核対面・コンボ対面・月対面）。暗殺対面は月太陽AIの暗殺対面の動き＋リミッター解除（判断・操作0.1秒）
// 0.3.14：ナイト前に活性を切ったら、ナイトのスキル（1回目）まで切ったままにする（優先度3が4・5・番号なしに勝つ）。
//         動いてよいのは優先度2（2角越えの一手で両活性・生き残る火力なし）とパワーアップだけ。2角越えでは活性を切らない（優先度2が勝つ）
// 0.3.15：ロイヤル攻撃で盤面にロイヤルがなければ、（太陽5個以上なら）太陽どうし→月どうし→ジョーカーで月と合成→ジョーカーで太陽と合成 でロイヤルを狙う
// 0.3.16：W8以降、月の星に太陽が隣接していないとき（月の星がないときも含む）、太陽が消えたときの手順を延ばす
//         （ふだんの手→召喚→ロイヤルどうし→月どうし→ジョーカーでロイヤルと合成→ジョーカーで月と合成→7個を目指す：太陽は合成せず 月→ロイヤル→召喚→太陽コピー→ジョーカーでロイヤル・月と合成）
// 0.3.17：ロイヤルを狙う手順の最初に召喚。出目上げで良い手がなく、盤面にまだ成長する成長がなければ、出目の低いジョーカーどうし→太陽どうしを合成
// 0.3.18：月太陽対面・W6以降で相手にこのウェーブを生き残る火力がないとき
//         相手に盾・吹雪がない：こちらに生き残る火力があり両活性ならすべての動きを止める
//         相手に盾・吹雪がある：こちらが2ウェーブ先まで1角処理できるならロイヤルの合成を禁止（優先度3。優先度2の動きはしてよい）
// 0.3.19：ロイヤル攻撃で、ロイヤルのペアが作れないときは（ロイヤルが0個のときだけでなく、1個以上あってもペアがなければ）、
//         ペアができるまでロイヤルを狙う手順（召喚→（太陽5個以上なら）太陽どうし→月どうし→ジョーカーで月と合成→ジョーカーで太陽と合成）を続ける
// 0.3.20：0.3.19 で入れた「ロイヤルが1個以上あってペアがないときに狙う」は、出目上げが動かないとき（出目上げを見て打つ手がなかったとき）だけにする。
//         ロイヤルが0個のときに狙うのは 0.3.18 までと同じ（ロイヤル攻撃の中で）
// 0.3.21：上の「ペアを狙う」の召喚は、召喚したあとも残りの召喚が8回分以上あるときだけ（pairHuntKeep）
// 0.3.22：「ペアを狙う」の合成・ジョーカーの手も、残りの召喚が8回分以上あるときだけ。
//         先頭が中央を越えて両活性を取ったら、先頭が1角と入口の間（1.75）まで下がるまで「ペアを狙う」を再開しない
// 0.3.23：（太陽が消えた・3個以下でジョーカーで太陽をコピー）は元に戻した。0.3.24 は 0.3.22 がもと
// 0.3.24：0.3.18 の「相手に盾・吹雪があるとき、こちらが2ウェーブ先まで1角処理できるならロイヤルの合成を禁止」をなくした（oppWeakNoRoyal: false）
// 0.3.25：成長のコピーの禁止を2つ足した（すべての場面）
//         ア) 6.0.5でW15より前・6.5.0でW10より前に、盤面に出目7（星）のダイスがあれば、出目6の成長をコピーしない（starGrowth6Ban）
//         イ) W6より前で、次のボスがナイトの通常ウェーブでは、出目5以上の成長をコピーしない（knightGrowth5Ban）
// 0.3.26：ア）のウェーブを早めた：6.0.5はW13より前、6.5.0はW9より前（イ）はW6より前のまま）
// 0.3.27：ア）は伸ばす形が正しかった：6.0.5はW17より前、6.5.0はW11より前（イ）はW6より前のまま）
// 0.3.28：ア）出目6 → 出目5以上の成長をコピーしない（starGrowthMinPips 5）
//         ウ) W6より前で次のボスがナイトの通常ウェーブで、盤面に星のダイスがあれば、成長をそもそもコピーしない（knightStarGrowthBan）。イ）はそのまま
// 0.3.29：0.3.25〜0.3.28 の成長のコピーの禁止（ア・イ・ウ）をすべて切った（options は残す）。動きは 0.3.24 と同じ
// 0.3.30：ナイト前の活性切りは、火力がそのウェーブの貫通火力（claude/月太陽_ボス貫通の必要火力.md）の半分に届いていなければしない（knightCutPierce）。
//         月の星が出たら（W3以降）：星の隣に太陽がいなければ、星の隣にダイスを合成しに行く手（出目上げの「月の星の隣」）をほかの動きより先にする。
//         そのあと、両活性でなければすぐに一手で両活性（2角越え・残り10秒を待たない）（starFirst）
// 0.3.31：ナイト前の活性切りの貫通火力の判断をなくした（knightCutPierce: 0）。
//         ライフが2以下でナイトの変換を受けたら、そのナイト戦が終わるまで、先頭が2角を越えているものとして動く
//         （2角越え・中央越え・1角越えで動く項目がすべて動く）（knightLowLife）
(() => {
'use strict';

// 暗殺対面の判定（月太陽AIと同じ）：相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがすべて入っている
const RR_ASN_DECK = ['bounty', 'assassin', 'sacrifice', 'adaptive', 'joker'];
function rrIsAsn(info) {
  const od = info && info.opponentDeck; if (!od) return false;
  const ts = new Set(od.map(d => d.type));
  return RR_ASN_DECK.every(t => ts.has(t));
}

RD.defineAgent('moonsun_royal_ranker', {
  name: 'ランカー月ロイ',
  desc: 'ランカー月ロイ（月・太陽・ロイヤル・成長・ジョーカー）。0.3.31：ノーマル対面（W1・W2、W3以降）',
  // 操作の速さ0.3秒、判断の間隔0.5秒
  // 暗殺対面ではリミッター解除（判断・操作を asnSpeed 秒に。月太陽AIと同じ）
  limits: (o, info) => (o.asnMode && o.asnSpeed && rrIsAsn(info))
    ? { interval: o.asnSpeed, actInterval: o.asnSpeed, summonInterval: o.asnSpeed, dragTime: o.asnSpeed }
    : { interval: o.thinkTime, actInterval: o.opTime, summonInterval: o.opTime, dragTime: o.opTime },
  options: {
    thinkTime: 0.5,     // 判断の間隔（秒）
    opTime: 0.3,        // 操作の速さ（秒）
    corner1: 3.5,       // 1角の位置
    center: 6.0,        // 中央の位置（通路12の半分）
    corner2: 8.5,       // 2角の位置
    laneMid: 10.25,     // 2角とゴール（12）の間の中央
    lowMoonMerge: 2,    // SPがないとき合成する月の出目の上限
    // 7回分貯めて召喚したいのに空きがないとき、空けるために合成する組（上から順に）
    makeRoom: [['royal', 3], ['moon', 2], ['royal', 2], ['moon', 1], ['royal', 1], ['sun', 1]],
    firstSummons: 4,    // W1：最初に出す個数（この個数で太陽が出なければ月どうしを合成）
    saveSummons: 7,     // 1角を越えたあと、この回数分のSPが貯まったら1回召喚
    growWatch: 3,       // ①：最後に成長する成長の残りがこの秒を切ったら動く
    growLast: 1,        // ①：残りがこの秒を切ったらジョーカーで成長をコピー
    growMaxPips: 3,     // ①：見る成長の出目の上限
    // ---- W3以降 ----
    last10: 10,         // ウェーブ残りこの秒以内の動き
    last10Late: 15,     // W(last10LateFrom)以降は残りこの秒から（0.3.9）
    last10LateFrom: 7,
    // ---- ロイヤル攻撃（0.3.12）----
    royalFlag: 'auto',  // ロイヤル攻撃フラグ：'auto'＝対面ごとの条件（0.3.13）／true＝常に立つ（試験用）／false＝立てない
    // 暗殺対面（0.3.13。月太陽AIと同じ）
    asnMode: true,      // 相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがあれば暗殺対面の動きだけにする
    asnSpeed: 0.1,      // 暗殺対面の判断・操作の速さ（秒）＝リミッター解除
    asnCorner: 8.5,     // 暗殺対面：こちらの先頭がこの位置（2角）を越えたら縛りを外す
    royalCopySummons: 7, // ジョーカーでロイヤルをコピーするのは、SPがこの回数分の召喚以上あり、先頭が中央を越えていないときだけ
    starAwayPips: 5,    // 月の星が出たあと、この出目以上の合成は星の隣でない方に残す（0.3.9）
    knightCut: 1,       // ナイト前：残りこの秒で活性を切る
    keepJokerFrom: 6,   // このウェーブ以降も、1角越えで太陽が活性していなければ太陽用のジョーカーを1個残す（0.3.8）
    oppWeakFrom: 6,     // 月太陽対面：このウェーブ以降、相手にこのウェーブを生き残る火力がないかを見る（0.3.18）
    starGrowth6Ban: null, // 0.3.29で切った（0.3.27・0.3.28 は { '6.0.5': 17, '6.5.0': 11 }）。ア) このウェーブより前に盤面に星のダイスがあれば、出目6の成長をコピーしない（null で切る。0.3.25：15・10、0.3.27：17・11）
    starGrowthMinPips: 5, // ア) で禁止する成長の出目の下限（0.3.25〜0.3.27 は6）（0.3.28）
    knightStarGrowthBan: 0, // 0.3.29で切った（0.3.28 は 6）。ウ) このウェーブより前で、次のボスがナイトの通常ウェーブに星のダイスがあれば、成長をコピーしない（0 で切る。0.3.28）
    knightGrowth5Ban: 0, // 0.3.29で切った（0.3.25〜0.3.28 は 6）。イ) このウェーブより前で、次のボスがナイトの通常ウェーブでは出目5以上の成長をコピーしない（0 で切る。0.3.25）
    knightCutPierce: 0, // ナイト前の活性切りは、火力が貫通火力×この値に届いていなければしない（0 で切る。0.3.30 は 0.5、0.3.31 で切った）
    knightLowLife: 2,   // ライフがこれ以下でナイトの変換を受けたら、そのナイト戦が終わるまで先頭が2角を越えているものとして動く（0 で切る。0.3.31）
    starFirst: true,    // 月の星が出たら、星の隣の太陽づくり→一手で両活性をほかの動きより先に（0.3.30）
    oppWeakNoRoyal: false, // 盾・吹雪の相手で、こちらが oppWeakAhead ウェーブ先まで1角処理できるならロイヤルの合成を禁止する（0.3.18。0.3.24 で既定を切った）
    oppWeakAhead: 2,    // 盾・吹雪の相手：こちらが何ウェーブ先まで1角処理できればロイヤルの合成を禁止するか
    sunLostLongFrom: 8, // このウェーブ以降、月の星に太陽が隣接していなければ、太陽が消えたときの手順を延ばす（0.3.16）
    knightMoonOff: 6,   // このウェーブ以降、一番出目の高いダイスが月ならナイト前の活性切りをしない（0.3.7）
    growStop: 3,        // 出目上げ：成長の残りがこの秒を切ったら動かない
    tripleCopy: 3,      // 出目上げ：火力がこの倍になるジョーカーのコピーは使う
    halfLimit: 0.5,     // 火力をこの割合未満にする手は禁止（両活性前提の火力）
    laneEndLimit: 0.2,  // laneMid 越えで最後に許す下限（火力を8割減らす手まで）
    // 何ウェーブ先の1角火力を見るか。数ならいつもその値。表 { ウェーブ: 何ウェーブ先 } なら、そのウェーブ以降に効く（例 {3: 2, 10: 1}）
    aheadWaves: 3,      // 0.3.11：すべてのウェーブで3ウェーブ先（数か、表 { ウェーブ: n } で指定できる）
    holdBelow: 4,       // 出目上げ：召喚できる回数がこれを切って太陽が活性していたら止める
    holdUntil: 7,       // 出目上げ：止めたら召喚できる回数がこれになるまで再開しない（0.3.0で9→7）
    puMargin: 4,        // パワーアップの「SPに余裕」：パワーアップしたあとも、この回数分の召喚SPが残る
    pairHuntKeep: 8,    // ロイヤルのペアを狙う召喚（0.3.20）は、召喚したあとも残りの召喚がこの回数分以上あるときだけ（0.3.21）。合成・ジョーカーの手は、いまの残りがこの回数分以上あるときだけ（0.3.22）
    pairHuntResume: 1.75, // 先頭が中央を越えて両活性を取ったら、先頭がこの位置（1角と入口の間）まで下がるまで「ペアを狙う」を再開しない（0.3.22）
  },
  create(ctx) {
    const O = ctx.options;

    // ---------- 共通の部品 ----------
    const count = (b, t) => b.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
    const costN = (c, n) => n * c + 5 * n * (n - 1);                 // いまのコストから n 回召喚するSP
    const hasEmpty = b => b.some(d => !d);
    const spOk = obs => !obs.over && obs.sp >= obs.summonCost;        // 召喚1回分のSPがある（空きは見ない）
    const sunActive = b => b.some(d => d && d.type === 'sun' && d.active);
    const growLeft = d => (d && d.type === 'growth' && d.state && d.state.growLeft != null ? d.state.growLeft : null);
    // 合成の候補。出目4以上の一番高い月を0個にする合成は禁止（0.3.0。3個あれば2個は消せる）
    function topMoonOk(b, a) {
      let mp = 0, n = 0;
      for (const d of b) if (d && d.type === 'moon') { if (d.pips > mp) { mp = d.pips; n = 0; } if (d.pips === mp) n++; }
      if (mp < 4) return true;
      let lost = 0;
      for (const c of [a.from, a.to]) if (b[c] && b[c].type === 'moon' && b[c].pips === mp) lost++;
      return n - lost > 0;
    }
    const merges = obs => obs.legal.acts.filter(a => a.result === 'merge' && topMoonOk(obs.board, a));
    // 星のジョーカー（出目7）でロイヤル・成長をコピーするのは禁止（何も変わらないため）
    // 月の星が出たら成長はコピーしない（0.3.9）
    // 成長のコピーの禁止（0.3.25）：ア) W（6.0.5は15・6.5.0は10）より前で星のダイスがあれば出目6の成長／イ) W6より前で次のボスがナイトの通常ウェーブなら出目5以上の成長
    function growthCopyBanned(obs, d) {
      if (!d || d.type !== 'growth') return false;
      const SB = O.starGrowth6Ban, ver = obs.hpSpec || obs.version;
      const star = obs.board.some(x => x && x.pips === 7);
      if (SB && d.pips >= O.starGrowthMinPips) { const lim = typeof SB === 'number' ? SB : SB[ver]; if (lim != null && obs.wave < lim && star) return true; }
      if (O.knightStarGrowthBan && star && obs.wave < O.knightStarGrowthBan && obs.phase === 'wave' && obs.bossType === 'knight') return true;   // ウ)（0.3.28）
      if (O.knightGrowth5Ban && d.pips >= 5 && obs.wave < O.knightGrowth5Ban && obs.phase === 'wave' && obs.bossType === 'knight') return true;
      return false;
    }
    const copies = obs => obs.legal.acts.filter(a => a.result === 'copy' &&
      !(obs.board[a.from].type === 'joker' && obs.board[a.from].pips === 7 && ['royal', 'growth'].includes(obs.board[a.to].type)) &&
      !(obs.board[a.to].type === 'growth' && moonStar(obs.board)) && !growthCopyBanned(obs, obs.board[a.to]));
    // 合成の向き：rank の小さいマスに残す（逆向きも合成できるとき）
    const rankW12 = i => { const r = Math.floor(i / 5), c = i % 5; return r * 100 + Math.abs(c - 2) * 10 + c; };   // 上→横は中央→左
    function orient(obs, a, rank) {
      if (a.result !== 'merge' || !rank) return a;
      const rev = obs.legal.acts.find(x => x.result === 'merge' && x.from === a.to && x.to === a.from);
      return rev && rank(a.from) < rank(a.to) ? rev : a;
    }
    let curRank = null;   // 合成の向きの決め方（W1・W2は rankW12）
    // 月の星が出たあとの合成の向き（0.3.9）：片方だけが星の隣なら、出目4以下は星の隣に、出目5以上は星の隣でない方に残す
    let starMode = false;
    const starNB = b => { const s = new Set(); b.forEach((d, i) => { if (d && d.type === 'moon' && d.pips === 7) for (const j of NB[i]) s.add(j); }); return s; };
    function starOrient(obs, a) {
      if (!starMode || a.result !== 'merge') return null;
      const N = starNB(obs.board), inF = N.has(a.from), inT = N.has(a.to);
      if (inF === inT) return null;
      const wantN = obs.board[a.to].pips < O.starAwayPips;
      if (inT === wantN) return a;
      return obs.legal.acts.find(x => x.result === 'merge' && x.from === a.to && x.to === a.from) || a;
    }
    const opAct = (obs, a0, note) => { const a = starOrient(obs, a0) || orient(obs, a0, curRank);
      return { ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note }; };
    const opSummon = note => ({ ops: [{ op: 'summon' }], more: true, note });
    let idleNote = null;
    const idle = note => { if (idleNote === note) return null; idleNote = note; return { ops: [], note }; };
    let keepJoker = null;   // W2・W6以降：残しておくジョーカーのマス（0.2.8、0.3.8）
    // 先頭が1角を越えていて太陽が活性していなければ、一番出目の低い太陽と同じ出目のジョーカーを1個残す
    function setKeepJoker(obs, on) {
      keepJoker = null;
      const b = obs.board;
      if (!on || !obs.front || obs.front.pos < O.corner1 || sunActive(b)) return;
      // どれかの太陽と同じ出目のジョーカーのうち、一番出目の低いもの（0.3.9）
      const sp = new Set(b.filter(d => d && d.type === 'sun').map(d => d.pips));
      b.forEach((d, i) => { if (d && d.type === 'joker' && sp.has(d.pips) && (keepJoker == null || d.pips < b[keepJoker].pips)) keepJoker = i; });
    }
    // 残すジョーカーを使ってよい手か（太陽のコピーだけ）
    const keepOk = (b, a) => keepJoker == null || !((a.from === keepJoker || a.to === keepJoker) && !(a.result === 'copy' && a.from === keepJoker && b[a.to].type === 'sun'));
    // 同じ種類どうしの合成（types の順に、出目の低いものから）。pips を指定するとその出目だけ
    function pairMerge(obs, types, pips) {
      const b = obs.board;
      for (const t of types) {
        let best = null;
        for (const a of merges(obs)) {
          const x = b[a.from], y = b[a.to];
          if (x.type !== t || y.type !== t) continue;
          if (pips != null && x.pips !== pips) continue;
          if (keepJoker != null && (a.from === keepJoker || a.to === keepJoker)) continue;
          if (!best || x.pips < b[best.from].pips) best = a;
        }
        if (best) return best;
      }
      return null;
    }
    // ジョーカー（出目 pips）で type をコピー。pips を省くと出目の低いジョーカーから
    function jokerCopy(obs, type, pips, ok) {
      const b = obs.board;
      let best = null;
      for (const a of copies(obs)) {
        if (b[a.from].type !== 'joker' || b[a.to].type !== type) continue;
        if (pips != null && b[a.from].pips !== pips) continue;
        if (keepJoker != null && a.from === keepJoker && type !== 'sun') continue;   // 残すジョーカーは太陽のコピーにだけ使う
        if (ok && !ok(a)) continue;
        if (!best || b[a.from].pips < b[best.from].pips) best = a;
      }
      return best;
    }

    // ---------- 状態 ----------
    const S = { huntLock: false, knightHold: 0, wave: 0, started: false, passed: false, aim4: false, aim4Used: false, pend: null, hold: false };

    // ---------- ① 成長の手入れ ----------
    // 出目1〜3の成長それぞれで「最後に成長する1個」の残りを見る。残りが3秒を切ったら動く
    function growthCare(obs) {
      const b = obs.board;
      // 太陽どうしを合成するのは太陽が5個以上のときだけ
      const freeTypes = count(b, 'sun') >= 5 ? ['sun', 'moon', 'royal'] : ['moon', 'royal'];
      const list = [];
      for (let k = 1; k <= O.growMaxPips; k++) {
        const g = b.filter(d => d && d.type === 'growth' && d.pips === k && growLeft(d) != null);
        if (!g.length) continue;
        const last = Math.max(...g.map(growLeft));
        if (last < O.growWatch) list.push({ k, last });
      }
      list.sort((x, y) => x.last - y.last);
      for (const { k, last } of list) {
        const copy = () => { const a = jokerCopy(obs, 'growth', k); return a ? opAct(obs, a, `①成長${k}：ジョーカーで成長をコピー`) : null; };
        if (last < O.growLast) { const r = copy(); if (r) return r; }
        if (k === 1) {
          if (spOk(obs)) {
            if (hasEmpty(b)) return opSummon('①成長1：召喚');
            const a = pairMerge(obs, freeTypes);
            if (a) return opAct(obs, a, '①成長1：合成して空ける');
          }
          const r = copy(); if (r) return r;
        } else {
          const a = pairMerge(obs, freeTypes, k - 1);
          if (a) return opAct(obs, a, `①成長${k}：出目${k - 1}どうしで出目${k}を作る`);
          const r = copy(); if (r) return r;
        }
      }
      return null;
    }

    // ---------- 太陽の活性の立て直し ----------
    function sunRepair(obs) {
      const b = obs.board, sc = count(b, 'sun');
      // 太陽が崩れた：太陽が3個以下でなければ（5個以上なら）太陽どうしを合成
      if (sc >= 5 && sc !== 7) {
        const a = pairMerge(obs, ['sun']);
        if (a) return opAct(obs, a, '立て直し：太陽どうしを合成');
      }
      if (spOk(obs)) {
        if (hasEmpty(b)) return opSummon('立て直し：召喚');
        // 空きがない：ジョーカー・成長以外の同じ種類どうしを出目の低いものから合成
        let best = null;
        for (const a of merges(obs)) {
          const x = b[a.from];
          if (x.type === 'joker' || x.type === 'growth') continue;
          if (!best || x.pips < b[best.from].pips) best = a;
        }
        if (best) return opAct(obs, best, '立て直し：合成して空ける');
      }
      if (spOk(obs)) return null;
      // SPがない：まず出目2以下の月どうしを合成（太陽が出るのを狙う）
      {
        let best = null;
        for (const a of merges(obs)) {
          const x = b[a.from], y = b[a.to];
          if (x.type !== 'moon' || y.type !== 'moon' || x.pips > O.lowMoonMerge) continue;
          if (!best || x.pips < b[best.from].pips) best = a;
        }
        if (best) return opAct(obs, best, '立て直し：SPなし・出目2以下の月どうしを合成');
      }
      // モンスターが中央を越えていて、残り3秒の成長がなければ、出目の低いジョーカーで太陽をコピー
      const front = obs.front ? obs.front.pos : 0;
      if (front >= O.center && !b.some(d => { const l = growLeft(d); return l != null && d.pips <= O.growMaxPips && l < O.growWatch; })) {
        const a = jokerCopy(obs, 'sun', null, x => { const n = sc + 1; return n === 1 || n === 4 || n === 7; });
        if (a) return opAct(obs, a, '立て直し：ジョーカーで太陽をコピー');
      }
      return null;
    }

    // ---------- 2角越え：太陽の活性を取りに行く（0.1.7） ----------
    // 空きとSPがあれば召喚 → 空けるときと同じ順で合成（その後ろに残りのロイヤル・月どうし。太陽は5個以上のときだけ）
    // → ジョーカーで太陽をコピーして活性の個数に → ジョーカーでロイヤル・月をコピー → ジョーカーどうし
    const JN = { royal: 'ロイヤル', moon: '月', sun: '太陽' };
    function corner2Rush(obs) {
      const b = obs.board, sc = count(b, 'sun');
      const tag = '2角越え';
      if (spOk(obs) && hasEmpty(b)) return opSummon(`${tag}：召喚`);
      const order = O.makeRoom.filter(([t]) => t !== 'sun' || sc >= 5);
      for (const [t, p] of order) {
        const a = pairMerge(obs, [t], p);
        if (a) return opAct(obs, a, `${tag}：${JN[t]}${p}どうしを合成`);
      }
      const rest = sc >= 5 ? ['royal', 'moon', 'sun'] : ['royal', 'moon'];
      { const a = pairMerge(obs, rest); if (a) return opAct(obs, a, `${tag}：${JN[b[a.from].type]}${b[a.from].pips}どうしを合成`); }
      let a = jokerCopy(obs, 'sun', null, () => { const n = sc + 1; return n === 1 || n === 4 || n === 7; });
      if (a) return opAct(obs, a, `${tag}：ジョーカーで太陽をコピー`);
      a = jokerCopy(obs, 'royal');
      if (a) return opAct(obs, a, `${tag}：ジョーカーでロイヤルをコピー`);
      a = jokerCopy(obs, 'moon');
      if (a) return opAct(obs, a, `${tag}：ジョーカーで月をコピー`);
      a = pairMerge(obs, ['joker']);
      if (a) return opAct(obs, a, `${tag}：ジョーカーどうしを合成`);
      return null;
    }

    // ---------- W2：太陽1個から4個を狙う（0.1.9） ----------
    // 活性を崩してでも、ロイヤル・月どうしを（空けるときの順→残りを出目の低いものから）合成。なければジョーカーで太陽をコピー
    function aimFourSuns(obs) {
      const b = obs.board, tag = 'W2中央越え・太陽1個';
      if (spOk(obs) && hasEmpty(b)) return opSummon(`${tag}：召喚`);
      for (const [t, p] of O.makeRoom) {
        if (t === 'sun') continue;
        const a = pairMerge(obs, [t], p);
        if (a) return opAct(obs, a, `${tag}：${JN[t]}${p}どうしを合成`);
      }
      { const a = pairMerge(obs, ['royal', 'moon']); if (a) return opAct(obs, a, `${tag}：${JN[b[a.from].type]}${b[a.from].pips}どうしを合成`); }
      let a = jokerCopy(obs, 'sun');
      if (a) return opAct(obs, a, `${tag}：ジョーカーで太陽をコピー`);
      // コピーできる太陽がない：ジョーカーでロイヤル・月をコピーして（次の判断で）合成。それもなければジョーカーどうし
      a = jokerCopy(obs, 'royal');
      if (a) return opAct(obs, a, `${tag}：ジョーカーでロイヤルをコピー`);
      a = jokerCopy(obs, 'moon');
      if (a) return opAct(obs, a, `${tag}：ジョーカーで月をコピー`);
      a = pairMerge(obs, ['joker']);
      if (a) return opAct(obs, a, `${tag}：ジョーカーどうしを合成`);
      return null;
    }

    // ---------- ノーマル対面 W1・W2 ----------
    function earlyWaves(obs) {
      const b = obs.board;
      // W2：モンスターが1角を越えていて太陽が活性していなければ、一番出目の低い太陽をコピーできるジョーカーを1個残す
      setKeepJoker(obs, obs.wave === 2);
      // パワーアップ：月（出目4・5以上の月）、太陽（W2でLv2）
      { const r = moonPU(obs) || (obs.wave === 2 ? sunPU(obs, 2, 'W2でLv2') : null); if (r) return r; }
      // ①：出目3以下の成長が盤面にある間
      const one = b.some(d => d && d.type === 'growth' && d.pips <= O.growMaxPips);
      // モンスターが2角を越えて太陽が活性していなければ、①より先に活性を取りに行く
      if (S.started && !sunActive(b) && obs.front && obs.front.pos >= O.corner2) { const r = corner2Rush(obs); if (r) return r; }
      // W1：モンスターが中央を越えたら月どうしを合成。最初の4個で太陽が出なかったら月どうしを合成
      if (obs.wave === 1 && obs.phase === 'wave') {
        const pastCenter = obs.front && obs.front.pos >= O.center;
        const noSunFirst4 = !S.started && obs.summonCount >= O.firstSummons && count(b, 'sun') === 0;
        if (pastCenter || noSunFirst4) {
          const a = pairMerge(obs, ['moon']);
          if (a) return opAct(obs, a, pastCenter ? 'W1中央越え：月どうしを合成' : 'W1：最初の4個で太陽なし・月どうしを合成');
        }
      }
      // W2：モンスターが中央を越えたとき太陽が1個なら、太陽4個を狙う
      if (obs.wave === 2 && obs.phase === 'wave') {
        const sc = count(b, 'sun');
        if (!S.aim4Used && sc === 1 && obs.front && obs.front.pos >= O.center) { S.aim4 = true; S.aim4Used = true; }
        if (S.aim4 && sc >= 4) S.aim4 = false;
        if (S.aim4) { const r = aimFourSuns(obs); if (r) return r; }
      }
      // 出目4以上の成長をジョーカーでコピーできるならコピー（0.2.9）
      { const a = jokerCopy(obs, 'growth', null, x => b[x.to].pips >= 4 && growLeft(b[x.to]) != null); if (a) return opAct(obs, a, `W${obs.wave}：ジョーカーで出目${b[a.to].pips}の成長をコピー`); }
      if (one) { const r = growthCare(obs); if (r) return r; }
      if (!sunActive(b)) {
        if (!S.started) return obs.legal.summon ? opSummon('W1：太陽が活性するまで1個ずつ召喚') : idle('W1：SP待ち');
        return sunRepair(obs) || idle('立て直し：手なし');
      }
      S.started = true;
      if (obs.phase !== 'wave') return idle(`W${obs.wave}：ボス`);
      const front = obs.front ? obs.front.pos : 0;
      if (!S.passed && front >= O.corner1) S.passed = true;
      if (obs.wave === 1 && !S.passed) return idle('W1：1角までSPを貯める');
      if (one) return idle(`W${obs.wave}：①成長を待つ`);
      if (spOk(obs) && obs.sp >= costN(obs.summonCost, O.saveSummons)) {
        if (hasEmpty(b)) return opSummon(`W${obs.wave}：${O.saveSummons}回分たまったので1回召喚`);
        for (const [t, p] of O.makeRoom) {
          const a = pairMerge(obs, [t], p);
          if (a) return opAct(obs, a, `W${obs.wave}：召喚の空きを作る（${t === 'royal' ? 'ロイヤル' : t === 'moon' ? '月' : '太陽'}${p}どうし）`);
        }
        return idle(`W${obs.wave}：${O.saveSummons}回分あるが空きを作れない`);
      }
      return idle(`W${obs.wave}：${O.saveSummons}回分まで貯める`);
    }

    // =====================================================================
    // W3以降（ノーマル対面）
    // 優先の順：一手で両活性（優先度2）→残り10秒（優先度3。ナイト前の活性切りを含む）→太陽が消えた（優先度4）→2角越えの残りの手順→中央越え（出目上げを止めるのが優先度5）→出目上げ
    // =====================================================================
    const INFO = {}; for (const d of ctx.info.deck) INFO[d.type] = d;
    const ACN = t => (INFO[t] && Array.isArray(INFO[t].activeCounts) && INFO[t].activeCounts.length ? INFO[t].activeCounts : null);
    const SUN_AC = ACN('sun') || [1, 4, 7], MOON_AC = ACN('moon') || [3, 5, 7];
    const NB = ctx.info.board.neighbors;
    const CD = (ctx.info.cfg && ctx.info.cfg.cd) || 2000;
    const MCLS = (INFO.moon && INFO.moon.cls) || 10, SCLS = (INFO.sun && INFO.sun.cls) || 10;
    const lvOf = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };
    const sunOkN = n => SUN_AC.includes(n), moonOkN = n => MOON_AC.includes(n);
    const bothOk = b => sunOkN(count(b, 'sun')) && moonOkN(count(b, 'moon'));
    const JN2 = { royal: 'ロイヤル', moon: '月', sun: '太陽', growth: '成長', joker: 'ジョーカー' };

    // ---- 火力 F（claude/月太陽_雑魚処理能力と必要火力.md）：両活性前提 ----
    function moonSunMult(m, p, L, mcls = MCLS, cd = CD) {
      const r = m > 0 ? Math.min(0.95, 1.03 * ((0.07 + 0.01 * (mcls - 7)) * m + 0.02 * (L - 1))) : 0;
      const cr = Math.min(1, 0.05 + 0.05 * m);
      const E = ((1 - cr) + cr * cd / 100) / (0.95 + 0.05 * cd / 100);
      const v = p / (1 - r);
      return v * v * (1 + 0.10 * m) * E;
    }
    function firepower(b, obs) {
      const L = lvOf(obs, 'moon'), atk = (50 + 5 * (SCLS - 10) + 11 * (lvOf(obs, 'sun') - 1)) / 72;
      let f = 0;
      b.forEach((d, i) => {
        if (!d || d.type !== 'sun') return;
        let m = 0;
        for (const j of NB[i]) if (b[j] && b[j].type === 'moon') m = Math.max(m, b[j].pips);
        f += moonSunMult(m, d.pips, L) * atk;
      });
      return f;
    }
    // 相手の火力 F（同じ式。相手の月・太陽のクラスとLv、相手のクリダメで計算。0.3.18）
    const OPP_INFO = {}; for (const d of ((ctx.info && ctx.info.opponentDeck) || [])) OPP_INFO[d.type] = d;
    const OPP_CD = (ctx.info && ctx.info.opponentCd) || CD;
    function oppFirepower(obs) {
      const op = obs.opponent; if (!op || !op.board) return null;
      const ob = op.board, lv = t => { const d = (op.deck || []).find(x => x.type === t); return d && d.lv ? d.lv : 1; };
      const mcls = (OPP_INFO.moon && OPP_INFO.moon.cls) || 10, scls = (OPP_INFO.sun && OPP_INFO.sun.cls) || 10;
      const L = lv('moon'), atk = (50 + 5 * (scls - 10) + 11 * (lv('sun') - 1)) / 72;
      let f = 0;
      ob.forEach((d, i) => {
        if (!d || d.type !== 'sun') return;
        let m = 0;
        for (const j of NB[i]) if (ob[j] && ob[j].type === 'moon') m = Math.max(m, ob[j].pips);
        f += moonSunMult(m, d.pips, L, mcls, OPP_CD) * atk;
      });
      return f;
    }
    // 1角を越えない火力（何ウェーブ先を見るかは aheadWaves）（即処理・通常。W1〜20の実測、それより先は伸び方で延ばす）
    const NEED1 = {
      '6.0.5': [1.83, 16.7, 55.3, 140, 367, 779, 1210, 1740, 2580, 3490, 4370, 5620, 7200, 8460, 10400, 11900, 14100, 16600, 18500, 21900],
      '6.5.0': [1.78, 18.7, 70.4, 177, 581, 1240, 2130, 3450, 4970, 10400, 14000, 18000, 23600, 29600, 38300, 47900, 62000, 70000, 83400, 108000],
    };
    // そのウェーブを生き残る（ライフが減らない）火力（即処理・通常。W1〜20の実測）
    const NEED_DEAD = {
      '6.0.5': [0.417, 4.28, 14.1, 43.6, 142, 308, 492, 660, 998, 1290, 1660, 2090, 2580, 3160, 3770, 4320, 4910, 5650, 6970, 7650],
      '6.5.0': [0.422, 3.73, 19.7, 50.8, 214, 443, 744, 1280, 1780, 3650, 5250, 6930, 8250, 11200, 14200, 17000, 20700, 25000, 30200, 34900],
    };
    function needDead(obs) {
      const T = NEED_DEAD[obs.hpSpec] || NEED_DEAD[obs.version] || NEED_DEAD['6.0.5'], w = obs.wave;
      if (w <= T.length) return T[Math.max(1, w) - 1];
      return T[T.length - 1] * Math.pow(T[T.length - 1] / T[T.length - 2], w - T.length);
    }
    function needAt(obs, w) {
      const T = NEED1[obs.hpSpec] || NEED1[obs.version] || NEED1['6.0.5'];
      if (w <= T.length) return T[Math.max(1, w) - 1];
      const g = T[T.length - 1] / T[T.length - 2];
      return T[T.length - 1] * Math.pow(g, w - T.length);
    }
    // 何ウェーブ先を見るか（0.3.5：変数化。数か、ウェーブごとの表）
    function aheadOf(obs) {
      const A = O.aheadWaves;
      if (typeof A === 'number') return A;
      let n = 2, k = -1;
      if (A && typeof A === 'object') for (const w in A) { const wi = +w; if (wi <= obs.wave && wi > k) { k = wi; n = +A[w]; } }
      return n;
    }
    const needAhead = obs => needAt(obs, obs.wave + aheadOf(obs));
    // ---- パワーアップ（0.2.5） ----
    function puOk(obs, t) {
      const d = obs.deck.find(x => x.type === t);
      if (!d || d.puCost == null || !(obs.legal.powerUp || []).includes(t)) return false;
      return obs.sp - d.puCost >= costN(obs.summonCost, O.puMargin);
    }
    const opPU = (t, note) => ({ ops: [{ op: 'powerUp', type: t }], more: true, note });
    // 月：出目4の月があればLv3、出目5以上の月があればLv5まで
    function moonPU(obs) {
      const mp = Math.max(0, ...obs.board.filter(d => d && d.type === 'moon').map(d => d.pips));
      const goal = mp >= 5 ? 5 : mp >= 4 ? 3 : 0;
      if (lvOf(obs, 'moon') < goal && puOk(obs, 'moon')) return opPU('moon', `パワーアップ：月（出目${mp}の月があるのでLv${goal}まで）`);
      return null;
    }
    // 太陽：W2はLv2まで。W3以降は残り10秒で活性を取るときに上げられるだけ
    function sunPU(obs, goal, why) {
      if (lvOf(obs, 'sun') < goal && puOk(obs, 'sun')) return opPU('sun', `パワーアップ：太陽（${why}）`);
      return null;
    }
    // いまのSPで召喚できる回数
    function summonsLeft(obs) { let n = 0; while (costN(obs.summonCost, n + 1) <= obs.sp) n++; return n; }

    // ---- 手の結果（盤面だけ）と火力の半減チェック ----
    function simAct(b, a) {
      const nb = b.map(d => (d ? Object.assign({}, d) : null));
      if (a.result === 'copy') nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips };
      else { nb[a.from] = null; nb[a.to] = { type: '?', pips: b[a.to].pips + 1 }; }   // 合成の結果は何が出るかわからないので、太陽・月以外として見る
      return nb;
    }
    let noHalf = false;   // true のとき、火力を半分未満にする手は使わない
    let halfLim = O.halfLimit;   // いまの下限（ふだんは O.halfLimit、laneMid 越えの最後だけ O.laneEndLimit）
    // W3以降はすべての手で火力の半減を禁止（0.2.6）。ただし、手のあとも月の星に隣接する出目3以上の太陽が1個以上残るなら使ってよい
    const keepsStarSun = nb => nb.some((d, i) => d && d.type === 'sun' && d.pips >= 3 && NB[i].some(j => nb[j] && nb[j].type === 'moon' && nb[j].pips === 7));
    function halfOk(obs, a) {
      if (obs.wave < 3) return true;
      const nb = simAct(obs.board, a);
      if (keepsStarSun(nb)) return true;
      const f0 = firepower(obs.board, obs);
      if (f0 <= 0) return true;
      return firepower(nb, obs) >= halfLim * f0;
    }
    // 同じ種類どうしの合成（出目の低いものから）。半減チェックつき
    let highFirst = false;   // true のとき、出目の高いものから選ぶ（0.3.1：生き残る火力がないとき）
    let leastLoss = null;   // obs のとき、火力が一番減らない手を選ぶ（0.3.5：laneMid 越えの最後）
    const better = (b, a, best) => {
      if (!best) return true;
      if (leastLoss) { const o = leastLoss, fa = firepower(simAct(b, a), o), fb = firepower(simAct(b, best), o); if (fa !== fb) return fa > fb; }
      return highFirst ? b[a.from].pips > b[best.from].pips : b[a.from].pips < b[best.from].pips;
    };
    let noRoyal = false;   // true のとき、ロイヤルの合成（ジョーカーでロイヤルと合成も）をしない（0.3.18）
    function pairOf(obs, type, filt) {
      if (noRoyal && type === 'royal') return null;
      const b = obs.board; let best = null;
      for (const a of merges(obs)) {
        if (b[a.from].type !== type || b[a.to].type !== type) continue;
        if (!keepOk(b, a)) continue;
        if (filt && !filt(a)) continue;
        if (!halfOk(obs, a)) continue;
        if (better(b, a, best)) best = a;
      }
      return best;
    }
    function copyOf(obs, type, filt) {
      const b = obs.board; let best = null;
      for (const a of copies(obs)) {
        if (b[a.from].type !== 'joker' || b[a.to].type !== type) continue;
        if (!keepOk(b, a)) continue;
        if (filt && !filt(a)) continue;
        if (!halfOk(obs, a)) continue;
        if (better(b, a, best)) best = a;
      }
      return best;
    }
    // ジョーカーで type をコピーして、次の判断でその組を合成する
    function jokerWith(obs, type, tag, filt) {
      if (noRoyal && type === 'royal') return null;
      const a = copyOf(obs, type, filt);
      if (!a) return null;
      S.pend = { cell: a.from, other: a.to, id: obs.board[a.from].id, otherId: obs.board[a.to].id, type, noHalf, rank: curRank, tag, lim: halfLim };
      return opAct(obs, a, `${tag}：ジョーカーで${JN2[type]}をコピー（このあと合成）`);
    }
    function pendMerge(obs) {
      const P = S.pend; if (!P) return null;
      S.pend = null;
      const b = obs.board, x = b[P.cell], y = b[P.other];
      if (!x || !y || x.id !== P.id || y.id !== P.otherId || x.type !== P.type || y.type !== P.type || x.pips !== y.pips) return null;
      if (noRoyal && P.type === 'royal') return null;
      const a = merges(obs).find(m => (m.from === P.cell && m.to === P.other) || (m.from === P.other && m.to === P.cell));
      if (!a) return null;
      const n0 = noHalf, r0 = curRank, l0 = halfLim; noHalf = P.noHalf; curRank = P.rank; halfLim = P.lim;
      try { if (!halfOk(obs, a)) return null; return opAct(obs, a, `${P.tag}：コピーした${JN2[P.type]}どうしを合成`); }
      finally { noHalf = n0; curRank = r0; halfLim = l0; }
    }
    // 太陽か月をジョーカーでコピーして、一手で両活性にする
    function oneMoveBoth(obs) {
      const b = obs.board; let best = null;
      for (const a of copies(obs)) {
        if (b[a.from].type !== 'joker' || !['sun', 'moon'].includes(b[a.to].type)) continue;
        if (!keepOk(b, a)) continue;
        if (!bothOk(simAct(b, a)) || !halfOk(obs, a)) continue;
        // 使えるジョーカーの中で一番出目の低いもの（0.3.9）。同じ出目なら、ゴール前は火力が一番減らない手
        if (best && b[a.from].pips === b[best.from].pips && leastLoss) { if (firepower(simAct(b, a), obs) > firepower(simAct(b, best), obs)) best = a; continue; }
        if (!best || b[a.from].pips < b[best.from].pips) best = a;
      }
      return best;
    }
    // 両活性に戻す共通の手順（2角越え・残り10秒）
    // 一手で両活性→月どうし→ロイヤルどうし→（太陽5個以上なら）ジョーカーで太陽と合成→召喚→ジョーカーでロイヤルと合成→ジョーカーで月と合成
    function restoreBoth(obs, tag) {
      const b = obs.board;
      let a = oneMoveBoth(obs);
      if (a) return opAct(obs, a, `${tag}：ジョーカーで${JN2[b[a.to].type]}をコピーして両活性`);
      a = pairOf(obs, 'moon'); if (a) return opAct(obs, a, `${tag}：月${b[a.from].pips}どうしを合成`);
      a = pairOf(obs, 'royal'); if (a) return opAct(obs, a, `${tag}：ロイヤル${b[a.from].pips}どうしを合成`);
      if (count(b, 'sun') >= 5) { const r = jokerWith(obs, 'sun', tag); if (r) return r; }
      if (spOk(obs) && hasEmpty(b)) return opSummon(`${tag}：召喚`);
      return jokerWith(obs, 'royal', tag) || jokerWith(obs, 'moon', tag);
    }

    // ---- 各場面 ----
    const moonStar = b => b.some(d => d && d.type === 'moon' && d.pips === 7);
    // 盤面で一番出目の高いダイスが月か（同じ出目のほかのダイスがあっても、月が含まれていれば月とみなす）
    const topIsMoon = b => { let mx = 0, moon = 0; for (const d of b) if (d) { mx = Math.max(mx, d.pips); if (d.type === 'moon') moon = Math.max(moon, d.pips); } return moon > 0 && moon === mx; };
    // ナイト前の活性切り。W6以降で一番出目の高いダイスが月ならしない（0.3.7）
    // 2角を越えていれば切らない（一手で両活性〔優先度2〕が勝つ。0.3.14）
    // ボスを1回目のスキルの前に倒す火力（ナイト・ほぼ同じレオンも。claude/月太陽_ボス貫通の必要火力.md。W21以降は伸び方で延ばす）（0.3.30）
    const PIERCE = {
      '6.0.5': [6.1, 68, 242, 650, 1752, 3508, 5710, 8942, 11800, 16000, 21100, 28600, 34500, 42600, 51600, 60500, 75300, 89400, 107000, 116000],
      '6.5.0': [5.7, 77, 313, 1000, 3102, 6638, 11600, 18700, 29000, 78100, 109000, 149000, 189000, 258000, 337000, 392000, 532000, 651000, 789000, 913000],
    };
    function pierceAt(obs) {
      const T = PIERCE[obs.hpSpec] || PIERCE[obs.version] || PIERCE['6.0.5'], w = obs.wave;
      if (w <= T.length) return T[Math.max(1, w) - 1];
      return T[T.length - 1] * Math.pow(T[T.length - 1] / T[T.length - 2], w - T.length);
    }
    const knightCutNeeded = obs => obs.bossType === 'knight' && !(obs.front && obs.front.pos >= O.corner2) && !moonStar(obs.board) && !(obs.wave >= O.knightMoonOff && topIsMoon(obs.board)) && firepower(obs.board, obs) < needAhead(obs)
      && !(O.knightCutPierce && firepower(obs.board, obs) < O.knightCutPierce * pierceAt(obs));   // 貫通火力の半分に届いていなければ切らない（0.3.30）

    // ナイト前：残り1秒で活性を切る（太陽をジョーカーでコピー→月をジョーカーでコピー→召喚→太陽どうし→ロイヤルどうし→月どうし）
    function knightCut(obs) {
      const b = obs.board, tag = 'ナイト前・残り1秒';
      if (!bothOk(b)) return null;   // 活性は切れている
      const breaks = a => !bothOk(simAct(b, a));
      let a = copyOf(obs, 'sun', breaks); if (a) return opAct(obs, a, `${tag}：ジョーカーで太陽をコピーして活性を切る`);
      a = copyOf(obs, 'moon', breaks); if (a) return opAct(obs, a, `${tag}：ジョーカーで月をコピーして活性を切る`);
      if (spOk(obs) && hasEmpty(b)) return opSummon(`${tag}：召喚`);
      a = pairOf(obs, 'sun'); if (a) return opAct(obs, a, `${tag}：太陽どうしを合成して活性を切る`);
      a = pairOf(obs, 'royal'); if (a) return opAct(obs, a, `${tag}：ロイヤルどうしを合成`);
      a = pairOf(obs, 'moon'); if (a) return opAct(obs, a, `${tag}：月どうしを合成して活性を切る`);
      return null;   // 切る手がない
    }
    // 2角越え：一手で両活性→月どうし→ロイヤルどうし→ジョーカー（合成のたびに一手で両活性を見る）
    function corner2W3(obs) {
      if (bothOk(obs.board)) return null;
      const r = restoreBoth(obs, '2角越え');
      if (r) return r;
      const front = obs.front ? obs.front.pos : 0;
      return front >= O.laneMid ? laneEnd(obs) : null;
    }
    // 2角とゴールの間の中央越え（0.3.5）：ふだんの手がないとき
    // 成長どうしの合成→ジョーカーで成長をコピー→最後は火力を8割まで減らす手（両活性に戻す手順と同じ手を、火力が一番減らないものから）
    function laneEnd(obs) {
      const b = obs.board, tag = 'ゴール前';
      let a = pairOf(obs, 'growth'); if (a) return opAct(obs, a, `${tag}：成長${b[a.from].pips}どうしを合成`);
      a = copyOf(obs, 'growth'); if (a) return opAct(obs, a, `${tag}：ジョーカーで成長をコピー`);
      const f0 = firepower(b, obs);
      halfLim = O.laneEndLimit; leastLoss = obs;
      try {
        // 一手で両活性になる手があれば、その中で一番減らない手
        a = oneMoveBoth(obs);
        if (a) return opAct(obs, a, `${tag}（火力${f0.toFixed(0)}→${firepower(simAct(b, a), obs).toFixed(0)}まで許す）：ジョーカーで${JN2[b[a.to].type]}をコピーして両活性`);
        // それ以外：月どうし・ロイヤルどうし・（太陽5個以上なら）太陽どうし・成長どうし・ジョーカーで ロイヤル／月／（太陽5個以上なら）太陽／成長 のうち、一番減らない手
        const cand = [];
        for (const t of ['moon', 'royal', 'growth'].concat(count(b, 'sun') >= 5 ? ['sun'] : [])) { const x = pairOf(obs, t); if (x) cand.push({ a: x, kind: 'pair', t }); }
        for (const t of ['royal', 'moon', 'growth'].concat(count(b, 'sun') >= 5 ? ['sun'] : [])) { const x = copyOf(obs, t); if (x) cand.push({ a: x, kind: 'copy', t }); }
        if (!cand.length) return null;
        let best = cand[0], bf = firepower(simAct(b, best.a), obs);
        for (const c of cand.slice(1)) { const nf = firepower(simAct(b, c.a), obs); if (nf > bf) { best = c; bf = nf; } }
        const why = `${tag}（火力${f0.toFixed(0)}→${bf.toFixed(0)}まで許す）`;
        if (best.kind === 'pair') return opAct(obs, best.a, `${why}：${JN2[best.t]}${b[best.a.from].pips}どうしを合成`);
        if (best.t === 'growth') return opAct(obs, best.a, `${why}：ジョーカーで成長をコピー`);
        return jokerWith(obs, best.t, why);
      } finally { halfLim = O.halfLimit; leastLoss = null; }
    }
    // ウェーブ残り10秒：ナイト前は残り1秒まで待つ。それ以外は両活性なら止まり、崩れていれば戻す
    // 打つ手がないとき・待つときは null を返し、ぶつからない下の動きに進む（0.3.3）。両活性なら { stop: true }（出目上げを止める）
    function last10(obs) {
      if (knightCutNeeded(obs)) return null;   // 残り1秒まではナイト前の活性切りは何もしない
      { const r = sunPU(obs, 5, '残り10秒で活性を取る'); if (r) return r; }
      if (bothOk(obs.board)) return { stop: true };
      return restoreBoth(obs, '残り10秒');
    }
    // 中央越え：月の活性がなければ 月どうし→ロイヤルどうし→（組がなければ）召喚→ジョーカーで月をコピー→ジョーカーでロイヤルと合成。ほかの動き（出目上げ）は止める（優先度5）
    // 月の活性がなければ 月どうし→ロイヤルどうし→（組がなければ）召喚→ジョーカーで月をコピー→ジョーカーでロイヤルと合成
    function moonFix(obs, tag) {
      const b = obs.board;
      if (moonOkN(count(b, 'moon'))) return null;
      let a = pairOf(obs, 'moon'); if (a) return opAct(obs, a, `${tag}：月${b[a.from].pips}どうしを合成`);
      a = pairOf(obs, 'royal'); if (a) return opAct(obs, a, `${tag}：ロイヤル${b[a.from].pips}どうしを合成`);
      if (spOk(obs) && hasEmpty(b)) return opSummon(`${tag}：召喚`);
      a = copyOf(obs, 'moon'); if (a) return opAct(obs, a, `${tag}：ジョーカーで月をコピー`);
      return jokerWith(obs, 'royal', tag);
    }
    // ロイヤル攻撃（優先度6。0.3.12）：フラグが立っているとき
    //   先頭が中央を越えておらず、SPが召喚7回分以上あれば、個数が奇数の出目のロイヤルをジョーカーでコピー（出目の高いものから）
    //   ロイヤルどうしを出目の高いものから合成して打つ（位置・SPに関係なく）
    function royalFlagOn(obs) {
      if (typeof O.royalFlag === 'function') return !!O.royalFlag(obs);
      if (O.royalFlag === 'auto') return !!royalFlagAuto(obs);
      return !!O.royalFlag;
    }
    // ---- ロイヤル攻撃フラグ（0.3.13）：相手のデッキで対面を決め、相手の盤面を見る ----
    const OPP_TYPES = new Set(((ctx.info && ctx.info.opponentDeck) || []).map(d => d.type));
    const oppHas = (...ts) => ts.every(t => OPP_TYPES.has(t));
    const MATCHUP = oppHas('moon', 'sun') ? 'moonsun' : oppHas('typhoon', 'hell', 'nuke') ? 'nuke' : oppHas('combo') ? 'combo' : oppHas('moon') ? 'moon' : null;
    const TRACK = (ctx.info && ctx.info.trackLength) || 12;
    function royalFlagAuto(obs) {
      const op = obs.opponent; if (!op || !op.board || !MATCHUP) return false;
      const ob = op.board, field = op.field;
      const oc = t => ob.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
      const oHas = f => ob.some((d, i) => d && f(d, i));
      const oppStar = oHas(d => d.type === 'moon' && d.pips === 7);
      if (MATCHUP === 'moonsun') {
        // 相手の先頭が2角を越えて相手の太陽が活性している（太陽1・4・7個）／相手に月の星がある
        const ofront = op.front ? op.front.progress * TRACK : 0;
        return (ofront >= O.corner2 && [1, 4, 7].includes(oc('sun'))) || oppStar;
      }
      if (MATCHUP === 'moon') return oppStar;
      if (MATCHUP === 'nuke') {
        if (field === 'blessing') return oc('nuke') >= 10 || oHas(d => d.type === 'hell' && d.pips >= 2);
        return oc('nuke') >= 8;
      }
      if (MATCHUP === 'combo') {
        const scope2 = oHas(d => d.type === 'scope' && d.pips >= 2);
        if (field === 'blessing') return (oc('combo') >= 13 && scope2) || (obs.wave >= 6 && scope2);
        // 出目2以上のコンボと隣接している出目2以上のスコープが1個でもある
        const scopeNextCombo = oHas((d, i) => d.type === 'scope' && d.pips >= 2 && NB[i].some(j => ob[j] && ob[j].type === 'combo' && ob[j].pips >= 2));
        if (oc('combo') >= 8 && scopeNextCombo) return true;
        // 楽園：W8以降、クリマス（会心マス）に出目5以上のコンボがある
        if (field === 'paradise' && obs.wave >= 8) {
          const cells = ((op.fieldInfo && op.fieldInfo.paradise) || []).map(p => p.cell);
          if (cells.some(c => ob[c] && ob[c].type === 'combo' && ob[c].pips >= 5)) return true;
        }
        return false;
      }
      return false;
    }
    function royalAttack(obs) {
      if (!royalFlagOn(obs) || noRoyal) return null;   // ロイヤルの合成を禁止している間はロイヤル攻撃もしない（0.3.18）
      const b = obs.board, tag = 'ロイヤル攻撃';
      const front = obs.front ? obs.front.pos : 0;
      if (front < O.center && obs.sp >= costN(obs.summonCost, O.royalCopySummons)) {
        const cnt = {}; b.forEach(d => { if (d && d.type === 'royal') cnt[d.pips] = (cnt[d.pips] || 0) + 1; });
        const odd = Object.keys(cnt).map(Number).filter(p => cnt[p] % 2 === 1).sort((x, y) => y - x);
        for (const p of odd) {
          const a = copyOf(obs, 'royal', x => b[x.to].pips === p);
          if (a) return opAct(obs, a, `${tag}：ジョーカーでロイヤル${p}をコピー（${cnt[p]}個→${cnt[p] + 1}個）`);
        }
      }
      highFirst = true;
      try { const a = pairOf(obs, 'royal'); if (a) return opAct(obs, a, `${tag}：ロイヤル${b[a.from].pips}どうしを合成して打つ`); }
      finally { highFirst = false; }
      // ロイヤルがなければ、合成でロイヤルを狙う（0.3.15）：召喚（0.3.17）→（太陽5個以上なら）太陽どうし→月どうし→ジョーカーで月と合成→ジョーカーで太陽と合成
      //   ロイヤルが1個以上あってペアがないときは、出目上げが動かないときだけ狙う（0.3.20。royalPairHunt）
      return count(b, 'royal') === 0 ? royalAim(obs, `${tag}（ロイヤルを狙う）`) : null;
    }
    // ロイヤルを狙う手順（0.3.15・0.3.17）
    //   keep：召喚したあとも残りの召喚がこの回数分以上あるときだけ召喚する（0.3.21。省略なら制限なし）
    function royalAim(obs, t2, keep) {
      const b = obs.board;
      {
        let a = null;
        const keepOk2 = keep == null || obs.sp - obs.summonCost >= costN(obs.summonCost + 10, keep);
        if (spOk(obs) && hasEmpty(b) && keepOk2) return opSummon(`${t2}：召喚`);   // 0.3.17
        if (keep != null && obs.sp < costN(obs.summonCost, keep)) return null;   // 合成・ジョーカーの手も、残りの召喚が keep 回分以上あるときだけ（0.3.22）
        if (count(b, 'sun') >= 5) { a = pairOf(obs, 'sun'); if (a) return opAct(obs, a, `${t2}：太陽${b[a.from].pips}どうしを合成`); }
        a = pairOf(obs, 'moon'); if (a) return opAct(obs, a, `${t2}：月${b[a.from].pips}どうしを合成`);
        return jokerWith(obs, 'moon', t2) || jokerWith(obs, 'sun', t2);
      }
    }
    // ロイヤルが1個以上あってペアがないとき、ペアができるまでロイヤルを狙う（0.3.20：出目上げが動かないときだけ）
    function royalPairHunt(obs) {
      if (!royalFlagOn(obs) || noRoyal || S.huntLock) return null;   // 中央越えで両活性を取ったあと、先頭が下がるまでは狙わない（0.3.22）
      const b = obs.board, n = count(b, 'royal');
      if (n === 0 || pairOf(obs, 'royal')) return null;
      return royalAim(obs, `ロイヤル攻撃（出目上げが動かないので、ロイヤルのペアを狙う。いま${n}個）`, O.pairHuntKeep);
    }
    function centerW3(obs) {
      return moonFix(obs, '中央越え') || idle('中央越え：止める');
    }
    // 太陽が消えた（優先度4）：3個以下ならロイヤルどうし→月どうし→召喚、5個以上なら太陽どうし→（先頭が1角越えなら）ジョーカーで太陽と合成
    function sunLostW3(obs) {
      const b = obs.board, sc = count(b, 'sun');
      if (sunOkN(sc)) return null;
      let a = null;
      if (sc <= 3) {
        a = pairOf(obs, 'royal'); if (a) return opAct(obs, a, `太陽が消えた：ロイヤル${b[a.from].pips}どうしを合成`);
        a = pairOf(obs, 'moon'); if (a) return opAct(obs, a, `太陽が消えた：月${b[a.from].pips}どうしを合成`);
        if (spOk(obs) && hasEmpty(b)) return opSummon('太陽が消えた：召喚');
      } else {
        a = pairOf(obs, 'sun'); if (a) return opAct(obs, a, `太陽が消えた：太陽${b[a.from].pips}どうしを合成`);
        // 先頭が1角を越えていれば、ジョーカーで太陽を1個コピーして合成
        if (obs.front && obs.front.pos >= O.corner1) { const r = jokerWith(obs, 'sun', '太陽が消えた'); if (r) return r; }
      }
      // W8以降、月の星に太陽が隣接していなければ（月の星がないときも含む）、さらに続ける（0.3.16）
      const starSunAdj = b.some((d, i) => d && d.type === 'moon' && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === 'sun'));
      if (obs.wave < O.sunLostLongFrom || starSunAdj) return null;
      const t2 = '太陽が消えた（W8以降）';
      if (spOk(obs) && hasEmpty(b)) return opSummon(`${t2}：召喚`);
      a = pairOf(obs, 'royal'); if (a) return opAct(obs, a, `${t2}：ロイヤル${b[a.from].pips}どうしを合成`);
      a = pairOf(obs, 'moon'); if (a) return opAct(obs, a, `${t2}：月${b[a.from].pips}どうしを合成`);
      { const r = jokerWith(obs, 'royal', t2) || jokerWith(obs, 'moon', t2); if (r) return r; }
      // それでもできなければ7個を目指す：7個以下なら太陽は合成しない。月どうし→ロイヤルどうし→召喚→太陽コピー→ジョーカーでロイヤルと合成→ジョーカーで月と合成
      //   （月・ロイヤル・召喚・ジョーカーの手は上で打てなかったので、ここで新しく打てるのは太陽のコピーだけ）
      if (sc < 7) {
        a = copyOf(obs, 'sun'); if (a) return opAct(obs, a, `${t2}・7個を目指す：ジョーカーで太陽をコピー（${sc}個→${sc + 1}個）`);
      }
      return null;
    }
    // 出目上げの合成の向き：最も出目の高い月の隣→最も出目の高い太陽の隣→B2→中央→B3→左→上
    function rankPipUp(obs) {
      const b = obs.board;
      const top = t => { let bi = -1; b.forEach((d, i) => { if (d && d.type === t && (bi < 0 || d.pips > b[bi].pips)) bi = i; }); return bi; };
      const tm = top('moon'), ts = top('sun');
      const nm = new Set(tm >= 0 ? NB[tm] : []), ns = new Set(ts >= 0 ? NB[ts] : []);
      const SPOT = { 6: 2, 7: 3, 8: 4 };
      return i => { const cat = nm.has(i) ? 0 : ns.has(i) ? 1 : (SPOT[i] != null ? SPOT[i] : 5); return cat * 100 + (i % 5) * 10 + Math.floor(i / 5); };
    }
    // 月の星が出たら、星の隣にダイスを合成しに行く（0.3.9。0.3.10からは出目上げが止まっていても動く）：出目上げと同じ順で、星の隣の（太陽でない）出目4以下のダイスを使う組を先に
    function starNear(obs) {
      const b = obs.board, tag = '出目上げ';
      if (!moonStar(b)) return null;
      {
        const N = starNB(b), st = '出目上げ・月の星の隣';
        const near = c => N.has(c) && b[c] && b[c].type !== 'sun' && b[c].pips < O.starAwayPips;
        if (![...N].some(near)) return null;   // 星の隣に、作り直せるダイス（太陽でない・出目4以下）がない
        const pf = x => near(x.from) !== near(x.to);   // 片方だけが星の隣
        let a = pairOf(obs, 'moon', pf); if (a) return opAct(obs, a, `${st}：月${b[a.from].pips}どうしを合成`);
        a = pairOf(obs, 'royal', pf); if (a) return opAct(obs, a, `${st}：ロイヤル${b[a.from].pips}どうしを合成`);
        if (!S.hold && spOk(obs) && hasEmpty(b)) return opSummon(`${st}：召喚`);   // SPを貯めている間は召喚しない
        const jf = x => near(x.from) !== near(x.to);   // ジョーカーかコピー先の片方が星の隣
        const r = jokerWith(obs, 'royal', st, jf) || jokerWith(obs, 'moon', st, jf) || jokerWith(obs, 'sun', st, jf);
        if (r) return r;
      }
      return null;
    }
    // 出目上げ（aheadWaves 先の1角火力に届いていなければ。レオン前もする〔0.2.3〕）
    function pipUp(obs) {
      const b = obs.board, tag = '出目上げ';
      const f = firepower(b, obs), need = needAhead(obs);
      // SPを貯めるかどうかの判定（月の星の隣への合成の召喚にも使う）
      { const n0 = summonsLeft(obs); if (!S.hold && n0 < O.holdBelow && sunOkN(count(b, 'sun'))) S.hold = true; if (S.hold && n0 >= O.holdUntil) S.hold = false; }
      // 月の星の隣への合成は、出目上げが止まっていても動く（0.3.10）
      { const r = starNear(obs); if (r) return r; }
      if (f >= need) {
        // W5以降は、中央越えと同じ手順で月を活性させる（0.3.4）
        if (obs.wave >= 5) { const r = moonFix(obs, '火力は足りている・月の活性'); if (r) return r; }
        return idle(`${tag}：火力は足りている（F ${f.toFixed(0)}／${need.toFixed(0)}）`);
      }
      // 召喚できる回数が4回を切って太陽が活性していたら、9回分になるまで止める
      const nSum = summonsLeft(obs);
      if (!S.hold && nSum < O.holdBelow && sunOkN(count(b, 'sun'))) S.hold = true;
      if (S.hold && nSum >= O.holdUntil) S.hold = false;
      if (S.hold) return idle(`${tag}：SPを${O.holdUntil}回分まで貯める（いま${nSum}回分）`);
      if (b.some(d => { const l = growLeft(d); return l != null && l < O.growStop; })) return idle(`${tag}：成長が残り3秒なので待つ`);
      // ジョーカーのコピーで火力が3倍以上になる手
      let best = null, bf = 0;
      for (const a of copies(obs)) {
        if (b[a.from].type !== 'joker' || !keepOk(b, a)) continue;
        const nf = firepower(simAct(b, a), obs);
        if (nf > 0 && nf >= O.tripleCopy * f && nf > bf) { best = a; bf = nf; }
      }
      if (best) return opAct(obs, best, `${tag}：ジョーカーで${JN2[b[best.to].type]}をコピー（火力${f.toFixed(0)}→${bf.toFixed(0)}）`);
      // 成長があればすべてコピー
      { const a = copyOf(obs, 'growth', x => growLeft(b[x.to]) != null); if (a) return opAct(obs, a, `${tag}：ジョーカーで成長をコピー`); }
      // 月どうし→ロイヤルどうし→ジョーカーでロイヤルと合成→ジョーカーで月と合成→ジョーカーで太陽と合成
      let a = pairOf(obs, 'moon'); if (a) return opAct(obs, a, `${tag}：月${b[a.from].pips}どうしを合成`);
      a = pairOf(obs, 'royal'); if (a) return opAct(obs, a, `${tag}：ロイヤル${b[a.from].pips}どうしを合成`);
      // ジョーカーで成長以外をコピーする前に召喚
      if (spOk(obs) && hasEmpty(b)) return opSummon(`${tag}：召喚`);
      { const r = jokerWith(obs, 'royal', tag) || jokerWith(obs, 'moon', tag) || jokerWith(obs, 'sun', tag); if (r) return r; }
      // 7番目（0.3.17）：盤面にまだ成長する成長がなければ、出目の低いジョーカーどうし→（なければ）太陽どうしを合成
      if (!b.some(d => growLeft(d) != null)) {
        a = pairOf(obs, 'joker'); if (a) return opAct(obs, a, `${tag}：良い手がないのでジョーカー${b[a.from].pips}どうしを合成`);
        a = pairOf(obs, 'sun'); if (a) return opAct(obs, a, `${tag}：良い手がないので太陽${b[a.from].pips}どうしを合成`);
      }
      return idle(`${tag}：良い手なし（F ${f.toFixed(0)}／${need.toFixed(0)}）`);
    }

    // そのウェーブを生き残る火力がない（優先度2）：召喚→ロイヤルどうし→月どうし→ジョーカーでロイヤル→ジョーカーで月→ジョーカーどうし（どれも出目の高いものから）
    function survive(obs) {
      const b = obs.board, tag = '生き残る火力なし';
      if (spOk(obs) && hasEmpty(b)) return opSummon(`${tag}：召喚`);
      let a = pairOf(obs, 'royal'); if (a) return opAct(obs, a, `${tag}：ロイヤル${b[a.from].pips}どうしを合成`);
      a = pairOf(obs, 'moon'); if (a) return opAct(obs, a, `${tag}：月${b[a.from].pips}どうしを合成`);
      return jokerWith(obs, 'royal', tag) || jokerWith(obs, 'moon', tag)
        || ((a = pairOf(obs, 'joker')) ? opAct(obs, a, `${tag}：ジョーカーどうしを合成`) : null);
    }
    function laterWaves(obs) {
      const b = obs.board;
      const front = obs.front ? obs.front.pos : 0;
      const inWave = obs.phase === 'wave';
      const fight = inWave || obs.phase === 'boss' || obs.phase === 'cleanup';
      if (!fight) return idle(`W${obs.wave}：待つ`);
      curRank = rankPipUp(obs);   // W3以降はすべての合成で出目上げの向き（0.3.7）
      // 「ペアを狙う」の止め（0.3.22）：先頭が中央を越えて両活性を取ったら止め、先頭が1角と入口の間まで下がったら再開
      if (!S.huntLock && front >= O.center && bothOk(b)) S.huntLock = true;
      else if (S.huntLock && front <= O.pairHuntResume) S.huntLock = false;
      starMode = moonStar(b);     // 月の星が出たあとの向き（0.3.9）
      // 月太陽対面・W6以降で相手にこのウェーブを生き残る火力がない（0.3.18）
      noRoyal = false;
      if (MATCHUP === 'moonsun' && obs.wave >= O.oppWeakFrom && obs.phase === 'wave') {
        const of = oppFirepower(obs);
        if (of != null && of < needDead(obs)) {
          if (!OPP_TYPES.has('shield') && !OPP_TYPES.has('blizzard')) {
            if (firepower(b, obs) >= needDead(obs) && bothOk(b)) return idle(`相手に生き残る火力なし（相手F ${of.toFixed(0)}）：こちらは生き残れて両活性なので、すべての動きを止める`);
          } else if (O.oppWeakNoRoyal && firepower(b, obs) >= needAt(obs, obs.wave + O.oppWeakAhead)) noRoyal = true;   // 優先度3：ロイヤルの合成を禁止
        }
      }
      // ナイト前に活性を切ったあと（0.3.14）：ナイトのスキル（1回目）が来るまで、優先度2以外は動かさない
      if (S.knightHold) {
        const B = obs.boss;
        const done = obs.wave !== S.knightHold || (obs.phase === 'boss' && B && (B.type !== 'knight' || B.cast >= 1)) || obs.phase === 'cleanup';
        if (done) S.knightHold = 0;
        else {
          const r = moonPU(obs); if (r) return r;
          const front0 = obs.front ? obs.front.pos : 0;
          if (!bothOk(b) && front0 >= O.corner2) { const a = oneMoveBoth(obs); if (a) return opAct(obs, a, '2角越え：ジョーカーで' + JN2[b[a.to].type] + 'をコピーして両活性（ナイト待ちより優先）'); }
          if (obs.phase === 'wave' && firepower(b, obs) < needDead(obs)) { highFirst = true; try { const r2 = survive(obs); if (r2) return r2; } finally { highFirst = false; } }
          return idle('ナイト待ち：活性を切ったまま、スキルを待つ');
        }
      }
      // コピーした組の合成（ジョーカーで〇〇と合成の2手目）
      { const r = pendMerge(obs); if (r) return r; }
      { const r = moonPU(obs); if (r) return r; }
      // 月の星が出たら（0.3.30）：星の隣に太陽がいなければ星の隣にダイスを合成しに行く手を先に。両活性でなければすぐに一手で両活性
      if (O.starFirst && moonStar(b)) {
        const starSun = b.some((d, i) => d && d.type === 'sun' && NB[i].some(j => b[j] && b[j].type === 'moon' && b[j].pips === 7));
        if (!starSun) { noHalf = true; try { const r = starNear(obs); if (r) { r.note = '月の星を優先：' + r.note; return r; } } finally { noHalf = false; } }
        if (!bothOk(b)) { const a = oneMoveBoth(obs); if (a) return opAct(obs, a, `月の星：ジョーカーで${JN2[b[a.to].type]}をコピーしてすぐ両活性`); }
      }
      const tl = obs.timeLeft;
      const lastSec = obs.wave >= O.last10LateFrom ? O.last10Late : O.last10;   // W7以降は残り15秒から（0.3.9）
      const in10 = inWave && tl != null && tl <= lastSec;
      const knight10 = in10 && knightCutNeeded(obs);
      // 一手で両活性（優先度2）：2角越え、または残り10秒（ナイト前の活性切りのときを除く）で両活性でないとき
      if (!bothOk(b) && (front >= O.corner2 || (in10 && !knight10))) {
        noHalf = in10 && front < O.corner2;   // 残り10秒の手は火力の半減を禁止（2角越えは禁止なし）
        try { const a = oneMoveBoth(obs); if (a) return opAct(obs, a, `${front >= O.corner2 ? '2角越え' : '残り10秒'}：ジョーカーで${JN2[b[a.to].type]}をコピーして両活性`); }
        finally { noHalf = false; }
      }
      // そのウェーブを生き残る火力がない（優先度2。雑魚ウェーブ）
      if (inWave) {
        const f = firepower(b, obs), nd = needDead(obs);
        if (f < nd) {
          highFirst = true; const nr0 = noRoyal; noRoyal = false;   // 優先度2はロイヤルの合成の禁止（優先度3）より強い
          try { const r = survive(obs); if (r) return r; } finally { highFirst = false; noRoyal = nr0; }
        }
      }
      // ウェーブ残り10秒（優先度3）。ナイト前は残り1秒で活性を切る
      let stop10 = false;
      if (in10) {
        noHalf = true;
        let r = null;
        const cutting = tl <= O.knightCut && knight10;
        try { r = cutting ? knightCut(obs) : last10(obs); } finally { noHalf = false; }
        // 活性を切る手を出したら、ナイトのスキルまで切ったままにする（0.3.14）
        if (cutting && r && r.ops && r.ops.length && !bothOk(r.ops[0].op === 'act' ? simAct(b, obs.legal.acts.find(x => x.from === r.ops[0].from && x.to === r.ops[0].to) || { result: 'merge', from: r.ops[0].from, to: r.ops[0].to }) : b)) S.knightHold = obs.wave;
        if (cutting && !(r && r.ops && r.ops.length) && !bothOk(b)) S.knightHold = obs.wave;   // もう切れている
        if (r && r.ops && r.ops.length) return r;
        if (r && r.stop) stop10 = true;
      }
      // 太陽が消えた（優先度4。中央越えでは止められない）
      { noHalf = true; try { const r = sunLostW3(obs); if (r) return r; } finally { noHalf = false; } }
      // 2角越えの残りの手順（番号なし）
      if (front >= O.corner2) { const r = corner2W3(obs); if (r) return r; }
      // 中央越え（優先度5）
      // 中央越えの月の手当て（番号なし）
      if (front >= O.center) { noHalf = true; try { const r = moonFix(obs, '中央越え'); if (r) return r; } finally { noHalf = false; } }
      // ロイヤル攻撃（優先度6。中央越え・残り10秒の「止める」は出目上げだけを止めるので、ここは止めない）
      { noHalf = true; try { const r = royalAttack(obs); if (r) return r; } finally { noHalf = false; } }
      // 中央越え：出目上げを止める（優先度5）
      if (front >= O.center) return idle('中央越え：止める');
      if (!inWave) return idle(`W${obs.wave}：ボス`);
      // 残り10秒で両活性なら出目上げは止める（ここだけがぶつかる）
      if (stop10) return idle('残り10秒：両活性なので止める');
      // 出目上げ
      // 出目上げが動かなければ（打つ手がなければ）、ロイヤルのペアを狙う（0.3.20）
      noHalf = true;
      try {
        const r = pipUp(obs);
        if (r && r.ops && r.ops.length) return r;
        return royalPairHunt(obs) || r;
      } finally { noHalf = false; }
    }

    function decideInner(obs) {
      if (obs.over) return null;
      if (obs.wave !== S.wave) { S.wave = obs.wave; S.passed = false; S.aim4 = false; }
      if (obs.wave <= 2) { curRank = rankW12; starMode = false; return earlyWaves(obs); }
      setKeepJoker(obs, obs.wave >= O.keepJokerFrom);
      return laterWaves(obs);
    }

    // ======================================================================
    // 暗殺対面（0.3.13）：月太陽AI（moonsun_ai.js 2026-11-17版）の暗殺対面の動きをそのまま移したもの。
    //   相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがすべてあれば、通常の動きは使わずこの動きだけにする。
    //   リミッター解除：判断・操作の速さを asnSpeed（0.1秒）にする（limits で設定）
    // ======================================================================
    const ASN = !!(O.asnMode && rrIsAsn(ctx.info));
    const A_SUN_ALL = (INFO.sun && Array.isArray(INFO.sun.activeCounts) && INFO.sun.activeCounts.length) ? INFO.sun.activeCounts.slice() : [1, 4, 7];
    const A_SUN_OK = A_SUN_ALL.filter(n => n !== 1);   // 月太陽AIの sunOneActive: false
    const A_DECK = ctx.info.deck.map(d => d.type);
    const A_S = { asnDone: new Map(), idle: null };
    const aDist = (c, set) => Math.min(...set.map(x => Math.abs(c - x)));
    const aClone = b => b.map(d => (d ? Object.assign({}, d) : null));
    const aEngineActive = (b, type) => { const d = b.find(x => x && x.type === type); return d && typeof d.active === 'boolean' ? d.active : null; };
    function aSunActive(b) { const sc = count(b, 'sun'), ea = aEngineActive(b, 'sun'); if (ea == null) return A_SUN_OK.includes(sc); return ea && sc !== 1; }
    const aStarJokerOk = (b, a) => !(b[a.from] && b[a.from].type === 'joker' && b[a.from].pips === 7 && b[a.to] && !['sun', 'moon'].includes(b[a.to].type));
    const aCopyCands = obs => obs.legal.acts.filter(a => a.result === 'copy' && aStarJokerOk(obs.board, a));
    const aOpAct = (a, obs, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result }], more: true, note });
    const aFix = r => { if (r) r.dirFixed = true; return r; };
    const A_CORNERS = new Set([0, 4, 10, 14]);
    const aCellRank = i => { const r = Math.floor(i / 5), c = i % 5; return (r === 1 && c >= 1 && c <= 3 ? 0 : A_CORNERS.has(i) ? 2 : 1) * 100 + c * 10 + r; };
    function aApplyCopy(b, a) { const nb = aClone(b); nb[a.from] = { type: b[a.to].type, pips: b[a.from].pips }; return nb; }
    function aDistMerge(b, a, f) {
      let e = 0, p0 = 0;
      for (const t of A_DECK) { const nb = aClone(b); nb[a.from] = null; nb[a.to] = { type: t, pips: b[a.to].pips + 1 }; const v = f(nb); e += v; if (v === 0) p0++; }
      return { e: e / A_DECK.length, p0: p0 / A_DECK.length };
    }
    const aJokerPair = (b, a) => b[a.from] && b[a.from].type === 'joker' && b[a.to] && b[a.to].type === 'joker';
    function aIdle(reason) { if (A_S.idle === reason) return null; A_S.idle = reason; return { ops: [], note: reason }; }
    function asnSunOn(obs) { const b = obs.board; if (count(b, 'sun') === 1) return false; return aSunActive(b); }   // asnSunOneEarly: false
    const A_SUN_GOAL = A_SUN_OK.filter(n => n > 1).length ? A_SUN_OK.filter(n => n > 1) : [4];
    const asnDist = nb => { const c = count(nb, 'sun'); return A_SUN_OK.includes(c) ? 0 : aDist(c, A_SUN_GOAL); };
    const hasBounty = d => !!(d && d.bounty > 0);
    function asnDodge(obs, cell, late, sunOn) {
      const b = obs.board, d = b[cell], sc = count(b, 'sun');
      if (!d || d.type === 'sun') return null;
      if (d.type === 'joker') {
        const cps = aCopyCands(obs).filter(a => a.from === cell);
        const pick = f => cps.filter(f).sort((x, y) => b[y.to].pips - b[x.to].pips || x.to - y.to)[0] || null;
        const isT = (a, t) => b[a.to].type === t;
        let a = null;
        if (sc === 2 || sc === 3) a = pick(x => isT(x, 'sun'));
        else if (sc === 1 || sc === 4) a = pick(x => !isT(x, 'moon') && !isT(x, 'sun')) || (sc === 1 ? pick(x => isT(x, 'sun')) : null);
        else a = (A_SUN_OK.includes(sc + 1) ? pick(x => isT(x, 'sun')) : null) || pick(x => !isT(x, 'moon') && !isT(x, 'sun')) || pick(x => !isT(x, 'moon'));
        if (a) return aFix(aOpAct(a, obs, `暗殺対面：ジョーカーに暗殺。${JN2[b[a.to].type] || b[a.to].type}${b[a.to].pips}をコピーして避ける（太陽${sc}個）`));
        const m = obs.legal.acts.find(x => x.from === cell && x.result === 'merge');
        return m ? aFix(aOpAct(m, obs, '暗殺対面：ジョーカーに暗殺。ジョーカーどうしを合成して避ける')) : null;
      }
      let ok;
      if (!late) ok = obs.sp >= costN(obs.summonCost, 2) || b.some(j => j && j.type === 'joker' && b.some(s => s && s.type === 'sun' && s.pips === j.pips));
      else ok = !sunOn;
      if (!ok) return null;
      const cand = obs.legal.acts.filter(x => x.from === cell && x.result === 'merge' && b[x.to].type === d.type && (late || !hasBounty(b[x.to])))
        .sort((x, y) => aCellRank(x.to) - aCellRank(y.to));
      return cand.length ? aFix(aOpAct(cand[0], obs, `暗殺対面：${JN2[d.type] || d.type}${d.pips}に暗殺。同じ種類へ合成して避ける${late ? '（懸賞金の縛りなし）' : ''}`)) : null;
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
        if (A_S.asnDone.has(key) && A_S.asnDone.get(key) !== d.id) continue;
        const r = asnDodge(obs, cell, late, sunOn);
        if (r) { A_S.asnDone.set(key, d.id); return r; }
      }
      // 2. 太陽が活性していれば止める
      if (sunOn) return aIdle('暗殺対面：太陽が活性しているので止める');
      // 3. 召喚して活性を狙う
      if (obs.legal.summon) return opSummon('暗殺対面：太陽が活性していないので召喚');
      // 4. 召喚できない：ジョーカーで太陽をコピー → ジョーカー・成長以外のダイスどうしを合成
      const oppAsn = !!(obs.opponent && obs.opponent.board && obs.opponent.board.some(x => x && x.type === 'assassin'));
      const freeOk = i => late || !hasBounty(b[i]);
      const cur = asnDist(b);
      if (late || !oppAsn) {
        let bc = null;
        for (const a of aCopyCands(obs)) {
          if (b[a.from].type !== 'joker' || b[a.to].type !== 'sun' || !freeOk(a.from)) continue;
          const v = asnDist(aApplyCopy(b, a));
          if (v < cur && (!bc || v < bc.v || (v === bc.v && b[a.from].pips < b[bc.a.from].pips))) bc = { a, v };
        }
        if (bc) return aOpAct(bc.a, obs, `暗殺対面：ジョーカー${b[bc.a.from].pips}で太陽をコピー${late ? '（2つ目の角を越えた）' : ''}`);
        let bm = null;
        for (const a of obs.legal.acts) {
          if (a.result !== 'merge' || !freeOk(a.from) || !freeOk(a.to)) continue;
          const t = b[a.from].type;
          if (t === 'joker' || t === 'growth' || b[a.to].type === 'joker' || b[a.to].type === 'growth') continue;
          const r = aDistMerge(b, a, asnDist);
          if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
          const sc = r.e - r.p0;
          if (!bm || sc < bm.sc - 1e-9 || (Math.abs(sc - bm.sc) < 1e-9 && b[a.to].pips < b[bm.a.to].pips)) bm = { a, sc };
        }
        if (bm) return aOpAct(bm.a, obs, `暗殺対面：${JN2[b[bm.a.to].type] || b[bm.a.to].type}${b[bm.a.to].pips}どうしを合成して太陽を狙う${late ? '（2つ目の角を越えた）' : ''}`);
      }
      if (late) {
        let bf = null;
        for (const a of aCopyCands(obs)) {
          if (b[a.from].type !== 'joker') continue;
          const t = b[a.to].type; if (t === 'growth' || t === 'moon') continue;
          const r = aDistMerge(aApplyCopy(b, a), { from: a.from, to: a.to }, asnDist);
          if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
          if (!bf || r.e - r.p0 < bf.sc) bf = { a, sc: r.e - r.p0 };
        }
        if (bf) return aOpAct(bf.a, obs, `暗殺対面：ジョーカーで${JN2[b[bf.a.to].type] || b[bf.a.to].type}${b[bf.a.to].pips}をコピーして合成の組を作る`);
        const jj = obs.legal.acts.find(a => a.result === 'merge' && aJokerPair(b, a));
        if (jj) return aOpAct(jj, obs, '暗殺対面：ジョーカーどうしを合成して太陽を狙う');
      }
      return aIdle(late ? '暗殺対面：活性の手がない' : oppAsn ? '暗殺対面：召喚できない（相手の盤面に暗殺があるので動かない）' : '暗殺対面：召喚できない（打つ手なし）');
    }
    // 月太陽AIと同じ合成の向き（向きに目的がない合成：真ん中の列の中央3マス → 4隅以外 → 4隅。同じなら左、次に上）
    function asnDecideDir(obs) {
      const r = asnDecide(obs);
      if (r && r.ops && r.ops.length && r.ops[0].op === 'act' && r.ops[0].expect === 'merge' && !r.dirFixed) {
        const op = r.ops[0];
        const rev = obs.legal.acts.find(x => x.result === 'merge' && x.from === op.to && x.to === op.from);
        if (rev && aCellRank(op.from) < aCellRank(op.to)) r.ops[0] = Object.assign({}, op, { from: op.to, to: op.from, fromId: op.toId, toId: op.fromId });
      }
      if (r && r.ops && r.ops.length) A_S.idle = null;
      return r;
    }

    return {
      decide(obs) {
        if (ASN) return asnDecideDir(obs);   // 暗殺対面：通常の動きは使わない
        // ライフが少ないときのナイトの変換（0.3.31）：変換を受けたら（ボスのスキルの回数が増え、盤面のダイスがすべて新しくなった）、
        //   そのナイト戦が終わるまで、先頭（ボス）が2角を越えているものとして判断する
        if (O.knightLowLife) {
          const B = obs.boss, ids = obs.board.filter(Boolean).map(d => d.id);
          const kn = (obs.phase === 'boss' || obs.phase === 'cleanup') && obs.bossType === 'knight';
          if (!kn) S.klPanic = false;
          else if (B && B.type === 'knight' && S.klCast != null && B.cast > S.klCast && ids.length && !ids.some(id => S.klIds.has(id)) && obs.life <= O.knightLowLife) {
            if (!S.klPanic) ctx.log(`W${obs.wave} ナイトの変換を受けた（ライフ${obs.life}）：ナイト戦が終わるまで2角越えとして動く`);
            S.klPanic = true;
          }
          S.klCast = B && B.type === 'knight' ? B.cast : null; S.klIds = new Set(ids);
          if (S.klPanic) {
            const f = obs.front ? Object.assign({}, obs.front, { pos: Math.max(obs.front.pos, O.corner2) }) : { pos: O.corner2 };
            obs = Object.assign({}, obs, { front: f });
          }
        }
        const pend0 = S.pend;
        const r = decideInner(obs);
        // 重ねる操作がまだできない（前の操作の待ち）ときは、次の判断でやり直す
        if (r && r.ops && r.ops.length && r.ops[0].op === 'act' && obs.control && obs.control.actReadyIn > 1e-9) { S.pend = pend0; return null; }
        if (r && r.ops && r.ops.length) idleNote = null;
        return r;
      },
    };
  },
});
})();

})(CAP);

// ======== 土台：月太陽テレポAI（インコマン式）1.7.0（moonsun_tele_incoman_ai1.7.0.js）。本文はそのまま ========
(function (RD) {
// 月太陽テレポAI（インコマン式）1.7.0（1.5.10 に対面の定義を足した）  RD.defineAgent('moonsun_tele_incoman', ...)
// デッキ前提：月・太陽・テレポート・成長・ジョーカー。月太陽の部分は月太陽AI（moonsun_ai.js 2026-11-17）の写し（暗殺対面は省略）
// ファイル全体を (() => { … })(); で包んである（ほかのAIファイルと名前がぶつからないように）
//
// インコマン氏の資料（配信のメモ・指南書）に沿った、テレポートの扱い（1.1.0）
//   活性：常に活性させない。次のどれかのときだけ活性を立て直す（それ以外は無理に解きもしない）（teleNeedAct）
//     ・先頭の敵（ボス以外）が2つ目の角（dangerLine）を越えた
//     ・通路の格納できる雑魚の数が、テレポートの空き（上限−格納数の合計）を超えた
//     ・次のボスがレオンで、ウェーブの残り activateLeft 秒以下（レオンは能力の前に倒したい）
//     （中ボスは、雑魚が格納されて通路が空いていれば、太陽が撃ち続けて倒せるので、活性の条件にしない）
//     ボス戦・ボス後の残りは月太陽AIのまま（活性を立て直してボスを倒す）
//   成長：月太陽AIと同じに成長のリレー（コピー）をする
//   送り（格納した敵の使い方）：
//     ・ナイト・マジシャンのウェーブ：送らない（自爆。能力で自陣に出して、自分のSPにする）。格納があればナイトは受ける
//       ただし格納が selfMax（25）体を超えていれば、超えた分はボス前に送る（自陣に出る数が多すぎると処理しきれない。試験で決めた）
//       （シミュレータのIIIIIIIIII〔ハッキング〕はテレポートの格納を出さないので、自爆の対象にしていない）
//     ・レオンのウェーブ：ボス前の送り（ウェーブ終了直前に、送りきるのに要る時間を見て合成）
//     ・ほかのボス：持ち越す。ただしテレポートの空きが fullFree 以下（格納が終わっている）ならボス前の送り
//     ・格納の入ったテレポートは、送り以外では合成しない
//   テレポートのPU：盤面にテレポートが2個以上あれば Lv3 まで。次のボスがレオンなら Lv2 で止める（召喚5回分のSPは残す）
//   速度：判断・重ねる操作・召喚・ドラッグを aiSpeed 秒
// 1.2.0（ユーザー指定）
//   テレポートづくり：空のテレポートどうしも合成しない（テレポートどうしの合成は送りのときだけ）。
//     出目上げの中で、守りでないジョーカーでテレポートをコピーする（成長のコピーの次）
//   活性の消し方：毎ウェーブ、始めから出目上げとテレポートづくりをする（それに伴って活性は勝手に切れる）。
//     出目上げ・テレポートづくりが止まったのに活性していて、盤面が埋まっていれば、
//       序盤（cutSunUntil ウェーブまで）：守りでない太陽どうしを合成して活性を切る
//       それ以降：使わない（守りでない）月どうしを合成して活性を切る（なければ無理に切らない）
//     SPを使う・空きを埋める・守りの太陽や月を潰す、といった無理はしない
// 1.3.0（ユーザー指定）
//   ・（1.4.0で変更）W1は太陽が1個出るまで召喚して貯める。2つ目の角（w1GoLine）・残り w1GoLeft（35）秒・太陽の活性が切れた、のどれかで盤面を広げ始める（以後そのウェーブは広げる）
//   ・W3までの「SPに余裕がないので動かさない」をやめる（W2の召喚3回分の待ち w2Spare 0、出目上げの召喚10回分の待ちはW4から startWave 4）
//   ・1W成長連鎖（growthChain）：W1（盤面を広げ始めた後）、盤面の成長が成長するまで残り chainLeft（3）秒になったら、
//     ほかに成長がなければ（成長しそうなものを除く）、次の成長を作る。成長が出たら止める
//       成長の出目が1：ダイスを召喚 → 召喚できなければ出目1のジョーカーで成長をコピー
//       成長の出目が2以上：出目−1の太陽どうし → 月どうしを合成（新しいダイスが成長になるのを狙う）→ なければ同じ出目のジョーカーで成長をコピー
//     （1.4.1）ジョーカーで成長をコピーするのは、残り3秒の窓で召喚（出目2以上は合成）を試しても成長が出なかったときだけ。
//       召喚は窓の中で続け、召喚できなくなった（盤面が埋まった・SPがない）か、成長まで残り chainCopyAt 秒を切ったらコピーする。
//       W1（chainWaves まで）は、ほかの判断（W1〜2の成長コピー・出目上げの成長コピーなど）でジョーカーで成長をコピーしない
// 1.5.0（ユーザー指定）
//   ・テレポートのPU：成長の連鎖が途切れた（盤面に成長がない）とき、盤面のテレポートの総出目が telePuPips（3）以上なら Lv2、
//     telePuPips3（6）以上なら Lv3 まで（次のボスがレオンなら Lv2 まで）。SPは残さない（PUできるだけあれば上げる）
//   ・活性を切る（W2以降の通常ウェーブ。出目上げで打つ手がないのに太陽が活性しているとき）：
//     守りでない太陽どうし → 守りでない月どうし を合成 → それでも切れなければ召喚（空きがあれば）
//     （W(cutSunUntil+1) 以降は守りでない月どうしだけ。無理に切らない）。盤面が埋まっていなくても行う
//   ・テレポートを出す：テレポートが teleMin（3）個未満で、守りでないジョーカーでコピーできるテレポートもないとき、
//     守りでないダイスどうし（テレポート・成長以外。出目の低い組から）を合成してテレポートを狙う
// 1.5.1（ユーザー指定）
//   ・ウェーブ終盤の送り（ナイト・マジシャン・レオン以外のボス）：盤面全体の空きではなく、テレポートごとの残りの格納数で決める。
//     残りの格納数が nearFull（3）を切ったテレポートを送る。組む相手は、残りの格納数が pairFull（5）を切った同じ出目のテレポートでもよい。
//     相手がいなければジョーカーでコピーして作る（従来どおり）
//   ・レオン（全部送る）・ナイト／マジシャン（自爆、25体を超える分は送る）は従来どおり
// 1.5.9（不具合の修正）W1の始めにジョーカーで太陽をコピーしていた。原因は活性の条件「通路の雑魚がテレポートの空きより多い」で、
//   W1の始めはテレポートがなく空きが0なので、雑魚が1体でも出ると活性が要ると判断し、太陽4個にそろえにいっていた。
//   W1（fullFromWave より前）はこの条件を使わない（W1は「太陽1個で貯めて、2つ目の角・残り35秒・活性切れで広げる」のまま）
// 1.5.10（ユーザー指定）太陽1個も活性と認識する（すべてのウェーブ・場面。sunOneActive: true）
// 1.7.0（ユーザー指定）対面の定義。相手のデッキ（ctx.info.opponentDeck）で決める。上から順に、最初に当てはまったもの（matchup で固定もできる）
//   ・スココン対面（コンボ入り）：これまでの動き（1.5.10）をすべてのウェーブで
//   ・核対面（核入り）：スココン対面の動き＋相手のボスがスライムのとき、相手のスライムが相手のレーンの1つ目の角（slimeCorner 3.5）を
//     越えたら、格納の入ったテレポートを slimeGap（2）秒おきに送る（越えた後はそのボスの間ずっと。相方がいなければジョーカーでコピーして作る）
//     （コンボと核の両方が入っていれば、スココン対面の動き＋スライムの送り）
//   ・暗殺対面（暗殺入り）：通常の月太陽AIに入っている暗殺対面の動き（操作・判断の速さは asnSpeed 0.1秒）
//   ・陰陽対面（陰陽入り）：通常の月太陽AIの動き。ただし出目 yyPips（3）以上のテレポートの組（同じ出目2個）ができたら、
//     危ないとき（ボス以外の敵が2つ目の角を越えた）以外は合成に使わず守り、ボスのナイトの出現演出が終わるところ
//     （残り yyIntroLead 0.4秒。間に合わなければスキルの前）でその組を合成して送る（格納が入っているときだけ）
//   ・炎フロー対面（炎とフローの両方入り）：通常の月太陽AIの動き
//   ・ノーマル対面（上のどれでもない）：W(normalFromWave−1)＝W5まではスココン対面と同じ動き。W6からは通常の月太陽AIの動き。
//     ただしボスがナイト・レオンのウェーブは、ボス前の送りの時間になったら、格納の入ったテレポートを合成できる組（ジョーカーのコピーは使わない）で送る
//   通常の月太陽AI＝プロジェクトの moonsun_ai.js（2026-11-17版）を既定の設定のまま中に写したもの（登録はしない）。途中で切り替えるときは、それまでの試合の記録は持たない
(() => {
'use strict';

const MS_ASN_DECK = ['bounty', 'assassin', 'sacrifice', 'adaptive', 'joker'];
function msIsAsn(info) {
  const od = info && info.opponentDeck; if (!od) return false;
  const ts = new Set(od.map(d => d.type));
  return MS_ASN_DECK.every(t => ts.has(t));
}


// ---- 対面の判定 ----
function msTeleMatchup(info, o) {
  if (o && o.matchup && o.matchup !== 'auto') return o.matchup;
  const od = info && info.opponentDeck; if (!od) return 'normal';
  const ts = new Set(od.map(d => d.type));
  if (ts.has('combo')) return ts.has('nuke') ? 'combonuke' : 'scocon';
  if (ts.has('nuke')) return 'nuke';
  if (ts.has('assassin')) return 'asn';
  if (ts.has('yinyang')) return 'yinyang';
  if (ts.has('fire') && ts.has('flow')) return 'fireflow';
  return 'normal';
}

const MS_NORMAL = (() => { let def = null; (function (RD) {
// 月太陽AI（AI API v1）  RD.defineAgent('moonsun', ...)  — プロジェクトの moonsun_ai.js（2026-11-17版）の写し（冒頭の改訂履歴の説明は省略）
// 暗殺対面（asnDecide）も入っている。asnForce: true なら相手のデッキの判定を飛ばして暗殺対面の動きにする

const MS_ASN_DECK = ['bounty', 'assassin', 'sacrifice', 'adaptive', 'joker'];
function msIsAsn(info) {
  const od = info && info.opponentDeck; if (!od) return false;
  const ts = new Set(od.map(d => d.type));
  return MS_ASN_DECK.every(t => ts.has(t));
}

RD.defineAgent('moonsun', {
  name: '月太陽',
  desc: '月太陽の組み立て手順に沿うルールベースAI（たたき台）',
  limits: (o, info) => (o.asnMode && o.asnSpeed && msIsAsn(info)) ? { interval: o.asnSpeed, actInterval: o.asnSpeed, summonInterval: o.asnSpeed, dragTime: o.asnSpeed } : null,
  options: {
    prepLine: 6.0, earlyLine: 8.5, corner1: 3.5, w1GoLeft: 55, w2Spare: 3, tsumiLimit: 4, horizon: 10,
    leonIdleKill: 2.0, knightEatKill: 3.0, puReserve: 0,
    freePuGoal: { shield: 5, blizzard: 3 },
    growthW: 2.5, keepJokers: 2, growthFirst: true, resumeGap: 0, weakWave: 5, resumeLine: 3.5, weakMargin: 1.0, capMinTime: 3,
    startSummons: 10, startWave: 3, keepSummons: 5, pairFallback: 'copy', pairUseReserved: false, pairOnlyFull: true,
    w12GrowthCopy: true, dangerRelax: true, idleRepair: false, starSunMin: 3, topSunMode: 'potential', fpMoonGuard: false,
    growthMergeLine: 8.5, noBuildLeft: 15, activateLeft: 10, jokerLast: true, repairMode: 'simple', lowSummons: 5,
    sevenTarget: false, moonNeedsUse: false, simpleDangerOld: true, startOnce: false, summonHyst: true, over7: false,
    highJokerGrowth: 3, sunWaitFix: true, knightRules: true, pairMaxUrg: 1,
    repairJokerFallback: true, sunIdleFix: true, sunIdleFromWave: 3, sun7MergeWave: 6, sun7Summons: 5,
    w12GrowthAlways: true, w12SpFix: true, moonAdjMin: 3,
    sunOneActive: false, reservedGrowth: 3, alwaysBuildWave: 5, freeMerge: true, pairPreferMoon: true, puAdjSun: 2,
    w1MoonMerge: true, mergeDir: true,
    asnMode: true, asnSpeed: 0.1, asnCorner: 8.5, asnSunOneEarly: false, asnPu: false,
  },

  create(ctx) {
    const O = ctx.options;
    const NB = ctx.info.board.neighbors;
    const ASN = !!(O.asnMode && (O.asnForce || msIsAsn(ctx.info)));
    const INFO = {};
    for (const d of ctx.info.deck) INFO[d.type] = d;
    const DECK = ctx.info.deck.map(d => d.type);
    const CD = (ctx.info.cfg && ctx.info.cfg.cd) || 1600;
    const AC = t => (INFO[t] && Array.isArray(INFO[t].activeCounts) && INFO[t].activeCounts.length ? INFO[t].activeCounts.slice() : null);
    const SUN_ALL = AC('sun') || [1, 4, 7];
    const SUN_OK = SUN_ALL.filter(n => O.sunOneActive || n !== 1);
    let sunTargets = [4];
    let over7Now = false;
    let dangerNow = false;
    let leadPos = 0;
    let banPairs = null;
    const banned = (b, a) => !!(banPairs && b[a.from] && b[a.to] && b[a.from].type === b[a.to].type && banPairs.has(b[a.from].type));
    const jokerPair = (b, a) => b[a.from] && b[a.from].type === 'joker' && b[a.to] && b[a.to].type === 'joker';
    const isGrowthPair = (b, a) => !!(b[a.from] && b[a.from].type === 'growth' && b[a.to] && b[a.to].type === 'growth');
    const growthOkInRepair = activation => !activation || leadPos >= O.growthMergeLine;
    const MOON_OK = AC('moon') || [3, 5, 7];

    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = w => (w === 1 ? 100 : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const baseHP = w => { let s = 0; for (let k = 1; k < w; k++) s += waveK(k) * dHP(k); return s; };
    const HPS_ = (ctx.options.useHpScale && ctx.info.cfg && ctx.info.cfg.hpScale != null) ? ctx.info.cfg.hpScale : 1; /* 帯5：HPの補正 */ const tableHP = (w, k) => (baseHP(w) + k * dHP(w)) * HPS_;

    const S = {
      wave: 0, frozenWave: 0, lastBossKill: 99, bossSeen: null, bossElapsed: 0, eatKnight: null, idleReason: null,
      buildWave: 0, started: false, spending: false, pair: null, fixPair: null,
      introWave: 0, knightPlanWave: 0, knightPlan: null, asnDone: new Map(),
      weakWave: 0, judgedAt: -1,
      prevHp: new Map(), prevT: null, prevLife: null,
      cap: { dmg: 0, time: 0 },
      seen: new Set(), waveT0: 0,
    };

    const count = (b, t) => b.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
    const dist = (c, set) => Math.min(...set.map(x => Math.abs(c - x)));
    const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };

    function moonRate(obs, pips, active) {
      const c = (INFO.moon && INFO.moon.cls) || 10;
      let r = (0.07 + 0.01 * (c - 7)) * pips + 0.02 * (lv(obs, 'moon') - 1);
      if (active) r *= 1.03;
      return Math.min(0.95, r);
    }
    function mainMoon(b) {
      let best = null;
      b.forEach((d, i) => { if (d && d.type === 'moon' && (!best || d.pips > best.pips)) best = { i, pips: d.pips }; });
      return best;
    }
    function mainMoonCells(b, obs) {
      const m = mainMoon(b); if (!m) return [];
      const out = new Set([m.i]);
      let bs = -1;
      b.forEach((d, i) => {
        if (!d || d.type !== 'moon' || d.pips !== m.pips) return;
        const sc = NB[i].reduce((a, j) => a + (b[j] && b[j].type === 'sun' ? b[j].pips * b[j].pips : 0), 0);
        if (sc > bs) { bs = sc; out.clear(); out.add(i); }
      });
      if (obs) {
        const t = topSun(obs, b);
        if (t >= 0) {
          let sup = -1;
          for (const j of NB[t]) if (b[j] && b[j].type === 'moon' && (sup < 0 || b[j].pips > b[sup].pips)) sup = j;
          if (sup >= 0) out.add(sup);
        }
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
      let mp = 0;
      for (const j of NB[i]) if (b[j] && b[j].type === 'moon') mp = Math.max(mp, b[j].pips);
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
      if (!forTsumi) b.forEach((d, i) => { if (d && d.type === 'moon' && d.pips === 7) for (const j of NB[i]) if (b[j] && b[j].type === 'sun' && b[j].pips >= O.starSunMin) set.add(j); });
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
      const nKeep = O.keepJokers;
      for (const i of reservedJokers(b, nKeep, obs.wave <= 2 ? sunPips : null)) g.add(i);
      return g;
    }
    function tsumi(obs, b) {
      const s = protectedSuns(obs, b, true);
      b.forEach((d, i) => { if (d && d.pips === 7) s.add(i); });
      return s.size > O.tsumiLimit;
    }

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
      for (const d of b) {
        if (!d) { v += 0.4; continue; }
        v += 0.3 * Math.pow(2, d.pips - 1) * (1 + 0.15 * (d.pips - 1));
        if (d.type === 'growth' && d.pips < 7) v += O.growthW * Math.pow(2, d.pips - 1);
        if (d.type === 'sun' && mp < 4) v += 0.5 * d.pips * d.pips;
      }
      return v;
    }
    const clone = b => b.map(d => (d ? Object.assign({}, d) : null));

    function mergeCands(obs, g) {
      return obs.legal.acts.filter(a => a.result === 'merge' && !g.has(a.from) && !g.has(a.to));
    }
    const starJokerOk = (b, a) => !(b[a.from] && b[a.from].type === 'joker' && b[a.from].pips === 7 && b[a.to] && !['sun', 'moon'].includes(b[a.to].type));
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
    function repairSimple(obs, needMoon, tag, relax, activation) {
      const b = obs.board;
      const f1 = nb => actDist(nb, needMoon);
      const cur = f1(b);
      if (cur === 0) return null;
      const sc = count(b, 'sun'), mc = count(b, 'moon');
      const sunOk = sunActive(b), moonOk = !needMoon || moonActive(b);
      const full = !b.some(d => !d);
      const low = !obs.legal.summon || obs.sp < costN(obs.summonCost, O.lowSummons);
      const jokerOk = low && (sunOk || moonOk);
      const g2 = new Set(relax ? [] : [...protectedSuns(obs, b)]);
      const m = mainMoon(b); if (!relax && m && m.pips >= 4) for (const i of mainMoonCells(b, obs)) g2.add(i);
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
        if (g2.has(a.to)) continue;
        if (b[a.to].type === 'growth' && (!growthOkInRepair(activation) || (banPairs && banPairs.has('growth')))) continue;
        const r = distMerge(applyCopy(b, a), { from: a.from, to: a.to }, f1);
        if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
        if (!bf || r.e - r.p0 < bf.sc) bf = { a, sc: r.e - r.p0 };
      }
      return bf ? opAct(bf.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bf.a.to].type}${b[bf.a.to].pips}）`) : null;
    }
    const CORE = ['moon', 'sun', 'growth', 'joker'];
    function repairFallback(obs, needMoon, tag, activation) {
      const b = obs.board;
      if (!O.repairJokerFallback || isActive(b, needMoon)) return null;
      if (S.fixPair) {
        const P = S.fixPair; S.fixPair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === P.from && x.to === P.to && b[x.to] && b[x.to].id === P.toId && b[x.from] && b[x.from].id === P.fromId);
        if (a && !banned(b, a)) return opAct(a, obs, `${tag}：ジョーカーで作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
      }
      const sc = count(b, 'sun');
      if (!SUN_OK.includes(sc)) {
        let bc = null;
        for (const a of copyCands(obs)) if (b[a.from].type === 'joker' && b[a.to].type === 'sun' && SUN_OK.includes(count(applyCopy(b, a), 'sun')) && (!bc || b[a.from].pips < b[bc.from].pips)) bc = a;
        if (bc) return opAct(bc, obs, `${tag}：手がないので、ジョーカー${b[bc.from].pips}で太陽だけ活性させる`);
      }
      const g = guard(obs, b);
      const rank = t => (CORE.includes(t) ? 1 : 0);
      let bp = null;
      for (const a of copyCands(obs)) {
        if (b[a.from].type !== 'joker' || g.has(a.to)) continue;
        const t = b[a.to].type;
        if (t === 'sun' || t === 'moon' || t === 'joker') continue;
        if (t === 'growth' && (!growthOkInRepair(activation) || (banPairs && banPairs.has('growth')))) continue;
        if (!bp || rank(t) < rank(b[bp.to].type) || (rank(t) === rank(b[bp.to].type) && b[a.to].pips < b[bp.to].pips)) bp = a;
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
      const g2 = new Set(relax ? [] : [...protectedSuns(obs, b)]);
      const m = mainMoon(b); if (!relax && m && m.pips >= 4) for (const i of mainMoonCells(b, obs)) g2.add(i);
      if (!relax && O.fpMoonGuard) b.forEach((d, i) => { if (d && d.type === 'moon' && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4)) g2.add(i); });
      for (const a of obs.legal.acts.filter(a => a.result === 'merge' && !g2.has(a.from) && !g2.has(a.to) && !banned(b, a) && (!isGrowthPair(b, a) || growthOkInRepair(activation))))
        cands.push(Object.assign(distMerge(b, a, f), { pr: b[a.from].type === 'moon' ? 0.5 : 1, r: opAct(a, obs, `${tag}：合成`) }));
      for (const a of copies) { const v = f(applyCopy(b, a)); cands.push({ e: v, p0: v === 0 ? 1 : 0, pr: 2, r: opAct(a, obs, `${tag}：コピー`) }); }
      const good = cands.filter(c => c.e < f1(b) - 1e-9 || (c.e <= f1(b) + 1e-9 && c.p0 > 0));
      if (!good.length) {
        if (!urgent) return null;
        let bf = null;
        for (const a of copyCands(obs)) {
          if (g2.has(a.to)) continue;
          if (b[a.to].type === 'growth' && (!growthOkInRepair(activation) || (banPairs && banPairs.has('growth')))) continue;
          const nb = applyCopy(b, a);
          const r = distMerge(nb, { from: a.from, to: a.to }, f);
          if (!(r.e < f1(b) - 1e-9 || (r.e <= f1(b) + 1e-9 && r.p0 > 0))) continue;
          const sc = r.e - r.p0;
          if (!bf || sc < bf.sc) bf = { a, sc };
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

    function seekAdjacency(obs, g, tag, inBuild) {
      const b = obs.board;
      const m = mainMoon(b); if (!m || m.pips < 4) return null;
      const t = topSun(obs, b);
      let support = 0;
      if (t >= 0) for (const j of NB[t]) if (b[j] && b[j].type === 'moon') support = Math.max(support, b[j].pips);
      if (m.pips <= support) return null;
      const targets = b.map((d, i) => (d && d.type === 'moon' && d.pips === m.pips ? i : -1)).filter(i => i >= 0);
      if (targets.some(i => NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4))) return null;
      const adj = new Set(); for (const i of targets) for (const j of NB[i]) adj.add(j);
      const note = s => `${tag}：月${m.pips}の隣に太陽を作る（${s}）`;
      let bc = null;
      for (const a of copyCands(obs)) if (adj.has(a.from) && b[a.to].type === 'sun' && (!bc || b[a.from].pips > b[bc.from].pips)) bc = a;
      if (bc) return opAct(bc, obs, note('コピー'));
      if ((inBuild ? canSummonBuild(obs) : obs.legal.summon) && [...adj].some(j => !b[j])) return opSummon(note('召喚'));
      let bm = null;
      for (const a of mergeCands(obs, g)) if (adj.has(a.to) && b[a.to].type !== 'moon' && !isGrowthPair(b, a) && (!bm || b[a.to].pips > b[bm.to].pips)) bm = a;
      if (bm) return fixDir(opAct(bm, obs, note('合成')));
      for (const a of mergeCands(obs, g)) if (adj.has(a.from) && !adj.has(a.to) && b[a.from].type !== 'sun' && b[a.from].type !== 'moon' && !isGrowthPair(b, a)) return fixDir(opAct(a, obs, note('隣を空ける')));
      return null;
    }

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

    function build(obs, tag, urgency) {
      const b = obs.board, g = guard(obs, b);
      const early = obs.wave <= 2;
      const ev = nb => evalBoard(obs, nb, urgency);
      const base = ev(b);
      const full = !b.some(d => !d);
      if (urgency < 0.5) { const r = seekAdjacency(obs, g, tag, true); if (r) return r; }
      if (S.pair) {
        const P = S.pair; S.pair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === P.from && x.to === P.to && b[x.to].id === P.toId);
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
      const supPips = ts < 0 ? 0 : Math.max(0, ...NB[ts].map(j => (b[j] && b[j].type === 'moon' ? b[j].pips : 0)));
      let bestC = null;
      for (const a of copyCands(obs)) {
        if (g.has(a.from)) continue;
        const tt = b[a.to].type;
        if (!['sun', 'moon', 'growth'].includes(tt)) continue;
        if (early && tt === 'sun') continue;
        if (tt === 'moon' && !(ts >= 0 && NB[ts].includes(a.from) && b[a.from].pips >= 4 && b[a.from].pips > supPips)) continue;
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
        let bp = null, bpm = null;
        for (const a of copyCands(obs)) {
          if (g.has(a.to)) continue;
          if (g.has(a.from) && !O.pairUseReserved) continue;
          if (early && b[a.to].type === 'sun') continue;
          if (b[a.to].type === 'growth') continue;
          const e = expMerge(obs, applyCopy(b, a), { from: a.from, to: a.to }, ev) - base;
          if (O.pairPreferMoon && b[a.to].type === 'moon' && (!bpm || e > bpm.e)) bpm = { a, e };
          if (e > 0 && (!bp || e > bp.e)) bp = { a, e };
        }
        if (bpm) bp = bpm;
        if (bp) S.pair = { from: bp.a.from, to: bp.a.to, toId: obs.board[bp.a.to].id };
        if (bp) return opAct(bp.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bp.a.to].type}${b[bp.a.to].pips}）`);
      }
      if (O.jokerLast && full) {
        const jp = obs.legal.acts.filter(a => a.result === 'merge' && jokerPair(b, a));
        if (jp.length) {
          const inPair = new Set(); for (const a of jp) { inPair.add(a.from); inPair.add(a.to); }
          let bc = null;
          for (const a of copyCands(obs)) {
            if (!inPair.has(a.from) || g.has(a.to)) continue;
            const tt = b[a.to].type;
            if (tt === 'growth' || (early && tt === 'sun')) continue;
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

    function track(obs) {
      if (obs.wave !== S.wave) return;
      const now = new Map();
      for (const e of obs.enemies) if (!e.bossLike) {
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

    function powerUp(obs, reserve = 0) {
      const b = obs.board;
      const can = new Set(obs.legal.powerUp || []);
      const cost = t => { const d = obs.deck.find(x => x.type === t); return d && d.puCost != null ? d.puCost : Infinity; };
      const ok = t => can.has(t) && obs.sp - cost(t) >= Math.max(O.puReserve, reserve);
      const m = mainMoon(b);
      if (lv(obs, 'sun') < 3 && ok('sun')) return 'sun';
      const puPair = !O.puAdjSun || (isActive(b, true) && b.some((d, i) => d && d.type === 'moon' && d.pips >= 4 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= O.puAdjSun)));
      if (m && m.pips >= 4 && puPair) {
        if (lv(obs, 'moon') < 5 && ok('moon')) return 'moon';
        if (lv(obs, 'sun') < 5 && ok('sun')) return 'sun';
      }
      const w4End = obs.wave >= 5 || (obs.wave === 4 && obs.phase !== 'wave');
      if (w4End) for (const t of DECK) {
        const goal = (O.freePuGoal || {})[t]; if (!goal) continue;
        if (lv(obs, t) < goal && ok(t) && obs.sp - cost(t) >= costN(obs.summonCost, O.keepSummons)) return t;
      }
      if (m && m.pips >= 4)
        for (const t of DECK) if (!['moon', 'sun', 'growth', 'joker'].includes(t) && lv(obs, t) < 5 && ok(t) && obs.sp > 5000) return t;
      return null;
    }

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
      const front = obs.enemies.find(e => e.kind !== 'boss');
      if (front && front.pos >= O.prepLine) return null;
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
      const t = b[bm.to].type, nm = t === 'moon' ? '月' : t === 'sun' ? '太陽' : t;
      return opAct(bm, obs, `${tag}：SPに余裕がないので、太陽が${sc}個のうちに${nm}${b[bm.to].pips}どうしを合成（召喚はしない）`);
    }

    // 暗殺対面（このテストでは使わないので省略。ASN のときも通常の動き）
    // ---------- 暗殺対面（プロジェクトの moonsun_ai.js の写し） ----------
    function asnSunOn(obs) {
      const b = obs.board, sc = count(b, 'sun');
      if (sc === 1) { const ea = engineActive(b, 'sun'); return !!(O.asnSunOneEarly && obs.wave <= 2 && (ea == null ? SUN_ALL.includes(1) : ea)); }
      return sunActive(b);
    }
    const SUN_GOAL = SUN_OK.filter(n => n > 1).length ? SUN_OK.filter(n => n > 1) : [4];
    const asnDist = nb => { const c = count(nb, 'sun'); return SUN_OK.includes(c) ? 0 : dist(c, SUN_GOAL); };
    const hasBounty = d => !!(d && d.bounty > 0);
    function asnDodge(obs, cell, late, sunOn) {
      const b = obs.board, d = b[cell], sc = count(b, 'sun');
      if (!d || d.type === 'sun') return null;
      if (d.type === 'joker') {
        const cps = copyCands(obs).filter(a => a.from === cell);
        const pick = f => cps.filter(f).sort((x, y) => b[y.to].pips - b[x.to].pips || x.to - y.to)[0] || null;
        const isT = (a, t) => b[a.to].type === t;
        let a = null;
        if (sc === 2 || sc === 3) a = pick(x => isT(x, 'sun'));
        else if (sc === 1 || sc === 4) a = pick(x => !isT(x, 'moon') && !isT(x, 'sun')) || (sc === 1 ? pick(x => isT(x, 'sun')) : null);
        else a = (SUN_OK.includes(sc + 1) ? pick(x => isT(x, 'sun')) : null) || pick(x => !isT(x, 'moon') && !isT(x, 'sun')) || pick(x => !isT(x, 'moon'));
        if (a) return fixDir(opAct(a, obs, `暗殺対面：ジョーカーに暗殺。${b[a.to].type}${b[a.to].pips}をコピーして避ける（太陽${sc}個）`));
        const m = obs.legal.acts.find(x => x.from === cell && x.result === 'merge');
        return m ? fixDir(opAct(m, obs, '暗殺対面：ジョーカーに暗殺。ジョーカーどうしを合成して避ける')) : null;
      }
      let ok;
      if (!late) ok = obs.sp >= costN(obs.summonCost, 2) || b.some(j => j && j.type === 'joker' && b.some(s => s && s.type === 'sun' && s.pips === j.pips));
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
      const pend = (obs.pending || []).filter(p => p.kind === 'assassin' && p.cells && p.cells.length).sort((x, y) => x.in - y.in);
      for (const p of pend) {
        const cell = p.cells[0], d = b[cell]; if (!d) continue;
        const key = cell + ':' + Math.round((obs.t + p.in) * 10);
        if (S.asnDone.has(key) && S.asnDone.get(key) !== d.id) continue;
        const r = asnDodge(obs, cell, late, sunOn);
        if (r) { S.asnDone.set(key, d.id); return r; }
      }
      if (sunOn) return (O.asnPu ? pu(obs) : null) || idle('暗殺対面：太陽が活性しているので止める');
      if (obs.legal.summon) return opSummon('暗殺対面：太陽が活性していないので召喚');
      const oppAsn = !!(obs.opponent && obs.opponent.board && obs.opponent.board.some(x => x && x.type === 'assassin'));
      const freeOk = i => late || !hasBounty(b[i]);
      const cur = asnDist(b);
      if (late || !oppAsn) {
        let bc = null;
        for (const a of copyCands(obs)) {
          if (b[a.from].type !== 'joker' || b[a.to].type !== 'sun' || !freeOk(a.from)) continue;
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
        let bf = null;
        for (const a of copyCands(obs)) {
          if (b[a.from].type !== 'joker') continue;
          const t = b[a.to].type; if (t === 'growth' || t === 'moon') continue;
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

    function decideInner(obs) {
      if (obs.over) return null;
      const b = obs.board;
      const moonNextToSun = b.some((d, i) => d && d.type === 'moon' && d.pips >= O.moonAdjMin && NB[i].some(j => b[j] && b[j].type === 'sun'));
      const needMoon = obs.wave >= 3 && (!O.moonNeedsUse || b.some(d => d && d.type === 'moon' && d.pips >= 4)) && (!O.moonAdjMin || moonNextToSun);
      const front = obs.enemies.find(e => e.kind !== 'boss');
      const frontPos = front ? front.pos : 0;
      const moonStar = b.some(d => d && d.type === 'moon' && d.pips === 7);
      const starDone = b.some((d, i) => d && d.type === 'moon' && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4));
      const otherStar = b.some(d => d && d.type !== 'moon' && d.pips === 7);
      const lead = obs.enemies.length ? obs.enemies[0].pos : 0;
      sunTargets = O.sevenTarget && lead >= 8.5 ? [4, 7] : [4];
      leadPos = lead;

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
            ctx.log(`ナイト：${S.knightPlan ? '受ける' : '受けない'}（演出中に判断。W${obs.wave} 星${otherStar || moonStar} 直前のボス${S.lastBossKill.toFixed(1)}s）`);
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
      if (S.frozenWave === obs.wave && O.alwaysBuildWave && obs.wave >= O.alwaysBuildWave && frontPos <= O.resumeLine && S.judgedAt < 0) {
        S.judgedAt = obs.t; S.frozenWave = 0; S.weakWave = obs.wave; S.buildWave = obs.wave;
        ctx.log(`W${obs.wave}：押し返したので、火力に関係なく出目上げを再開`);
      }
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
        const r = sunWaitFix(obs) || repair(obs, needMoon, '停止中の立て直し'); if (r) return r;
        if (moonStar && !starDone) { const a = seekAdjacency(obs, guard(obs, b), '停止中', false); if (a) return a; }
        const why = S.judgedAt >= 0 ? '火力は足りている' : obs.wave >= O.weakWave && O.weakWave > 0 ? '押し返し待ち' : 'レーンの真ん中を越えた';
        return pu(obs) || idle(`停止中：活性を保ってSPを貯める（${why}）`);
      }
      if (S.weakWave === obs.wave && S.judgedAt >= 0 && frontPos > O.resumeLine) S.judgedAt = -1;

      if (obs.wave === 1) {
        const sc = count(b, 'sun');
        const go = frontPos >= O.corner1 || (obs.timeLeft != null && obs.timeLeft <= O.w1GoLeft);
        if (sc === 0 && !go) return obs.legal.summon ? opSummon('W1：太陽が出るまで召喚') : (w12SpFix(obs, 'W1') || idle('W1：SP待ち'));
        if (!go) return w12SpFix(obs, 'W1') || idle('W1：1つ目の角（または35秒）まで貯める');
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
      if (!weak && starDone && ['leon', 'knight'].includes(obs.bossType))
        return repair7('月の星（太陽隣接済み）：レオン・ナイト前の両活性') || pu(obs) || idle('月の星（太陽隣接済み）：レオン・ナイト前は動かさない（両活性済み）');
      if (!weak && obs.bossType === 'leon' && !(moonStar && !starDone) && isActive(b, needMoon) && S.lastBossKill <= O.leonIdleKill && obs.wave >= 3) return pu(obs) || idle('レオン前：火力に余裕があるので放置');
      if (!weak && obs.wave >= O.startWave && S.buildWave !== obs.wave && !(O.startOnce && S.started)) {
        if (obs.sp >= need10(obs)) { S.buildWave = obs.wave; S.started = true; S.spending = true; }
        else {
          const r = sunWaitFix(obs) || (O.idleRepair === true ? repairDanger(obs, needMoon, '活性の立て直し（出目上げ前）') : repair(obs, needMoon, '活性の立て直し（出目上げ前）')); if (r) return r;
          if (moonStar && !starDone) { const a = seekAdjacency(obs, guard(obs, b), '出目上げ前', false); if (a && a.ops[0].op !== 'summon') return a; }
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

    return {
      decide(obs) {
        const savedPair = S.pair, savedFix = S.fixPair;
        let r;
        if (ASN) r = asnDecide(obs);
        else {
          r = decideInner(obs);
          if (!(r && r.ops && r.ops.length)) { const m = sun7Merge(obs) || sunIdleFix(obs); if (m) r = m; }
        }
        if (O.mergeDir && r && r.ops && r.ops.length && r.ops[0].op === 'act' && r.ops[0].expect === 'merge' && !r.dirFixed) {
          const op = r.ops[0];
          const rev = obs.legal.acts.find(x => x.result === 'merge' && x.from === op.to && x.to === op.from);
          if (rev && cellRank(op.from) < cellRank(op.to)) {
            const P = S.pair, F = S.fixPair;
            r.ops[0] = Object.assign({}, op, { from: op.to, to: op.from, fromId: op.toId, toId: op.fromId });
            if (P && P.from === op.from && P.to === op.to) S.pair = Object.assign({}, P, { from: op.to, to: op.from, toId: op.fromId });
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

})({ defineAgent: (id, d) => { def = d; } }); return def; })();


RD.defineAgent('moonsun_tele_incoman', {
  name: '月太陽テレポ（インコマン式）',
  desc: '月太陽テレポ用。常に活性させず、雑魚はテレポートに格納させる（危ないときだけ活性）。ナイト・マジシャンは自爆、レオンはボス前に送る、ほかは格納が終わったらボス前に送る。成長のリレーで出目を上げる。',
  limits: (o, info) => { const s = msTeleMatchup(info, o) === 'asn' ? o.asnSpeed : o.aiSpeed; return { interval: s, actInterval: s, summonInterval: s, dragTime: s }; },
  options: {
    // ---- 対面（1.7.0） ----
    matchup: 'auto', normalFromWave: 6, normalSendBosses: ['knight', 'leon'], yyPips: 3, yyIntroLead: 0.4, slimeCorner: 3.5, slimeGap: 2,
    // ---- テレポート（1.1.0） ----
    aiSpeed: 0.3, dangerLine: 8.5, selfBosses: ['knight', 'magician'], sendBosses: ['leon'], fullFree: 2,
    sendMargin: 1.5, sendOpTime: 0.7, selfMin: 5, selfMax: 25, nearFull: 3, pairFull: 5, fullFromWave: 2, teleCopy: true, chainWaves: 1, chainLeft: 3, chainCopyAt: 0.8, cutSunUntil: 5, cutAct: true, telePuPips: 3, telePuPips3: 6, teleMin: 3, telePuMax: 3, telePuLeon: 2, telePuKeep: 5,
    // ---- 月太陽AI ----
    prepLine: 6.0, earlyLine: 8.5, corner1: 3.5, w1GoLeft: 35, w1GoLine: 8.5, w2Spare: 0, tsumiLimit: 4, horizon: 10,
    leonIdleKill: 2.0, knightEatKill: 3.0, puReserve: 0,
    freePuGoal: { shield: 5, blizzard: 3 },
    growthW: 2.5, keepJokers: 2, growthFirst: true, resumeGap: 0, weakWave: 5, resumeLine: 3.5, weakMargin: 1.0, capMinTime: 3,
    startSummons: 10, startWave: 4, keepSummons: 5, pairFallback: 'copy', pairUseReserved: false, pairOnlyFull: true,
    w12GrowthCopy: true, dangerRelax: true, idleRepair: false, starSunMin: 3, topSunMode: 'potential', fpMoonGuard: false,
    growthMergeLine: 8.5, noBuildLeft: 15, activateLeft: 10, jokerLast: true, repairMode: 'simple', lowSummons: 5,
    sevenTarget: false, moonNeedsUse: false, simpleDangerOld: true, startOnce: false, summonHyst: true, over7: false,
    highJokerGrowth: 3, sunWaitFix: false, knightRules: true, pairMaxUrg: 1,
    repairJokerFallback: true, sunIdleFix: false, sunIdleFromWave: 3, sun7MergeWave: 6, sun7Summons: 5,
    w12GrowthAlways: true, w12SpFix: true, moonAdjMin: 3,
    sunOneActive: true, reservedGrowth: 3, alwaysBuildWave: 5, freeMerge: true, pairPreferMoon: true, puAdjSun: 2,
    w1MoonMerge: true, mergeDir: true,
    asnMode: false, asnSpeed: 0.1, asnCorner: 8.5, asnSunOneEarly: false, asnPu: false,
  },

  create(ctx) {
    const O = ctx.options;
    const NB = ctx.info.board.neighbors;
    const ASN = false;   // 暗殺対面は通常の月太陽AI（下の NORMAL）で行う
    const MU = msTeleMatchup(ctx.info, O);
    const SCOCON_MOVE = ['scocon', 'nuke', 'combonuke'].includes(MU);
    const SLIME = MU === 'nuke' || MU === 'combonuke';
    const NORMAL = MS_NORMAL.create(Object.assign({}, ctx, { options: Object.assign({}, MS_NORMAL.options, { asnMode: MU === 'asn', asnForce: MU === 'asn' }) }));
    ctx.log(`対面：${{ scocon: 'スココン', nuke: '核', combonuke: 'コンボ＋核', asn: '暗殺', yinyang: '陰陽', fireflow: '炎フロー', normal: 'ノーマル' }[MU] || MU}`);
    const INFO = {};
    for (const d of ctx.info.deck) INFO[d.type] = d;
    const DECK = ctx.info.deck.map(d => d.type);
    const CD = (ctx.info.cfg && ctx.info.cfg.cd) || 1600;
    const AC = t => (INFO[t] && Array.isArray(INFO[t].activeCounts) && INFO[t].activeCounts.length ? INFO[t].activeCounts.slice() : null);
    const SUN_ALL = AC('sun') || [1, 4, 7];
    const SUN_OK = SUN_ALL.filter(n => O.sunOneActive || n !== 1);
    let sunTargets = [4];
    let over7Now = false;
    let dangerNow = false;
    let leadPos = 0;
    let banPairs = null;
    const banned = (b, a) => !!(banPairs && b[a.from] && b[a.to] && b[a.from].type === b[a.to].type && banPairs.has(b[a.from].type));
    const jokerPair = (b, a) => b[a.from] && b[a.from].type === 'joker' && b[a.to] && b[a.to].type === 'joker';
    const isGrowthPair = (b, a) => !!(b[a.from] && b[a.from].type === 'growth' && b[a.to] && b[a.to].type === 'growth');
    const growthOkInRepair = activation => !activation || leadPos >= O.growthMergeLine;
    const MOON_OK = AC('moon') || [3, 5, 7];

    const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
    const dHP = w => (w === 1 ? 100 : 100 * (w - 1) * (w + 6));
    const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
    const baseHP = w => { let s = 0; for (let k = 1; k < w; k++) s += waveK(k) * dHP(k); return s; };
    const HPS_ = (ctx.options.useHpScale && ctx.info.cfg && ctx.info.cfg.hpScale != null) ? ctx.info.cfg.hpScale : 1; /* 帯5：HPの補正 */ const tableHP = (w, k) => (baseHP(w) + k * dHP(w)) * HPS_;

    const S = {
      wave: 0, frozenWave: 0, lastBossKill: 99, bossSeen: null, bossElapsed: 0, eatKnight: null, idleReason: null,
      buildWave: 0, started: false, spending: false, pair: null, fixPair: null,
      introWave: 0, knightPlanWave: 0, knightPlan: null, asnDone: new Map(),
      weakWave: 0, judgedAt: -1,
      prevHp: new Map(), prevT: null, prevLife: null,
      cap: { dmg: 0, time: 0 },
      seen: new Set(), waveT0: 0,
    };

    const count = (b, t) => b.reduce((n, d) => n + (d && d.type === t ? 1 : 0), 0);
    const dist = (c, set) => Math.min(...set.map(x => Math.abs(c - x)));
    const lv = (obs, t) => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 1; };

    function moonRate(obs, pips, active) {
      const c = (INFO.moon && INFO.moon.cls) || 10;
      let r = (0.07 + 0.01 * (c - 7)) * pips + 0.02 * (lv(obs, 'moon') - 1);
      if (active) r *= 1.03;
      return Math.min(0.95, r);
    }
    function mainMoon(b) {
      let best = null;
      b.forEach((d, i) => { if (d && d.type === 'moon' && (!best || d.pips > best.pips)) best = { i, pips: d.pips }; });
      return best;
    }
    function mainMoonCells(b, obs) {
      const m = mainMoon(b); if (!m) return [];
      const out = new Set([m.i]);
      let bs = -1;
      b.forEach((d, i) => {
        if (!d || d.type !== 'moon' || d.pips !== m.pips) return;
        const sc = NB[i].reduce((a, j) => a + (b[j] && b[j].type === 'sun' ? b[j].pips * b[j].pips : 0), 0);
        if (sc > bs) { bs = sc; out.clear(); out.add(i); }
      });
      if (obs) {
        const t = topSun(obs, b);
        if (t >= 0) {
          let sup = -1;
          for (const j of NB[t]) if (b[j] && b[j].type === 'moon' && (sup < 0 || b[j].pips > b[sup].pips)) sup = j;
          if (sup >= 0) out.add(sup);
        }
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
      let mp = 0;
      for (const j of NB[i]) if (b[j] && b[j].type === 'moon') mp = Math.max(mp, b[j].pips);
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
      if (!forTsumi) b.forEach((d, i) => { if (d && d.type === 'moon' && d.pips === 7) for (const j of NB[i]) if (b[j] && b[j].type === 'sun' && b[j].pips >= O.starSunMin) set.add(j); });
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
      const nKeep = O.keepJokers;
      for (const i of reservedJokers(b, nKeep, obs.wave <= 2 ? sunPips : null)) g.add(i);
      return g;
    }
    function tsumi(obs, b) {
      const s = protectedSuns(obs, b, true);
      b.forEach((d, i) => { if (d && d.pips === 7) s.add(i); });
      return s.size > O.tsumiLimit;
    }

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
      for (const d of b) {
        if (!d) { v += 0.4; continue; }
        v += 0.3 * Math.pow(2, d.pips - 1) * (1 + 0.15 * (d.pips - 1));
        if (d.type === 'growth' && d.pips < 7) v += O.growthW * Math.pow(2, d.pips - 1);
        if (d.type === 'sun' && mp < 4) v += 0.5 * d.pips * d.pips;
      }
      return v;
    }
    const clone = b => b.map(d => (d ? Object.assign({}, d) : null));

    function mergeCands(obs, g) {
      return obs.legal.acts.filter(a => a.result === 'merge' && !g.has(a.from) && !g.has(a.to));
    }
    const starJokerOk = (b, a) => !(b[a.from] && b[a.from].type === 'joker' && b[a.from].pips === 7 && b[a.to] && !['sun', 'moon'].includes(b[a.to].type));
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
    function repairSimple(obs, needMoon, tag, relax, activation) {
      const b = obs.board;
      const f1 = nb => actDist(nb, needMoon);
      const cur = f1(b);
      if (cur === 0) return null;
      const sc = count(b, 'sun'), mc = count(b, 'moon');
      const sunOk = sunActive(b), moonOk = !needMoon || moonActive(b);
      const full = !b.some(d => !d);
      const low = !obs.legal.summon || obs.sp < costN(obs.summonCost, O.lowSummons);
      const jokerOk = low && (sunOk || moonOk);
      const g2 = new Set(relax ? [] : [...protectedSuns(obs, b)]);
      const m = mainMoon(b); if (!relax && m && m.pips >= 4) for (const i of mainMoonCells(b, obs)) g2.add(i);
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
        if (g2.has(a.to)) continue;
        if (b[a.to].type === 'growth' && (!growthOkInRepair(activation) || (banPairs && banPairs.has('growth')))) continue;
        const r = distMerge(applyCopy(b, a), { from: a.from, to: a.to }, f1);
        if (!(r.e < cur - 1e-9 || (r.e <= cur + 1e-9 && r.p0 > 0))) continue;
        if (!bf || r.e - r.p0 < bf.sc) bf = { a, sc: r.e - r.p0 };
      }
      return bf ? opAct(bf.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bf.a.to].type}${b[bf.a.to].pips}）`) : null;
    }
    const CORE = ['moon', 'sun', 'growth', 'joker'];
    function repairFallback(obs, needMoon, tag, activation) {
      const b = obs.board;
      if (!O.repairJokerFallback || isActive(b, needMoon)) return null;
      if (S.fixPair) {
        const P = S.fixPair; S.fixPair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === P.from && x.to === P.to && b[x.to] && b[x.to].id === P.toId && b[x.from] && b[x.from].id === P.fromId);
        if (a && !banned(b, a)) return opAct(a, obs, `${tag}：ジョーカーで作った組を合成（${b[a.to].type}${b[a.to].pips}）`);
      }
      const sc = count(b, 'sun');
      if (!SUN_OK.includes(sc)) {
        let bc = null;
        for (const a of copyCands(obs)) if (b[a.from].type === 'joker' && b[a.to].type === 'sun' && SUN_OK.includes(count(applyCopy(b, a), 'sun')) && (!bc || b[a.from].pips < b[bc.from].pips)) bc = a;
        if (bc) return opAct(bc, obs, `${tag}：手がないので、ジョーカー${b[bc.from].pips}で太陽だけ活性させる`);
      }
      const g = guard(obs, b);
      const rank = t => (CORE.includes(t) ? 1 : 0);
      let bp = null;
      for (const a of copyCands(obs)) {
        if (b[a.from].type !== 'joker' || g.has(a.to)) continue;
        const t = b[a.to].type;
        if (t === 'sun' || t === 'moon' || t === 'joker') continue;
        if (t === 'growth' && (!growthOkInRepair(activation) || (banPairs && banPairs.has('growth')))) continue;
        if (!bp || rank(t) < rank(b[bp.to].type) || (rank(t) === rank(b[bp.to].type) && b[a.to].pips < b[bp.to].pips)) bp = a;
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
      const g2 = new Set(relax ? [] : [...protectedSuns(obs, b)]);
      const m = mainMoon(b); if (!relax && m && m.pips >= 4) for (const i of mainMoonCells(b, obs)) g2.add(i);
      if (!relax && O.fpMoonGuard) b.forEach((d, i) => { if (d && d.type === 'moon' && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4)) g2.add(i); });
      for (const a of obs.legal.acts.filter(a => a.result === 'merge' && !g2.has(a.from) && !g2.has(a.to) && !banned(b, a) && (!isGrowthPair(b, a) || growthOkInRepair(activation))))
        cands.push(Object.assign(distMerge(b, a, f), { pr: b[a.from].type === 'moon' ? 0.5 : 1, r: opAct(a, obs, `${tag}：合成`) }));
      for (const a of copies) { const v = f(applyCopy(b, a)); cands.push({ e: v, p0: v === 0 ? 1 : 0, pr: 2, r: opAct(a, obs, `${tag}：コピー`) }); }
      const good = cands.filter(c => c.e < f1(b) - 1e-9 || (c.e <= f1(b) + 1e-9 && c.p0 > 0));
      if (!good.length) {
        if (!urgent) return null;
        let bf = null;
        for (const a of copyCands(obs)) {
          if (g2.has(a.to)) continue;
          if (b[a.to].type === 'growth' && (!growthOkInRepair(activation) || (banPairs && banPairs.has('growth')))) continue;
          const nb = applyCopy(b, a);
          const r = distMerge(nb, { from: a.from, to: a.to }, f);
          if (!(r.e < f1(b) - 1e-9 || (r.e <= f1(b) + 1e-9 && r.p0 > 0))) continue;
          const sc = r.e - r.p0;
          if (!bf || sc < bf.sc) bf = { a, sc };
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

    function seekAdjacency(obs, g, tag, inBuild) {
      const b = obs.board;
      const m = mainMoon(b); if (!m || m.pips < 4) return null;
      const t = topSun(obs, b);
      let support = 0;
      if (t >= 0) for (const j of NB[t]) if (b[j] && b[j].type === 'moon') support = Math.max(support, b[j].pips);
      if (m.pips <= support) return null;
      const targets = b.map((d, i) => (d && d.type === 'moon' && d.pips === m.pips ? i : -1)).filter(i => i >= 0);
      if (targets.some(i => NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4))) return null;
      const adj = new Set(); for (const i of targets) for (const j of NB[i]) adj.add(j);
      const note = s => `${tag}：月${m.pips}の隣に太陽を作る（${s}）`;
      let bc = null;
      for (const a of copyCands(obs)) if (adj.has(a.from) && b[a.to].type === 'sun' && (!bc || b[a.from].pips > b[bc.from].pips)) bc = a;
      if (bc) return opAct(bc, obs, note('コピー'));
      if ((inBuild ? canSummonBuild(obs) : obs.legal.summon) && [...adj].some(j => !b[j])) return opSummon(note('召喚'));
      let bm = null;
      for (const a of mergeCands(obs, g)) if (adj.has(a.to) && b[a.to].type !== 'moon' && !isGrowthPair(b, a) && (!bm || b[a.to].pips > b[bm.to].pips)) bm = a;
      if (bm) return fixDir(opAct(bm, obs, note('合成')));
      for (const a of mergeCands(obs, g)) if (adj.has(a.from) && !adj.has(a.to) && b[a.from].type !== 'sun' && b[a.from].type !== 'moon' && !isGrowthPair(b, a)) return fixDir(opAct(a, obs, note('隣を空ける')));
      return null;
    }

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

    function build(obs, tag, urgency) {
      const b = obs.board, g = guard(obs, b);
      const early = obs.wave <= 2;
      const ev = nb => evalBoard(obs, nb, urgency);
      const base = ev(b);
      const full = !b.some(d => !d);
      if (urgency < 0.5) { const r = seekAdjacency(obs, g, tag, true); if (r) return r; }
      if (S.pair) {
        const P = S.pair; S.pair = null;
        const a = obs.legal.acts.find(x => x.result === 'merge' && x.from === P.from && x.to === P.to && b[x.to].id === P.toId);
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
      if (O.teleCopy) {
        let bt = null;
        for (const a of copyCands(obs)) if (!g.has(a.from) && b[a.to].type === 'teleport' && (!bt || b[a.from].pips > b[bt.from].pips)) bt = a;
        if (bt) return opAct(bt, obs, `${tag}：テレポートづくり：ジョーカー${b[bt.from].pips}でテレポートをコピー`);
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
      const supPips = ts < 0 ? 0 : Math.max(0, ...NB[ts].map(j => (b[j] && b[j].type === 'moon' ? b[j].pips : 0)));
      let bestC = null;
      for (const a of copyCands(obs)) {
        if (g.has(a.from)) continue;
        const tt = b[a.to].type;
        if (!['sun', 'moon', 'growth'].includes(tt)) continue;
        if (early && tt === 'sun') continue;
        if (tt === 'moon' && !(ts >= 0 && NB[ts].includes(a.from) && b[a.from].pips >= 4 && b[a.from].pips > supPips)) continue;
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
        let bp = null, bpm = null;
        for (const a of copyCands(obs)) {
          if (g.has(a.to)) continue;
          if (g.has(a.from) && !O.pairUseReserved) continue;
          if (early && b[a.to].type === 'sun') continue;
          if (b[a.to].type === 'growth') continue;
          const e = expMerge(obs, applyCopy(b, a), { from: a.from, to: a.to }, ev) - base;
          if (O.pairPreferMoon && b[a.to].type === 'moon' && (!bpm || e > bpm.e)) bpm = { a, e };
          if (e > 0 && (!bp || e > bp.e)) bp = { a, e };
        }
        if (bpm) bp = bpm;
        if (bp) S.pair = { from: bp.a.from, to: bp.a.to, toId: obs.board[bp.a.to].id };
        if (bp) return opAct(bp.a, obs, `${tag}：ジョーカーでコピーして合成の組を作る（${b[bp.a.to].type}${b[bp.a.to].pips}）`);
      }
      if (O.jokerLast && full) {
        const jp = obs.legal.acts.filter(a => a.result === 'merge' && jokerPair(b, a));
        if (jp.length) {
          const inPair = new Set(); for (const a of jp) { inPair.add(a.from); inPair.add(a.to); }
          let bc = null;
          for (const a of copyCands(obs)) {
            if (!inPair.has(a.from) || g.has(a.to)) continue;
            const tt = b[a.to].type;
            if (tt === 'growth' || (early && tt === 'sun')) continue;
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

    function track(obs) {
      if (obs.wave !== S.wave) return;
      const now = new Map();
      for (const e of obs.enemies) if (!e.bossLike) {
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

    function powerUp(obs, reserve = 0) {
      const b = obs.board;
      const can = new Set(obs.legal.powerUp || []);
      const cost = t => { const d = obs.deck.find(x => x.type === t); return d && d.puCost != null ? d.puCost : Infinity; };
      const ok = t => can.has(t) && obs.sp - cost(t) >= Math.max(O.puReserve, reserve);
      const m = mainMoon(b);
      if (lv(obs, 'sun') < 3 && ok('sun')) return 'sun';
      const puPair = !O.puAdjSun || (isActive(b, true) && b.some((d, i) => d && d.type === 'moon' && d.pips >= 4 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= O.puAdjSun)));
      if (m && m.pips >= 4 && puPair) {
        if (lv(obs, 'moon') < 5 && ok('moon')) return 'moon';
        if (lv(obs, 'sun') < 5 && ok('sun')) return 'sun';
      }
      const w4End = obs.wave >= 5 || (obs.wave === 4 && obs.phase !== 'wave');
      if (w4End) for (const t of DECK) {
        const goal = (O.freePuGoal || {})[t]; if (!goal) continue;
        if (lv(obs, t) < goal && ok(t) && obs.sp - cost(t) >= costN(obs.summonCost, O.keepSummons)) return t;
      }
      if (m && m.pips >= 4)
        for (const t of DECK) if (!['moon', 'sun', 'growth', 'joker'].includes(t) && lv(obs, t) < 5 && ok(t) && obs.sp > 5000) return t;
      return null;
    }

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
      const front = obs.enemies.find(e => e.kind !== 'boss');
      if (front && front.pos >= O.prepLine) return null;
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
      const t = b[bm.to].type, nm = t === 'moon' ? '月' : t === 'sun' ? '太陽' : t;
      return opAct(bm, obs, `${tag}：SPに余裕がないので、太陽が${sc}個のうちに${nm}${b[bm.to].pips}どうしを合成（召喚はしない）`);
    }

    // 暗殺対面（このテストでは使わないので省略。ASN のときも通常の動き）
    function asnDecide(obs) { return null; }

    // ---------- テレポート（1.1.0） ----------
    const isTele = d => !!(d && d.type === 'teleport');
    const stored = d => (isTele(d) && d.state && d.state.stored) || 0;
    const teleFree = b => b.reduce((s, d) => s + (isTele(d) ? Math.max(0, ((d.state && d.state.cap) || d.pips * 5) - stored(d)) : 0), 0);
    const storedTotal = b => b.reduce((s, d) => s + stored(d), 0);
    // 活性が要るか（通常ウェーブ）
    function teleNeedAct(obs) {
      const es = obs.enemies.filter(e => !e.bossLike || e.kind === 'mid');
      if (es.some(e => e.pos >= O.dangerLine)) return 'danger';
      const zako = obs.enemies.filter(e => !e.bossLike && !e.marked).length;
      if (obs.wave >= O.fullFromWave && zako > teleFree(obs.board)) return 'full';
      if (obs.bossType === 'leon' && obs.timeLeft != null && obs.timeLeft <= O.activateLeft) return 'leon';
      return null;
    }
    // 送り：格納のあるテレポートを合成（格納の多い組から）。相方がいなければジョーカーでコピーして作る
    const teleRem = d => ((d.state && d.state.cap) || d.pips * 5) - stored(d);   // 残りの格納数
    const nearFull = d => isTele(d) && stored(d) > 0 && teleRem(d) < O.nearFull;
    function sendStep(obs, mode) {
      const b = obs.board;
      let bm = null, bs = 0;
      for (const a of obs.legal.acts) {
        if (a.result !== 'merge' || !isTele(b[a.from]) || !isTele(b[a.to])) continue;
        if (mode === 'near' && !((nearFull(b[a.from]) || nearFull(b[a.to])) && teleRem(b[a.from]) < O.pairFull && teleRem(b[a.to]) < O.pairFull)) continue;
        const v = stored(b[a.from]) + stored(b[a.to]);
        if (v > bs) { bm = a; bs = v; }
      }
      if (bm) return opAct(bm, obs, `ボス前の送り：テレポート${b[bm.from].pips}を合成（${bs}体を相手へ）`);
      let bc = null;
      for (const a of obs.legal.acts) {
        if (a.result !== 'copy' || !b[a.from] || b[a.from].type !== 'joker' || stored(b[a.to]) <= 0) continue;
        if (mode === 'near' && !nearFull(b[a.to])) continue;
        if (!bc || stored(b[a.to]) > stored(b[bc.to])) bc = a;
      }
      if (bc) return opAct(bc, obs, `ボス前の送り：ジョーカー${b[bc.from].pips}でテレポート（${stored(b[bc.to])}体）をコピーして相方を作る`);
      return null;
    }
    // 送るかどうか：null（送らない）／'all'（格納のあるテレポートを全部）／'near'（残りの格納数が少ないテレポートだけ）
    function wantSend(obs) {
      if (obs.phase !== 'wave' || obs.timeLeft == null) return null;
      const b = obs.board, tot = storedTotal(b);
      if (!tot) return null;
      const due = (n, k) => obs.timeLeft <= 0.1 * n + Math.ceil(k / 2) * O.sendOpTime + O.sendMargin ? true : false;
      const nT = b.filter(d => stored(d) > 0).length;
      if ((O.selfBosses || []).includes(obs.bossType)) return tot > O.selfMax && due(tot, nT) ? 'all' : null;   // 自爆（多すぎる分は送る）
      if ((O.sendBosses || []).includes(obs.bossType)) return due(tot, nT) ? 'all' : null;
      const near = b.filter(nearFull);
      if (!near.length) return null;                                                                     // 持ち越す
      // 送る見込みのテレポート：残りが少ないものと、それと組める（同じ出目で残りが pairFull 未満の）もの
      const sendable = b.filter(d => isTele(d) && stored(d) > 0 && teleRem(d) < O.pairFull && near.some(x => x !== d && x.pips === d.pips || x === d));
      return due(sendable.reduce((s, d) => s + stored(d), 0), sendable.length) ? 'near' : null;
    }
    // 出目上げ・テレポートづくりが止まったのに活性していたら、無理のない形で活性を切る
    function cutActive(obs) {
      if (!O.cutAct || obs.phase !== 'wave' || obs.wave < 2 || teleNeedAct(obs)) return null;
      const b = obs.board;
      if (!sunActive(b)) return null;   // 太陽が活性していなければ切る必要はない
      const merges = obs.legal.acts.filter(a => a.result === 'merge');
      if (obs.wave <= O.cutSunUntil) {
        const ps = protectedSuns(obs, b);
        let bs = null;
        for (const a of merges) if (b[a.from].type === 'sun' && b[a.to].type === 'sun' && !ps.has(a.from) && !ps.has(a.to) && (!bs || b[a.to].pips < b[bs.to].pips)) bs = a;
        if (bs) return opAct(bs, obs, `活性を切る：守りでない太陽${b[bs.to].pips}どうしを合成`);
        const gm0 = new Set(mainMoonCells(b, obs));
        let bm0 = null;
        if (moonActive(b)) for (const a of merges) if (b[a.from].type === 'moon' && b[a.to].type === 'moon' && !gm0.has(a.from) && !gm0.has(a.to) && (!bm0 || b[a.to].pips < b[bm0.to].pips)) bm0 = a;
        if (bm0) return opAct(bm0, obs, `活性を切る：守りでない月${b[bm0.to].pips}どうしを合成`);
        if (obs.legal.summon && b.some(d => !d)) return opSummon('活性を切る：召喚（太陽の個数をずらす）');
        return null;
      }
      if (!moonActive(b)) return null;
      const gm = new Set(mainMoonCells(b, obs));
      let bm = null;
      for (const a of merges) if (b[a.from].type === 'moon' && b[a.to].type === 'moon' && !gm.has(a.from) && !gm.has(a.to) && (!bm || b[a.to].pips < b[bm.to].pips)) bm = a;
      return bm ? opAct(bm, obs, `活性を切る：使わない月${b[bm.to].pips}どうしを合成`) : null;
    }
    // 1W成長連鎖
    function growthChain(obs) {
      if (obs.phase !== 'wave' || obs.wave > O.chainWaves) return null;
      if (obs.wave === 1 && S.w1GoWave !== 1) return null;   // W1は盤面を広げ始めてから
      if (!S.chainTried) S.chainTried = new Set();
      const b = obs.board;
      const gl = d => (d && d.type === 'growth' && d.state && d.state.growLeft != null) ? d.state.growLeft : null;
      const soon = b.map((d, i) => i).filter(i => gl(b[i]) != null && gl(b[i]) <= O.chainLeft);
      if (!soon.length) return null;
      if (b.some(d => gl(d) != null && gl(d) > O.chainLeft)) return null;   // ほかに成長がある
      const p = Math.min(...soon.map(i => b[i].pips));
      const ctl = obs.control || {};
      const busy = ctl.dragging || ctl.actReadyIn > 0;
      const tried = soon.some(i => S.chainTried.has(b[i].id));
      const lastMoment = Math.min(...soon.map(i => gl(b[i]))) <= O.chainCopyAt;
      const jokerCopy = () => {
        if (busy) return null;
        if (!tried && !lastMoment && obs.legal.summon && b.some(d => !d)) return null;   // まだ召喚を試せる
        const a = obs.legal.acts.find(x => x.result === 'copy' && b[x.from].type === 'joker' && b[x.to].type === 'growth' && b[x.from].pips === p);
        return a ? opAct(a, obs, `1W成長連鎖：ジョーカー${p}で成長をコピー`) : null;
      };
      if (p === 1) {
        if (obs.legal.summon && b.some(d => !d) && !lastMoment) { soon.forEach(i => S.chainTried.add(b[i].id)); return opSummon('1W成長連鎖：成長が出るまで召喚'); }
        return jokerCopy();
      }
      if (!busy) for (const t of ['sun', 'moon']) {
        const a = obs.legal.acts.find(x => x.result === 'merge' && b[x.from].type === t && b[x.to].type === t && b[x.to].pips === p - 1);
        if (a) { soon.forEach(i => S.chainTried.add(b[i].id)); return opAct(a, obs, `1W成長連鎖：${t === 'sun' ? '太陽' : '月'}${p - 1}どうしを合成（成長${p}を狙う）`); }
      }
      return jokerCopy();
    }
    // テレポートを出す：テレポートが少なく、ジョーカーでコピーできるテレポートもないとき、守りでないダイスどうしを合成
    function teleMake(obs) {
      if (obs.phase !== 'wave' || obs.wave < 2 || teleNeedAct(obs)) return null;
      const b = obs.board;
      if (count(b, 'teleport') >= O.teleMin) return null;
      const g = guard(obs, b);
      if (obs.legal.acts.some(a => a.result === 'copy' && !g.has(a.from) && b[a.to].type === 'teleport')) return null;
      let bm = null;
      for (const a of obs.legal.acts) {
        if (a.result !== 'merge' || g.has(a.from) || g.has(a.to)) continue;
        const t = b[a.from].type;
        if (t === 'teleport' || t === 'growth' || b[a.to].type !== t) continue;
        if (!bm || b[a.to].pips < b[bm.to].pips) bm = a;
      }
      return bm ? opAct(bm, obs, `テレポートを出す：守りでない${b[bm.to].type}${b[bm.to].pips}どうしを合成（テレポート${count(b, 'teleport')}個）`) : null;
    }
    function telePu(obs) {
      const d = obs.deck.find(x => x.type === 'teleport'); if (!d || d.puCost == null) return null;
      if (!(obs.legal.powerUp || []).includes('teleport')) return null;
      const b = obs.board;
      if (b.some(x => x && x.type === 'growth')) return null;   // 成長の連鎖が続いている間は上げない
      const tp = b.reduce((s, x) => s + (isTele(x) ? x.pips : 0), 0);
      if (tp < O.telePuPips) return null;
      let goal = tp >= O.telePuPips3 ? 3 : 2;
      if (obs.bossType === 'leon') goal = Math.min(goal, O.telePuLeon);
      if (d.lv >= goal) return null;
      if (obs.sp < d.puCost) return null;
      return { ops: [{ op: 'powerUp', type: 'teleport' }], more: true, note: `PU テレポート Lv${d.lv}→${d.lv + 1}` };
    }


    // ---------- 対面ごとの動き（1.7.0） ----------
    const busyNow = obs => { const c = obs.control || {}; return !!(c.dragging || c.actReadyIn > 0); };
    const teleMerges = obs => obs.legal.acts.filter(a => a.result === 'merge' && isTele(obs.board[a.from]) && isTele(obs.board[a.to]));
    // 核対面：相手のスライムが1つ目の角を越えたら、slimeGap 秒おきに送る
    function slimeSend(obs) {
      const op = obs.opponent;
      if (!op || op.phase !== 'boss' || !op.boss || op.boss.type !== 'slime') return null;
      const key = op.wave;
      if (S.slimeWave !== key) {
        if (!op.front || op.front.progress * 12 < O.slimeCorner) return null;
        S.slimeWave = key; S.slimeLast = -99;
        ctx.log(`核対面：相手のスライムが1つ目の角を越えた。${O.slimeGap}秒おきにテレポートを送る`);
      }
      if (!storedTotal(obs.board)) return null;
      if (obs.t - S.slimeLast < O.slimeGap - 1e-9) return null;
      if (busyNow(obs)) return 'wait';
      const r = sendStep(obs, 'all'); if (!r) return null;
      if (r.ops[0].expect === 'merge') { S.slimeLast = obs.t; r.note = r.note.replace('ボス前の送り', '相手のスライムに合わせた送り'); }
      else r.note = r.note.replace('ボス前の送り', '相手のスライムに合わせた送り');
      return r;
    }
    // ノーマル対面（W6以降）：通常の月太陽AI。ナイト・レオン前は、格納の入ったテレポートを合成できる組で送る
    function normalLate(obs) {
      if (obs.phase === 'wave' && obs.timeLeft != null && (O.normalSendBosses || []).includes(obs.bossType)) {
        const b = obs.board;
        const ms = teleMerges(obs).filter(a => stored(b[a.from]) + stored(b[a.to]) > 0);
        if (ms.length) {
          const cells = new Set(); for (const a of ms) { cells.add(a.from); cells.add(a.to); }
          let tot = 0, n = 0; for (const i of cells) if (stored(b[i]) > 0) { tot += stored(b[i]); n++; }
          if (obs.timeLeft <= 0.1 * tot + Math.ceil(n / 2) * O.sendOpTime + O.sendMargin) {
            if (busyNow(obs)) return null;
            let bm = null, bs = -1;
            for (const a of ms) { const v = stored(b[a.from]) + stored(b[a.to]); if (v > bs) { bm = a; bs = v; } }
            return opAct(bm, obs, `ノーマル対面：${obs.bossType === 'knight' ? 'ナイト' : 'レオン'}前の送り：テレポート${b[bm.from].pips}を合成（${bs}体を相手へ）`);
          }
        }
      }
      return NORMAL.decide(obs);
    }
    // 陰陽対面：出目 yyPips 以上のテレポートの組を守り、ナイトの出現演出の終わりで送る
    function yyPair(b) {
      let best = null;
      for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
        const x = b[i], y = b[j];
        if (!isTele(x) || !isTele(y) || x.pips !== y.pips || x.pips < O.yyPips) continue;
        const k = x.pips * 1000 + stored(x) + stored(y);
        if (!best || k > best.k) best = { i, j, k };
      }
      return best;
    }
    function yyDecide(obs) {
      const b = obs.board, P = yyPair(b);
      if (P) {
        const tot = stored(b[P.i]) + stored(b[P.j]);
        const introEnd = obs.phase === 'intro' && obs.nextBoss && obs.nextBoss.type === 'knight' && obs.introLeft != null && obs.introLeft <= O.yyIntroLead;
        const missed = obs.phase === 'boss' && obs.boss && obs.boss.type === 'knight' && !obs.boss.part && obs.boss.cast === 0;
        if (tot > 0 && (introEnd || missed) && S.yySentWave !== obs.wave) {
          if (busyNow(obs)) return null;
          const a = obs.legal.acts.find(x => x.result === 'merge' && ((x.from === P.i && x.to === P.j) || (x.from === P.j && x.to === P.i)));
          if (a) { S.yySentWave = obs.wave; return opAct(a, obs, `陰陽対面：ナイトの出現に合わせてテレポート${b[a.to].pips}の組を合成（${tot}体を相手へ）`); }
        }
        const danger = obs.enemies.some(e => (!e.bossLike || e.kind === 'mid') && e.pos >= O.dangerLine);
        if (!danger) {
          const o2 = Object.assign({}, obs, { legal: Object.assign({}, obs.legal, { acts: obs.legal.acts.filter(a => !(a.result === 'merge' && [P.i, P.j].some(c => c === a.from || c === a.to))) }) });
          return NORMAL.decide(o2);
        }
      }
      return NORMAL.decide(obs);
    }

    function decideInner(obs) {
      if (obs.over) return null;
      const b = obs.board;
      const moonNextToSun = b.some((d, i) => d && d.type === 'moon' && d.pips >= O.moonAdjMin && NB[i].some(j => b[j] && b[j].type === 'sun'));
      const needMoon = obs.wave >= 3 && (!O.moonNeedsUse || b.some(d => d && d.type === 'moon' && d.pips >= 4)) && (!O.moonAdjMin || moonNextToSun);
      const front = obs.enemies.find(e => e.kind !== 'boss');
      const frontPos = front ? front.pos : 0;
      const moonStar = b.some(d => d && d.type === 'moon' && d.pips === 7);
      const starDone = b.some((d, i) => d && d.type === 'moon' && d.pips === 7 && NB[i].some(j => b[j] && b[j].type === 'sun' && b[j].pips >= 4));
      const otherStar = b.some(d => d && d.type !== 'moon' && d.pips === 7);
      const lead = obs.enemies.length ? obs.enemies[0].pos : 0;
      sunTargets = O.sevenTarget && lead >= 8.5 ? [4, 7] : [4];
      leadPos = lead;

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

      if (O.w12GrowthAlways && obs.wave <= 2 && lead < O.earlyLine) {
        let bg = null;
        for (const a of copyCands(obs)) if (b[a.from].type === 'joker' && b[a.to].type === 'growth' && b[a.to].pips < 7 && (!bg || b[a.from].pips > b[bg.from].pips)) bg = a;
        if (bg) return opAct(bg, obs, `W${obs.wave}：2つ目の角を越えるまではジョーカー${b[bg.from].pips}で成長をコピー`);
      }

      const eatJudge = () => obs.wave <= 3 || otherStar || moonStar || S.lastBossKill <= O.knightEatKill || storedTotal(b) >= O.selfMin; // 格納があれば自爆のために受ける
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
      if (frontPos < 8.5) { const r = highJokerGrowthCopy(obs, moonStar); if (r) return r; }
      if (frontPos < O.prepLine) { const r = reservedGrowthCopy(obs); if (r) return r; }
      if (O.w1MoonMerge && obs.wave === 1 && frontPos >= O.prepLine) {
        const a = obs.legal.acts.find(x => x.result === 'merge' && b[x.from].type === 'moon' && b[x.to].type === 'moon' && b[x.to].pips === 1);
        if (a) return opAct(a, obs, 'W1：先頭が真ん中を越えたので出目1の月どうしを合成');
      }

      const need = teleNeedAct(obs);
      if (need) {
        const tag = { danger: '先頭が2つ目の角を越えた', full: '雑魚がテレポートの空きより多い', leon: 'レオン前' }[need] + '：活性';
        const r = frontPos >= 8.5 ? repairDanger(obs, needMoon, tag, true) : repair(obs, needMoon, tag, true, false, true);
        if (r) return r;
        if (isActive(b, needMoon)) return pu(obs) || idle(`${tag}：活性済み`);
        return idle(`${tag}：打てる立て直しなし`);
      }
      if (S.frozenWave === obs.wave && O.resumeGap > 0 && frontPos < O.prepLine - O.resumeGap && obs.wave >= 3) S.frozenWave = 0;
      if (S.frozenWave === obs.wave && O.alwaysBuildWave && obs.wave >= O.alwaysBuildWave && frontPos <= O.resumeLine && S.judgedAt < 0) {
        S.judgedAt = obs.t; S.frozenWave = 0; S.weakWave = obs.wave; S.buildWave = obs.wave;
        ctx.log(`W${obs.wave}：押し返したので、火力に関係なく出目上げを再開`);
      }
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
        const r = sunWaitFix(obs) || repair(obs, needMoon, '停止中の立て直し'); if (r) return r;
        if (moonStar && !starDone) { const a = seekAdjacency(obs, guard(obs, b), '停止中', false); if (a) return a; }
        const why = S.judgedAt >= 0 ? '火力は足りている' : obs.wave >= O.weakWave && O.weakWave > 0 ? '押し返し待ち' : 'レーンの真ん中を越えた';
        return pu(obs) || idle(`停止中：活性を保ってSPを貯める（${why}）`);
      }
      if (S.weakWave === obs.wave && S.judgedAt >= 0 && frontPos > O.resumeLine) S.judgedAt = -1;

      if (obs.wave === 1) {
        const sc = count(b, 'sun');
        if (S.w1GoWave !== obs.wave && (frontPos >= O.w1GoLine || (obs.timeLeft != null && obs.timeLeft <= O.w1GoLeft) || (sc > 0 && !SUN_ALL.includes(sc)))) S.w1GoWave = obs.wave;
        const go = S.w1GoWave === obs.wave;   // 2つ目の角・残り35秒・太陽の活性が切れた、のどれかで広げ始める
        if (sc === 0 && !go) return obs.legal.summon ? opSummon('W1：太陽が出るまで召喚') : (w12SpFix(obs, 'W1') || idle('W1：SP待ち'));
        if (!go) return idle('W1：太陽1個で貯める（2つ目の角・残り35秒・太陽の活性が切れるまで）');
        return expand(obs, 'W1：盤面を広げる') || pu(obs) || idle('W1：2つ目の角まで広げて待つ');
      }
      if (obs.wave === 2) {
                if (obs.sp < costN(obs.summonCost, O.w2Spare)) return w12SpFix(obs, 'W2') || pu(obs) || idle(`W2：SPに余裕がない（召喚${O.w2Spare}回分未満）ので動かさない`);
        return expand(obs, 'W2：盤面を広げる') || pu(obs) || idle('W2：2つ目の角まで広げて待つ');
      }

      if (obs.wave >= 3 && obs.timeLeft != null && obs.timeLeft <= O.noBuildLeft) {
        const late = false; // 1.1.0：残り10秒の両活性はしない（レオンは teleNeedAct で）
        if (late && !isActive(b, needMoon)) return repair(obs, needMoon, `残り${O.activateLeft}秒：両活性`, true, false, true) || idle(`残り${O.activateLeft}秒：打てる立て直しなし`);
        return sunWaitFix(obs) || pu(obs, reserve5(obs)) || idle(late ? `残り${O.activateLeft}秒：両活性を保ってボスを待つ` : `残り${O.noBuildLeft}秒以下なので出目上げを始めない`);
      }

      const res = reserve5(obs);
      const weak = S.weakWave === obs.wave;
      const repair7 = tag => { if (!teleNeedAct(obs)) return null; over7Now = true; try { return repair(obs, needMoon, tag); } finally { over7Now = false; } };
      if (tsumi(obs, b)) return repair7('詰み：活性の立て直し') || pu(obs) || idle('詰み：作り込みをやめた');
      if (!weak && starDone && ['leon', 'knight'].includes(obs.bossType))
        return repair7('月の星（太陽隣接済み）：レオン・ナイト前の両活性') || pu(obs) || idle('月の星（太陽隣接済み）：レオン・ナイト前は動かさない（両活性済み）');
      if (!weak && obs.bossType === 'leon' && !(moonStar && !starDone) && isActive(b, needMoon) && S.lastBossKill <= O.leonIdleKill && obs.wave >= 3) return pu(obs) || idle('レオン前：火力に余裕があるので放置');
      if (!weak && obs.wave >= O.startWave && S.buildWave !== obs.wave && !(O.startOnce && S.started)) {
        if (obs.sp >= need10(obs)) { S.buildWave = obs.wave; S.started = true; S.spending = true; }
        else {
          // 1.1.0：出目上げ前の活性の立て直しはしない
          if (moonStar && !starDone) { const a = seekAdjacency(obs, guard(obs, b), '出目上げ前', false); if (a && a.ops[0].op !== 'summon') return a; }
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

    return {
      decide(obs) {
        if (obs.over) return null;
        if (MU === 'asn' || MU === 'fireflow') return NORMAL.decide(obs);
        if (MU === 'yinyang') return yyDecide(obs);
        if (MU === 'normal' && obs.wave >= O.normalFromWave) return normalLate(obs);
        if (SLIME) { const r = slimeSend(obs); if (r === 'wait') return null; if (r) return r; }
        { const r = growthChain(obs); if (r) return r; }
        const ctl0 = obs.control || {};
        { const mode = wantSend(obs);
          if (mode) {
            if (ctl0.dragging || ctl0.actReadyIn > 0) return null;
            const r = sendStep(obs, mode); if (r) return r;
          } }
        { const r = telePu(obs); if (r) return r; }
        // 格納の入ったテレポートは、送り以外では合成しない（合法手から外す）
        { const b0 = obs.board, noGrowCopy = obs.wave <= O.chainWaves;
          obs = Object.assign({}, obs, { legal: Object.assign({}, obs.legal, { acts: obs.legal.acts.filter(a => !(a.result === 'merge' && (stored(b0[a.from]) > 0 || stored(b0[a.to]) > 0 || (isTele(b0[a.from]) && isTele(b0[a.to]))))
            && !(noGrowCopy && a.result === 'copy' && b0[a.to] && b0[a.to].type === 'growth')) }) }); }
        const savedPair = S.pair, savedFix = S.fixPair;
        let r;
        if (ASN) r = asnDecide(obs);
        else {
          r = decideInner(obs);
          if (!(r && r.ops && r.ops.length)) { const m = sun7Merge(obs) || sunIdleFix(obs); if (m) r = m; }
          if (!(r && r.ops && r.ops.length)) { const c = cutActive(obs) || teleMake(obs); if (c) r = c; }
        }
        if (O.mergeDir && r && r.ops && r.ops.length && r.ops[0].op === 'act' && r.ops[0].expect === 'merge' && !r.dirFixed) {
          const op = r.ops[0];
          const rev = obs.legal.acts.find(x => x.result === 'merge' && x.from === op.to && x.to === op.from);
          if (rev && cellRank(op.from) < cellRank(op.to)) {
            const P = S.pair, F = S.fixPair;
            r.ops[0] = Object.assign({}, op, { from: op.to, to: op.from, fromId: op.toId, toId: op.fromId });
            if (P && P.from === op.from && P.to === op.to) S.pair = Object.assign({}, P, { from: op.to, to: op.from, toId: op.fromId });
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

})(CAP);

// ======== 帯5の包み ========
const ASN_DECK = ['bounty', 'assassin', 'sacrifice', 'adaptive', 'joker'];
const isAsn = info => { const od = info && info.opponentDeck; if (!od) return false; const ts = new Set(od.map(d => d.type)); return ASN_DECK.every(t => ts.has(t)); };
// 判断の間隔 0.5秒。ほかの操作の間隔（重ねる・召喚・ドラッグ）はエンジンの既定のまま。暗殺対面だけ土台どおり asnSpeed 秒
// 推し対面（opSpeed）は、重ねる・召喚・ドラッグの間隔も opSpeed 秒（0.5。ユーザー 2026-12-18）
const sp4 = v => ({ interval: v, actInterval: v, summonInterval: v, dragTime: v });
const LIMITS = (o, info) => (o.asnMode && o.asnSpeed && isAsn(info)) ? sp4(o.asnSpeed) : o.opSpeed ? sp4(o.opSpeed) : { interval: 0.5 };
const B5 = { aiSpeed: null, useHpScale: true };
const DECKS = {
  rdr_b5_p5: { base: 'moonsun_switch_ranker', name: '帯5 月11太陽スイッチ', desc: '月・太陽・スイッチ・成長・ジョーカー（ランカー月太陽スイッチAI 1.2.1 が土台）', options: { opSpeed: 0.5 } },
  rdr_b5_p6: { base: 'moonsun_switch_ranker', name: '帯5 月11太陽盾11', desc: '月・太陽・盾・成長・ジョーカー（ランカー月太陽スイッチAI 1.2.1 の月太陽の部分。盾はW4の終わりからLv5）', options: { opSpeed: 0.5 } },
  rdr_b5_p2: { base: 'moonsun_royal', name: '帯5 月11太陽ロイヤル', desc: '月・太陽・ロイヤル・成長・ジョーカー（月太陽ロイヤル基本AI 1.8 が土台。W2から、召喚5回分のSPがあればロイヤルのペアを打つ）', options: { opSpeed: 0.5, spFire: true, rfKeep: 5, rfFromWave: 2 } },
  rdr_b5_n8: { base: 'moonsun_switch_ranker', name: '帯5 月太陽吹雪', desc: '月・太陽・吹雪・成長・ジョーカー（ランカー月太陽スイッチAI 1.2.1 の月太陽の部分。吹雪はW4の終わりからLv3）', options: {} },
  rdr_b5_n9: { base: 'moonsun_switch_ranker', name: '帯5 月太陽盾', desc: '月・太陽・盾・成長・ジョーカー（ランカー月太陽スイッチAI 1.2.1 の月太陽の部分。盾はW4の終わりからLv5）', options: {} },
  rdr_b5_n12: { base: 'moonsun_switch_ranker', name: '帯5 月太陽テレポ', desc: '月・太陽・テレポート・成長・ジョーカー（ランカー月太陽スイッチAI 1.2.1 の月太陽の部分。テレポートは数合わせ）', options: {} },
};
// ---- ロイヤルを打つ（月11太陽ロイヤル。spFire）：SPがあるうちは、ロイヤルのペアを出目の高いほうから打つ ----
//   相手がいる（対戦）・通常ウェーブ・自分の先頭が rfSafeLine の手前・召喚 rfKeep 回分のSPがある・W rfFromWave 以降
const costN = (c, n) => n * c + 5 * n * (n - 1);
function royalFire(O, obs) {
  if (!O.spFire || obs.over || obs.phase !== 'wave' || obs.wave < O.rfFromWave) return null;
  if (!obs.opponent) return null;
  if (obs.control && obs.control.actReadyIn > 1e-9) return null;
  const front = obs.enemies.find(e => e.kind !== 'boss'); if (front && front.pos >= O.rfSafeLine) return null;
  if (obs.sp < costN(obs.summonCost, O.rfKeep)) return null;
  const b = obs.board; let best = null;
  for (const a of obs.legal.acts) if (a.result === 'merge' && b[a.from].type === 'royal' && b[a.to].type === 'royal' && (!best || b[a.to].pips > b[best.to].pips)) best = a;
  if (!best) return null;
  return { ops: [{ op: 'act', from: best.from, to: best.to, fromId: b[best.from].id, toId: b[best.to].id, expect: 'merge' }], more: true, note: `ロイヤルを打つ（SPあり）：ロイヤル${b[best.to].pips}` };
}
const RF = { spFire: false, rfFromWave: 1, rfSafeLine: 6.0, rfKeep: 1 };
for (const id of Object.keys(DECKS)) {
  const D = DECKS[id], A = BASE[D.base];
  RD.defineAgent(id, Object.assign({}, A, { name: D.name, desc: D.desc,
    options: Object.assign({}, A.options, B5, RF, JSON.parse(JSON.stringify(D.options))),
    limits: LIMITS,
    create(ctx) {
      const inner = A.create(ctx), O = ctx.options;
      return { decide(obs) { return royalFire(O, obs) || inner.decide(obs); } };
    } }));
}
})();
