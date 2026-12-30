
(function(root) {
  'use strict';

  // ==========================================
  // 撮影対象と撮影意図
  // ==========================================

  const subjects = {

    p: {
      '星空': [
        '星を点として撮る',
        '天の川を撮る',
        '星の軌跡を残す',
        '流星を撮る'
      ],

      '月': [
        '月面の模様を撮る',
        '月と風景を撮る'
      ],

      '風景': [
        '自然な描写',
        '全体にピント',
        '奥行きを強調',
        '紅葉・雪景色'
      ],

      '朝焼け・夕焼け': [
        '空の色を強調',
        'シルエット',
        '地上も写す'
      ],

      '夜景': [
        '自然な夜景',
        '光跡を残す',
        '光芒を出す'
      ],

      '車・鉄道': [
        '動きを止める',
        '流し撮り',
        '光跡を残す'
      ],

      '滝・水流': [
        '水の動きを止める',
        '水を滑らかに写す'
      ],

      '花・植物': [
        '背景をぼかす',
        '細部を鮮明に'
      ],

      '野鳥・動物': [
        '動きを止める',
        '静止した姿'
      ],

      '人物': [
        '背景をぼかす',
        '風景と一緒に',
        '動きを止める'
      ],

      '室内': [
        '自然な描写',
        '動きを止める'
      ]

    },

    v: {

      '車載・ドライブ': [
        '自然な動き',
        '映画風の描写',
        '滑らかな動き',
        'タイムラプス'
      ],

      '風景': [
        '自然な動き',
        '映画風の描写',
        '滑らかな動き',
        'タイムラプス'
      ],

      '鉄道・車': [
        '自然な動き',
        '滑らかな動き',
        'スローモーション',
        '映画風の描写'
      ],

      '人物': [
        '自然な動き',
        '映画風の描写',
        '滑らかな動き',
        '背景をぼかす'
      ],

      '野鳥・動物': [
        '自然な動き',
        '滑らかな動き',
        'スローモーション'
      ],

      'スポーツ': [
        '滑らかな動き',
        'スローモーション',
        '自然な動き'
      ],

      '夜景': [
        '低ノイズ優先',
        '自然な動き',
        'タイムラプス'
      ],

      '朝焼け・夕焼け': [
        '映画風の描写',
        '自然な動き',
        'タイムラプス'
      ],

      '星空': [
        'タイムラプス',
        '低ノイズ優先'
      ],

      '滝・水流': [
        '自然な動き',
        '滑らかな動き',
        'スローモーション'
      ]

    }

  };


  // ==========================================
  // 設定値の候補
  // ==========================================

  const isoVals = [
    100, 125, 160, 200, 250, 320,
    400, 500, 640, 800, 1000, 1250,
    1600, 2000, 2500, 3200, 4000,
    5000, 6400, 8000, 10000, 12800,
    16000, 20000, 25600, 32000,
    40000, 51200, 64000, 102400
  ];

  const fVals = [
    1, 1.2, 1.4, 1.6, 1.8, 2,
    2.2, 2.5, 2.8, 3.2, 3.5, 4,
    4.5, 5, 5.6, 6.3, 7.1, 8,
    9, 10, 11, 13, 14, 16, 18,
    20, 22, 25, 29, 32, 36, 40, 45
  ];

  const ssVals = [
    1/16000, 1/8000, 1/6400, 1/5000,
    1/4000, 1/3200, 1/2500,
    1/2000, 1/1600, 1/1250,
    1/1000, 1/800, 1/640,
    1/500, 1/400, 1/320, 1/250,
    1/200, 1/160, 1/125,
    1/100, 1/80, 1/60, 1/50,
    1/40, 1/30, 1/25, 1/20,
    1/15, 1/13, 1/10,
    1/8, 1/6, 1/5, 1/4,
    .3, .4, .5, .6, .8,
    1, 1.3, 1.6, 2, 2.5, 3.2,
    4, 5, 6, 8, 10, 13, 15,
    20, 25, 30
  ];


  // ==========================================
  // 共通計算
  // ==========================================

  const nearest = (v, arr) =>
    arr.reduce((a, b) =>
      Math.abs(Math.log(b / v)) <
      Math.abs(Math.log(a / v))
        ? b
        : a
    );

  const down = (v, arr) =>
    [...arr].reverse().find(
      x => x <= v * 1.0001
    ) || arr[0];

  const clamp = (v, a, b) =>
    Math.min(b, Math.max(a, v));

  const formatSS = t =>

    t >= 1
      ? Number(t.toFixed(1)) + '秒'

    : t <= .25
      ? '1/' + Math.round(1 / t) + '秒'

    : t.toFixed(1) + '秒';


  // レンズの開放F値

  function lensAperture(l, mm) {

    if (!l) return 4.5;

    if (l.points?.length) {

      const p = [...l.points]
        .sort((a, b) => a.mm - b.mm)
        .filter(p => mm >= p.mm)
        .at(-1);

      return p ? p.f : l.wide;

    }

    if (l.min === l.max || mm <= l.min) {
      return l.wide;
    }

    if (mm >= l.max) return l.tele;

    const x =
      l.wide +
      (l.tele - l.wide) *
      (mm - l.min) /
      (l.max - l.min);

    return Math.min(
      l.tele,
      fVals.find(v => v >= x) || l.tele
    );

  }


  // ==========================================
  // 環境光の推定
  // ==========================================

  function environment(c, sky) {

    const a = sky?.sun?.alt;
    const moon = sky?.moon;
    const weather = c.weather;
    const light = c.light;

    let ev =

      a == null ? 10
      : a >= 20 ? 14.5
      : a >= 6 ? 12.5
      : a >= 0 ? 10
      : a >= -4 ? 8
      : a >= -6 ? 5.5
      : a >= -12 ? 2.5
      : a >= -18 ? 0
      : -3;


    if (light === '街灯・照明あり') {
      ev = Math.max(ev, 5);
    }

    if (light === '室内') ev = 7;

    if (light === '暗い人工照明') {
      ev = 2;
    }

    if (light === '逆光') ev += .3;


    if (light === '自然光・屋外') {

      ev += ({
        '晴天': 0,
        '薄曇り': -1,
        '曇天': -2,
        '雨': -3,
        '雪': -1.5,
        '霧': -2.5
      }[weather] || 0);

      if (
        a != null &&
        a < -12 &&
        moon?.alt > 0 &&
        moon?.illum > .5
      ) {
        ev += 1;
      }

    }


    const wb =

      light === '室内' ||
      light === '街灯・照明あり'

        ? 4000

      : light === '暗い人工照明'

        ? 3700

      : a != null && a < -4

        ? 4000

      : a != null && a < 6

        ? 5800

      : ({
        '晴天': 5200,
        '薄曇り': 5600,
        '曇天': 6000,
        '雨': 6000,
        '雪': 5600,
        '霧': 6000
      }[weather] || 5200);


    return {
      ev,
      wb,
      a,
      moon
    };

  }


  const numOpts = (arr, fn = x => String(x)) =>
    arr.map(x => ({
      value: String(x),
      label: fn(x)
    }));

  const choices = (...values) =>
    values.map(x => ({
      value: x,
      label: x
    }));


  // ==========================================
  // 推奨設定を算出
  // ==========================================

  function calculate(
    c,
    cam,
    lens,
    filter,
    hood,
    sky
  ) {

    const isPhone =
      cam.profile === 'iphone13' ||
      cam.profile === 'phone-generic';

    const generic =
      cam.profile === 'generic' ||
      cam.profile === 'phone-generic';

    const video = c.mode === 'v';

    const sub = c.subject;
    const int = c.intent;

    const mm =
      Number(c.mm) ||
      lens?.min ||
      18;

    const trip = c.support === '三脚';
    const mono = c.support === '一脚';

    const star = sub === '星空';
    const moon = sub === '月';
    const sunset = sub === '朝焼け・夕焼け';
    const night = sub === '夜景';

    const motion = [
      '車・鉄道',
      '鉄道・車',
      '野鳥・動物',
      'スポーツ',
      '車載・ドライブ'
    ].includes(sub);

    const people = sub === '人物';
    const flow = sub === '滝・水流';
    const flower = sub === '花・植物';

    const pan = int === '流し撮り';

    const trails =
      int === '星の軌跡を残す' ||
      int === '光跡を残す';

    const timelapse =
      int === 'タイムラプス';

    const slow =
      int === 'スローモーション';

    const moving =
      motion ||
      int === '動きを止める' ||
      int === '水の動きを止める';

    const bokeh =
      int === '背景をぼかす';

    const deep =
      int === '全体にピント' ||
      int === '細部を鮮明に';

    const low =
      int === '低ノイズ優先';

    const lit = environment(c, sky);

    const warnings = [];
    const rows = {};

    const put = (
      id,
      value,
      reason,
      options = [],
      raw
    ) => {

      rows[id] = {
        value,
        reason,
        options,
        raw
      };

    };


    // ==========================================
    // 撮影条件の注意事項
    // ==========================================

    if (sky == null) {

      warnings.push(
        '位置情報が未取得です。撮影準備から地点を設定してください。現在は環境光の仮値を使用しています。'
      );

    } else if (star && lit.a > -18) {

      warnings.push(

        lit.a >= 0

          ? '太陽が地平線の上にあり、通常の星空撮影には不向きです。'

          : '天文上の夜間ではありません。淡い星は天文薄明の終了後が有利です。'

      );

    }


    if (
      star &&
      lit.moon?.alt > 0 &&
      lit.moon.illum > .25
    ) {

      warnings.push(
        '月明かりによって天の川など淡い対象が写りにくい可能性があります。'
      );

    }


    if (
      star &&
      ['雨', '雪', '霧', '曇天']
        .includes(c.weather)
    ) {

      warnings.push(
        '雲・降水・霧によって星が見えない可能性があります。'
      );

    }


    if (
      (star || night || timelapse || trails) &&
      !trip
    ) {

      warnings.push(
        '一脚・手持ちでは長時間露光時に完全固定できません。三脚を検討してください。'
      );

    }


    if (star && filter) {

      warnings.push(
        '星空撮影ではフィルターの減光量や透過特性を確認し、不要なフィルターは取り外してください。'
      );

    }


    if (hood) {

      warnings.push(

        hood.lensMatch &&
        lens &&
        hood.lensMatch !== lens.id

          ? '登録されているフードの対応レンズと選択レンズが異なります。'

          : 'フードは露出を通常変更しません。迷光・フレアの抑制に使用してください。'

      );

    }


    if (
      filter &&
      lens &&
      filter.diameter &&
      lens.diameter &&
      Number(filter.diameter) !==
      Number(lens.diameter)
    ) {

      warnings.push(
        'フィルター径とレンズ径が一致しません。変換リングの有無を確認してください。'
      );

    }


    let exposure = null;
    let summary = [];


    // ==========================================
    // iPhone用推奨設定
    // ==========================================

    if (isPhone) {

      const wide =

        star ||
        night ||
        moon ||
        lit.a == null ||
        lit.a < -4

          ? '1x'

        : sub === '風景' && deep

          ? '0.5x または1x'

        : '1x（構図に応じ0.5x）';


      put(
        'phoneZoom',
        wide,
        '暗所ではメインカメラを優先し、デジタル拡大を避けます。',
        choices(
          '1x',
          '0.5x',
          '1x（構図に応じ0.5x）'
        )
      );


      put(
        'phoneEV',

        sunset || moon

          ? '−0.7EVを目安に調整'

        : c.weather === '雪'

          ? '+0.3〜+0.7EVを起点'

        : '0EVから調整',

        '白飛びを確認しながら露出を調整します。',

        choices(
          '−1EV',
          '−0.7EV',
          '−0.3EV',
          '0EV',
          '+0.3EV',
          '+0.7EV',
          '+1EV'
        )
      );


      put(
        'phoneLock',

        star ||
        moon ||
        sunset ||
        (video && !moving)

          ? '必要に応じてAE/AFロック'

          : '自動（被写体をタップ）',

        '固定構図では露出の変動を抑えます。',

        choices(
          'AE/AFロック',
          '自動'
        )
      );


      put(
        'phoneFormat',
        '高効率',
        '容量と画質のバランスを優先します。',
        choices(
          '高効率',
          '互換性優先'
        )
      );


      put(
        'phoneGrid',
        '入（水平は対応iOS）',
        '構図と水平を確認します。',
        choices('入', '切')
      );


      put(
        'phonePreserve',
        '必要な項目のみ保持',
        '前回設定を必要に応じて引き継ぎます。',
        choices(
          '必要な項目のみ保持',
          '保持しない'
        )
      );


      // iPhone静止画

      if (!video) {

        put(
          'phoneNight',

          star ||
          night ||
          (lit.a != null && lit.a < -6)

            ? (
                trip
                  ? '自動／最大（表示範囲内）'
                  : '自動（端末表示の秒数）'
              )

            : '自動（必要時のみ）',

          '端末が暗さと固定状態から撮影時間を決定します。',

          choices(
            '自動',
            '最大（表示範囲内）',
            '切'
          )
        );


        put(
          'phoneTimer',
          trip ? '3秒' : '切',
          '操作時の振動を抑えます。',
          choices('切', '3秒', '10秒')
        );


        put(
          'phoneFlash',
          '切',
          '自然光・星・遠景を優先します。',
          choices('切', '自動', '入')
        );


        put(
          'phoneStyle',
          sunset ? '標準／暖かい' : '標準',
          '自然な色を基本にします。',
          choices(
            '標準',
            '暖かい',
            '冷たい',
            '鮮やか',
            'リッチコントラスト'
          )
        );


        put(
          'phoneHDR',
          '自動',
          '標準カメラのHDR処理を使用します。'
        );


        put(
          'phoneLive',
          star || night || trip
            ? '切'
            : '必要に応じて入',
          '長秒撮影時の干渉を避けます。',
          choices('切', '入')
        );


        summary = [

          ['倍率', wide],

          ['露出補正', rows.phoneEV.value],

          ['ナイトモード', rows.phoneNight.value]

        ];


        if (
          star &&
          int === '星の軌跡を残す'
        ) {

          warnings.push(
            '標準カメラでは自由なバルブ露光ができません。R10での連続撮影と合成を検討してください。'
          );

        }


        if (moon) {

          warnings.push(
            'iPhone 13には望遠カメラがありません。月面撮影にはR10と100-400mmが適しています。'
          );

        }


      // iPhone動画

      } else {

        let fps =

          int === '滑らかな動き'
            ? 60

          : int === '映画風の描写'
            ? 24

          : 30;


        let res =
          c.quality === 'FHD'
            ? '1080p'
            : '4K';


        if (
          lit.a != null &&
          lit.a < -6 &&
          !slow &&
          fps === 60
        ) {

          fps = 30;

          warnings.push(
            '暗所のため60fpsより30fpsを優先しました。'
          );

        }


        if (slow) {
          res = '1080p';
          fps = 120;
        }

        if (
          res === '1080p' &&
          fps === 24
        ) {
          fps = 30;
        }


        if (timelapse) {

          put(
            'phoneVideo',
            'タイムラプスモード',
            '端末が撮影間隔を決定します。',
            choices(
              'タイムラプスモード',
              '通常ビデオ'
            )
          );

        } else {

          put(
            'phoneVideo',
            res + '・' + fps + 'fps',
            '画質・撮影意図・暗さから決定します。',

            choices(
              '4K・24fps',
              '4K・25fps',
              '4K・30fps',
              '4K・60fps',
              '1080p・25fps',
              '1080p・30fps',
              '1080p・60fps',
              '1080p・120fps（スロー）',
              '1080p・240fps（スロー）'
            )
          );

        }


        put(
          'phoneHDRVideo',
          '切（SDR）',
          '編集・表示時の互換性を優先します。',
          choices(
            '切（SDR）',
            '入（Dolby Vision）'
          )
        );


        put(
          'phoneAutoFPS',

          lit.a != null &&
          lit.a < -6 &&
          !slow &&
          !timelapse

            ? '入を検討'
            : '切',

          '暗所の明るさとfpsの安定性を考慮します。',
          choices('切', '入を検討')
        );


        put(
          'phoneStab',
          '自動補正',
          '固定機材を併用してください。アクションモードは非対応です。'
        );


        put(
          'phoneCinematic',

          people && int === '映画風の描写'

            ? '1080p 30fpsを検討'
            : '通常ビデオ',

          '演出目的の場合に選択します。',

          choices(
            '通常ビデオ',
            '1080p 30fps（シネマティック）'
          )
        );


        put(
          'phoneSlow',
          slow ? '1080p 120fps' : '使わない',
          '高fps撮影には十分な光量が必要です。',

          choices(
            '使わない',
            '1080p 120fps',
            '1080p 240fps'
          )
        );


        put(
          'phoneTime',
          timelapse ? '使う（三脚）' : '使わない',
          '時間経過を圧縮して撮影する場合に使用します。',

          choices(
            '使わない',
            'タイムラプス'
          )
        );


        put(
          'phoneAudio',
          '自動録音',
          '録音時の風や周囲の音に注意してください。'
        );


        summary = [

          [
            'モード',
            timelapse
              ? 'タイムラプス'
              : slow
                ? 'スロー'
                : 'ビデオ'
          ],

          [
            '解像度',
            timelapse ? '自動' : res
          ],

          [
            'fps',
            timelapse
              ? '自動'
              : String(fps)
          ]

        ];

      }


      warnings.push(
        'iPhone標準カメラではISO・F値・SS・色温度を直接固定できません。設定の表示はiOSバージョンによって異なります。'
      );


      if (generic) {

        warnings.push(
          '追加機種の固有機能は未検証です。実際の機種仕様を確認してください。'
        );

        summary = [
          ['露出', '自動から調整'],
          ['対象', sub],
          ['画質', '機種依存']
        ];

      }


      return {
        rows,
        summary,
        warnings,
        environment: lit,
        exposure
      };

    }


    // ==========================================
    // EOS R10・一般カメラ用の露出計算
    // ==========================================

    const filterStops =

      filter &&
      Number.isFinite(Number(filter.stops))

        ? Math.max(0, Number(filter.stops))
        : 0;


    if (
      filter &&
      filter.type !== 'ND' &&
      filter.type !== 'CPL'
    ) {

      warnings.push(
        'フィルターによる色や描写の変化は露出値だけでは判断できません。試写で確認してください。'
      );

    }


    const minF =
      lensAperture(lens, mm);


    const fRange = [

      ...new Set([

        minF,

        ...fVals.filter(
          x => x >= minF && x <= 22
        )

      ])

    ].sort((a, b) => a - b);


    const maxIso =

      video

        ? (cam.videoIsoMax || 12800)

        : (cam.isoMax || 32000);


    const minIso = cam.isoMin || 100;


    let isos = isoVals.filter(
      x => x >= minIso && x <= maxIso
    );

    if (!isos.length) {
      isos = [minIso];
    }


    const shutters = ssVals.filter(
      x => x >= 1 / (cam.shutterMax || 4000)
    );


    const crop = cam.crop || 1.6;

    const safeHand =

      1 / (
        mm *
        crop *

        (
          lens?.is

            ? (mono ? .45 : .7)

            : (mono ? 1 : 1.6)
        )
      );


    // 星が流れにくい露光時間の目安

    const starLimit =
      (180 / mm) * (1.6 / crop);


    let t = 1 / 125;

    let f = nearest(8, fRange);

    let ev = lit.ev;

    let iso = 100;

    let fps = 29.97;

    let res = '4K';


    if (
      lens &&
      mm !== lens.min &&
      mm !== lens.max &&
      !lens.points
    ) {

      warnings.push(
        'ズーム途中の開放F値は端点からの推定です。実機のF値表示を優先してください。'
      );

    }


    if (filterStops) {
      ev -= filterStops;
    }


    // ==========================================
    // 静止画の露出設定
    // ==========================================

    if (!video) {

      const targetMax =

        trip

          ? 30

          : Math.min(.25, safeHand);


      let desired = t;


      // 星空

      if (star) {

        f = minF;

        desired =

          trails

            ? 30

            : down(starLimit, shutters);


        if (!trip) {

          desired = Math.min(
            desired,
            targetMax
          );

        }


        if (trails && trip) {

          warnings.push(
            '30秒露光を繰り返し、比較明合成を検討してください。長秒時露光ノイズ低減は切。'
          );

        }


        ev =

          lit.a != null &&
          lit.a > -18

            ? Math.max(-4, lit.ev)

            : -4.5;


        if (
          lit.moon?.alt > 0 &&
          lit.moon.illum > .5
        ) {

          ev += .7;

        }

        ev -= filterStops;


      // 月

      } else if (moon) {

        f = nearest(
          Math.max(minF, 8),
          fRange
        );

        desired =

          int === '月面の模様を撮る'

            ? 1 / 250

            : 1 / 125;


        ev = 13.3 - filterStops;


        warnings.push(
          '月相、高度、大気の状態によって月面の明るさは変化します。地上の風景と月面で露出を分けることも検討してください。'
        );


      // 動体

      } else if (
        motion ||
        moving ||
        pan
      ) {

        desired =

          pan
            ? 1 / 60

          : sub === '野鳥・動物'
            ? 1 / 1600

          : sub === '車・鉄道'
            ? 1 / 1000

          : flow
            ? 1 / 800

          : 1 / 500;


        f = pan

          ? nearest(8, fRange)

          : minF;


        if (trails) {

          desired =

            trip

              ? 10

              : Math.min(
                  1 / 8,
                  targetMax
                );

          f = nearest(8, fRange);

        }


      // 滝・水流

      } else if (flow) {

        desired =

          trip

            ? .5

            : Math.min(
                1 / 15,
                targetMax
              );

        f = nearest(11, fRange);


        if (!filter && lit.a > 6) {

          warnings.push(
            '日中に水流を長時間露光する場合はNDフィルターが必要になることがあります。'
          );

        }


      // 夜景・朝焼け・夕焼け

      } else if (
        night ||
        sunset
      ) {

        f = nearest(

          int === '光芒を出す'

            ? 11

            : trip

              ? 8

              : minF,

          fRange

        );


        desired =

          trails

            ? Math.min(
                20,
                targetMax
              )

            : Math.min(
                targetMax,
                2 ** (-ev) * f * f
              );


      // 一般風景・人物・植物

      } else {

        f = nearest(

          bokeh
            ? minF

          : deep
            ? 11

          : people
            ? Math.max(5.6, minF)

          : 8,

          fRange

        );


        desired = Math.min(

          targetMax,

          2 ** (-ev) * f * f

        );


        if (people || flower) {

          desired = Math.min(
            desired,
            1 / 125
          );

        }

      }


      desired = clamp(

        desired,

        shutters[0],

        30

      );


      if (
        !trip &&
        !moving &&
        !moon
      ) {

        desired = Math.min(
          desired,
          targetMax
        );

      }


      t = down(
        desired,
        shutters
      );


      if (star && !trails) {

        t = down(

          Math.min(t, starLimit),

          shutters

        );

      }


      let req =
        100 * f * f /
        (t * 2 ** ev);


      // 明るすぎる場合はSSを短縮

      if (

        req < minIso &&
        !star &&
        !moon &&
        !(flow || trails || pan)

      ) {

        t = down(

          clamp(

            100 * f * f /
            (minIso * 2 ** ev),

            shutters[0],

            t

          ),

          shutters

        );


        req =
          100 * f * f /
          (t * 2 ** ev);

      }


      // 高ISOとなる場合は絞りを開く

      if (

        req > Math.min(6400, maxIso) &&
        !star &&
        !moon &&
        !bokeh

      ) {

        f = minF;

        req =
          100 * f * f /
          (t * 2 ** ev);

      }


      iso = nearest(

        clamp(req, minIso, maxIso),

        isos

      );


      if (iso >= 6400) {

        warnings.push(
          '高ISO設定です。明るいレンズ、三脚、露光時間、撮影環境を見直してください。'
        );

      }


      if (req > maxIso * 1.15) {

        warnings.push(
          '推計上はISO上限でも露出不足です。光量・絞り・露光時間を見直してください。'
        );

      }


      if (
        req < minIso * .8 &&
        (flow || trails || pan)
      ) {

        warnings.push(
          '推計上は明るすぎます。NDフィルター、絞り込み、SS短縮を検討してください。'
        );

      }


      if (star) {

        warnings.push(

          '星が流れにくい露光時間の目安：約' +

          starLimit.toFixed(1) +

          '秒。拡大表示では星が流れて見える場合があります。'

        );

      }


    // ==========================================
    // 動画の露出設定
    // ==========================================

    } else {


      fps =

        slow
          ? 119.88

        : int === '滑らかな動き'
          ? 59.94

        : int === '映画風の描写'
          ? 23.98

        : 29.97;


      if (
        lit.a != null &&
        lit.a < -6 &&
        fps === 59.94
      ) {

        fps = 29.97;

        warnings.push(
          '暗所のため29.97pを優先しました。'
        );

      }


      res =

        slow ||
        c.quality === 'FHD'

          ? 'FHD'

        : fps === 59.94

          ? '4Kクロップ'

        : '4K';


      if (timelapse) {

        fps = 29.97;

        res =

          c.quality === 'FHD'

            ? 'FHD'

            : '4K';

      }


      // 180度シャッタールール

      t = nearest(

        1 / (fps * 2),

        shutters

      );


      f = nearest(

        star ||
        night ||
        bokeh ||
        low

          ? minF

          : Math.max(5.6, minF),

        fRange

      );


      if (star && timelapse) {

        t = trip

          ? down(
              Math.min(starLimit, 15),
              shutters
            )

          : 1 / 30;


        ev = -4.5 - filterStops;


        warnings.push(
          '星空タイムラプスでは実機の露光上限や撮影間隔を確認してください。長秒静止画を連続撮影して合成する方法もあります。'
        );

      }


      if (star && !timelapse) {

        warnings.push(
          '通常動画では1フレームの露光時間が短いため、淡い天の川の撮影は困難です。長秒静止画やタイムラプスを検討してください。'
        );

      }


      let req =
        100 * f * f /
        (t * 2 ** ev);


      if (req > 6400) {

        f = minF;

        req =
          100 * f * f /
          (t * 2 ** ev);

      }


      iso = nearest(

        clamp(req, minIso, maxIso),

        isos

      );


      if (req < minIso * .8) {

        const needed = Math.max(

          0,

          Math.log2(minIso / req)

        );


        warnings.push(

          '指定SS・F値では明るすぎる推計です。追加ND約' +

          needed.toFixed(1) +

          '段、または絞り調整を検討してください。'

        );

      }


      if (req > maxIso * 1.15) {

        warnings.push(
          '推計上はISO上限でも露出不足です。明るいレンズ、照明、低fpsを検討してください。'
        );

      }


      if (res === '4Kクロップ') {

        warnings.push(
          'EOS R10の4K 59.94pはクロップされます。広い画角には29.97p、23.98p、またはFHDを検討してください。'
        );

      }


      if (slow) {

        warnings.push(
          'ハイフレームレートでは音声記録などに制限があります。'
        );

      }

    }


    // ==========================================
    // 基本設定
    // ==========================================

    const wb =

      star || night
        ? 4000

      : moon
        ? 5200

      : sunset
        ? 6000

      : lit.wb;


    const mode =

      video

        ? '動画マニュアル露出'

        : 'M（マニュアル露出）';


    put(
      'mode',
      mode,
      '露出を固定して撮影意図を維持します。',

      video

        ? choices(
            '動画マニュアル露出',
            '動画自動露出'
          )

        : choices(
            'M（マニュアル露出）',
            'Av（絞り優先）',
            'Tv（シャッター優先）',
            'P（プログラムAE）'
          )
    );


    put(
      'ss',
      formatSS(t),

      star

        ? '焦点距離と星の移動を考慮します。'

      : video

        ? 'fpsの約2倍の分母から算出します。'

      : '被写体の動きと固定方法を考慮します。',

      numOpts(

        video && !timelapse

          ? shutters.filter(x => x <= 1 / fps)

          : shutters,

        formatSS

      ),

      String(t)

    );


    put(
      'aperture',
      'F' + f,
      'レンズの開放値、光量、被写界深度を考慮します。',
      numOpts(fRange, x => 'F' + x),
      String(f)
    );


    put(
      'iso',
      String(iso),
      '推定環境光とSS・F値から算出します。露出計で確認してください。',
      numOpts(isos),
      String(iso)
    );


    put(
      'wb',
      wb + 'K',
      '太陽高度、天候、光源、撮影意図から算出します。',

      numOpts([

        2500, 3000, 3200, 3500, 3700,
        4000, 4200, 4500, 4800, 5000,
        5200, 5500, 5600, 5800, 6000,
        6500, 7000, 7500, 8000, 9000,
        10000

      ], x => x + 'K'),

      String(wb)

    );


    put(
      'ec',
      'M＋固定ISOでは対象外',
      '自動露出またはISOオートで使用します。',

      choices(
        '対象外',
        '−1EV',
        '−0.7EV',
        '−0.3EV',
        '0EV',
        '+0.3EV',
        '+0.7EV',
        '+1EV'
      )
    );


    put(
      'isoRange',
      '固定ISOのため対象外',
      'ISOオート使用時に上限を指定します。',

      choices(
        '対象外',
        '100〜1600',
        '100〜3200',
        '100〜6400',
        '100〜12800'
      )
    );


    if (!video) {

      put(
        'minSS',
        '固定SSのため対象外',
        'P・AvのISOオート時に使用します。',

        choices(
          '対象外',
          '自動',
          '1/60秒',
          '1/125秒',
          '1/250秒',
          '1/500秒'
        )
      );


      put(
        'meter',
        moon ? 'スポット測光' : '評価測光',
        '被写体と背景の明るさを考慮します。',

        choices(
          '評価測光',
          '部分測光',
          'スポット測光',
          '中央部重点平均測光'
        )
      );


      put(
        'aeb',

        sunset && int === '地上も写す'

          ? '±2EVを検討'

          : '切',

        '明暗差が大きい静止被写体で検討します。',

        choices('切', '±1EV', '±2EV')
      );

    }


    put(
      'ael',
      '未使用（M固定）',
      '自動露出時に必要に応じて使用します。'
    );

    put(
      'mwb',
      '未使用（K指定）',
      '基準白を撮影して合わせる場合に使用します。'
    );

    put(
      'wbShift',
      '0（BKT切）',
      '基準となる補正値から撮影します。',

      choices(
        '0（BKT切）',
        'B寄り',
        'A寄り',
        'G寄り',
        'M寄り'
      )
    );

    put(
      'space',
      'sRGB',
      '一般的な表示・共有との互換性を優先します。',

      choices('sRGB', 'Adobe RGB')
    );


    // ==========================================
    // 色彩・画像処理
    // ==========================================

    put(
      'style',

      star || video
        ? 'ニュートラル'

      : sunset || sub === '風景'
        ? '風景'

      : people
        ? 'ポートレート'

      : 'スタンダード',

      '撮影対象に適した描写を選択します。',

      choices(
        'スタンダード',
        'ポートレート',
        '風景',
        'ニュートラル',
        '忠実設定',
        'モノクロ',
        'オート'
      )
    );


    [
      'sharp',
      'contrast',
      'saturation',
      'tone',
      'clarity'

    ].forEach(id => {

      put(

        id,

        id === 'sharp'

          ? 'スタイルの初期値'

          : '0（個別補正なし）',

        '初期値から試写して調整します。',

        id === 'sharp'

          ? choices(
              'スタイルの初期値',
              '弱め',
              '強め'
            )

          : choices(
              '0（個別補正なし）',
              '−2',
              '−1',
              '+1',
              '+2'
            )

      );

    });


    put(
      'creative',
      '使わない',
      '効果を加えていない素材を優先します。',
      choices('使わない', '使用を検討')
    );


    put(
      'alo',

      star || video || sunset

        ? 'しない'

        : '弱め',

      '意図した露出と階調を維持します。',

      choices(
        'しない',
        '弱め',
        '標準',
        '強め'
      )
    );


    put(
      'htp',
      'しない',
      'ISO下限の制限を避け、露出計で明部を確認します。',
      choices('しない', 'する')
    );


    put(
      'hdr',
      '切',
      '通常RAWを優先します。',

      choices(
        '切',
        'HDRモードを検討',
        'HDR PQを検討'
      )
    );


    put(
      'highNR',

      star

        ? '弱め（RAWは現像時調整）'

        : '標準',

      '細部とノイズのバランスを調整します。',

      choices(
        '弱め',
        '標準',
        '強め',
        'しない'
      )
    );


    put(
      'longNR',

      star || trails || timelapse

        ? 'しない'

        : '自動',

      '連続撮影時は処理による待ち時間を抑えます。',

      choices(
        'しない',
        '自動',
        'する'
      )
    );


    // ==========================================
    // レンズ光学補正
    // ==========================================

    put(
      'periph',

      star

        ? 'しない／現像で補正'

        : 'する',

      '周辺の明るさとノイズを確認します。',

      choices('しない', 'する')
    );


    put(
      'dist',
      'する（レンズに従う）',
      '歪曲の補正を行います。',

      choices(
        'する（レンズに従う）',
        'しない（可能な場合）'
      )
    );


    put(
      'ca',
      'する（対応時）',
      '輪郭部分の色ずれを抑えます。',

      choices(
        'する（対応時）',
        'しない'
      )
    );


    put(
      'diffraction',

      f >= 11

        ? 'する（対応時）'

        : '標準設定',

      '絞り込みによる回折の影響を軽減します。',

      choices(
        'する（対応時）',
        'しない',
        '標準設定'
      )
    );


    put(
      'dlo',

      star

        ? 'しない／現像で補正'

        : '標準（対応時）',

      '細部の補正と処理時間を考慮します。',

      choices(
        '標準（対応時）',
        'しない',
        '強め'
      )
    );


    // ==========================================
    // フォーカス・AF
    // ==========================================

    const mf =
      star || moon || timelapse;


    const detect =

      people

        ? '人物'

      : sub === '野鳥・動物'

        ? '動物'

      : [

          '車・鉄道',
          '鉄道・車',
          '車載・ドライブ'

        ].includes(sub)

        ? '乗り物'

      : 'なし';


    put(
      'focus',
      mf ? 'MF' : 'AF',
      '星空・月などは手動フォーカスを優先します。',
      choices('MF', 'AF')
    );


    put(
      'af',

      mf

        ? '対象外（MF）'

      : moving

        ? 'サーボAF'

      : 'ワンショットAF',

      '被写体の移動の有無から判断します。',

      choices(
        '対象外（MF）',
        'サーボAF',
        'ワンショットAF'
      )
    );


    put(
      'area',

      mf

        ? '対象外（MF）'

      : moving

        ? '全域AF／ゾーンAF'

      : '1点AF',

      '被写体に応じてピント範囲を変更します。',

      choices(
        '対象外（MF）',
        '1点AF',
        'スポット1点AF',
        'ゾーンAF',
        '全域AF'
      )
    );


    put(
      'tracking',

      mf

        ? '対象外（MF）'

      : moving || people

        ? 'する'

      : 'しない',

      '移動する被写体の追尾に使用します。',

      choices(
        '対象外（MF）',
        'する',
        'しない'
      )
    );


    put(
      'detect',
      mf ? '対象外（MF）' : detect,
      '撮影する被写体の種類を指定します。',

      choices(
        '対象外（MF）',
        'なし',
        '人物',
        '動物',
        '乗り物'
      )
    );


    put(
      'eye',

      !mf &&
      (people || sub === '野鳥・動物')

        ? 'する'

        : 'しない／対象外',

      '瞳の検出を必要とする被写体で使用します。',

      choices(
        'する',
        'しない／対象外'
      )
    );


    put(
      'switchTarget',

      moving

        ? '元の被写体維持寄り'

        : '標準',

      'AFが別の対象へ移るのを抑えます。',

      choices(
        '元の被写体維持寄り',
        '標準',
        '乗り移り寄り'
      )
    );


    put(
      'case',

      mf || !moving

        ? '対象外／サーボ時Case 1'

      : sub === '野鳥・動物'

        ? 'Case 4'

      : 'Case 2',

      '動体の速度変化と遮蔽物を考慮します。',

      choices(
        '対象外',
        'Case 1',
        'Case 2',
        'Case 3',
        'Case 4',
        'Case A'
      )
    );


    put(
      'trackingSens',

      moving && !mf

        ? '−1を起点'

        : '0／対象外',

      '交差する被写体への意図しない移動を抑えます。',

      choices(
        '0／対象外',
        '−2',
        '−1',
        '0',
        '+1',
        '+2'
      )
    );


    put(
      'accel',

      moving && !mf

        ? '＋1を起点'

        : '0／対象外',

      '被写体の加速・減速に対応します。',

      choices(
        '0／対象外',
        '0',
        '+1',
        '+2'
      )
    );


    put(
      'release',
      'ピント優先',
      '合焦を重視します。',

      choices(
        'ピント優先',
        'レリーズ優先'
      )
    );


    put(
      'preaf',
      'しない',
      '不要な動作と電池消費を抑えます。',
      choices('しない', 'する')
    );


    put(
      'focusFail',

      mm >= 100

        ? 'サーチしないを検討'

        : 'サーチする',

      '望遠での大きなピント移動を考慮します。',

      choices(
        'サーチする',
        'サーチしないを検討'
      )
    );


    put(
      'assist',
      'しない',
      '周囲への投光を避けます。',
      choices('しない', 'する')
    );


    put(
      'drag',
      '好みで設定',
      'ファインダー使用時の操作性を調整します。',
      choices('有効', '無効')
    );


    put(
      'peak',
      mf ? '入（拡大併用）' : '任意',
      '手動フォーカスの確認に使用します。',
      choices('入（拡大併用）', '切')
    );


    put(
      'focusGuide',
      mf ? '入（対応条件のみ）' : '任意',
      '手動フォーカス時の補助表示です。',
      choices('入（対応条件のみ）', '切')
    );


    put(
      'mfRing',
      '回転量連動を検討',
      '手動ピント調整の再現性を優先します。',

      choices(
        '回転量連動を検討',
        '回転速度連動'
      )
    );


    // ==========================================
    // シャッター・手ブレ対策
    // ==========================================

    put(
      'shutter',

      moving

        ? 'メカシャッター'

        : '電子先幕',

      '動体の歪みとシャッター振動を考慮します。',

      choices(
        'メカシャッター',
        '電子先幕',
        '電子シャッター'
      )
    );


    put(
      'drive',

      trails && trip

        ? '連続撮影／インターバル'

      : trip

        ? 'セルフタイマー2秒'

      : moving

        ? '高速連続撮影'

      : '1枚撮影',

      '撮影操作の振動や被写体の動きを考慮します。',

      choices(
        '1枚撮影',
        '低速連続撮影',
        '高速連続撮影',
        'セルフタイマー2秒',
        'セルフタイマー10秒',
        '連続撮影／インターバル'
      )
    );


    put(
      'is',

      lens?.is

        ? (

            trip

              ? '切（安定した固定時）'

              : '入'

          )

        : 'レンズISなし',

      '手持ち・一脚時は補正を活用し、三脚時はレンズの説明書にも従います。',

      choices(
        '切（安定した固定時）',
        '入',
        'レンズISなし'
      )
    );


    put(
      'flicker',

      c.light === '街灯・照明あり' ||
      c.light === '室内'

        ? 'するを検討'

        : 'しない',

      '人工照明の明滅の影響を確認します。',

      choices(
        'するを検討',
        'しない'
      )
    );


    put(
      'silent',
      '切',
      'シャッター方式と使用可能機能を確保します。',
      choices('切', '入')
    );


    // ==========================================
    // 特殊撮影
    // ==========================================

    put(
      'interval',

      trails && trip

        ? '露光＋約1〜3秒を目安（処理時間確認）'

        : '切',

      '連続撮影時の間隔を調整します。',

      choices(
        '切',
        '露光＋約1〜3秒を目安',
        '短時間隔を試す'
      )
    );


    put(
      'bulb',
      '使わない（30秒以内）',
      '30秒を超える撮影が必要な場合に使用します。',

      choices(
        '使わない（30秒以内）',
        'BULBタイマー使用'
      )
    );


    put(
      'multi',
      'しない',
      '通常撮影の素材を優先します。',
      choices('しない', 'する')
    );


    put(
      'rawBurst',
      'しない',
      '動体の撮影タイミングに応じて使用します。',
      choices('しない', 'する')
    );


    put(
      'focusBkt',

      flower && deep && trip

        ? '使用を検討'

        : 'しない',

      '静止した被写体の深度合成で検討します。',

      choices(
        'しない',
        '使用を検討'
      )
    );


    // ==========================================
    // 記録・撮影補助
    // ==========================================

    put(
      'quality',
      'RAW＋JPEG',
      '現像自由度とすぐ確認できる画像を両立します。',

      choices(
        'RAW＋JPEG',
        'RAW',
        'C-RAW',
        'JPEG'
      )
    );


    put(
      'dpraw',
      'しない',
      '容量や併用制限を考慮します。',
      choices('しない', 'する')
    );


    put(
      'aspect',
      '3:2',
      'センサーの基本の縦横比を維持します。',

      choices(
        '3:2',
        '4:3',
        '16:9',
        '1:1'
      )
    );


    put(
      'sim',

      star

        ? '露出を反映／暗所では一時解除'

        : '露出を反映',

      '撮影前に仕上がりと構図を確認します。',

      choices(
        '露出を反映',
        '無効（構図確認）'
      )
    );


    put(
      'hist',
      '表示',
      '白飛び・黒つぶれを確認します。',
      choices('表示', '非表示')
    );


    put(
      'level',
      '表示',
      '構図と水平を確認します。',
      choices('表示', '非表示')
    );


    put(
      'magnify',

      mf

        ? '使用（星・月のピント確認）'

        : '必要に応じ使用',

      '拡大してピントを確認します。'
    );


    put(
      'flash',
      '発光しない',
      '遠景や自然光を優先します。',

      choices(
        '発光しない',
        '発光を検討'
      )
    );


    // ==========================================
    // EOS R10 動画詳細設定
    // ==========================================

    if (video) {


      put(
        'resolution',
        res,
        '希望画質・fps・画角を考慮します。',

        choices(
          '4K',
          '4Kクロップ',
          'FHD'
        )
      );


      put(
        'fps',
        String(fps) + 'p',
        '撮影意図と環境の暗さから算出します。NTSC基準です。',

        choices(
          '23.98p',
          '29.97p',
          '59.94p',
          '119.88p（HFR）'
        )
      );


      put(
        'compression',

        timelapse

          ? 'ALL-I（タイムラプス）'

          : 'IPB 標準',

        '動画の記録方式と画質を考慮します。',

        choices(
          'IPB 標準',
          'IPB 軽量',
          'ALL-I（タイムラプス）'
        )
      );


      put(
        'hfr',

        slow

          ? 'する（FHD 119.88p）'

          : 'しない',

        'スローモーション撮影時に使用します。',

        choices(
          'しない',
          'する（FHD 119.88p）'
        )
      );


      put(
        'digital',
        '切',
        '画角と画質を維持します。',

        choices(
          '切',
          '使用を検討'
        )
      );


      put(
        'vhdr',
        '切（SDR）',
        '編集・再生環境との互換性を優先します。',

        choices(
          '切（SDR）',
          'HDR PQを検討'
        )
      );


      put(
        'av8',
        '必要時のみ',
        '細かな絞り調整が必要な場合に使用します。',

        choices(
          '無効',
          '有効を検討'
        )
      );


      put(
        'slowSS',
        '対象外（M固定）',
        '動画の自動露出時に使用します。',

        choices(
          '対象外（M固定）',
          'しない',
          'する'
        )
      );


      put(
        'servoVideo',

        mf

          ? 'しない（MF）'

        : moving || people

          ? 'する'

        : 'しない',

        '撮影中のピント移動の必要性を考慮します。',

        choices(
          'する',
          'しない（MF）',
          'しない'
        )
      );


      put(
        'afSpeed',

        mf

          ? '対象外'

          : '標準／風景は遅め',

        '動画の自然なピント移動を考慮します。',

        choices(
          '対象外',
          '標準',
          '遅め',
          '速め'
        )
      );


      put(
        'afSens',

        mf

          ? '対象外'

          : '維持寄りを検討',

        '意図しない被写体への乗り移りを抑えます。',

        choices(
          '対象外',
          '標準',
          '維持寄り',
          '応答寄り'
        )
      );


      put(
        'movieIS',

        trip

          ? '切'

          : 'する（画角を確認）',

        '固定方法と電子補正による画角変化を考慮します。',

        choices(
          '切',
          'する（画角を確認）',
          '強'
        )
      );


      put(
        'audio',

        timelapse || slow

          ? '記録制限あり'

          : '手動（ピーク−12dB目安）',

        '録音レベルを確認して音割れを防ぎます。',

        choices(
          '手動（ピーク−12dB目安）',
          '自動',
          'しない',
          '記録制限あり'
        )
      );


      put(
        'wind',

        c.light === '室内'

          ? '切'

          : '自動／風防を検討',

        '風切り音の影響を考慮します。',

        choices(
          '切',
          '自動／風防を検討'
        )
      );


      put(
        'atten',
        '切（大音量なら入）',
        '録音レベルを測定して判断します。',

        choices(
          '切（大音量なら入）',
          '入'
        )
      );


      put(
        'timelapse',

        timelapse

          ? '使用（露光より長い間隔を確認）'

          : 'しない',

        '時間経過を表現する場合に使用します。',

        choices(
          'しない',
          '使用（露光より長い間隔を確認）'
        )
      );


      put(
        'movieTimer',

        trip

          ? '2秒を検討'

          : 'しない',

        '録画開始時の操作振動を抑えます。',

        choices(
          'しない',
          '2秒を検討',
          '10秒を検討'
        )
      );


      put(
        'zebra',
        '入・95%付近を起点',
        '明るい部分の白飛びを確認します。',

        choices(
          '入・95%付近を起点',
          '切'
        )
      );


      put(
        'temp',
        '長時間撮影で検討',
        '周囲温度とカメラの温度上昇を考慮します。',

        choices(
          '長時間撮影で検討',
          '初期設定'
        )
      );


      put(
        'timecode',
        '初期設定（通常は録画時進行）',
        '動画編集や複数機材との同期を考慮します。',

        choices(
          '初期設定（通常は録画時進行）',
          'フリーランを検討'
        )
      );

    }


    // ==========================================
    // 追加登録した一般カメラ
    // ==========================================

    if (generic) {

      warnings.push(
        '追加したカメラは一般的な露出計算に対応します。機種固有の機能や記録方式はメーカー資料で確認してください。'
      );

    }


    // ==========================================
    // 動画ファイル容量（概算）
    // ==========================================

    let mbMin = null;


    if (video && !generic) {

      mbMin =

        timelapse

          ? (
              res === 'FHD'
                ? 966
                : 3362
            )

      : res === '4Kクロップ'

        ? 1647

      : res === '4K'

        ? 860

      : fps >= 100

        ? 858

      : fps >= 59

        ? 431

      : 216;

    }


    // ==========================================
    // 結果出力
    // ==========================================

    exposure = {

      t,
      f,
      iso,
      wb,
      ev,
      minF,
      starLimit,
      filterStops,
      fps,
      res,
      video,
      timelapse,
      mbMin

    };


    summary = video

      ? [

          ['記録', res],

          ['fps', String(fps)],

          ['SS', formatSS(t)]

        ]

      : [

          ['SS', formatSS(t)],

          ['絞り', 'F' + f],

          ['ISO', String(iso)]

        ];


    return {

      rows,

      summary,

      warnings,

      environment: lit,

      exposure

    };

  }


  // ==========================================
  // 他のファイルとの接続
  // ==========================================

  const api = {

    subjects,

    calculate,

    formatSS,

    lensAperture,

    environment,

    isoVals,

    fVals,

    ssVals

  };


  root.Presets = api;


  if (typeof module !== 'undefined') {

    module.exports = api;

  }


})(
  typeof window !== 'undefined'
    ? window
    : globalThis
);
