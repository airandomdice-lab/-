// rdr_b5_misc 0.1.0 — 帯5（トロフィークラス19・20）その他の系統のデッキ別AI（AI API v1・AnotherRD 1.6.0 で測定）
// リリース版対戦AI作成プロジェクト（2026-12-18）。作業計画「帯5_AI作業計画」0.2、構想メモ「帯5_構想メモ」0.5 §3.1・§3.2。
//
// AIのID（1デッキに1つ。推し対面と通常の対面は別のAI）
//   rdr_b5_p3 ：楽園ほの風呂（推し対面）          炎・フロー・ロイヤル・成長・ジョーカー／楽園
//   rdr_b5_p7 ：プリズム懸賞金暗殺（推し対面）    懸賞金・暗殺・生贄・適応・ジョーカー／光のプリズム
//   rdr_b5_n10：台風フロー（通常の対面）          台風・テレポート・フロー・成長・ジョーカー／光のプリズム・プラズマシールド・航海日記
//   （rdr_b5_p3_basic・rdr_b5_p3_flowspec は楽園ほの風呂の中身。単独でも動くが、対戦の相手としては rdr_b5_p3 を使う）
//
// 楽園ほの風呂（ユーザー 2026-12-18）：試合の最初に半々の確率で、炎フローロイヤル基本AI 1.4.1 か炎フローAIフロー特化版 1.2 の
//   どちらかの動きをする（ctx.rng。オプション pick で決め打ちもできる）。2つの中身はユーザーのAIのまま（登録IDだけ変えた）。
//   懸賞金暗殺の相手（相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカー）では、判断と操作を0.1秒にする動きもそのまま残す（ユーザー）。
//   星（出目7）のジョーカーはフローだけコピーする（合法手から外す。例外なし。ユーザー）。
// プリズム懸賞金暗殺（ユーザー 2026-12-18）：判断の間隔は0.5秒（試合を通して）。統合ナレッジの懸賞金暗殺AI 1.3 をコメントから作り直したもの
//   （序盤＝召喚コスト100以下：ジョーカーで生贄→懸賞金をコピー、生贄同士、出目2以上の懸賞金＋適応、懸賞金同士。中盤以降：生贄同士、
//   出目1ジョーカーで暗殺をコピー、ジョーカーで懸賞金→生贄→暗殺、懸賞金＋適応、懸賞金同士、暗殺＋適応・暗殺同士（出目3以上→低い出目）、
//   適応＋生贄、適応同士。2W以降は生贄をLv2までPU、生贄の合計出目4を下回る合成はしない）に、次を足した：
//   ・序盤に手がないとき、相手のダイスが6個以下なら暗殺を撃つ（earlyAsn。暗殺＋適応・暗殺同士・出目1ジョーカーで暗殺をコピー）。
//   ・相手の暗殺の予告が来たダイスは、合成・コピーで逃がす（dodge。懸賞金の印の付いたダイスには重ねない）。
//   星のジョーカー：懸賞金暗殺では星ができることはない（ユーザー）ので、制限は付けていない。
// 台風フロー：帯4の台風フロー（rdr_b4_r5。rdr_b4_typhoon 0.1.0）の核をそのまま写して、IDを付け直したもの。星のジョーカーは帯4のまま（制限なし）。
// ミスとロイヤルで固まる仕組みは持たない（本体の共通の包みが受け持つ）。オプションの tc・連勝数では強さを変えない。

// ================= 炎フローロイヤル基本AI 1.4.1（ユーザーのAI。登録IDだけ rdr_b5_p3_basic に変えた） =================
// 炎フローロイヤル基本AI（炎フロイ）1.4.1（AI API v1／AI_AGENT_GUIDE 1.13.x・AIRandomDicesim 4.3.4 で確認）
// 登録ID：fire_flow_royal_basic（ほかのAIと同時に読み込めるよう、IDを分けている）
// 想定デッキ：炎・フロー・ロイヤル・成長・ジョーカー　想定フィールド：神々の楽園　想定する本家バージョン：どれでも
// 対戦用（フロー・ロイヤルは対戦でしか効かない。練習では「相手のモンスターが中央を超えていない」扱い）
// 変更：1.1　2W以降は炎の残り回数が6割（30回）を切ったらすぐ再点火。やることがないときは炎の再点火（残り回数が最も少ない炎）
//       1.2　様子見の間も召喚。1Wのジョーカーは出目2以下の成長をコピー、埋まったらフロー同士は出目1だけ、埋まっていなくても炎同士を合成。
//            2Wのクリティカル炎の出目上げを様子見の間も行い、終わる条件を「両方に出目2以上の炎がある、または片方が出目3以上」に。
//            出目上げは炎以外のダイスも使い、合計出目の制限の代わりに「どちらかのクリティカルマスに炎が残る」を条件にする。
//            合計出目の制限で、クリティカルマスの炎を合成に使うとそのマスの炎はなくなるとして数える（できるダイスは炎とは限らない）
//       1.3　2Wで相手が中央の手前のとき、合成するフロー同士を出目1だけに
//       1.4　2Wの出目上げの「クリティカルマスのダイス＋同じ出目のダイス」でジョーカー同士を合成しない（クリティカルマスのジョーカーは炎のコピーに使う）
//       1.4.1　暗殺対面（相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがすべてある）を追加（炎フローAIフロー特化版 1.2 と同じ動き）。
//              ファイル全体を (() => { … })(); で包んだ
//
// 暗殺対面（1.4.1。asnMode）：ほかの立ち回りは使わない。操作速度・判断速度を0.1秒に（判断の間隔・重ねる操作の間隔・召喚の間隔・ドラッグ時間。asnSpeed）
//   1. 暗殺が飛んできたとき（着弾の早い順。ドラッグが着弾までに終わらないときはしない。ほかの暗殺の予告マスへは動かさない）
//      炎：盤面の最後の炎（炎が1個）なら、同じ出目のジョーカーで炎をコピーする。それ以外の炎は避けない
//      フロー・ロイヤル：懸賞金の付いていない同じ種類・同じ出目のダイスへ合成して逃がす
//      ジョーカー：同じ出目の 炎 → ロイヤル → 成長 の順にコピーして避ける
//      成長：避けない
//   2. 召喚（盤面を広げる）
//   3. こちらの先頭のモンスターが2つ目の角（8.5）を越えたら、フロー同士を合成（低い出目から）
//   4. することがなければ炎の再点火（残り回数が最も少ない炎）
//
// 用語
//   クリティカルマス：神々の楽園の会心マス（2つ）。楽園でなければクリティカルマスの規則は使わない
//   炎の残り回数：炎の火力 power は1発ごとに0.02下がる（1→0）。残り回数＝power÷0.02
//   クリティカル炎の合計：2つのクリティカルマスの上の炎の出目の合計（炎でなければ0）
//   相手のモンスターが中央を超えている：相手トラックの先頭の敵の進み具合 progress が 0.5 を超えている
//
// 全ウェーブ共通の約束
//   ・炎の残り回数が3回（2W以降は最大50回の6割＝30回）を切ったら、別の炎にかざして再点火（最優先。かざす操作は間隔の制限なし）
//   ・やることがないとき（様子見・ドラッグ待ちを含む）：残り回数が最も少ない炎を別の炎にかざして再点火（満タンの炎しかなければしない）
//   ・クリティカルマスの上のダイスを合成に使うとき：その出目が2以下ならクリティカルマスへ向かって合成（合成先＝クリティカルマス）、
//     3以上ならクリティカルマスから逃がすように合成（合成元＝クリティカルマス）
//   ・炎同士の合成は、盤面の炎が4個以上のときだけ（合成で炎が2個減り、1個以下になるのを避ける）
//   ・炎同士の合成で、クリティカル炎の合計が下がって「1W：2以下」「2W以降：3以下」になるものはしない
//     （合成に使ったクリティカルマスの炎は、向かう合成でも逃がす合成でもなくなるとして数える。2Wの出目上げだけは別の条件）
//
// 1W
//   召喚で盤面を埋める
//   出目2以下のジョーカーで出目2以下の成長をコピー
//   出目2の成長があれば（埋まっていなくても）出目1フロー同士 → 出目1炎同士
//   盤面が埋まったら、出目1のフロー同士
//   埋まっていなくても炎同士（低い出目から）
// 2W（開始15秒は様子見：召喚・再点火・クリティカル炎の出目上げだけ）
//   クリティカル炎が「両方に出目2以上の炎がある、または片方が出目3以上」になるまで、クリティカルマスを含む合成で出目上げ（様子見の間も）
//     クリティカルマスのダイス（ジョーカー以外）＋同じ出目のダイス → クリティカルマスのジョーカーで外の炎をコピー → ジョーカーでクリティカルマスのダイスをコピーして相方を作る
//     条件：合成した後も、どちらかのクリティカルマスに炎が残る（合成に使ったクリティカルマスは炎でなくなるとして数える。合計出目の制限はかけない）
//           クリティカルマスに炎が1つもないときは、この条件はかけない
//   相手のモンスターが中央を超えている：フローLv3までPU → フロー同士は合成しない → ジョーカーでフローをコピー → 炎同士 → 出目1ロイヤルを打つ
//   超えていない：出目1のフロー同士 → ジョーカーでロイヤルをコピー
// 3W以降（開始10秒は様子見：召喚・再点火だけ）
//   フローLv4までPU → ロイヤルを打つ（高い出目から）→ 炎同士 → ジョーカーで全てフローをコピー
//   打てるロイヤル（同じ出目のロイヤルの組）がなければ フローLv5までPU
// 召喚：PUの目標があってSPが足りない間は召喚しない（options.saveForPU）
(() => {
'use strict';

// 暗殺対面の判定：相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがすべて入っている
const FFRB_ASN_DECK = ['bounty', 'assassin', 'sacrifice', 'adaptive', 'joker'];
function ffrbIsAsn(info) {
  const od = info && info.opponentDeck; if (!od) return false;
  const ts = new Set(od.map(d => d.type));
  return FFRB_ASN_DECK.every(t => ts.has(t));
}

RD.defineAgent('rdr_b5_p3_basic', {
  name: '炎フローロイヤル基本AI',
  desc: '炎・フロー・ロイヤル・成長・ジョーカー用（神々の楽園想定・対戦用）。炎の残り回数が3回（2W以降は6割）を切ったらかざして再点火。やることがないときも炎の再点火。様子見の間も召喚。1Wは盤面を埋め、出目2以下のジョーカーで成長をコピー、出目2成長があれば出目1のフロー同士・炎同士、埋まったら出目1のフロー同士、埋まっていなくても炎同士。2Wは様子見の間もクリティカルマスの炎の出目上げ（両方2以上か片方3以上まで。どちらかのクリティカルマスに炎を残す）、15秒後から相手の先頭が中央を超えていればフローLv3・ジョーカーでフローをコピー・炎同士・出目1ロイヤル、超えていなければ出目1のフロー同士・ジョーカーでロイヤルをコピー。3W以降は10秒様子見の後、フローLv4・ロイヤルを打つ・炎同士・ジョーカーでフローをコピー、打てるロイヤルがなければフローLv5。クリティカルマスのダイスは出目2以下なら向かって、3以上なら逃がして合成。炎は4個以上のときだけ合成し、クリティカル炎の合計を1Wは2以下・2W以降は3以下に下げない。暗殺対面（相手に懸賞金・暗殺・生贄・適応・ジョーカー）は速度0.1秒で、暗殺避け（最後の炎はジョーカーでコピー、フロー・ロイヤルは懸賞金のない同じダイスへ合成、ジョーカーは炎→ロイヤル→成長をコピー）→召喚→2角を越えたらフロー同士→することがなければ再点火。',
  // 暗殺対面では操作速度・判断速度を asnSpeed 秒に（それ以外はシミュレータの設定のまま）
  limits: (o, info) => (o.asnMode && o.asnSpeed && ffrbIsAsn(info)) ? { interval: o.asnSpeed, actInterval: o.asnSpeed, summonInterval: o.asnSpeed, dragTime: o.asnSpeed } : null,
  options: {
    asnMode: true,           // 暗殺対面の動きにする（相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカー）
    asnSpeed: 0.1,           // 暗殺対面の操作速度・判断速度（秒）
    asnCorner: 8.5,          // 暗殺対面：こちらの先頭のモンスターがこの位置（2つ目の角）を越えたらフロー同士を合成
    refuelBelow: 3,          // 1W：炎の残り回数がこれ未満なら再点火
    refuelRatio2: 0.6,       // 2W以降：炎の残り回数が最大のこの割合を切ったら再点火
    idleRefuel: true,        // やることがないときは炎の再点火
    shotCost: 0.02,          // 炎の1発あたりの火力の減り（エンジンの値と同じ）
    watch2: 15,              // 2Wの様子見（秒）
    watch3: 10,              // 3W以降の様子見（秒）
    summonWhileWatching: true, // 様子見の間も召喚する
    critSumMin1: 2,          // 1W：クリティカル炎の合計をこの値以下に下げる炎の合成はしない
    critSumMin2: 3,          // 2W以降：同上
    critToMax: 2,            // クリティカルマスのダイスの出目がこれ以下なら向かって合成、より大きければ逃がす
    minFireToMerge: 4,       // 炎同士を合成するのに必要な盤面の炎の数（合成後に1個以下にしない）
    centerProgress: 0.5,     // 相手の先頭の敵がこれを超えたら「中央を超えている」
    flowLv2W: 3, flowLv3W: 4, flowLvMax: 5,
    saveForPU: true,         // PUの目標があってSPが足りない間は召喚しない
    jokerGrowthAlways: true, // 1Wの「ジョーカーで成長をコピー」を、盤面が埋まった後も行う
    jokerGrowthMaxPips: 2,   // 1Wでジョーカーで成長をコピーする出目の上限
    w1FlowFullMax: 1,        // 1W：盤面が埋まったら合成するフローの出目の上限
    w2FlowMax: 1,            // 2W（相手が中央の手前）：合成するフローの出目の上限
  },
  create(ctx) {
    if (ctx.info.v !== 1) ctx.log(`想定していない版 v${ctx.info.v}`);
    const o = ctx.options;
    const NAME = { fire: '炎', flow: 'フロー', royal: 'ロイヤル', growth: '成長', joker: 'ジョーカー' };
    const nm = t => NAME[t] || t;
    let critCells = null; // 最初の観測で決める
    const ASN = !!(o.asnMode && ffrbIsAsn(ctx.info));   // 暗殺対面

    const normalDecide = (obs) => {
      if (obs.call > 0 && obs.results.some(r => r.reason === 'limit')) return null;
      const b = obs.board, ctl = obs.control || {}, W = obs.wave;
      let mem; try { mem = JSON.parse(obs.memory || '{}') || {}; } catch (e) { mem = {}; }
      if (mem.wsW !== W) { mem.wsW = W; mem.wsT = obs.t; } // ウェーブの始まり（このウェーブを初めて見た時刻）
      const elapsed = obs.t - mem.wsT;
      const out = x => { x.memory = JSON.stringify(mem); return x; };
      if (!critCells) critCells = ((obs.field && obs.field.paradise) || []).map(p => p.cell);
      const isCrit = i => critCells.includes(i);

      const is = (i, t) => !!(b[i] && b[i].type === t);
      const cells = t => [...Array(15).keys()].filter(i => is(i, t) && !b[i].sealed);
      const legal = new Map(obs.legal.acts.map(a => [a.from * 15 + a.to, a]));
      const find = (f, t, res) => { const a = legal.get(f * 15 + t); return a && a.result === res ? a : null; };
      const actReady = !ctl.dragging && !(ctl.actReadyIn > 0);
      const full = b.every(Boolean);
      const act = (a, note) => out({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: b[a.from].id, toId: b[a.to].id, expect: a.result }], more: true, note });

      // ---------- 全ウェーブ共通：再点火（かざす） ----------
      const shotsLeft = i => Math.round(((b[i].state && b[i].state.power) ?? 1) / o.shotCost);
      const hov = obs.legal.hovers || [];
      const maxShots = Math.round(1 / o.shotCost);
      const refuelLine = W >= 2 ? maxShots * o.refuelRatio2 : o.refuelBelow;
      const refuel = (line, why) => { // 残り回数が line 未満の炎を、残り回数が少ない順に再点火
        const low = cells('fire').filter(i => shotsLeft(i) < line).sort((p, q) => shotsLeft(p) - shotsLeft(q));
        for (const f of low) {
          const h = hov.filter(x => x.from === f && x.result === 'refuel').sort((p, q) => shotsLeft(p.to) - shotsLeft(q.to))[0];
          if (h) return out({ ops: [{ op: 'hover', from: h.from, to: h.to }], more: true, note: `${why}：${f}の炎（残り${shotsLeft(f)}回）を${h.to}の炎にかざす` });
        }
        return null;
      };
      { const r = refuel(refuelLine, '再点火'); if (r) return r; }
      // やることがないとき：残り回数が最も少ない炎を再点火（満タンの炎しかなければ何もしない）
      const idle = note => (o.idleRefuel && refuel(maxShots, 'やることがないので再点火')) || out({ ops: [], note });

      // ---------- 様子見 ----------
      const watch = W === 2 ? o.watch2 : W >= 3 ? o.watch3 : 0;
      const watching = obs.phase === 'wave' && elapsed < watch;

      // ---------- 相手の状態 ----------
      const opp = obs.opponent;
      const crossed = !!(opp && opp.front && opp.front.progress > o.centerProgress);

      // ---------- PU → 召喚 ----------
      const deckOf = t => obs.deck.find(x => x.type === t);
      const lv = t => { const d = deckOf(t); return d ? d.lv : 99; };
      const royalPairs = () => {
        const R = cells('royal'), res = [];
        for (let x = 0; x < R.length; x++) for (let y = x + 1; y < R.length; y++) if (b[R[x]].pips === b[R[y]].pips) { const m = mergeOf(R[x], R[y]); if (m) res.push(m); }
        return res.sort((p, q) => b[q.from].pips - b[p.from].pips);
      };
      let puTarget = 0;
      if (!watching) {
        if (W === 2 && crossed) puTarget = o.flowLv2W;
        if (W >= 3) puTarget = royalPairs().length ? o.flowLv3W : o.flowLvMax;
      }
      let savePU = false;
      if (puTarget && lv('flow') < puTarget) {
        if (obs.legal.powerUp.includes('flow')) return out({ ops: [{ op: 'powerUp', type: 'flow' }], more: true, note: `PU フロー Lv${lv('flow') + 1}（目標Lv${puTarget}）` });
        const d = deckOf('flow');
        if (o.saveForPU && d && d.puCost != null) savePU = true;
      }
      if (obs.legal.summon && !(ctl.summonReadyIn > 0) && !savePU && (!watching || o.summonWhileWatching))
        return out({ ops: [{ op: 'summon' }], more: true, note: '召喚' });
      if (!actReady) return idle(watching ? `${W}W 様子見（${Math.ceil(watch - elapsed)}秒）` : null);

      // ---------- 合成の向き（クリティカルマスの規則） ----------
      function mergeOf(x, y) {
        let f = x, t = y;
        const cx = isCrit(x), cy = isCrit(y);
        if (cx || cy) {
          const c = cx ? x : y, other = c === x ? y : x;
          if (b[c].pips <= o.critToMax) { f = other; t = c; } else { f = c; t = other; }
        }
        return find(f, t, 'merge');
      }
      // ---------- 炎の合成の制限 ----------
      const critFire = i => is(i, 'fire') ? b[i].pips : 0;
      const critSum = () => critCells.reduce((s, c) => s + critFire(c), 0);
      const sumMin = W <= 1 ? o.critSumMin1 : o.critSumMin2;
      function fireOk(m) {
        if (cells('fire').length < o.minFireToMerge) return false;
        if (!critCells.length) return true;
        const before = critSum();
        let after = 0;
        for (const c of critCells) after += c === m.to || c === m.from ? 0 : critFire(c);
        return !(after < before && after <= sumMin);
      }
      const pairsOf = (t, maxPips, filter) => { // 同じ種類・同じ出目の合成（低い出目から）
        const L = cells(t), res = [];
        for (let x = 0; x < L.length; x++) for (let y = x + 1; y < L.length; y++) {
          if (b[L[x]].pips !== b[L[y]].pips || b[L[x]].pips > maxPips) continue;
          const m = mergeOf(L[x], L[y]);
          if (m && (!filter || filter(m))) res.push(m);
        }
        return res.sort((p, q) => b[p.from].pips - b[q.from].pips || p.from - q.from);
      };
      const firePairs = (maxPips = 7, filter) => pairsOf('fire', maxPips, m => fireOk(m) && (!filter || filter(m)));
      const mergeNote = (m, label) => `${label}（出目${b[m.from].pips}、${m.from}→${m.to}${isCrit(m.to) ? '・クリティカルマスへ' : isCrit(m.from) ? '・クリティカルマスから逃がす' : ''}）`;
      const jokerCopy = (t, pips) => { // ジョーカーで t をコピー（pips 指定があればその出目だけ。高い出目から）
        const res = [];
        for (const j of cells('joker')) { if (pips && b[j].pips !== pips) continue; for (const x of cells(t)) { const a = find(j, x, 'copy'); if (a) res.push(a); } }
        return res.sort((p, q) => b[q.to].pips - b[p.to].pips || p.from - q.from)[0] || null;
      };

      // ---------- 2W：クリティカルマスの炎の出目上げ ----------
      //   終わる条件：両方に出目2以上の炎がある、または片方が出目3以上の炎
      //   条件：合成・コピーの後も、どちらかのクリティカルマスに炎が残る（触ったクリティカルマスは炎でなくなるとして数える）
      function critRaise() {
        if (critCells.length < 2) return null;
        const cf = critCells.map(critFire);
        if (Math.min(...cf) >= 2 || Math.max(...cf) >= 3) return null;
        const anyFire = critCells.some(c => is(c, 'fire')); // クリティカルマスに炎が1つもなければ、残す炎がないので条件はかけない
        const keepsFire = touched => !anyFire || critCells.some(c => !touched.includes(c) && is(c, 'fire'));
        const order = critCells.filter(c => b[c]).sort((p, q) => critFire(p) - critFire(q) || b[p].pips - b[q].pips);
        // a) クリティカルマスのダイス＋同じ出目のダイス（同じ種類。炎同士なら炎の合成の約束も守る。ジョーカー同士は合成しない）
        for (const c of order) {
          if (!b[c] || b[c].sealed || is(c, 'joker') || !keepsFire([c])) continue;
          const t = b[c].type;
          const parts = cells(t).filter(x => x !== c && b[x].pips === b[c].pips && keepsFire([c, x]));
          for (const x of parts) {
            const mm = mergeOf(c, x);
            if (!mm) continue;
            if (t === 'fire' && cells('fire').length < o.minFireToMerge) continue;
            return act(mm, mergeNote(mm, `クリティカル炎の出目上げ：${nm(t)}同士`));
          }
        }
        // b) クリティカルマスのジョーカーで外の炎をコピー
        for (const c of order) if (is(c, 'joker') && !b[c].sealed) for (const x of cells('fire')) {
          if (isCrit(x)) continue;
          const aa = find(c, x, 'copy'); if (aa) return act(aa, `クリティカル炎の出目上げ：クリティカルマス${c}のジョーカーで炎（出目${b[x].pips}）をコピー`);
        }
        // c) ジョーカーでクリティカルマスのダイスをコピーして相方を作る（同じ出目の相方がいないとき）
        for (const c of order) {
          if (!b[c] || b[c].sealed || is(c, 'joker') || !keepsFire([c])) continue;
          if (cells(b[c].type).some(x => x !== c && b[x].pips === b[c].pips)) continue;
          for (const j of cells('joker')) { if (isCrit(j)) continue; const aa = find(j, c, 'copy'); if (aa) return act(aa, `クリティカル炎の出目上げ：ジョーカー${j}でクリティカルマス${c}の${nm(b[c].type)}（出目${b[c].pips}）をコピー（相方を作る）`); }
        }
        return null;
      }

      let m, a;
      // ---------- 1W ----------
      if (W <= 1) {
        if (!full || o.jokerGrowthAlways) {
          for (let p = 1; p <= o.jokerGrowthMaxPips; p++) if ((a = jokerCopy('growth', p))) return act(a, `ジョーカー${a.from}で出目${p}成長をコピー`);
        }
        if (cells('growth').some(i => b[i].pips === 2)) {
          if ((m = pairsOf('flow', 1)[0])) return act(m, mergeNote(m, '出目2成長あり：出目1フロー同士'));
          if ((m = firePairs(1)[0])) return act(m, mergeNote(m, '出目2成長あり：出目1炎同士'));
        }
        if (full && (m = pairsOf('flow', o.w1FlowFullMax)[0])) return act(m, mergeNote(m, '盤面が埋まった：フロー同士'));
        if ((m = firePairs()[0])) return act(m, mergeNote(m, '炎同士'));
        return idle(null);
      }
      // ---------- 2W ----------
      if (W === 2) {
        const r = critRaise(); if (r) return r;
        if (watching) return idle(`2W 様子見（${Math.ceil(watch - elapsed)}秒）`);
        if (crossed) {
          if ((a = jokerCopy('flow'))) return act(a, `相手が中央を超えた：ジョーカー${a.from}でフロー（出目${b[a.to].pips}）をコピー`);
          if ((m = firePairs()[0])) return act(m, mergeNote(m, '相手が中央を超えた：炎同士'));
          if ((m = pairsOf('royal', 1)[0])) return act(m, mergeNote(m, '相手が中央を超えた：出目1ロイヤルを打つ'));
        } else {
          if ((m = pairsOf('flow', o.w2FlowMax)[0])) return act(m, mergeNote(m, '相手は中央の手前：フロー同士'));
          if ((a = jokerCopy('royal'))) return act(a, `相手は中央の手前：ジョーカー${a.from}でロイヤル（出目${b[a.to].pips}）をコピー`);
        }
        return idle(null);
      }
      // ---------- 3W以降 ----------
      if (watching) return idle(`${W}W 様子見（${Math.ceil(watch - elapsed)}秒）`);
      if ((m = royalPairs()[0])) return act(m, mergeNote(m, 'ロイヤルを打つ'));
      if ((m = firePairs()[0])) return act(m, mergeNote(m, '炎同士'));
      if ((a = jokerCopy('flow'))) return act(a, `ジョーカー${a.from}でフロー（出目${b[a.to].pips}）をコピー`);
      return idle(null);
    };

    // ---------- 暗殺対面 ----------
    const asnDone = new Map();   // 避けた暗殺（予告のキー → 避けたときの対象のダイスID）
    const asnDecide = (obs) => {
      if (obs.over) return null;
      if (obs.call > 0 && obs.results.some(r => r.reason === 'limit')) return null;
      const b = obs.board, ctl = obs.control || {};
      const is = (i, t) => !!(b[i] && b[i].type === t);
      const cells = t => [...Array(15).keys()].filter(i => is(i, t) && !b[i].sealed);
      const legal = new Map(obs.legal.acts.map(a => [a.from * 15 + a.to, a]));
      const find = (f, t, res) => { const a = legal.get(f * 15 + t); return a && a.result === res ? a : null; };
      const actReady = !ctl.dragging && !(ctl.actReadyIn > 1e-9);
      const act = (a, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: b[a.from].id, toId: b[a.to].id, expect: a.result }], more: true, note });
      const dt = ctl.dragTime || 0;
      // 1. 暗殺が飛んできた
      const pend = (obs.pending || []).filter(p => p.kind === 'assassin' && p.cells && p.cells.length).sort((x, y) => x.in - y.in);
      const pendCells = new Set(pend.flatMap(p => p.cells));
      if (actReady) for (const p of pend) {
        const cell = p.cells[0], d = b[cell];
        if (!d || d.sealed || p.in <= dt + 0.02) continue;
        const key = cell + ':' + Math.round((obs.t + p.in) * 10);
        if (asnDone.has(key) && asnDone.get(key) !== d.id) continue;   // もう避けた（対象のダイスが変わった）
        const safe = i => i !== cell && !pendCells.has(i);
        let r = null;
        if (d.type === 'fire') {
          if (cells('fire').length === 1) {
            for (const j of cells('joker')) { if (!safe(j)) continue; const a = find(j, cell, 'copy'); if (a) { r = act(a, `暗殺対面：最後の炎${d.pips}に暗殺。ジョーカー${j}で炎をコピー`); break; } }
          }
        } else if (d.type === 'flow' || d.type === 'royal') {
          const c = cells(d.type).filter(x => safe(x) && b[x].pips === d.pips && !(b[x].bounty > 0)).map(x => find(cell, x, 'merge')).filter(Boolean)[0];
          if (c) r = act(c, `暗殺対面：${nm(d.type)}${d.pips}に暗殺。懸賞金のない${nm(d.type)}（${c.to}）へ合成して逃がす`);
        } else if (d.type === 'joker') {
          for (const t of ['fire', 'royal', 'growth']) {
            const c = cells(t).filter(x => x !== cell).map(x => find(cell, x, 'copy')).filter(Boolean)[0];
            if (c) { r = act(c, `暗殺対面：ジョーカー${d.pips}に暗殺。${nm(t)}をコピーして避ける`); break; }
          }
        }
        if (r) { asnDone.set(key, d.id); return r; }
      }
      // 2. 召喚（盤面を広げる）
      if (obs.legal.summon && !(ctl.summonReadyIn > 1e-9)) return { ops: [{ op: 'summon' }], more: true, note: '暗殺対面：召喚' };
      // 3. 先頭が2つ目の角を越えたらフロー同士を合成
      const fpos = obs.front ? obs.front.pos : 0;
      if (actReady && fpos > o.asnCorner) {
        const L = cells('flow').filter(i => !pendCells.has(i)), res = [];
        for (let x = 0; x < L.length; x++) for (let y = x + 1; y < L.length; y++) {
          if (b[L[x]].pips !== b[L[y]].pips) continue;
          const a = find(L[x], L[y], 'merge') || find(L[y], L[x], 'merge'); if (a) res.push(a);
        }
        res.sort((p, q) => b[p.from].pips - b[q.from].pips || p.from - q.from);
        if (res[0]) return act(res[0], `暗殺対面：先頭が2つ目の角を越えたのでフロー同士（フロー${b[res[0].from].pips}、${res[0].from}→${res[0].to}）`);
      }
      // 4. することがなければ炎の再点火（残り回数が最も少ない炎）
      const power = i => ((b[i].state && b[i].state.power) ?? 1);
      const hov = obs.legal.hovers || [];
      for (const f of cells('fire').filter(i => power(i) < 1 - 1e-9).sort((p, q) => power(p) - power(q))) {
        const h = hov.filter(x => x.from === f && x.result === 'refuel').sort((p, q) => power(p.to) - power(q.to))[0];
        if (h) return { ops: [{ op: 'hover', from: h.from, to: h.to }], more: true, note: `暗殺対面：することがないので再点火（${f}の炎を${h.to}の炎にかざす）` };
      }
      return null;
    };

    return { decide: obs => (ASN ? asnDecide(obs) : normalDecide(obs)) };
  },
});
})();

// ================= 炎フローAIフロー特化版 1.2（ユーザーのAI。登録IDだけ rdr_b5_p3_flowspec に変えた） =================
// 炎フローAIフロー特化版 1.2（AI API v1／AI_AGENT_GUIDE 1.13.x・AIRandomDicesim 4.3.4 で確認）
// 登録ID：fire_flow_flowspec（炎フローロイヤル基本AI fire_flow_royal_basic とは別のAI。同時に読み込める）
// 想定デッキ：炎・フロー・ロイヤル・成長・ジョーカー　想定フィールド：神々の楽園　対戦用
//
// 用語
//   クリティカルマス：神々の楽園の会心マス（2つ）。楽園でなければクリティカルマスの規則は使わない
//   クリマスの条件：どちらかのクリティカルマスに出目2以上の炎がある
//   条件の炎：条件を満たしているクリティカルマスの炎（両方なら出目の高いほう）。合成に使わない
//   フローの合計出目：盤面のフローの出目の合計
//   ペアがない：盤面に同じ種類・同じ出目のダイスがほかにない
//
// 全ウェーブ共通（炎フローロイヤル基本AIから引き継ぐもの）
//   ・炎の残り回数が3回（2W以降は30回＝最大50回の6割）を切ったら別の炎にかざして再点火。やることがないときも再点火
//   ・クリティカルマスのダイスを合成に使うとき：出目2以下ならクリティカルマスへ向かって、3以上なら逃がすように合成
//   ・炎同士の合成は、盤面の炎が4個以上のときだけ
//   ・PUの目標があってSPが足りない間は召喚しない
//   ・ジョーカーでコピーしてペアを作ったら、次の手でそのペアを合成する（ロイヤルの「最高出目のペアは残す」より優先）
//
// 1W
//   召喚（SPがあり空きマスがあれば）
//   フローの合計出目が5を超えたらフローLv2。相手の先頭の敵が2つ目の角（8.5）を越えていたら、ジョーカーでフローをコピーしてフローLv2
//   ジョーカーで成長をコピー
//   出目2の成長があれば（埋まっていなくても）出目1の炎同士・ロイヤル同士・フロー同士。出目2の成長がなく、埋まっていなければ合成しない
//   盤面が埋まったら 炎同士・ロイヤル同士（出目3以上の最高出目のロイヤルのペアは残す）
//     クリマスの条件を満たしていなければ、クリティカルマスのダイスを含む組を先に選ぶ
//   余ったジョーカー：クリマスの条件を満たすために使う（クリティカルマスのジョーカーで炎をコピー → ジョーカーでクリティカルマスのダイスをコピーして相方を作る）。
//     条件を満たしたら成長のために残す
// 2W
//   フローの合計出目が10を超えたらフローLv3（5を超えたらLv2）
//   クリマスの条件を満たしていなければ出目上げ（クリティカルマスのダイス〔ジョーカー以外〕＋同じ出目のダイス → クリティカルマスのジョーカーで外の炎をコピー
//     → ジョーカーでクリティカルマスのダイスをコピーして相方を作る）
//   炎同士・ロイヤル同士（最高出目のロイヤルのペアは残す）
//   詰まったら：出目2以下のジョーカーで、ペアがない出目2以下のロイヤルをコピーして打つ → 出目2以下のジョーカーで、ペアがない炎をコピーして合成
//   出目3以上のジョーカーでフローをコピー
// 3W以降
//   フローLv4までPU
//   残り45秒の時点で相手の先頭の敵がレーンの真ん中を越えていなければ（このウェーブはそれ以降ずっと）：残していたロイヤルも打ち、ジョーカーは全てフローをコピー
//   ロイヤル同士（上の時点までは最高出目のペアを残す）→ 炎同士 → ジョーカーでフローをコピー（上の時点までは出目3以上のジョーカーだけ）
//   → フローをコピーできないジョーカーで、ペアがないロイヤル・炎をコピーして合成 → ジョーカー同士
//   詰まったら：フローLv5 → 炎Lv5 の順にPU
// 4W以降（1.1）：上の「残り45秒で相手の先頭が真ん中の手前」になったら、3Wの手順の前に
//   ロイヤルのペアを作る：盤面で最も高い出目のロイヤル（出目P）にペアがなければ、出目P−1のフロー同士を合成していく
//   ペアができたら：炎同士 → ジョーカーでフローをコピー → ロイヤルを打つ（高い出目から）
//   （出目P−1のフローのペアがなければ、3Wの手順に戻る）
// 変更：1.1　4W以降の残り45秒の手順（ロイヤルのペアを作ってから 炎同士 → フローのコピー → ロイヤルを打つ）を追加
//       1.2　暗殺対面（相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがすべてある）を追加。ファイル全体を (() => { … })(); で包んだ
//
// 暗殺対面（1.2。asnMode）：ほかの立ち回りは使わない。操作速度・判断速度を0.1秒に（判断の間隔・重ねる操作の間隔・召喚の間隔・ドラッグ時間。asnSpeed）
//   1. 暗殺が飛んできたとき（着弾の早い順。ドラッグが着弾までに終わらないときはしない。ほかの暗殺の予告マスへは動かさない）
//      炎：盤面の最後の炎（炎が1個）なら、同じ出目のジョーカーで炎をコピーする。それ以外の炎は避けない
//      フロー・ロイヤル：懸賞金の付いていない同じ種類・同じ出目のダイスへ合成して逃がす
//      ジョーカー：同じ出目の 炎 → ロイヤル → 成長 の順にコピーして避ける
//      成長：避けない
//   2. 召喚（盤面を広げる）
//   3. こちらの先頭のモンスターが2つ目の角（8.5）を越えたら、フロー同士を合成（低い出目から）
//   4. することがなければ炎の再点火（残り回数が最も少ない炎）
(() => {
'use strict';

// 暗殺対面の判定：相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカーがすべて入っている
const FFS_ASN_DECK = ['bounty', 'assassin', 'sacrifice', 'adaptive', 'joker'];
function ffsIsAsn(info) {
  const od = info && info.opponentDeck; if (!od) return false;
  const ts = new Set(od.map(d => d.type));
  return FFS_ASN_DECK.every(t => ts.has(t));
}

RD.defineAgent('rdr_b5_p3_flowspec', {
  name: '炎フローAIフロー特化版',
  desc: '炎・フロー・ロイヤル・成長・ジョーカー用（楽園・対戦用）。フローを育てる版。クリマスの条件は「どちらかのクリティカルマスに出目2以上の炎」で、その炎は合成に使わない。1W：召喚、ジョーカーで成長をコピー、出目2成長があれば出目1の炎・ロイヤル・フロー同士、埋まったら炎同士・ロイヤル同士（出目3以上の最高出目ペアは残す。条件未達ならクリティカルマスを巻き込む）、余ったジョーカーは条件のために使う、フロー合計出目5超でLv2、相手が2角を越えたらジョーカーでフローをコピーしてLv2。2W：条件未達なら出目上げ、炎同士・ロイヤル同士（最高出目ペアは残す）、詰まったら出目2以下のジョーカーでペアのない出目2以下のロイヤル→炎をコピーして合成、出目3以上のジョーカーでフローをコピー、合計出目10超でLv3。3W以降：フローLv4、残り45秒で相手が真ん中の手前なら残したロイヤルも打ちジョーカーは全てフローへ、ロイヤル・炎同士、あぶれたロイヤル・炎をジョーカーでコピーして合成、ジョーカー同士、詰まったらフロー・炎をLv5へ。4W以降は残り45秒で相手が真ん中の手前なら、最高出目Pのロイヤルにペアがなければ出目P−1のフロー同士を合成してペアを作り、できたら炎同士→ジョーカーでフローをコピー→ロイヤルを打つ。暗殺対面（相手に懸賞金・暗殺・生贄・適応・ジョーカー）は速度0.1秒で、暗殺避け（最後の炎はジョーカーでコピー、フロー・ロイヤルは懸賞金のない同じダイスへ合成、ジョーカーは炎→ロイヤル→成長をコピー）→召喚→2角を越えたらフロー同士→することがなければ再点火。',
  // 暗殺対面では操作速度・判断速度を asnSpeed 秒に（それ以外はシミュレータの設定のまま）
  limits: (o, info) => (o.asnMode && o.asnSpeed && ffsIsAsn(info)) ? { interval: o.asnSpeed, actInterval: o.asnSpeed, summonInterval: o.asnSpeed, dragTime: o.asnSpeed } : null,
  options: {
    asnMode: true,           // 暗殺対面の動きにする（相手のデッキに懸賞金・暗殺・生贄・適応・ジョーカー）
    asnSpeed: 0.1,           // 暗殺対面の操作速度・判断速度（秒）
    asnCorner: 8.5,          // 暗殺対面：こちらの先頭のモンスターがこの位置（2つ目の角）を越えたらフロー同士を合成
    refuelBelow: 3, refuelRatio2: 0.6, idleRefuel: true, shotCost: 0.02,
    critToMax: 2,            // クリティカルマスのダイスの出目がこれ以下なら向かって合成、より大きければ逃がす
    critFireMin: 2,          // クリマスの条件：クリティカルマスの炎の出目がこれ以上
    minFireToMerge: 4,       // 炎同士を合成するのに必要な盤面の炎の数
    flowSumLv2: 5, flowSumLv3: 10, // フローの合計出目がこれを超えたら Lv2／Lv3
    corner2: 8.5,            // 2つ目の角（1Wで相手の先頭がここを越えたらフローをコピー・Lv2）
    w1KeepRoyalMin: 3,       // 1W：残す最高出目のロイヤルのペアの出目の下限
    smallJokerMax: 2,        // 2W：詰まったときに使うジョーカー・ロイヤルの出目の上限
    lateLeft: 45,            // 3W以降：残りこの秒数で相手の先頭を見る
    centerProgress: 0.5,     // 相手の先頭の敵がこれを超えたら「真ん中を越えた」
    flowLv3W: 4, stuckLvMax: 5,
    royalPairFromWave: 4,    // このウェーブ以降、残り45秒の手順でロイヤルのペアを作る
    saveForPU: true,
  },
  create(ctx) {
    if (ctx.info.v !== 1) ctx.log(`想定していない版 v${ctx.info.v}`);
    const o = ctx.options;
    const NAME = { fire: '炎', flow: 'フロー', royal: 'ロイヤル', growth: '成長', joker: 'ジョーカー' };
    const nm = t => NAME[t] || t;
    const TL = ctx.info.trackLength || 12;
    let critCells = null;
    const ASN = !!(o.asnMode && ffsIsAsn(ctx.info));   // 暗殺対面

    const normalDecide = (obs) => {
      if (obs.call > 0 && obs.results.some(r => r.reason === 'limit')) return null;
      const b = obs.board, ctl = obs.control || {}, W = obs.wave;
      let mem; try { mem = JSON.parse(obs.memory || '{}') || {}; } catch (e) { mem = {}; }
      const out = x => { x.memory = JSON.stringify(mem); return x; };
      if (!critCells) critCells = ((obs.field && obs.field.paradise) || []).map(p => p.cell);
      const isCrit = i => critCells.includes(i);
      const is = (i, t) => !!(b[i] && b[i].type === t);
      const cells = t => [...Array(15).keys()].filter(i => is(i, t) && !b[i].sealed);
      const legal = new Map(obs.legal.acts.map(a => [a.from * 15 + a.to, a]));
      const find = (f, t, res) => { const a = legal.get(f * 15 + t); return a && a.result === res ? a : null; };
      const actReady = !ctl.dragging && !(ctl.actReadyIn > 0);
      const full = b.every(Boolean);
      const act = (a, note) => out({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: b[a.from].id, toId: b[a.to].id, expect: a.result }], more: true, note });

      // ---------- 再点火 ----------
      const shotsLeft = i => Math.round(((b[i].state && b[i].state.power) ?? 1) / o.shotCost);
      const hov = obs.legal.hovers || [];
      const maxShots = Math.round(1 / o.shotCost);
      const refuel = (line, why) => {
        for (const f of cells('fire').filter(i => shotsLeft(i) < line).sort((p, q) => shotsLeft(p) - shotsLeft(q))) {
          const h = hov.filter(x => x.from === f && x.result === 'refuel').sort((p, q) => shotsLeft(p.to) - shotsLeft(q.to))[0];
          if (h) return out({ ops: [{ op: 'hover', from: h.from, to: h.to }], more: true, note: `${why}：${f}の炎（残り${shotsLeft(f)}回）を${h.to}の炎にかざす` });
        }
        return null;
      };
      { const r = refuel(W >= 2 ? maxShots * o.refuelRatio2 : o.refuelBelow, '再点火'); if (r) return r; }
      const idle = note => (o.idleRefuel && refuel(maxShots, 'やることがないので再点火')) || out({ ops: [], note });

      // ---------- 相手・クリマス ----------
      const opp = obs.opponent;
      const oppPos = opp && opp.front ? opp.front.progress * TL : 0;
      const critFire = i => is(i, 'fire') ? b[i].pips : 0;
      const critOK = critCells.length >= 2 && critCells.some(c => critFire(c) >= o.critFireMin);
      const keepFire = critOK ? critCells.filter(c => critFire(c) >= o.critFireMin).sort((p, q) => critFire(q) - critFire(p))[0] : null; // 条件の炎
      // 3W以降：残り45秒の時点で相手の先頭が真ん中の手前なら、このウェーブは「打つ」
      if (W >= 3 && obs.phase === 'wave' && obs.timeLeft != null && obs.timeLeft <= o.lateLeft && mem.lateW !== W && oppPos <= TL * o.centerProgress) mem.lateW = W;
      const late = W >= 3 && mem.lateW === W;

      // ---------- 合成の道具 ----------
      function mergeOf(x, y) {
        let f = x, t = y;
        const cx = isCrit(x), cy = isCrit(y);
        if (cx || cy) { const c = cx ? x : y, other = c === x ? y : x; if (b[c].pips <= o.critToMax) { f = other; t = c; } else { f = c; t = other; } }
        return find(f, t, 'merge');
      }
      const free = i => i !== keepFire;                    // 条件の炎は使わない
      const fireCountOk = () => cells('fire').length >= o.minFireToMerge;
      // 同じ種類・同じ出目の合成（低い出目から。critFirst ならクリティカルマスを含む組を先に）
      const pairsOf = (t, maxPips, filter, critFirst) => {
        const L = cells(t).filter(free), res = [];
        for (let x = 0; x < L.length; x++) for (let y = x + 1; y < L.length; y++) {
          if (b[L[x]].pips !== b[L[y]].pips || b[L[x]].pips > maxPips) continue;
          const m = mergeOf(L[x], L[y]);
          if (m && (!filter || filter(m))) res.push(m);
        }
        const cr = m => (isCrit(m.from) || isCrit(m.to)) ? 0 : 1;
        return res.sort((p, q) => (critFirst ? cr(p) - cr(q) : 0) || b[p.from].pips - b[q.from].pips || p.from - q.from);
      };
      const firePairs = (maxPips = 7, critFirst) => fireCountOk() ? pairsOf('fire', maxPips, null, critFirst) : [];
      // ロイヤル：最高出目のペア（minPips 以上）は残す。同じ出目が4個以上あれば合成してよい
      const royalPairs = (keep, minPips, critFirst) => {
        const cnt = p => cells('royal').filter(i => b[i].pips === p).length;
        let kp = 0; if (keep) for (let p = 7; p >= minPips; p--) if (cnt(p) >= 2) { kp = p; break; }
        const cr = m => (isCrit(m.from) || isCrit(m.to)) ? 0 : 1;
        return pairsOf('royal', 7, m => !(kp && b[m.from].pips === kp && cnt(kp) < 4)).sort((p, q) => (critFirst ? cr(p) - cr(q) : 0) || b[q.from].pips - b[p.from].pips);
      };
      const note = (m, label) => `${label}（${nm(b[m.from].type)}${b[m.from].pips}、${m.from}→${m.to}${isCrit(m.to) ? '・クリティカルマスへ' : isCrit(m.from) ? '・クリティカルマスから逃がす' : ''}）`;
      const jokers = (lo, hi) => cells('joker').filter(j => b[j].pips >= lo && b[j].pips <= hi);
      const copy = (J, t, filt) => { for (const j of J) for (const x of cells(t)) { if (filt && !filt(x, j)) continue; const a = find(j, x, 'copy'); if (a) return a; } return null; };
      const lonely = x => !cells(b[x].type).some(y => y !== x && b[y].pips === b[x].pips);
      // ジョーカーでコピーしてペアを作り、記録する（次の手で合成）
      const makePair = (a, why) => { mem.pair = { j: a.from, x: a.to, t: b[a.to].type, p: b[a.to].pips }; return act(a, `${why}：ジョーカー${a.from}で${nm(b[a.to].type)}${b[a.to].pips}をコピー（ペアを作る）`); };

      // ---------- PU → 召喚 ----------
      const lv = t => { const d = obs.deck.find(x => x.type === t); return d ? d.lv : 99; };
      const flowSum = cells('flow').reduce((s, i) => s + b[i].pips, 0);
      let tgt = 0;
      if (flowSum > o.flowSumLv2) tgt = 2;
      if (W >= 2 && flowSum > o.flowSumLv3) tgt = 3;
      if (W === 1 && oppPos > o.corner2) tgt = Math.max(tgt, 2);
      if (W >= 3) tgt = Math.max(tgt, o.flowLv3W);
      let savePU = false;
      if (tgt && lv('flow') < tgt) {
        if (obs.legal.powerUp.includes('flow')) return out({ ops: [{ op: 'powerUp', type: 'flow' }], more: true, note: `PU フロー Lv${lv('flow') + 1}（目標Lv${tgt}、フローの合計出目${flowSum}）` });
        savePU = o.saveForPU;
      }
      // 3W以降で詰まっていたら（前の判断で手がなかった）：フローLv5 → 炎Lv5
      if (W >= 3 && mem.stuckW === W) {
        for (const t of ['flow', 'fire']) if (lv(t) < o.stuckLvMax) {
          if (obs.legal.powerUp.includes(t)) return out({ ops: [{ op: 'powerUp', type: t }], more: true, note: `詰まったのでPU ${nm(t)} Lv${lv(t) + 1}` });
          savePU = savePU || o.saveForPU; break;
        }
      }
      if (obs.legal.summon && !(ctl.summonReadyIn > 0) && !savePU) return out({ ops: [{ op: 'summon' }], more: true, note: '召喚' });
      if (!actReady) return idle(null);

      // ---------- 作ったペアの合成 ----------
      if (mem.pair) {
        const P = mem.pair; delete mem.pair;
        if (is(P.j, P.t) && is(P.x, P.t) && b[P.j].pips === P.p && b[P.x].pips === P.p && free(P.j) && free(P.x) && (P.t !== 'fire' || fireCountOk())) {
          const m = mergeOf(P.j, P.x); if (m) return act(m, note(m, '作ったペアを合成'));
        }
      }

      // ---------- クリマスの条件を満たすための手 ----------
      function critRaise(withMerge) {
        if (critCells.length < 2 || critOK) return null;
        const order = critCells.filter(c => b[c] && !b[c].sealed).sort((p, q) => critFire(q) - critFire(p) || b[p].pips - b[q].pips);
        if (withMerge) for (const c of order) { // クリティカルマスのダイス（ジョーカー以外）＋同じ出目のダイス
          if (is(c, 'joker')) continue;
          const t = b[c].type;
          if (t === 'fire' && !fireCountOk()) continue;
          for (const x of cells(t)) { if (x === c || b[x].pips !== b[c].pips) continue; const m = mergeOf(c, x); if (m) return act(m, note(m, 'クリマスの出目上げ')); }
        }
        for (const c of order) if (is(c, 'joker')) { const a = copy([c], 'fire', x => !isCrit(x)); if (a) return act(a, `クリマスの出目上げ：クリティカルマス${c}のジョーカーで炎${b[a.to].pips}をコピー`); }
        for (const c of order) { // ジョーカーでクリティカルマスのダイスをコピーして相方を作る
          if (is(c, 'joker') || !lonely(c)) continue;
          const a = copy(cells('joker').filter(j => !isCrit(j)), b[c].type, x => x === c);
          if (a) return makePair(a, 'クリマスの出目上げ');
        }
        return null;
      }

      let m, a;
      // ---------- 1W ----------
      if (W <= 1) {
        if (oppPos > o.corner2 && (a = copy(cells('joker'), 'flow'))) return act(a, `相手が2つ目の角を越えた：ジョーカー${a.from}でフロー${b[a.to].pips}をコピー`);
        if ((a = copy(cells('joker'), 'growth'))) return act(a, `ジョーカー${a.from}で成長${b[a.to].pips}をコピー`);
        if (cells('growth').some(i => b[i].pips === 2)) {
          for (const t of ['fire', 'royal', 'flow']) {
            const L = t === 'fire' ? firePairs(1, !critOK) : pairsOf(t, 1, null, !critOK);
            if ((m = L[0])) return act(m, note(m, `出目2成長あり：出目1の${nm(t)}同士`));
          }
        }
        if (full) {
          if ((m = firePairs(7, !critOK)[0])) return act(m, note(m, '盤面が埋まった：炎同士'));
          if ((m = royalPairs(true, o.w1KeepRoyalMin, !critOK)[0])) return act(m, note(m, '盤面が埋まった：ロイヤル同士'));
        }
        const r = critRaise(false); if (r) return r; // 余ったジョーカーはクリマスの条件のために使う
        return idle(null);
      }
      // ---------- 2W ----------
      if (W === 2) {
        { const r = critRaise(true); if (r) return r; }
        if ((m = firePairs()[0])) return act(m, note(m, '炎同士'));
        if ((m = royalPairs(true, 1)[0])) return act(m, note(m, 'ロイヤル同士'));
        const J2 = jokers(1, o.smallJokerMax);
        if ((a = copy(J2, 'royal', x => b[x].pips <= o.smallJokerMax && free(x) && lonely(x)))) return makePair(a, '詰まった：ペアのないロイヤルを打つ');
        if (cells('fire').length + 1 >= o.minFireToMerge && (a = copy(J2, 'fire', x => free(x) && lonely(x)))) return makePair(a, '詰まった：ペアのない炎を合成');
        if ((a = copy(jokers(3, 7), 'flow'))) return act(a, `出目3以上のジョーカー${a.from}でフロー${b[a.to].pips}をコピー`);
        return idle(null);
      }
      // ---------- 4W以降：残り45秒でロイヤルのペアを作る ----------
      if (late && W >= o.royalPairFromWave) {
        const R = cells('royal');
        const P = R.length ? Math.max(...R.map(i => b[i].pips)) : 0;
        const paired = P && R.filter(i => b[i].pips === P).length >= 2;
        if (P && !paired) {
          if ((m = pairsOf('flow', P - 1).filter(x => b[x.from].pips === P - 1)[0])) return act(m, note(m, `ロイヤル${P}のペアを作る：出目${P - 1}のフロー同士`));
        } else if (paired) {
          if ((m = firePairs()[0])) return act(m, note(m, `ロイヤル${P}のペアができた：炎同士`));
          if ((a = copy(cells('joker'), 'flow'))) return act(a, `ロイヤル${P}のペアができた：ジョーカー${a.from}でフロー${b[a.to].pips}をコピー`);
          if ((m = royalPairs(false, 1)[0])) return act(m, note(m, 'ロイヤルを打つ'));
        }
      }
      // ---------- 3W以降 ----------
      if ((m = royalPairs(!late, 1)[0])) return act(m, note(m, late ? 'ロイヤル同士（残していたペアも打つ）' : 'ロイヤル同士'));
      if ((m = firePairs()[0])) return act(m, note(m, '炎同士'));
      if ((a = copy(late ? cells('joker') : jokers(3, 7), 'flow'))) return act(a, `ジョーカー${a.from}でフロー${b[a.to].pips}をコピー`);
      // フローをコピーできないジョーカーで、あぶれたロイヤル・炎をコピーして合成
      const Jn = cells('joker').filter(j => !cells('flow').some(f => b[f].pips === b[j].pips));
      if ((a = copy(Jn, 'royal', x => free(x) && lonely(x)))) return makePair(a, 'あぶれたロイヤル');
      if (cells('fire').length + 1 >= o.minFireToMerge && (a = copy(Jn, 'fire', x => free(x) && lonely(x)))) return makePair(a, 'あぶれた炎');
      if ((m = pairsOf('joker', 7)[0])) return act(m, note(m, 'ジョーカー同士'));
      if (full) mem.stuckW = W; // 詰まった：次の判断からフロー・炎のPU
      return idle(full ? '詰まった：フロー・炎をPU' : null);
    };

    // ---------- 暗殺対面 ----------
    const asnDone = new Map();   // 避けた暗殺（予告のキー → 避けたときの対象のダイスID）
    const asnDecide = (obs) => {
      if (obs.over) return null;
      if (obs.call > 0 && obs.results.some(r => r.reason === 'limit')) return null;
      const b = obs.board, ctl = obs.control || {};
      const is = (i, t) => !!(b[i] && b[i].type === t);
      const cells = t => [...Array(15).keys()].filter(i => is(i, t) && !b[i].sealed);
      const legal = new Map(obs.legal.acts.map(a => [a.from * 15 + a.to, a]));
      const find = (f, t, res) => { const a = legal.get(f * 15 + t); return a && a.result === res ? a : null; };
      const actReady = !ctl.dragging && !(ctl.actReadyIn > 1e-9);
      const act = (a, note) => ({ ops: [{ op: 'act', from: a.from, to: a.to, fromId: b[a.from].id, toId: b[a.to].id, expect: a.result }], more: true, note });
      const dt = ctl.dragTime || 0;
      // 1. 暗殺が飛んできた
      const pend = (obs.pending || []).filter(p => p.kind === 'assassin' && p.cells && p.cells.length).sort((x, y) => x.in - y.in);
      const pendCells = new Set(pend.flatMap(p => p.cells));
      if (actReady) for (const p of pend) {
        const cell = p.cells[0], d = b[cell];
        if (!d || d.sealed || p.in <= dt + 0.02) continue;
        const key = cell + ':' + Math.round((obs.t + p.in) * 10);
        if (asnDone.has(key) && asnDone.get(key) !== d.id) continue;   // もう避けた（対象のダイスが変わった）
        const safe = i => i !== cell && !pendCells.has(i);
        let r = null;
        if (d.type === 'fire') {
          if (cells('fire').length === 1) {
            for (const j of cells('joker')) { if (!safe(j)) continue; const a = find(j, cell, 'copy'); if (a) { r = act(a, `暗殺対面：最後の炎${d.pips}に暗殺。ジョーカー${j}で炎をコピー`); break; } }
          }
        } else if (d.type === 'flow' || d.type === 'royal') {
          const c = cells(d.type).filter(x => safe(x) && b[x].pips === d.pips && !(b[x].bounty > 0)).map(x => find(cell, x, 'merge')).filter(Boolean)[0];
          if (c) r = act(c, `暗殺対面：${nm(d.type)}${d.pips}に暗殺。懸賞金のない${nm(d.type)}（${c.to}）へ合成して逃がす`);
        } else if (d.type === 'joker') {
          for (const t of ['fire', 'royal', 'growth']) {
            const c = cells(t).filter(x => x !== cell).map(x => find(cell, x, 'copy')).filter(Boolean)[0];
            if (c) { r = act(c, `暗殺対面：ジョーカー${d.pips}に暗殺。${nm(t)}をコピーして避ける`); break; }
          }
        }
        if (r) { asnDone.set(key, d.id); return r; }
      }
      // 2. 召喚（盤面を広げる）
      if (obs.legal.summon && !(ctl.summonReadyIn > 1e-9)) return { ops: [{ op: 'summon' }], more: true, note: '暗殺対面：召喚' };
      // 3. 先頭が2つ目の角を越えたらフロー同士を合成
      const fpos = obs.front ? obs.front.pos : 0;
      if (actReady && fpos > o.asnCorner) {
        const L = cells('flow').filter(i => !pendCells.has(i)), res = [];
        for (let x = 0; x < L.length; x++) for (let y = x + 1; y < L.length; y++) {
          if (b[L[x]].pips !== b[L[y]].pips) continue;
          const a = find(L[x], L[y], 'merge') || find(L[y], L[x], 'merge'); if (a) res.push(a);
        }
        res.sort((p, q) => b[p.from].pips - b[q.from].pips || p.from - q.from);
        if (res[0]) return act(res[0], `暗殺対面：先頭が2つ目の角を越えたのでフロー同士（フロー${b[res[0].from].pips}、${res[0].from}→${res[0].to}）`);
      }
      // 4. することがなければ炎の再点火（残り回数が最も少ない炎）
      const power = i => ((b[i].state && b[i].state.power) ?? 1);
      const hov = obs.legal.hovers || [];
      for (const f of cells('fire').filter(i => power(i) < 1 - 1e-9).sort((p, q) => power(p) - power(q))) {
        const h = hov.filter(x => x.from === f && x.result === 'refuel').sort((p, q) => power(p.to) - power(q.to))[0];
        if (h) return { ops: [{ op: 'hover', from: h.from, to: h.to }], more: true, note: `暗殺対面：することがないので再点火（${f}の炎を${h.to}の炎にかざす）` };
      }
      return null;
    };

    return { decide: obs => (ASN ? asnDecide(obs) : normalDecide(obs)) };
  },
});
})();

// ================= 楽園ほの風呂（P3）：試合ごとに半々で上の2つのどちらか =================
(function(){
const starFilter = (obs, list) => {
  const acts = (obs.legal && obs.legal.acts) || [];
  const ok = acts.filter(a => !(a.result === 'copy' && obs.board[a.from] && obs.board[a.from].pips === 7 && !list.includes(obs.board[a.to].type)));
  return ok.length === acts.length ? obs : Object.assign({}, obs, { legal: Object.assign({}, obs.legal, { acts: ok }) });
};
const A = RD.AGENTS.rdr_b5_p3_basic, B = RD.AGENTS.rdr_b5_p3_flowspec;
RD.defineAgent('rdr_b5_p3', { name: '帯5 楽園ほの風呂（P3）', desc: '試合ごとに半々で、炎フローロイヤル基本AI 1.4.1 か炎フローAIフロー特化版 1.2 の動きをする。星のジョーカーはフローだけ。',
  options: { pick: null, starCopy: ['flow'], asnSpeed: 0.1 },
  limits: (o, info) => A.limits(Object.assign({}, A.options, { asnSpeed: o.asnSpeed }), info),
  create(ctx) {
    const useB = ctx.options.pick ? ctx.options.pick === 'flowspec' : ctx.rng() < 0.5;
    const D = useB ? B : A;
    const sub = D.create(Object.assign({}, ctx, { options: Object.assign({}, D.options, ctx.options) }));
    return { decide(obs) { return sub.decide(starFilter(obs, ctx.options.starCopy)); } };
  } });
})();

// ================= プリズム懸賞金暗殺（P7） =================
(function () {
const O0 = { earlyCost: 100, adaptiveMoves: true, sacMinSum: 4, sacLv: 2, puFromWave: 2,
  dodge: true,          // 相手の暗殺の予告が来たダイスを、同じ種類・同じ出目（懸賞金の印なし）へ合成して逃がす／ジョーカーはコピーで逃がす
  killFirst: false,     // 相手に出目1のダイスがあれば、暗殺の合成を先に（序盤も）
  killMin: 1,           // killFirst：相手の出目1のダイスがこの数以上
  payFirst: false,      // 相手に印の付いたダイスがあれば、暗殺の合成を先に（序盤も）
  payMin: 2,            // payFirst：相手の印の段の合計（1段1・2段2・3段4）がこの値以上
  w1Finish: 0,          // >0：相手のダイスがこの数以下なら、暗殺の合成を最優先（全消しの詰め）
  bountyPU: 0,          // 懸賞金をこのLvまでPU（盤面が埋まってSPが余ったとき。0でしない）
  summonFirst: true,
  earlyAsn: 6,          // >0：序盤の手がないとき、相手のダイスがこの数以下なら暗殺の合成（ジョーカーで暗殺をコピーも）
  earlyAsnFull: false,
  thinGuard: 0,         // >0：自分のダイスがこの数以下で召喚し直せない（SP不足）なら、生贄以外の合成を控える（暗殺避け・詰めは別）
  stuckMerge: false,    // 手がなければ ジョーカー同士 → 適応とジョーカー の合成（使い道のない高い出目を回す）
  // 序盤の手がなく盤面が埋まっていたら、暗殺の合成
};
const MUL = [0, 1, 2, 4];
RD.defineAgent('rdr_b5_p7', { name: '帯5 プリズム懸賞金暗殺（P7）', desc: '懸賞金暗殺AI 1.3（コメントから作り直し）＋序盤に手がなく相手のダイスが6個以下なら暗殺を撃つ・暗殺の予告を逃がす。判断0.5秒。', options: O0,
  limits: { interval: 0.5, maxOps: 3 },
  create(ctx) {
    const o = ctx.options;
    const dodged = new Map();
    return { decide(obs) {
      if (obs.over) return null;
      const b = obs.board, ctl = obs.control || {}, W = obs.wave;
      const ops = [];
      const dk = t => obs.deck.find(d => d.type === t) || {};
      const lv = t => dk(t).lv || 1;
      let sp = obs.sp;
      if (W >= o.puFromWave && lv('sacrifice') < o.sacLv && (obs.legal.powerUp || []).includes('sacrifice') && sp >= dk('sacrifice').puCost) { ops.push({ op: 'powerUp', type: 'sacrifice' }); sp -= dk('sacrifice').puCost; }
      const canSum = obs.legal.summon && !(ctl.summonReadyIn > 0) && sp >= obs.summonCost;
      if (canSum) { ops.push({ op: 'summon' }); sp -= obs.summonCost; }
      else if (o.bountyPU && b.every(Boolean) && lv('bounty') < o.bountyPU && (obs.legal.powerUp || []).includes('bounty') && sp >= dk('bounty').puCost) ops.push({ op: 'powerUp', type: 'bounty' });
      const actReady = !(ctl.actReadyIn > 0) && !ctl.dragging;
      if (actReady) {
        const is = (i, t) => b[i] && b[i].type === t && !b[i].sealed;
        const P = i => b[i].pips;
        const pend = (obs.pending || []).filter(p => p.kind === 'assassin' && p.from === 'opponent' && p.cells && p.cells.length);
        const pendCells = new Set(pend.flatMap(p => p.cells));
        const acts = (obs.legal.acts || []).filter(a => !pendCells.has(a.to));
        const sacSum = b.reduce((s, d) => s + (d && d.type === 'sacrifice' ? d.pips : 0), 0);
        const sacOk = a => {
          if (W < o.puFromWave) return true;
          const lose = (is(a.from, 'sacrifice') ? P(a.from) : 0) + (is(a.to, 'sacrifice') ? P(a.to) : 0);
          return !lose || sacSum - lose >= o.sacMinSum;
        };
        const same = (t, f) => acts.filter(a => a.result === 'merge' && is(a.from, t) && is(a.to, t) && (!f || f(P(a.from)))).filter(sacOk).sort((x, y) => P(x.from) - P(y.from))[0];
        const withAd = (t, f) => acts.filter(a => a.result === 'merge' && (o.adaptiveMoves ? is(a.from, 'adaptive') && is(a.to, t) : is(a.to, 'adaptive') && is(a.from, t)) && (!f || f(P(a.from)))).filter(sacOk).sort((x, y) => P(x.from) - P(y.from))[0];
        const jc = (t, f) => acts.filter(a => a.result === 'copy' && is(a.from, 'joker') && is(a.to, t) && (!f || f(P(a.from)))).sort((x, y) => P(y.from) - P(x.from))[0];
        let a = null, why = '';
        // 0) 暗殺の予告を逃がす
        if (o.dodge) {
          const dt = ctl.dragTime || 0;
          for (const p of pend.slice().sort((x, y) => x.in - y.in)) {
            if (p.in <= dt + 0.02) continue;
            const c = p.cells[0], d = b[c]; if (!d) continue;
            const key = c + ':' + Math.round((obs.t + p.in) * 10);
            if (dodged.has(key) && dodged.get(key) !== d.id) continue;
            const L = (obs.legal.acts || []).filter(x => x.from === c && !pendCells.has(x.to) && (x.result === 'copy' || (x.result === 'merge' && !(b[x.to].bounty > 0))));
            const m = L.sort((x, y) => (x.result === 'copy') - (y.result === 'copy') || P(x.to) - P(y.to))[0];
            if (m) { dodged.set(key, d.id); a = m; why = '暗殺避け'; break; }
          }
        }
        const ob = ((obs.opponent && obs.opponent.board) || []).filter(Boolean);
        const asnMerge = () => withAd('assassin') || same('assassin');
        if (!a && o.w1Finish && ob.length && ob.length <= o.w1Finish) { a = asnMerge(); why = '全消しの詰め'; }
        if (!a && o.killFirst && ob.filter(d => d.pips <= 1).length >= o.killMin) { a = asnMerge(); why = '出目1を消す'; }
        if (!a && o.payFirst && ob.reduce((s, d) => s + MUL[Math.min(3, d.bounty || 0)], 0) >= o.payMin) { a = asnMerge(); why = '印を回収'; }
        if (!a) {
          const early = obs.summonCost <= o.earlyCost;
          if (early) {
            a = jc('sacrifice') || jc('bounty') || same('sacrifice') || withAd('bounty', p => p >= 2) || same('bounty');
            if (!a && ((o.earlyAsn && ob.length <= o.earlyAsn) || (o.earlyAsnFull && b.every(Boolean)))) { a = asnMerge() || jc('assassin', p => p === 1); why = '序盤：暗殺'; }
          }
          else a = same('sacrifice') || jc('assassin', p => p === 1) || jc('bounty') || jc('sacrifice') || jc('assassin')
            || withAd('bounty', p => p >= 2) || same('bounty') || withAd('assassin', p => p >= 3) || same('assassin', p => p >= 3)
            || withAd('assassin', p => p <= 2) || same('assassin', p => p === 2) || same('assassin', p => p === 1)
            || withAd('sacrifice', p => p >= 3) || same('adaptive', p => p >= 2);
        }
        if (!a && o.stuckMerge && !(obs.summonCost <= o.earlyCost)) { a = same('joker') || acts.filter(x => x.result === 'merge' && is(x.from, 'adaptive') && is(x.to, 'joker')).sort((x, y) => P(x.from) - P(y.from))[0]; why = '手がない：回す'; }
        if (a && o.thinGuard && why !== '暗殺避け' && why !== '全消しの詰め' && a.result === 'merge' && !(is(a.from, 'sacrifice') && is(a.to, 'sacrifice'))) {
          const mine = b.filter(Boolean).length;
          if (mine <= o.thinGuard && obs.sp < obs.summonCost && !b.every(Boolean)) a = null;
        }
        if (a) ops.unshift({ op: 'act', from: a.from, to: a.to, fromId: b[a.from].id, toId: b[a.to].id, expect: a.result, note: why });
      }
      return ops.length ? { ops } : null;
    } };
  } });
})();

// ================= 台風フロー（N10）：帯4 台風AI 0.1.0 の核 =================
(function () {
const TY_CORE = (function () {
const TY = 'typhoon', TP = 'teleport', NK = 'nuke', FL = 'flow', GR = 'growth', JK = 'joker';
const C1 = 3.5, C2 = 8.5; // 1角・2角（通路の位置）

const BASE_OPTIONS = {
  fourth: NK,          // 4つ目のダイス（'nuke' か 'flow'）
  // 送り
  sendFill: 0.8,       // テレポート全体の埋まり具合がこれ以上なら送る
  sendLead: 3,         // ボスの何秒前から送るか
  knightMin: 5,        // ナイト・レオンの前：格納の合計がこれ以上なら送る
  knightBosses: ['knight', 'leon'],
  sendFrom: 2,         // このウェーブから送る
  // 台風
  tyKeep2: 5, tyKeep3: 8, // tyMerge のとき：台風の総出目をこれだけ残す（2W・3W以降）
  // 核（R6）
  nukeHold: 1.6,       // 核を撃ってから次に撃たない秒
  nukeMidFrom: 3,      // このウェーブから、1角を越えた中ボスに撃つ
  nukeBossHp: 0.01,    // >0：ボス戦でボスのHPがこの割合以上のとき、最高出目の核を撃ち込む（攻めの使い方。0で使わない）
  // フロー（R5）
  flowMergeMax: 2,     // 盤面が埋まったとき、フローはこの出目以下のペアだけ合成
  finishFrom: 3,       // このウェーブ以降、送りきったら仕上げ（0で仕上げなし）
  // ジョーカー
  growthCopyUntil: 2,  // このウェーブまでは、ジョーカーで成長をコピー
  // PU
  puLate: [[TY, 5], [TP, 3], [TP, 5], ['fourth', 5], [GR, 5], [JK, 5]], // 盤面が埋まってSPが余ったときのPUの順
  // 合成
  lowMax: 2,           // 1W：盤面が埋まったら、この出目以下のペアを合成
  noStallSec: 5,       // SPを使える状態がこの秒数続いたら、必ず何かする（止まり対策）
  tpMax: 4,            // テレポートはこの数まで（超えたらペアを合成して減らす）
  nkMax: 99,           // 核はこの数まで（超えたら低い出目のペアを撃つ。99＝しない）
  tyLvFirst: 3,        // 2W以降、台風をこのLvまでは召喚より先にPU
  tyMerge: false,      // true：台風の総出目を tyKeep2・tyKeep3 だけ残して、多い分を合成する（測定で弱かったので既定は false）
  mGrowth: true,       // 成長どうしを合成してよい
  jkMergeMax: 3,       // ジョーカーどうしはこの出目以下だけ合成
  tyCopyFrom: 1,       // このウェーブから、ジョーカーで台風をコピー（成長のコピーが先）
  mNukeLow: false,     // true：盤面が埋まったら出目 lowMax 以下の核を撃って空ける（測定で弱かった）
  mJoker: true, w1Extra: true, // ジョーカーどうしの合成／1Wに核・ジョーカーも合成する
  starCopy: null,      // 帯5：星（出目7）のジョーカーがコピーしてよい種類（null＝制限なし。帯4のまま）
};

function createTyphoon(ctx) {
  const O = ctx.options;
  const DECK = ctx.info.deck.map(d => d.type);
  const F4 = O.fourth;
  const S = { wave: 0, pair: null, sendOn: false, sent: false, nukeAt: -9, spendSince: null, finish: false };

  // ---------- 道具 ----------
  const full = b => !b.some(d => !d);
  const ok = d => d && !d.sealed && !d.hacked;
  const deckD = (obs, t) => obs.deck.find(x => x.type === t);
  const lv = (obs, t) => { const d = deckD(obs, t); return d ? d.lv : 1; };
  const puCost = (obs, t) => { const d = deckD(obs, t); return d && d.puCost != null ? d.puCost : Infinity; };
  const canPu = (obs, t) => (obs.legal.powerUp || []).includes(t) && obs.sp >= puCost(obs, t);
  const merges = obs => obs.legal.acts.filter(a => a.result === 'merge');
  const copies = obs => obs.legal.acts.filter(a => a.result === 'copy' && (!O.starCopy || obs.board[a.from].pips < 7 || O.starCopy.includes(obs.board[a.to].type)));
  const stored = d => (d && d.type === TP && d.state ? d.state.stored || 0 : 0);
  const cap = d => (d && d.type === TP ? (d.state && d.state.cap) || d.pips * 5 : 0);
  const act = (obs, a, note) => ({ op: 'act', from: a.from, to: a.to, fromId: obs.board[a.from].id, toId: obs.board[a.to].id, expect: a.result, note });
  const tyPips = b => b.reduce((s, d) => s + (d && d.type === TY && !d.hacked ? d.pips : 0), 0);
  const tpInfo = b => { let s = 0, c = 0; for (const d of b) if (d && d.type === TP) { s += stored(d); c += cap(d); } return { s, c, fill: c ? s / c : 0 }; };
  const nm = { typhoon: '台風', teleport: 'テレポート', nuke: '核', flow: 'フロー', growth: '成長', joker: 'ジョーカー' };
  const dn = d => `${nm[d.type] || d.type}${d.pips}`;
  const pairs = (obs, f) => merges(obs).filter(a => f(obs.board[a.from], obs.board[a.to], a))
    .sort((x, y) => obs.board[x.to].pips - obs.board[y.to].pips);

  // ---------- 核（R6） ----------
  function fireNuke(obs, why, high) {
    const b = obs.board;
    const ps = pairs(obs, (x, y) => x.type === NK && y.type === NK && ok(x) && ok(y));
    if (ps.length) {
      const a = high ? ps[ps.length - 1] : ps[0];
      S.nukeAt = obs.t;
      return act(obs, a, `核を撃つ（${why}・出目${b[a.to].pips}）`);
    }
    const c = copies(obs).filter(a => b[a.to].type === NK && ok(b[a.from])).sort((x, y) => b[x.from].pips - b[y.from].pips)[0];
    if (c) { S.pair = { from: c.from, to: c.to, toId: b[c.to].id }; return act(obs, c, `核の相方をジョーカー${b[c.from].pips}で作る（${why}）`); }
    return null;
  }
  function nukeStep(obs) {
    if (F4 !== NK || obs.t - S.nukeAt < O.nukeHold) return null;
    const E = obs.enemies; if (!E.length) return null;
    const f = E[0];
    if (f.pos > C2) return fireNuke(obs, f.bossLike ? 'ボスが2角を越えた' : '敵が2角を越えた');
    if (obs.wave >= O.nukeMidFrom && f.kind === 'mid' && f.pos > C1) return fireNuke(obs, '中ボスが1角を越えた');
    if (O.nukeBossHp > 0 && obs.phase === 'boss' && obs.boss && f.bossLike && f.kind !== 'mid' && f.hp >= f.maxHp * O.nukeBossHp)
      return fireNuke(obs, 'ボスに撃ち込む', true);
    return null;
  }

  // ---------- 送り ----------
  function sendCheck(obs) {
    if (S.sendOn || obs.wave < O.sendFrom) return;
    if (obs.phase !== 'wave' || obs.timeLeft == null || obs.timeLeft > O.sendLead) return;
    const I = tpInfo(obs.board);
    const nb = obs.nextBoss && obs.nextBoss.type;
    const kn = O.knightBosses.includes(nb);
    if (I.s > 0 && (I.fill >= O.sendFill || (kn && I.s >= O.knightMin))) {
      S.sendOn = true;
      ctx.log(`W${obs.wave}：送り（格納${I.s}/${I.c}${kn ? '・' + nb : ''}）`);
    }
  }
  function sendStep(obs) {
    if (!S.sendOn) return null;
    const b = obs.board;
    const ab = merges(obs).filter(a => b[a.from].type === TP && b[a.to].type === TP && (stored(b[a.from]) || stored(b[a.to])) && ok(b[a.from]) && ok(b[a.to]));
    const both = ab.filter(a => stored(b[a.from]) && stored(b[a.to])).sort((x, y) => stored(b[y.from]) + stored(b[y.to]) - stored(b[x.from]) - stored(b[x.to]));
    if (both.length) return act(obs, both[0], `送る（${stored(b[both[0].from]) + stored(b[both[0].to])}体）`);
    const cs = copies(obs).filter(a => b[a.to].type === TP && stored(b[a.to]) > 0 && ok(b[a.from])).sort((x, y) => stored(b[y.to]) - stored(b[x.to]));
    if (cs.length) { const c = cs[0]; S.pair = { from: c.from, to: c.to, toId: b[c.to].id }; return act(obs, c, `送りの相方をジョーカー${b[c.from].pips}で作る`); }
    const one = ab.sort((x, y) => stored(b[y.to]) - stored(b[x.to]))[0];
    if (one) return act(obs, one, `送る（空のテレポートと・${stored(b[one.from]) + stored(b[one.to])}体）`);
    if (!b.some(d => stored(d) > 0)) { S.sendOn = false; S.sent = true; }
    return null;
  }

  // ---------- ジョーカーで作った組を合成 ----------
  function pairMerge(obs) {
    if (!S.pair) return null;
    const P = S.pair; S.pair = null;
    const b = obs.board;
    if (!b[P.to] || b[P.to].id !== P.toId || !b[P.from]) return null;
    const a = merges(obs).find(x => (x.from === P.from && x.to === P.to) || (x.from === P.to && x.to === P.from));
    if (!a) return null;
    if (b[a.to].type === NK) S.nukeAt = obs.t;
    return act(obs, a, `作った組を合成（${dn(b[a.to])}）`);
  }

  // ---------- ふつうの合成 ----------
  const free = (x, y) => ok(x) && ok(y) && !stored(x) && !stored(y) && x.type !== NK;
  function tyKeep(obs) { return obs.wave <= 1 ? 0 : obs.wave === 2 ? O.tyKeep2 : O.tyKeep3; }
  function usefulMerge(obs) {
    const b = obs.board;
    if (!full(b)) return null;
    const keep = tyKeep(obs), tp = tyPips(b);
    if (obs.wave <= 1) {
      for (const t of (O.w1Extra ? [TY, F4, TP, JK] : [TY, F4 === NK ? null : F4, TP])) { if (!t) continue;
        const a = pairs(obs, (x, y) => x.type === t && y.pips <= O.lowMax && ok(x) && ok(y) && !stored(x) && !stored(y))[0];
        if (a) return act(obs, a, `W1：${dn(b[a.to])}のペアを合成`);
      }
      return null;
    }
    const nTp = b.filter(d => d && d.type === TP).length;
    if (nTp > O.tpMax) {
      const tps = merges(obs).filter(a => b[a.from].type === TP && b[a.to].type === TP && ok(b[a.from]) && ok(b[a.to]))
        .sort((x, y) => (stored(b[x.from]) + stored(b[x.to])) - (stored(b[y.from]) + stored(b[y.to])) || b[x.to].pips - b[y.to].pips);
      if (tps.length) return act(obs, tps[0], `テレポートが${nTp}個で多いのでペアを合成（${stored(b[tps[0].from]) + stored(b[tps[0].to])}体）`);
    }
    if (F4 === NK && obs.enemies.length && obs.t - S.nukeAt >= O.nukeHold && b.filter(d => d && d.type === NK).length > O.nkMax) {
      const nk = pairs(obs, (x, y) => x.type === NK && ok(x) && ok(y))[0];
      if (nk) { S.nukeAt = obs.t; return act(obs, nk, `核が多いので${b[nk.to].pips}のペアを撃つ`); }
    }
    if (O.tyMerge) {
      const ty = pairs(obs, (x, y) => x.type === TY && free(x, y) && tp - 2 * y.pips >= keep)[0];
      if (ty) return act(obs, ty, `台風のペアを合成（総出目${tp}）`);
    }
    if (F4 === FL && !S.finish) {
      const fl = pairs(obs, (x, y) => x.type === FL && free(x, y) && y.pips <= O.flowMergeMax)[0];
      if (fl) return act(obs, fl, `フロー${b[fl.to].pips}のペアを合成`);
    }
    if (O.mNukeLow && F4 === NK && obs.t - S.nukeAt >= O.nukeHold && obs.enemies.length) {
      const nk = pairs(obs, (x, y) => x.type === NK && ok(x) && ok(y) && y.pips <= O.lowMax)[0];
      if (nk) { S.nukeAt = obs.t; return act(obs, nk, `核${b[nk.to].pips}のペアを撃って盤面を空ける`); }
    }
    const tpm = pairs(obs, (x, y) => x.type === TP && free(x, y))[0];
    if (tpm) return act(obs, tpm, `空のテレポート${b[tpm.to].pips}のペアを合成`);
    const jj = O.mJoker && pairs(obs, (x, y) => x.type === JK && free(x, y) && y.pips <= O.jkMergeMax)[0];
    if (jj) return act(obs, jj, `ジョーカー${b[jj.to].pips}のペアを合成`);
    const gg = O.mGrowth && pairs(obs, (x, y) => x.type === GR && free(x, y))[0];
    if (gg) return act(obs, gg, `成長${b[gg.to].pips}のペアを合成`);
    const lo = pairs(obs, (x, y) => (x.type === TY || x.type === GR) && free(x, y) && y.pips <= 1)[0];
    if (lo) return act(obs, lo, `${dn(b[lo.to])}のペアを合成`);
    return null;
  }
  function finishMerge(obs) {
    const b = obs.board;
    const a = pairs(obs, (x, y) => x.type !== FL && x.type !== JK && free(x, y))[0]
      || pairs(obs, (x, y) => x.type === JK && free(x, y))[0];
    return a ? act(obs, a, `仕上げ：${dn(b[a.to])}のペアを合成`) : null;
  }
  function anyMerge(obs, allowNuke) {
    const f = (x, y) => ok(x) && ok(y) && !stored(x) && (allowNuke || x.type !== NK);
    return pairs(obs, (x, y) => f(x, y) && ![GR, JK].includes(x.type))[0] || pairs(obs, f)[0];
  }

  // ---------- ジョーカー ----------
  function jokerStep(obs) {
    const b = obs.board, cs = copies(obs).filter(a => ok(b[a.from]));
    if (!cs.length) return null;
    const pick = t => cs.filter(a => b[a.to].type === t).sort((x, y) => b[y.from].pips - b[x.from].pips)[0];
    if (obs.wave <= O.growthCopyUntil) { const g = pick(GR); if (g) return act(obs, g, `ジョーカー${b[g.from].pips}で成長をコピー`); }
    if (S.finish) { const f = pick(FL); if (f) return act(obs, f, `仕上げ：ジョーカー${b[f.from].pips}でフローをコピー`); }
    if (obs.wave >= O.tyCopyFrom) {
      const t = pick(TY); if (t) return act(obs, t, `ジョーカー${b[t.from].pips}で台風をコピー`);
    }
    return null;
  }

  // ---------- PU ----------
  function puFirst(obs) {
    const b = obs.board;
    if (obs.wave <= 1 && b.some(d => d && d.type === TY) && lv(obs, TY) < 2) return TY;
    if (obs.wave >= 2 && lv(obs, TY) < O.tyLvFirst) return TY;
    return null;
  }
  function puLate(obs) {
    if (S.finish && lv(obs, FL) < 5) return FL;
    for (const [t0, L] of O.puLate) {
      const t = t0 === 'fourth' ? F4 : t0;
      if (DECK.includes(t) || obs.deck.some(d => d.type === t)) if (lv(obs, t) < L && deckD(obs, t) && deckD(obs, t).puCost != null) return t;
    }
    return null;
  }

  // ---------- 判断 ----------
  function decide(obs) {
    if (obs.over) return null;
    const b = obs.board, ctl = obs.control || {};
    if (obs.wave !== S.wave) { S.wave = obs.wave; S.sendOn = false; S.sent = false; S.pair = null; }
    S.finish = F4 === FL && O.finishFrom > 0 && obs.wave >= O.finishFrom && (S.sent || (!S.sendOn && !b.some(d => stored(d) > 0) && obs.phase !== 'wave'));
    sendCheck(obs);
    const ops = [];
    const actReady = !(ctl.actReadyIn > 1e-9) && !ctl.dragging;
    let a = null;
    if (actReady) {
      a = pairMerge(obs) || nukeStep(obs) || sendStep(obs) || jokerStep(obs) || usefulMerge(obs) || (S.finish ? finishMerge(obs) : null);
    }
    let sp = obs.sp;
    const pf = puFirst(obs);
    if (pf && canPu(obs, pf)) { ops.push({ op: 'powerUp', type: pf }); sp -= puCost(obs, pf); }
    const sumReady = obs.legal.summon && !(ctl.summonReadyIn > 1e-9);
    if (a) ops.unshift(a);
    if (!pf && sumReady && !full(b) && sp >= obs.summonCost) { ops.push({ op: 'summon' }); sp -= obs.summonCost; }
    else if (!pf && full(b) && !a) {
      const t = puLate(obs);
      if (t && sp >= puCost(obs, t) && (obs.legal.powerUp || []).includes(t)) { ops.push({ op: 'powerUp', type: t }); sp -= puCost(obs, t); }
    }
    if (!ops.length) {
      const spendable = !full(b) ? obs.sp >= obs.summonCost
        : (obs.sp >= obs.summonCost && merges(obs).length > 0) || (obs.legal.powerUp || []).some(t => deckD(obs, t) && deckD(obs, t).puCost != null);
      if (!spendable) S.spendSince = null;
      else if (S.spendSince == null) S.spendSince = obs.t;
      else if (obs.t - S.spendSince >= O.noStallSec) {
        if (!full(b) && sumReady) ops.push({ op: 'summon' });
        else {
          const pu = puLate(obs);
          let m = null;
          if (pu && canPu(obs, pu)) ops.push({ op: 'powerUp', type: pu });
          else if (actReady && (m = anyMerge(obs, false) || anyMerge(obs, true)
              || pairs(obs, (x, y) => x.type === TP && ok(x) && ok(y))[0]))
            ops.push(act(obs, m, `止まり対策：${dn(b[m.to])}のペアを合成`));
          else {
            const cheap = (obs.legal.powerUp || []).filter(t => deckD(obs, t) && deckD(obs, t).puCost != null).sort((x, y) => puCost(obs, x) - puCost(obs, y))[0];
            if (cheap) ops.push({ op: 'powerUp', type: cheap });
          }
        }
      }
    } else S.spendSince = null;
    if (!ops.length && actReady && full(b) && obs.sp >= obs.summonCost && !puLate(obs)) {
      const m = anyMerge(obs, false); if (m && b[m.to].pips <= 2) ops.push(act(obs, m, `SPが余っているので${dn(b[m.to])}のペアを合成`));
    }
    if (!ops.length) return null;
    return { ops, note: ops.map(o => o.note || o.op + (o.type ? ':' + o.type : '')).join(' / ') };
  }
  return { decide };
}
return { BASE_OPTIONS, createTyphoon, FL };
})();
RD.defineAgent('rdr_b5_n10', { name: '帯5 台風フロー（N10）', desc: '帯4の台風フロー（rdr_b4_r5）にIDを付け直したもの。台風で倒し、テレポートで貯めてまとめて送る。送りきったらフローに寄せて仕上げる。',
  options: Object.assign({}, TY_CORE.BASE_OPTIONS, { fourth: 'flow' }), limits: { interval: 0.5, maxOps: 3 }, create: TY_CORE.createTyphoon });
})();
