// ===== ルカナAI 0.1.7（妨害なし・練習用の基本形）=====
// AI API v1／AnotherRD 1.8.1 で確認（0.1.6 までは 0.9.0）
// 想定デッキ：ルカナ・召喚・適応・ジョーカー・養分（この並び）、フィールド：祝福（Lv20）、本家：複合（mix）・HP 6.0.5
// 登録ID：rukana_basic
//
// 方針（claude/ルカナ_デッキと立ち回り1.0.0.md）
//   ・SPはすべて召喚。PUはしない
//   ・序盤（獅子内瑠奏・マモン・彼岸花のどれも盤面にない）：ルカナの抽選回数が多い手から
//       ジョーカー→ルカナ・ルカナ＋ルカナ・養分→ルカナ（1回）＞召喚＋適応（0.7回）＞召喚＋召喚（0.7回）＞適応＋適応など（0.35回）
//       使わない：適応＋ルカナ・養分＋養分
//   ・盤面作り：欲しい場所に出たルカナのジョーカーで、ほかの場所の必要なものをコピーする
//       契約：中央の3マスに獅子内瑠奏 → 同じ出目のマモンを重ねる
//       契約瑠奏の隣：出目1・3・7の彼岸花（4・5・6は血の消費が大きいので 0.1.0 では置かない）
//       出目上げ：契約瑠奏と同じ出目のマモン（ルカナのジョーカーでコピーしても）を重ねる
//   ・契約瑠奏があれば：血はストック（コンボ30未満で出目2以下・相方があれば合成でコンボ）、使わない彼岸花は捧げる
//   ・盤面が埋まったら、詰みに近づく確率の低い手から（吸わせる＜ジョーカー→ルカナ＜ルカナ＋養分＝ルカナ同士＜養分同士(5以下)＜適応どうし＝ルカナ＋適応＜召喚がらみ）
//   ・ボスの前：効果の時間が切れていれば、使わない彼岸花を捧げるか血をストックして時間内にする
//   ・効果の時間は、時間外の火力が足りないとき・ボスの前とボス戦だけつなぐ（血の節約）。余ったルカナのジョーカーは彼岸花をコピーして捧げる
//   ・W1 は盤面が埋まるまで数の減る合成をしない（攻撃するダイスを残す）
//
// 試験（2026-12-07。練習・即処理・複合・HP 6.0.5・祝福Lv20・CD2000・クラス既定・ボスは既定の候補から抽選、シード1〜20、上限2000秒）
//   平均W12.1・中央値W9・最低W1・最高W29。W1で負け1・W2〜9で10・W10〜19で5・W20以上4。契約できなかった3
//   16試合が血のストック0で終わった（血の収支が足りない）。エラー0・同じシードの再現性の不一致0
//
// 変更履歴
//   0.1.0（2026-12-07）：最初の版
//   0.1.1（2026-12-07）：契約前に「養分→召喚」「ふつうのジョーカー→召喚」を打っていた不具合を直した（ユーザー指摘）。
//          「召喚がからむ手」を手の名前に summon が入るかで見ていたため、養分→召喚・ジョーカー→召喚（ルカナの抽選が起きない手）が通っていた。
//          契約前はルカナの抽選が起きない手を打たない。契約後も、養分・ふつうのジョーカーをルカナ以外に使うのはほかに手がないときだけ。
//          養分→ルカナ以外の詰み率を「種類はそのまま出目+1」で数え直した
//          試験（同じ条件・シード1〜20）：平均W11.3・中央値W8（0.1.0 は 12.1・9。最初の300秒でルカナ以外への養分・コピー0回）
//   0.1.2（2026-12-07）：契約瑠奏の隣に出目3の彼岸花（星でもよい）を最優先の目標にした（ユーザー指定）。隣接するまで：
//          ・隣の出目3のルカナのジョーカーで彼岸花をコピー（いちばん先）
//          ・隣のマスに出目3のルカナを作る：出目2のルカナ＋ルカナ／養分→ルカナを隣のマスへ（結果は彼岸花10%・ルカナのジョーカー30%）
//          ・隣の出目3のふつうのジョーカーでルカナをコピー（抽選したルカナ3が隣にできる）
//          ・出目3の彼岸花は捧げない（隣にジョーカー3が来たときのコピー元）
//          試験（同じ条件・シード1〜20）：平均W13.4・中央値W10（0.1.1 は 11.3・8）。出目3の彼岸花が隣接した試合 10（0.1.1 は 7）。
//          隣接した10試合の平均W22.4、契約したが隣接しなかった5試合の平均W7.2。契約できなかった5試合はW1〜3で負け
//   0.1.3（2026-12-07）：出目3の彼岸花が隣接するまで、隣のマスを空ける・育てる（ユーザー指定：マスを空けたほうがよい）
//          ・隣のマスの「出目3の彼岸花につながらないダイス」を、隣でないマスへ合成（養分なら与える）して消す。
//            つながる＝出目2以下のルカナ（重ねて出目3にできる）・出目3のルカナのジョーカー／ふつうのジョーカー・出目3の彼岸花。
//            外れた出目3以上のルカナ（獅子内瑠奏・ロイヤル・マモンなど）・ルカナ以外も消す対象。空いたマスには召喚が入る
//          ・隣の出目1のルカナに出目1のルカナ（か養分）を重ねて出目2にする（次の手で出目3へ）
//          試験（同じ条件・シード1〜20）：平均W17.9・中央値W24（0.1.2 は 13.4・10）。契約した15試合のうち14試合で出目3の彼岸花が隣接（平均W24.6）。
//          上限2000秒に届いた3。契約できなかった5試合（W1〜3で負け）は変わらず
//   0.1.4（2026-12-07）：操作の速さを落とした（ユーザー指定：早すぎて確認しづらい）。判断の間隔1.0秒・重ねる操作の間隔1.0秒・ドラッグ0.5秒・召喚の間隔1.0秒
//          （0.1.3 までは判断・重ねる・ドラッグとも0.2秒）。手の選び方は 0.1.3 と同じ
//          試験（同じ条件・シード1〜20）：平均W17.1・中央値W20（0.1.3 は 17.9・24）。契約できなかった4・出目3の彼岸花が隣接13
//   0.1.5（2026-12-07）：契約前のダイスの守り方と、ルカナのジョーカーの使い方を直した（ユーザー指摘）
//          ・獅子内瑠奏が出たあと契約するまで、獅子内瑠奏を合成の「重ねられる側」にもしない（前は動かす側だけ守っていた）
//          ・役目のあるルカナのジョーカーを合成の材料にしない：獅子内瑠奏が中央にいないときの中央のもの／中央の獅子内瑠奏と同じ出目のマモンがないときのその出目のもの1個
//          ・ルカナのジョーカーを合成の材料にするときは、相手が血でなく盤面に血があれば、先に血をコピーしてから合成（コンボ+1）。同じ抽選回数ならルカナのジョーカーを使わない手を先に
//          ・契約後：余ったルカナのジョーカー（隣でない・契約瑠奏と同じ出目でない）で血をコピーしてストック（彼岸花を捧げる必要があるときはそちら）
//          ・ふつうのジョーカー→ルカナの記録の文を「ルカナをコピー（抽選）」に揃えた（獅子内瑠奏・マモンをコピーしても抽選1回で損はないので手は変えない）
//          試験（同じ条件・シード1〜20）：平均W23.2・中央値W28・最低W1・最高W30（0.1.4 は 17.1・20）。上限のW30（2000秒）まで生き残り 9。
//          契約できなかった2（W1・W2で負け）、出目3の彼岸花が隣接 17
//   0.1.6（2026-12-07）：血のストックとルカナ以外の片付け（ユーザー指摘）
//          ・血は出目2以上ならすぐストック。出目1は、出目3の彼岸花が隣になければルカナと合成して上げる（ダイス1個の血の価値：ストック2＜上げる4.2。隣にあれば召喚分17.8が付きほぼ同じなのでストック）
//          ・コンボ用の血の合成（出目2以下）はやめた（ストックでもコンボ+1・召喚の働きは同じ）
//          ・契約後、ルカナ以外の片付け（召喚・適応どうし／召喚＋適応・ふつうのジョーカー→ルカナ・養分→ルカナ）を盤面が埋まるのを待たずに打つ
//            （出た時点で合成されることは決まっているので、早く片付けて空きマスを作る）。出目3の彼岸花が隣接するまでは隣のマスを使わない
//          ・召喚＋適応の組を崩さない：同じ出目の相手がいるうちは、適応どうし・召喚どうしを打たない（契約前・契約後とも）
//          ・契約前にも埋まる前に片付ける版を試したが、平均W24.3（契約前は埋まってから：25.1）で、W5・W6で負ける試合が2増えたので入れていない
//          試験（同じ条件・シード1〜20）：平均W25.1・中央値W30（0.1.5 は 23.2・28）。契約できなかった2（W1・W2で負け）、出目3の彼岸花が隣接 17。
//          契約できた18試合のうち、W30（2000秒）まで生き残り 10。最後の血のストックの平均 750（0.1.5 は 307）
//   0.1.7（2026-12-23）：出目3の彼岸花が隣接するまで、出目3以下の血はルカナに食わせない（ユーザー指定。契約前も）
//          ・血が材料になる合成（血→ルカナ・ルカナ→血・養分→血）は、ほかに打つ手がないときだけ。契約後の片付けでは打たない
//          ・0.1.6 の「出目1の血を合成して上げる」をやめた。ルカナのジョーカーを材料にする前の血のコピーも、出目3以下では打たない（コピーした血が使えなくなるので）
//          ・隣接するまで、出目3以下の血はストックもせずに残す（holdLowBlood。隣接してからストックすると召喚が付く）。
//            盤面が埋まった・ボス戦・ストックが holdStockMin(20) 未満のときはストックする
//          試験（練習・即処理・複合・HP 6.0.5・祝福Lv20・CD2000、AnotherRD 1.8.1、シード1〜60、上限2000秒）
//            0.1.6：平均W21.8・契約47・契約した試合の平均W27.4・W30まで27
//            0.1.7（残す）：平均W21.9・契約46・契約した試合の平均W28.0・W30まで28・出目3の彼岸花の隣接45
//            0.1.7（ストックはする）：平均W21.0・契約46・契約した試合の平均W26.8
//            契約前だけ当てはめない版：平均W20.9。差は60試合では誤差の範囲。契約できずに負ける試合が13〜14あり、平均Wはこちらで決まっている
(() => {
  const ID = 'rukana_basic';
  const R = 'ax_rukana';
  const CENTER = [7, 6, 8];

  RD.defineAgent(ID, {
    name: 'ルカナAI 0.1.4',
    desc: 'ルカナ・召喚・適応・ジョーカー・養分（祝福）。序盤は抽選回数、契約後は血のストックと彼岸花、埋まったら詰みにくい手。',
    options: {
      comboCap: 30,
      lowBlood: 3,           // 出目3の彼岸花が隣接するまで、この出目以下の血はルカナに食わせない（0.1.7〜）
      holdLowBlood: true,   // true：隣接するまでストックもせずに残す（盤面が埋まった・ボス戦・ストックが少ないときは使う）
      holdStockMin: 20,
      lowPre: true,          // 契約前にも当てはめる          // コンボ数の頭打ち
      bloodMergeMax: 2,      // コンボ30未満なら、この出目以下の血は相方がいれば合成（コンボ+1）
      wantHigan: [1, 3],     // 契約瑠奏の隣に置きたい彼岸花の出目（はじめ）
      wantHiganLate: [1, 3, 7], // 置いてよい出目（4・5・6は血の消費が大きいので置かない）
      fireMargin: 1.2,       // 効果の時間外の火力が、要る火力×これ以上なら時間をつながない（血を節約）
      keepCountWave: 1,      // このウェーブまでは、埋まるまで数の減る合成をしない（攻撃するダイスを残す）
      offerLeft: 3,          // 効果の残りがこの秒以下なら、使わない彼岸花を捧げる・血をストックする
      preBossLeft: 20,       // ボスの前（roll・intro）は、残りがこの秒以下なら捧げて時間を用意する
      bossLead: 8,           // ボスまでの残り秒がこれ以下なら、効果の時間を用意する
    },
    limits: { interval: 1.0, actInterval: 1.0, dragTime: 0.5, summonInterval: 1.0 }, // 0.1.4〜：見て確かめやすい速さ（0.1.3 までは 0.2秒）
    create(ctx) {
      if (ctx.info.v !== 1) ctx.log(`想定していない版 v${ctx.info.v}`);
      const o = ctx.options, nb = ctx.info.board.neighbors;
      const kind = d => d && d.type === R && d.state ? d.state.kind : null;
      const isR = d => !!d && d.type === R;

      // 詰みに近づく確率（claude/ルカナ_デッキと立ち回り1.0.0.md §3）
      const f = {}, g = {}, h = {}, S = {}, N = {}, J = {};
      for (let q = 7; q >= 1; q--) { f[q] = q === 7 ? 1 : 0.25 * f[q + 1]; g[q] = 0.25 * f[q]; J[q] = g[q]; N[q] = q === 7 ? 1 : g[q + 1]; }
      for (let q = 7; q >= 1; q--) { S[q] = q === 7 ? 1 : h[q + 1]; h[q] = 0.35 * g[q] + 0.20 * J[q] + 0.40 * S[q] + 0.05 * N[q]; }

      return { decide(obs) {
        if (obs.call > 0 && obs.results.some(r => r.reason === 'limit')) return null;
        const ctl = obs.control || {};
        const b = obs.board;
        const ru = ((obs.deck.find(d => d.type === R) || {}).ax || {}).rukana || { combo: 1, blood: 0 };
        const combo = ru.combo, blood = ru.blood;

        // ---- 召喚：SPがあればいつでも ----
        if (obs.legal.summon && !(ctl.summonReadyIn > 0)) return { ops: [{ op: 'summon' }], more: true, note: '召喚' };
        if (ctl.dragging || ctl.actReadyIn > 0) return null;

        const full = b.every(Boolean);
        const contractCells = [];
        for (let i = 0; i < 15; i++) if (kind(b[i]) === 'contract' && !b[i].sealed) contractCells.push(i);
        const C = contractCells.length ? contractCells.reduce((p, i) => b[i].pips > b[p].pips ? i : p) : -1;
        const cd = C >= 0 ? b[C] : null;
        const left = cd && cd.state ? (cd.state.higanLeft || 0) : 0;
        const adj = C >= 0 ? nb[C] : [];
        const has = k => b.some(d => kind(d) === k);
        const earlyPhase = C < 0 && !has('rukana') && !has('mammon') && !has('higan');

        // 契約瑠奏の隣の彼岸花（出目ごと）
        const adjHigan = new Map();
        for (const j of adj) if (kind(b[j]) === 'higan') adjHigan.set(b[j].pips, j);
        const want = new Set(o.wantHiganLate);
        const haveH3 = adjHigan.has(3) || adjHigan.has(7); // 出目3の彼岸花の隣接（星は3を含む）が最優先の目標（0.1.2〜）
        // 隣のマスのダイスが「出目3の彼岸花」につながらないか（0.1.3〜）：
        //   つながる＝出目2以下のルカナ（重ねて出目3にできる）・出目3のルカナのジョーカー／ふつうのジョーカー・出目3の彼岸花
        const offTrack = i => { const d = b[i]; if (!d) return false; const k = kind(d);
          if (isR(d) && d.pips <= 2 && k !== 'contract') return false;
          if (d.pips === 3 && (k === 'joker' || d.type === 'joker' || k === 'higan')) return false;
          return true; };
        // ---- 火力（claude/ルカナ_火力の式1.0.0.md）：効果の時間外の契約瑠奏＋マモン＋獅子内瑠奏 と、雑魚に要るDPS（先頭単体×3）----
        const hpSpec = ctx.info.hpSpec;
        const dHP = w => w === 1 ? 100 : hpSpec === '6.0.5' ? 100 * (w - 1) * (w + 6) : 20 * (w - 1) * (w + 4) * (w + 6);
        const waveT = w => Math.max(100 - 10 * w, 60), waveDt = w => Math.max(12 - 2 * w, 2);
        const waveK = w => Math.floor(waveT(w) / waveDt(w)) + 1;
        let baseHP = 0; for (let w = 1; w < obs.wave; w++) baseHP += waveK(w) * dHP(w);
        const kNow = obs.phase === 'wave' ? Math.min(waveK(obs.wave), Math.floor((waveT(obs.wave) - (obs.timeLeft || 0)) / waveDt(obs.wave)) + 1) : waveK(obs.wave);
        const needZ = 3 * (baseHP + kNow * dHP(obs.wave));
        const CDm = (ctx.info.cfg.cd || 2000) / 100, c0 = ctx.info.baseCrit || 0.05, Kc = c => 1 + Math.min(1, c) * (CDm - 1);
        const nH = b.filter(d => kind(d) === 'higan').length, actH = [2, 4, 6].includes(nH);
        const outFire = (() => { let s = 0;
          for (let i = 0; i < 15; i++) { const d = b[i], k = kind(d); if (!d || d.sealed || !['rukana', 'mammon', 'contract'].includes(k)) continue;
            let q = 0; for (const j of nb[i]) if (kind(b[j]) === 'higan' && !b[j].sealed) q = Math.max(q, b[j].pips);
            const B = q ? q * (actH ? 2 : 1) * Kc(c0 + (actH ? 0.02 * q : 0)) : Kc(c0);
            const atk = k === 'mammon' ? 250000 : k === 'rukana' ? 1000 + 500 * Math.min(combo, 30) : 10000 + 5000 * Math.min(combo, 30) + combo * combo;
            s += atk * d.pips * B; }
          return s; })();
        const fireOk = obs.phase === 'wave' && outFire >= needZ * o.fireMargin;
        // 守るもの：契約瑠奏・隣の役に立つ彼岸花・マモン1個（出目上げ用）
        const keep = new Set();
        if (C >= 0) { keep.add(C); for (const [p, j] of adjHigan) if (want.has(p)) keep.add(j); }
        let keepMam = -1;
        for (let i = 0; i < 15; i++) if (kind(b[i]) === 'mammon' && b[i].pips < 7) {
          if (keepMam < 0) keepMam = i;
          else if (cd && b[i].pips === cd.pips) keepMam = i;
        }
        if (keepMam >= 0 && !earlyPhase) keep.add(keepMam);
        // 契約前：中央の獅子内瑠奏・ルカナのジョーカーも守る
        let centerLuk = -1;
        if (C < 0) for (const i of CENTER) if (kind(b[i]) === 'rukana') { centerLuk = i; break; }
        if (centerLuk >= 0) keep.add(centerLuk);
        // 契約前：役目のあるルカナのジョーカーは合成の材料にしない（0.1.5〜）
        //   ・獅子内瑠奏があり中央にまだいない：中央の3マスのルカナのジョーカー（獅子内瑠奏をコピーする役）
        //   ・中央の獅子内瑠奏と同じ出目のマモンがまだない：その出目のルカナのジョーカー1個（マモンをコピーする役）
        if (C < 0 && !earlyPhase) {
          if (centerLuk < 0 && has('rukana')) for (const i of CENTER) if (kind(b[i]) === 'joker') keep.add(i);
          if (centerLuk >= 0 && !b.some(d => kind(d) === 'mammon' && d.pips === b[centerLuk].pips)) {
            const j = b.findIndex((d, i) => kind(d) === 'joker' && d.pips === b[centerLuk].pips && i !== centerLuk);
            if (j >= 0) keep.add(j);
          }
        }
        // 盤面の血（ルカナのジョーカーのコピー元）
        const bloodAt = b.findIndex((d, i) => kind(d) === 'blood' && !d.sealed && !keep.has(i));

        const acts = obs.legal.acts;
        const cands = [];
        const add = (a, score, why) => cands.push({ a, score, why });
        const mk = a => ({ op: 'act', from: a.from, to: a.to, fromId: b[a.from].id, toId: b[a.to].id, expect: a.result });

        // 盤面に打ってはいけない手
        const forbidden = a => {
          const x = b[a.from], y = b[a.to]; if (!x || !y || x.sealed || y.sealed) return true;
          if (C >= 0 && a.from === C) return true;                                 // 契約瑠奏を動かさない
          if (kind(y) === 'contract' && !['ax_blood', 'ax_higan', 'ax_contract'].includes(a.result)) return true; // 契約瑠奏に重ねるのは血・彼岸花・マモンだけ
          if (a.result === 'copy' && kind(x) === 'joker' && !isR(y)) return true; // ルカナのジョーカーでルカナ以外をコピーしない
          return false;
        };

        // ---- 契約瑠奏があるとき ----
        if (C >= 0) {
          for (const a of acts) {
            if (forbidden(a)) continue;
            const x = b[a.from], y = b[a.to];
            if (a.result === 'ax_contract' && a.to === C) add(a, 1000, `出目上げ（マモン${x.pips}→契約${y.pips}）`);
            // ルカナのジョーカー：契約瑠奏と同じ出目でマモンをコピー（出目上げ用）
            if (a.result === 'copy' && kind(x) === 'joker' && kind(y) === 'mammon' && x.pips === cd.pips && cd.pips < 7
              && !b.some((d, i) => i !== a.to && kind(d) === 'mammon' && d.pips === cd.pips)) add(a, 900, 'ジョーカーでマモン（出目上げ用）');
            // ルカナのジョーカー（契約瑠奏の隣）：欲しい出目の彼岸花をコピー
            if (a.result === 'copy' && kind(x) === 'joker' && kind(y) === 'higan' && adj.includes(a.from) && want.has(x.pips) && !adjHigan.has(x.pips)) {
              const pri = x.pips === 3 && !haveH3 ? 960 : x.pips === 7 ? 880 : o.wantHigan.includes(x.pips) ? 870 : 850;
              add(a, pri, `隣に彼岸花${x.pips}`);
            }
            // ---- 最優先：契約瑠奏の隣に出目3の彼岸花（0.1.2〜） ----
            if (!haveH3 && adj.includes(a.to) && !keep.has(a.to) && !keep.has(a.from) && a.from !== C) {
              // 隣のマスで出目3のルカナを作る：出目2のルカナ＋ルカナ／養分→ルカナ（結果：彼岸花10%・ルカナのジョーカー30%）
              if (x.pips === 2 && isR(y) && (a.result === 'feed' || (a.result === 'merge' && isR(x))) && kind(x) !== 'blood')
                add(a, 940, `隣${a.to}に出目3のルカナを作る（彼岸花3狙い）`);
              // 隣の出目3のふつうのジョーカー…はコピー元が隣にないので、隣のルカナ出目3へふつうのジョーカーをコピーさせるのではなく、隣のふつうのジョーカーが出目3のルカナをコピー
            }
            if (!haveH3 && adj.includes(a.from) && !keep.has(a.from) && a.result === 'copy' && x.type === 'joker' && isR(y) && x.pips === 3 && kind(y) !== 'contract')
              add(a, 930, `隣${a.from}のジョーカー3でルカナをコピー（彼岸花3狙い）`);
            // 隣のマスを育てる：隣の出目1のルカナに出目1のルカナを重ねて出目2に（次に出目3へ）（0.1.3〜）
            if (!haveH3 && adj.includes(a.to) && !keep.has(a.to) && !keep.has(a.from) && x.pips === 1 && isR(y) && kind(y) !== 'contract'
              && (a.result === 'feed' || (a.result === 'merge' && isR(x))) && kind(x) !== 'blood')
              add(a, 905, `隣${a.to}のルカナ1を出目2に（彼岸花3狙い）`);
            // 隣のマスを空ける：出目3の彼岸花につながらないダイスを、隣でないマスへ合成して消す（0.1.3〜）
            if (!haveH3 && adj.includes(a.from) && !keep.has(a.from) && offTrack(a.from) && !adj.includes(a.to) && !keep.has(a.to)
              && (a.result === 'merge' || a.result === 'feed'))
              add(a, 920 - 0.01 * x.pips, `隣${a.from}を空ける（${x.type === R ? kind(x) : x.type}${x.pips}）`);
            // 血：ストック or 合成
            const preBoss = obs.phase === 'roll' || obs.phase === 'intro';
            const bossLive = obs.phase === 'boss' && obs.boss && obs.boss.hp > 0;
            if (a.result === 'ax_blood' && a.to === C) {
              // 0.1.6〜：出目2以上はすぐストック。出目1は、出目3の彼岸花が隣になければ合成して上げる（ストック2＜上げる4.2）
              // 0.1.7〜：出目3の彼岸花が隣接するまで、出目3以下の血は合成に使わない（ストックはする）
              const pair = o.holdLowBlood && !haveH3 && x.pips <= o.lowBlood && blood >= o.holdStockMin && !bossLive;
              if (bossLive && left < 0.5) add(a, 990 + x.pips, `血${x.pips}をストック（ボス戦の時間）`);
              else if (preBoss && !full) { /* ボスに出てから使うために残す */ }
              else if (!pair || full || (left <= o.offerLeft && !fireOk)) add(a, 800 + x.pips, `血${x.pips}をストック`);
            }
            // 彼岸花を捧げる：隣で役に立っていないもの（ルカナのジョーカーのコピー元に1個は残す）
            const winNeed = left <= (preBoss ? o.preBossLeft : o.offerLeft) && (preBoss || bossLive || !fireOk);
            if (a.result === 'ax_higan' && a.to === C && !keep.has(a.from)) {
              const others = b.filter((d, i) => i !== a.from && kind(d) === 'higan').length;
              if (!haveH3 && x.pips === 3) continue; // 出目3の彼岸花は、隣にジョーカー3が来たときのコピー元にもなる
              if (blood > 0 && winNeed && (others > 0 || bossLive || full)) add(a, bossLive || preBoss ? 985 : 760, `彼岸花${x.pips}を捧げる（時間）`);
              else if (full && others > 0) add(a, 700, `彼岸花${x.pips}を捧げる（空き）`);
            }
            // 余ったルカナのジョーカーで彼岸花をコピー → 捧げて60秒（隣の欲しい出目は上で先に）
            if (a.result === 'copy' && kind(x) === 'joker' && kind(y) === 'higan' && blood > 0 && winNeed
              && !(adj.includes(a.from) && want.has(x.pips) && !adjHigan.has(x.pips))
              && !b.some((d, i) => kind(d) === 'higan' && !keep.has(i) && i !== a.to)) add(a, bossLive || preBoss ? 984 : 755, '余ったジョーカーで彼岸花（捧げる用）');
          }
          // 余ったルカナのジョーカーで血をコピー → ストック（出目²×2の血・コンボ+1・マスが空く）（0.1.5〜）
          //   余った＝契約瑠奏の隣でない・契約瑠奏と同じ出目でない（マモンをコピーする役）。彼岸花をコピーして捧げる必要があるときはそちら
          {
            const spareH = b.some((d, i) => kind(d) === 'higan' && !keep.has(i));
            const needH = blood > 0 && left <= ((obs.phase === 'roll' || obs.phase === 'intro') ? o.preBossLeft : o.offerLeft) && !spareH;
            if (bloodAt >= 0 && !needH) for (const a of acts) {
              if (a.result !== 'copy' || a.to !== bloodAt || forbidden(a)) continue;
              const x = b[a.from]; if (kind(x) !== 'joker' || keep.has(a.from) || adj.includes(a.from)) continue;
              if (x.pips === cd.pips && cd.pips < 7) continue;
              add(a, 810 + x.pips, `余ったルカナのジョーカー${x.pips}で血をコピー（ストック用）`);
            }
          }
          // 効果の時間：ボスの前に切れていれば、血のストックでつなぐ（上で 800+ に入っている）
        } else {
          // ---- 契約前：契約の準備 ----
          for (const a of acts) {
            if (forbidden(a)) continue;
            const x = b[a.from], y = b[a.to];
            if (a.result === 'ax_contract' && CENTER.includes(a.to) && kind(y) === 'rukana') add(a, 1000, `契約（中央${a.to}）`);
            if (a.result === 'copy' && kind(x) === 'joker') {
              // 中央のジョーカーで獅子内瑠奏をコピー（同じ出目のマモン・ジョーカーがあると早い）
              if (centerLuk < 0 && CENTER.includes(a.from) && kind(y) === 'rukana') {
                const m = b.some(d => kind(d) === 'mammon' && d.pips === x.pips) ? 50 : 0;
                const jj = b.some((d, i) => i !== a.from && kind(d) === 'joker' && d.pips === x.pips) ? 20 : 0;
                add(a, 900 + m + jj, `中央に獅子内瑠奏（${a.from}）`);
              }
              // 中央の獅子内瑠奏と同じ出目のジョーカーでマモンをコピー
              if (centerLuk >= 0 && kind(y) === 'mammon' && x.pips === b[centerLuk].pips && a.from !== centerLuk
                && !b.some(d => kind(d) === 'mammon' && d.pips === x.pips)) add(a, 950, '契約用のマモン');
              // 耐える：マモンの隣のジョーカーで彼岸花をコピー
              if (kind(y) === 'higan' && nb[a.from].some(j => kind(b[j]) === 'mammon') && x.pips >= 2) add(a, 600 + x.pips, `マモンの隣に彼岸花${x.pips}`);
            }
          }
        }

        // ---- 合成・コピー（抽選回数・詰み） ----
        const R2 = (x, y) => isR(x) && isR(y);
        // 召喚＋適応（0.7回）の組を崩さない：同じ出目の相手がいるうちは、適応どうし・召喚どうしを打たない（0.1.6〜）
        const pairLater = (a, x, y) => {
          if (a.result !== 'merge' || x.type !== y.type || !['summon', 'adaptive'].includes(x.type)) return false;
          const other = x.type === 'summon' ? 'adaptive' : 'summon';
          return b.some(d => d && d.type === other && d.pips === x.pips && !d.sealed);
        };
        for (const a of acts) {
          if (forbidden(a)) continue;
          if (keep.has(a.from) || keep.has(a.to)) continue;
          const x = b[a.from], y = b[a.to];
          if (!['merge', 'copy', 'feed'].includes(a.result)) continue;
          if (a.result === 'copy' && kind(x) === 'joker') continue;          // ルカナのジョーカーは盤面作りだけに使う
          if (C >= 0 && kind(x) === 'blood' && a.result === 'merge') continue; // 契約後の血は上で扱う
          if (!earlyPhase && (kind(x) === 'mammon' || kind(y) === 'mammon' || (kind(x) === 'rukana' || kind(y) === 'rukana' && a.result !== 'copy') && C < 0)) {
            // 契約前は獅子内瑠奏・マモンを崩さない（抽選し直しになる）
            if (C < 0) continue;
          }
          let draws = 0, risk = 0, key = '';
          const p = x.pips;
          // 0.1.7〜：出目3の彼岸花が隣接するまで、出目3以下の血をルカナに食わせない（ほかに打つ手がないときだけ）
          const lowB = (C >= 0 || o.lowPre) && !haveH3 && a.result !== 'copy' && [x, y].some(d => kind(d) === 'blood' && d.pips <= o.lowBlood);
          const lowPen = lowB ? 5000 : 0;
          const t = d => isR(d) ? 'R' : d.type;
          const tx = t(x), ty = t(y);
          if (a.result === 'copy' && x.type === 'joker' && isR(y)) { draws = 1; risk = g[p]; key = 'J>R'; }
          else if (a.result === 'copy') { draws = 0; risk = 1; key = 'J>' + ty; }
          else if (a.result === 'feed' && isR(y)) { draws = 1; risk = g[p + 1] || 1; key = 'N>R'; }
          else if (a.result === 'feed') { draws = 0; risk = (ty === 'joker' ? J[p + 1] : S[p + 1]) || 1; key = 'N>' + ty; } // 養分→ルカナ以外：種類はそのまま出目+1（抽選なし）
          else if (R2(x, y)) { draws = 1; risk = g[p + 1] || 1; key = 'R+R'; }
          else if (tx === 'nutrient' && ty === 'nutrient') { draws = 0; risk = N[p + 1] || 1; key = 'N+N'; }
          else {
            const ts = [tx, ty].sort().join('+');
            const sm = tx === 'summon' || ty === 'summon';
            draws = 0.35 + (sm ? 0.35 : 0);
            risk = (h[p + 1] || 1) + (sm ? h[Math.max(1, p - 1)] * 0.5 : 0);
            key = ts;
            if (ts === 'R+adaptive') draws = 0.35;
            if (ts === 'summon+summon' && b.some(d => d && d.type === 'adaptive' && d.pips === p && !d.sealed)) draws = 0.5; // 適応と組める召喚が残る
          }
          if (C < 0) {
            // 契約前：抽選回数。ダイスを広げるので、数を減らす手は盤面が埋まってから（ジョーカー→ルカナは数が減らないのでいつでも）
            const frees = a.result !== 'copy' && !(a.result === 'merge' && (tx === 'summon' || ty === 'summon'));
            // ルカナの抽選が起きない手（養分→ルカナ以外・ふつうのジョーカー→ルカナ以外・養分＋養分）は契約前は打たない
            if (draws <= 0) continue;
            // 埋まっていないとき：数が減らない手（ジョーカー→ルカナ・召喚の合成）と、抽選1回の手（ルカナ＋ルカナ・養分→ルカナ）だけ
            const summonMerge = a.result === 'merge' && (tx === 'summon' || ty === 'summon');
            // 契約前のルカナ以外どうしの合成は、埋まってから（0.1.6で埋まる前に打つ版を試し、W5・W6で負ける試合が増えたので戻した）
            if (!full && !(key === 'J>R' || summonMerge || ((key === "R+R" || key === "N>R") && obs.wave > o.keepCountWave))) continue;
            if (pairLater(a, x, y)) continue;
            const sp = obs.sp >= (obs.summonCost || Infinity);
            let s = draws + (full && sp && frees ? 0.35 : 0);
            if (key === 'R+adaptive' || key === 'N+N') s -= 1;
            // ルカナのジョーカーを合成の材料にするとき（0.1.5〜）：相手が血でなく、盤面に血があれば、先に血をコピーしてから合成（コンボ+1）
            const jm = a.result !== 'copy' ? [a.from, a.to].find(i => kind(b[i]) === 'joker') : undefined;
            const other = jm === a.from ? y : x;
            if (jm !== undefined && kind(other) !== 'blood' && bloodAt >= 0 && combo < o.comboCap && !(o.lowPre && p <= o.lowBlood)) {
              const cp = acts.find(c => c.result === 'copy' && c.from === jm && c.to === bloodAt && !forbidden(c));
              if (cp) { add(cp, 300 + 100 * s - p * 0.1 + 0.05, `合成の前にルカナのジョーカー${p}で血をコピー（${key}${p}）`); continue; }
            }
            if (jm !== undefined) s -= 0.05; // 同じ抽選回数なら、ルカナのジョーカーを使わない手を先に
            const shown = key === 'J>R' ? 'ルカナをコピー（抽選）' : key;
            add(a, 300 + 100 * s - p * 0.1 - lowPen, `抽選${s.toFixed(2)} ${shown}${p}${lowB ? '（血・ほかに手がない）' : ''}`);
          } else if (!full) {
            // 0.1.6〜：契約後も、ルカナ以外の片付け（召喚・適応・ふつうのジョーカー・養分）は埋まるのを待たない
            if (!haveH3 && (adj.includes(a.from) || adj.includes(a.to))) continue; // 隣のマスは出目3の彼岸花づくりに使う
            if (pairLater(a, x, y)) continue;
            const nonR = a.result === 'merge' && !isR(x) && !isR(y) && !(tx === 'nutrient' && ty === 'nutrient');
            const jr = key === 'J>R';
            const nr = key === 'N>R' && !['blood', 'joker', 'higan', 'mammon'].includes(kind(y));
            if (!(nonR || jr || nr)) continue;
            if (lowB) continue;
            add(a, 500 + 50 * draws - 100 * risk - p * 0.01, `片付け ${key}${p}`);
          } else if (full) {
            // 埋まったら：詰みに近づく確率の低い手（抽選は小さく足す）
            // 養分→ルカナ以外・ふつうのジョーカー→ルカナ以外は、ほかに手がないときだけ
            const last = (a.result === 'feed' || a.result === 'copy') && !isR(y) ? 200 : 0;
            add(a, 300 - 1000 * risk + 5 * draws - p * 0.01 - last - lowPen, `詰み${(risk * 100).toFixed(2)}% ${key}${p}${lowB ? '（血・ほかに手がない）' : ''}`);
          }
        }

        if (!cands.length) return null;
        cands.sort((p, q) => q.score - p.score);
        const c = cands[0];
        return { ops: [mk(c.a)], more: true, note: `${c.why}（コンボ${combo}・血${Math.round(blood)}${C >= 0 ? `・契約${cd.pips}@${C}・残り${left.toFixed(1)}` : ''}・時間外の火力${(outFire / needZ).toFixed(2)}）` };
      } };
    },
  });
})();
