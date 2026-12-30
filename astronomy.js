
(function(root) {
  'use strict';

  const D = Math.PI / 180;
  const DAY = 864e5;
  const JST = 9 * 3600e3;

  const wrap = x => ((x % 360) + 360) % 360;
  const sin = x => Math.sin(x * D);
  const cos = x => Math.cos(x * D);

  const asin = x =>
    Math.asin(Math.max(-1, Math.min(1, x))) / D;

  const atan = (y, x) => Math.atan2(y, x) / D;


  // 日付・軌道計算

  function days(t) {
    return t / DAY + 2440587.5 - 2451543.5;
  }

  function orbit(M, e) {
    let E =
      M + e / D * sin(M) * (1 + e * cos(M));

    for (let i = 0; i < 5; i++) {
      E -=
        (E - e / D * sin(E) - M) /
        (1 - e * cos(E));
    }

    return E;
  }


  // 太陽の軌道

  function solar(t) {
    const d = days(t);

    const w = 282.9404 + 4.70935e-5 * d;

    const M = wrap(
      356.0470 + .9856002585 * d
    );

    const e = .016709 - 1.151e-9 * d;
    const E = orbit(M, e);

    const v = atan(
      Math.sqrt(1 - e * e) * sin(E),
      cos(E) - e
    );

    return {
      lon: wrap(v + w),
      M,
      w,
      mean: wrap(M + w),
      obl: 23.4393 - 3.563e-7 * d
    };
  }


  // 黄道座標を赤道座標へ変換

  function equ(lon, lat, obl) {
    const x = cos(lon) * cos(lat);
    const y = sin(lon) * cos(lat);
    const z = sin(lat);

    return {
      ra: wrap(
        atan(
          y * cos(obl) - z * sin(obl),
          x
        )
      ),

      dec: asin(
        y * sin(obl) + z * cos(obl)
      )
    };
  }


  // 高度・方角の計算

  function horiz(t, ra, dec, lat, lon) {
    const jd =
      t / DAY + 2440587.5;

    const T =
      (jd - 2451545) / 36525;

    const H = wrap(
      280.46061837 +
      360.98564736629 * (jd - 2451545) +
      .000387933 * T * T -
      T * T * T / 38710000 +
      lon - ra
    );

    return {

      alt: asin(
        sin(lat) * sin(dec) +
        cos(lat) * cos(dec) * cos(H)
      ),

      az: wrap(
        atan(
          sin(H),

          cos(H) * sin(lat) -
          Math.tan(dec * D) * cos(lat)
        ) + 180
      )

    };
  }


  // 太陽の高度・方角

  function sun(t, lat, lon) {
    const s = solar(t);

    const q = equ(
      s.lon,
      0,
      s.obl
    );

    return horiz(
      t,
      q.ra,
      q.dec,
      lat,
      lon
    );
  }


  // 月の軌道・高度・月齢

  function moon(t, lat, lon) {

    const d = days(t);
    const s = solar(t);

    const N = wrap(
      125.1228 - .0529538083 * d
    );

    const i = 5.1454;

    const w = wrap(
      318.0634 + .1643573223 * d
    );

    const M = wrap(
      115.3654 + 13.0649929509 * d
    );

    const e = .0549;
    const a = 60.2666;
    const E = orbit(M, e);

    const v = atan(
      Math.sqrt(1 - e * e) * sin(E),
      cos(E) - e
    );

    const r = a * Math.sqrt(
      (cos(E) - e) ** 2 +
      (Math.sqrt(1 - e * e) * sin(E)) ** 2
    );

    const x =
      cos(N) * cos(v + w) -
      sin(N) * sin(v + w) * cos(i);

    const y =
      sin(N) * cos(v + w) +
      cos(N) * sin(v + w) * cos(i);

    const z =
      sin(v + w) * sin(i);

    let ml = wrap(atan(y, x));
    let mb = asin(z);

    const L = wrap(M + w + N);
    const elong = wrap(L - s.mean);
    const F = wrap(L - N);


    // 月軌道の主要な補正

    ml +=
      -1.274 * sin(M - 2 * elong)
      + .658 * sin(2 * elong)
      - .186 * sin(s.M)
      - .059 * sin(2 * M - 2 * elong)
      - .057 * sin(M - 2 * elong + s.M)
      + .053 * sin(M + 2 * elong)
      + .046 * sin(2 * elong - s.M)
      + .041 * sin(M - s.M)
      - .035 * sin(elong)
      - .031 * sin(M + s.M)
      - .015 * sin(2 * F - 2 * elong)
      + .011 * sin(M - 4 * elong);

    mb +=
      -.173 * sin(F - 2 * elong)
      -.055 * sin(M - F - 2 * elong)
      -.046 * sin(M + F - 2 * elong)
      +.033 * sin(F + 2 * elong)
      +.017 * sin(2 * M + F);

    const dist =
      r -
      .58 * cos(M - 2 * elong) -
      .46 * cos(2 * elong);

    const q = equ(ml, mb, s.obl);

    const h = horiz(
      t,
      q.ra,
      q.dec,
      lat,
      lon
    );

    const phase = wrap(ml - s.lon);

    const age =
      phase / 360 * 29.53059;

    const illum =
      (1 - cos(mb) * cos(phase)) / 2;


    // 月の地平視差による近似補正

    h.alt -=
      asin(1 / dist) * cos(h.alt);

    return {
      ...h,
      age,
      illum,
      phase
    };
  }


  // 日本標準時の処理

  const dateKey = t =>
    new Date(t + JST)
      .toISOString()
      .slice(0, 10);

  const timeParts = t => {
    const d = new Date(t + JST);

    return {
      h: d.getUTCHours(),
      m: d.getUTCMinutes(),
      s: d.getUTCSeconds()
    };
  };

  function midnight(t) {
    return Date.parse(
      dateKey(t) + 'T00:00:00+09:00'
    );
  }

  function fromLocal(date, h, m) {

    return Date.parse(
      date + 'T00:00:00+09:00'
    ) + (Number(h) * 60 + Number(m)) * 60e3;

  }


  // 日本標準時の表示

  const fmt = (t, base) => {

    if (t === null || !Number.isFinite(t)) {
      return 'なし';
    }

    const d = dateKey(t);
    const p = timeParts(t);

    const suffix =
      base !== undefined &&
      d !== dateKey(base)

      ? (
          t < midnight(base)
          ? '前日 '
          : '翌日 '
        )

      : '';

    return suffix +
      String(p.h).padStart(2, '0') +
      ':' +
      String(p.m).padStart(2, '0');

  };


  // 撮影時間帯の定義（太陽高度）

  const bands = [

    {
      id: 'gold',
      name: 'ゴールデンアワー',
      lo: -4,
      hi: 6,
      color: '#e4b75c',
      desc: '低い太陽の暖かな光'
    },

    {
      id: 'pink',
      name: 'ピンクアワー',
      lo: -4,
      hi: 2,
      color: '#d997b6',
      desc: '朝焼け・夕焼けの候補（発生保証なし）'
    },

    {
      id: 'blue',
      name: 'ブルーアワー',
      lo: -6,
      hi: -4,
      color: '#82a5e8',
      desc: '青い薄明と街灯'
    },

    {
      id: 'magic',
      name: 'マジックアワー',
      lo: -6,
      hi: 6,
      color: '#ac9bdd',
      desc: 'このアプリではゴールデン＋ブルー'
    },

    {
      id: 'civil',
      name: '市民薄明',
      lo: -6,
      hi: 0,
      color: '#a1a7c5',
      desc: '地上の形が見える薄明'
    },

    {
      id: 'nautical',
      name: '航海薄明',
      lo: -12,
      hi: -6,
      color: '#7795c4',
      desc: '明るい星・夜景'
    },

    {
      id: 'astro',
      name: '天文薄明',
      lo: -18,
      hi: -12,
      color: '#586b9c',
      desc: '暗い空へ移行'
    },

    {
      id: 'night',
      name: '天文上の夜間',
      lo: -90,
      hi: -18,
      color: '#3f4d78',
      desc: '月や光害がなければ星空向き'
    }

  ];


  // 現在の撮影時間帯

  const regime = alt =>

    alt >= 6
      ? '日中'

    : alt >= -4
      ? 'ゴールデンアワー'

    : alt >= -6
      ? 'ブルーアワー'

    : alt >= -12
      ? '航海薄明'

    : alt >= -18
      ? '天文薄明'

    : '天文上の夜間';


  // 指定日の天文情報を計算

  function onDay(t, lat, lon) {

    const base = midnight(t);
    const start = base - DAY;
    const end = base + 2 * DAY;
    const step = 5 * 60e3;

    const samples = [];

    for (let x = start; x <= end; x += step) {

      samples.push({
        t: x,
        s: sun(x, lat, lon).alt,
        m: moon(x, lat, lon).alt
      });

    }


    // 指定高度を通過する時刻を求める

    function crossings(k, threshold) {

      const out = [];

      for (let j = 1; j < samples.length; j++) {

        const a = samples[j - 1];
        const b = samples[j];

        const va = a[k] - threshold;
        const vb = b[k] - threshold;

        if (
          (va < 0 && vb >= 0) ||
          (va >= 0 && vb < 0)
        ) {

          let lo = a.t;
          let hi = b.t;

          for (let i = 0; i < 13; i++) {

            const mid = (lo + hi) / 2;

            const val = (
              k === 's'
                ? sun(mid, lat, lon).alt
                : moon(mid, lat, lon).alt
            ) - threshold;

            if ((val >= 0) === (va >= 0)) {
              lo = mid;
            } else {
              hi = mid;
            }

          }

          out.push({
            t: Math.round((lo + hi) / 2),
            rising: vb > va
          });

        }
      }

      return out;
    }


    // 計算結果のキャッシュ

    const cache = {};

    function c(k, a) {
      const key = k + a;

      return cache[key] ||
        (cache[key] = crossings(k, a));
    }


    // 日の出・月の出など

    const event = (k, a) => {

      const e = c(k, a).filter(
        x => x.t >= base &&
             x.t < base + DAY
      );

      return {

        rise:
          e.find(x => x.rising)?.t ?? null,

        set:
          e.find(x => !x.rising)?.t ?? null

      };
    };


    // 各アワーの開始・終了時刻

    const windows = bands.map(b => {

      const edges = [

        start,

        ...c('s', b.lo).map(x => x.t),

        ...c('s', b.hi).map(x => x.t),

        end

      ].sort((a, b) => a - b);

      const all = [];

      for (let j = 1; j < edges.length; j++) {

        const a = edges[j - 1];
        const z = edges[j];

        const h = sun(
          (a + z) / 2,
          lat,
          lon
        ).alt;

        if (h >= b.lo && h < b.hi) {

          if (
            all.length &&
            all.at(-1).end === a
          ) {

            all.at(-1).end = z;

          } else {

            all.push({
              start: a,
              end: z
            });

          }

        }
      }

      return {
        ...b,
        all,

        today: all.filter(
          w => w.end > base &&
               w.start < base + DAY
        )
      };

    });


    // 24時間タイムライン

    const timeline = [];

    for (let j = 0; j < 144; j++) {

      const a =
        base + (j + .5) * DAY / 144;

      const h = sun(a, lat, lon).alt;

      const color =

        h >= 6
          ? '#69747a'

        : h >= -4
          ? '#e4b75c'

        : h >= -6
          ? '#82a5e8'

        : h >= -12
          ? '#526b9c'

        : h >= -18
          ? '#3c4868'

        : '#242d48';

      if (timeline.at(-1)?.color === color) {

        timeline.at(-1).n++;

      } else {

        timeline.push({
          color,
          n: 1
        });

      }

    }


    // 計算結果

    return {

      base,
      windows,
      timeline,

      sun: event('s', -.833),

      moon: event('m', -.3),

      civil: event('s', -6),

      nautical: event('s', -12),

      astro: event('s', -18)

    };

  }


  // 他のファイルから使用できる関数

  const api = {

    sun,
    moon,
    onDay,
    bands,
    regime,
    dateKey,
    timeParts,
    midnight,
    fromLocal,
    fmt,
    DAY,
    JST

  };

  root.Astro = api;

  if (typeof module !== 'undefined') {
    module.exports = api;
  }

})(
  typeof window !== 'undefined'
    ? window
    : globalThis
);
