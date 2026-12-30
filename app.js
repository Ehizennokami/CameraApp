
(function(){

'use strict';

const A=window.Astro;
const D=window.CameraData;
const P=window.Presets;

const $=id=>document.getElementById(id);
const copy=x=>JSON.parse(JSON.stringify(x));

const safe=x=>String(x??'').replace(
  /[&<>"']/g,
  c=>({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[c])
);


// ==========================================
// 初期設定・端末内保存
// ==========================================

const storageKey='CameraApp.v1';

const save=()=>{
  try{
    localStorage.setItem(
      storageKey,
      JSON.stringify(state)
    );
  }catch(e){
    toast(
      '端末への保存ができません。バックアップをご利用ください。'
    );
  }
};

const initial={

  tab:'prep',
  night:false,
  location:null,
  clock:'now',

  manualDate:'',
  manualHour:12,
  manualMinute:0,

  gear:copy(D.gear),

  condition:{
    camera:'r10',
    mode:'p',
    subject:'星空',
    intent:'星を点として撮る',
    lens:'rf18',
    mm:18,
    support:'三脚',
    weather:'晴天',
    light:'自然光・屋外',
    filter:'',
    hood:'',
    quality:'4K'
  },

  dict:{
    camera:'r10',
    mode:'p',
    search:''
  }

};

let stored=null;

try{
  stored=JSON.parse(
    localStorage.getItem(storageKey)||'null'
  );
}catch{}

let state={

  ...initial,
  ...(stored||{}),

  gear:
    stored?.gear||initial.gear,

  condition:{
    ...initial.condition,
    ...stored?.condition
  },

  dict:{
    ...initial.dict,
    ...stored?.dict
  },

  tab:'prep'

};

const gearKeys=[
  'cameras',
  'lenses',
  'filters',
  'hoods',
  'accessories'
];

const validLocation=l=>

  l &&
  Number.isFinite(l.lat) &&
  Number.isFinite(l.lon) &&
  Math.abs(l.lat)<=90 &&
  Math.abs(l.lon)<=180;


// ==========================================
// 機材データの検証
// ==========================================

function validateGear(g){

  if(
    !g ||
    !gearKeys.every(k=>Array.isArray(g[k]))
  ){
    throw Error(
      '機材データの形式が正しくありません。'
    );
  }

  const ids=new Set();

  for(let k of gearKeys){

    for(let o of g[k]){

      if(
        !o ||
        typeof o.id!=='string' ||
        !o.id ||
        ids.has(o.id) ||
        typeof o.name!=='string' ||
        !o.name.trim()
      ){
        throw Error(
          '機材IDの重複、または名前の不足があります。'
        );
      }

      ids.add(o.id);

      if(

        k==='cameras' &&

        ![
          'r10',
          'iphone13',
          'generic',
          'phone-generic'
        ].includes(o.profile)

      ){
        throw Error(
          'カメラのprofileが不正です。'
        );
      }

      if(

        k==='cameras' &&
        ['r10','generic'].includes(o.profile) &&

        (
          !Number.isFinite(o.crop) ||
          o.crop<=0 ||
          !Number.isFinite(o.isoMin) ||
          !Number.isFinite(o.isoMax) ||
          o.isoMin<1 ||
          o.isoMax<o.isoMin ||
          !Number.isFinite(o.shutterMax) ||
          o.shutterMax<30
        )

      ){
        throw Error(
          'カメラ性能の数値を確認してください。'
        );
      }

      if(

        k==='lenses' &&

        (
          !Number.isFinite(o.min) ||
          !Number.isFinite(o.max) ||
          !Number.isFinite(o.wide) ||
          !Number.isFinite(o.tele) ||
          o.min<1 ||
          o.max<o.min ||
          o.wide<.7 ||
          o.wide>32 ||
          o.tele<.7 ||
          o.tele>32
        )

      ){
        throw Error(
          'レンズの焦点距離／開放F値を確認してください。'
        );
      }

      if(

        k==='filters' &&

        (
          !Number.isFinite(o.stops) ||
          o.stops<0 ||
          o.stops>30
        )

      ){
        throw Error(
          'フィルター減光段数を確認してください。'
        );
      }

    }

  }

  if(!g.cameras.length){
    throw Error(
      'カメラを1台以上登録してください。'
    );
  }

  return g;

}

try{
  validateGear(state.gear);
}catch{
  state.gear=copy(D.gear);
}

if(state.location?.source==='gps'){
  state.location.source='saved';
}

let overrides={};
let result=null;
let dayCache=null;
let geoMessage='';
let editing=null;
let toastTimer;
let offline='確認中';
let lastMinute=-1;
let gpsTicket=0;


// ==========================================
// 共通画面部品
// ==========================================

function toast(msg){

  $('toast').textContent=msg;
  $('toast').style.display='block';

  clearTimeout(toastTimer);

  toastTimer=setTimeout(
    ()=>$('toast').style.display='none',
    3400
  );

}

function options(items,val){

  return items.map(it=>{

    let [v,l]=

      typeof it==='string'

        ? [it,it]

        : Array.isArray(it)

          ? it

          : [it.value,it.label];

    return '<option value="'+safe(v)+'"'+

      (
        String(v)===String(val)

          ? ' selected'

          : ''
      )+

      '>'+safe(l)+'</option>';

  }).join('');

}

function select(id,items,val,label){

  return '<div class="field">'+

    '<label for="'+id+'">'+
      safe(label)+
    '</label>'+

    '<select id="'+id+'">'+
      options(items,val)+
    '</select>'+

  '</div>';

}

function input(
  id,
  label,
  value,
  type='text',
  attrs=''
){

  return '<div class="field">'+

    '<label for="'+id+'">'+
      safe(label)+
    '</label>'+

    '<input id="'+id+'" type="'+type+
      '" value="'+safe(value)+'" '+attrs+'>'+

  '</div>';

}

function seg(id,items,v){

  return '<div class="seg" id="'+id+'">'+

    items.map(([a,b])=>

      '<button type="button" data-value="'+
      safe(a)+'" class="'+

      (a===v?'on':'')+

      '" aria-pressed="'+

      (a===v)+

      '">'+safe(b)+'</button>'

    ).join('')+

  '</div>';

}

function bind(id,event,cb){

  const el=$(id);

  if(el){
    el.addEventListener(event,cb);
  }

}

function bindSeg(id,cb){

  $(id)?.querySelectorAll('button')
    .forEach(b=>
      b.onclick=()=>cb(b.dataset.value)
    );

}


// ==========================================
// 日時・位置・天文計算
// ==========================================

const currentT=()=>

  state.clock==='now'

    ? Date.now()

    : A.fromLocal(
        state.manualDate,
        state.manualHour,
        state.manualMinute
      );


const direction=az=>[

  '北','北東','東','南東',
  '南','南西','西','北西'

][Math.round(az/45)%8];


const duration=ms=>{

  let m=Math.max(
    0,
    Math.ceil(ms/60000)
  );

  return m>=1440

    ? Math.floor(m/1440)+'日 '+
      Math.floor(m%1440/60)+'時間'+
      m%60+'分'

    : m>=60

      ? Math.floor(m/60)+'時間'+
        m%60+'分'

      : m+'分';

};


function skyAt(t=currentT()){

  let l=state.location;

  return validLocation(l)

    ? {
        sun:A.sun(t,l.lat,l.lon),
        moon:A.moon(t,l.lat,l.lon)
      }

    : null;

}


function ephemeris(t){

  let l=state.location;

  if(!validLocation(l)){
    return null;
  }

  let key=

    A.dateKey(t)+'|'+
    l.lat+'|'+l.lon;

  if(dayCache?.key!==key){

    dayCache={
      key,
      data:A.onDay(t,l.lat,l.lon)
    };

  }

  return dayCache.data;

}


function locationLabel(){

  let l=state.location;

  if(!validLocation(l)){
    return '位置情報未取得';
  }

  return

}


function locLabel(){

  let l=state.location;

  if(!validLocation(l)){
    return '位置情報未取得';
  }

  return (l.name?l.name+' · ':'')+

    (
      l.source==='gps'

        ? '現在のGPS'

        : l.source==='saved'

          ? '前回取得した位置'

          : '手動指定'
    );

}


function locText(){

  let l=state.location;

  return validLocation(l)

    ? l.lat.toFixed(4)+'°, '+
      l.lon.toFixed(4)+'°'+

      (
        l.source==='gps' &&
        Number.isFinite(l.accuracy)

          ? '（精度目安 '+
            Math.round(l.accuracy)+'m）'

          : ''
      )

    : '位置を取得すると太陽・月を計算できます。';

}


// ==========================================
// 撮影準備タブ
// ==========================================

function renderPrep(){

  let t=currentT();

  if(!Number.isFinite(t)){
    state.clock='now';
    t=Date.now();
  }

  let l=state.location;

  let manual=
    state.clock==='manual';


  $('prep').innerHTML=

    '<div class="flex">'+
      '<h1>撮影準備</h1>'+
      '<span class="pill" id="offlineStatus">'+
        safe(offline)+
      '</span>'+
    '</div>'+

    '<div class="card hero">'+

      '<div class="flex wrap">'+

        '<span class="pill" id="prepDate">'+
          A.dateKey(t)+' JST'+
        '</span>'+

        '<small id="timeModeText">'+

          (manual?'指定日時':'現在時刻')+

        '</small>'+

      '</div>'+

      '<div class="clock" id="clock">'+
        '--:--:--'+
      '</div>'+

      '<div class="flex">'+

        '<div>'+

          '<b id="locLabel">'+
            safe(locLabel())+
          '</b>'+

          '<div class="caption" id="locCoords">'+
            safe(locText())+
          '</div>'+

        '</div>'+

        '<button class="tiny outline" id="gps">'+
          '位置取得'+
        '</button>'+

      '</div>'+

      '<div id="currentHour"></div>'+

    '</div>'+


    '<div class="card">'+

      '<h2>日時・撮影地点</h2>'+

      seg(

        'clockMode',

        [
          ['now','現在'],
          ['manual','日時指定']
        ],

        state.clock

      )+

      (

        manual

          ? '<div class="stack" style="margin-top:12px">'+

              input(
                'manualDate',
                '日付（日本標準時）',
                state.manualDate,
                'date'
              )+

              '<div class="cols">'+

                select(
                  'hour',

                  Array.from(
                    {length:24},
                    (_,i)=>[
                      String(i),
                      String(i).padStart(2,'0')+'時'
                    ]
                  ),

                  String(state.manualHour),

                  '時'
                )+

                select(
                  'minute',

                  Array.from(
                    {length:60},
                    (_,i)=>[
                      String(i),
                      String(i).padStart(2,'0')+'分'
                    ]
                  ),

                  String(state.manualMinute),

                  '分'
                )+

              '</div>'+

            '</div>'

          : ''

      )+

      '<div class="line"></div>'+

      '<details id="locationDetails">'+

        '<summary>撮影地点を手動指定</summary>'+

        '<div class="stack" style="margin-top:12px">'+

          select(

            'cityPreset',

            [
              ['','選択せず座標入力'],
              ['tokyo','東京（概略）'],
              ['saitama','さいたま市（概略）'],
              ['nagano','長野市（概略）'],
              ['achi','阿智村中心部（概略）'],
              ['shizuoka','静岡市（概略）']
            ],

            '',

            '地点の候補'

          )+

          input(
            'locName',
            '地点名（任意）',
            l?.name||''
          )+

          '<div class="cols">'+

            input(
              'lat',
              '緯度',
              l?.lat??'',
              'number',
              'step="any" min="-90" max="90" placeholder="35.8"'
            )+

            input(
              'lon',
              '経度',
              l?.lon??'',
              'number',
              'step="any" min="-180" max="180" placeholder="139.6"'
            )+

          '</div>'+

          '<button id="applyLoc" class="primary">'+
            'この地点で計算'+
          '</button>'+

          '<small>'+
            '地名は手動入力。座標は端末内にのみ保持し、外部へ送信しません。'+
          '</small>'+

        '</div>'+

      '</details>'+

      '<div class="caption" id="geoMessage">'+
        safe(geoMessage)+
      '</div>'+

    '</div>'+

    '<div id="daily"></div>'+

    '<div class="card">'+

      '<h2>計算について</h2>'+

      '<div class="caption">'+

        '日時は日本標準時（JST）です。'+
        '地平線を基準とした近似計算で、地形・建物・雲・大気の変動は反映しません。'+
        'ピンクアワーは太陽高度＋2〜−4°の候補時間、マジックアワーは＋6〜−6°と定義します。'+
        '各アワーの定義は統一されていません。'+
        '月の出入りなどの時刻は数分以上ずれる場合があります。'+

      '</div>'+

    '</div>';


  bind(
    'gps',
    'click',
    ()=>getGPS(true)
  );


  bindSeg('clockMode',v=>{

    state.clock=v;

    if(v==='manual'){

      let now=Date.now();
      let p=A.timeParts(now);

      state.manualDate=A.dateKey(now);
      state.manualHour=p.h;
      state.manualMinute=p.m;

    }

    changeContext();

  });


  ['manualDate','hour','minute']
    .forEach(id=>bind(id,'change',e=>{

      if(
        id==='manualDate' &&
        !e.target.value
      ){
        return;
      }

      if(id==='manualDate'){

        state.manualDate=e.target.value;

      }else if(id==='hour'){

        state.manualHour=Number(
          e.target.value
        );

      }else{

        state.manualMinute=Number(
          e.target.value
        );

      }

      changeContext();

    }));


  bind('cityPreset','change',e=>{

    const p={

      tokyo:[
        '東京（概略）',
        35.681,
        139.767
      ],

      saitama:[
        'さいたま市（概略）',
        35.861,
        139.646
      ],

      nagano:[
        '長野市（概略）',
        36.648,
        138.194
      ],

      achi:[
        '阿智村中心部（概略）',
        35.443,
        137.747
      ],

      shizuoka:[
        '静岡市（概略）',
        34.975,
        138.383
      ]

    }[e.target.value];

    if(p){

      $('locName').value=p[0];
      $('lat').value=p[1];
      $('lon').value=p[2];

    }

  });


  bind('applyLoc','click',()=>{

    if(
      !$('lat').value.trim() ||
      !$('lon').value.trim()
    ){

      toast('緯度と経度を入力してください。');
      return;

    }

    let loc={

      lat:Number($('lat').value),
      lon:Number($('lon').value),

      name:$('locName').value.trim(),

      source:'manual',

      at:Date.now()

    };

    if(!validLocation(loc)){

      toast(
        '緯度−90〜90、経度−180〜180の範囲で入力してください。'
      );

      return;

    }

    gpsTicket++;

    state.location=loc;

    geoMessage='手動指定の地点を使用中';

    changeContext();

  });


  updatePrep(true);

}


// ==========================================
// GPSの取得
// ==========================================

function getGPS(user=false){

  if(!navigator.geolocation){

    geoMessage=
      '位置情報機能が利用できません。手動指定してください。';

    if(user){
      toast(geoMessage);
    }

    updatePrep();

    return;

  }


  const ticket=++gpsTicket;

  geoMessage='GPS取得中…';

  if($('geoMessage')){
    $('geoMessage').textContent=geoMessage;
  }

  if($('gps')){
    $('gps').disabled=true;
  }


  navigator.geolocation.getCurrentPosition(

    pos=>{

      if(ticket!==gpsTicket){
        return;
      }

      state.location={

        lat:pos.coords.latitude,

        lon:pos.coords.longitude,

        accuracy:pos.coords.accuracy,

        source:'gps',

        at:Date.now(),

        name:''

      };

      geoMessage=

        '取得済み · '+

        A.fmt(Date.now());

      changeContext(false);

      if(user){
        toast('現在地を取得しました。');
      }

    },

    err=>{

      if(ticket!==gpsTicket){
        return;
      }

      geoMessage=

        err.code===1

          ? '位置情報の許可がありません。設定を確認するか、手動指定してください。'

          : '位置情報を取得できません。前回の位置または手動指定を使用してください。';


      if($('gps')){
        $('gps').disabled=false;
      }

      if($('geoMessage')){
        $('geoMessage').textContent=geoMessage;
      }

      if(user){
        toast(geoMessage);
      }

      updatePrep();

    },

    {
      enableHighAccuracy:true,
      timeout:12000,
      maximumAge:0
    }

  );

}


function changeContext(){

  dayCache=null;
  overrides={};

  save();

  if(state.tab==='prep'){

    renderPrep();

  }else if(state.tab==='recommend'){

    renderRec();

  }else if($('locLabel')){

    updatePrep(true);

  }

}


function formatWindow(w,t){

  return A.fmt(w.start,t)+
    ' ～ '+A.fmt(w.end,t);

}


function activeWindow(b,t){

  return b.all.find(
    w=>w.start<=t && w.end>t
  );

}


function nextWindow(b,t){

  return b.all.find(
    w=>w.start>t
  );

}


function hourStatus(b,t){

  const a=activeWindow(b,t);

  if(a){

    return {
      label:'終了まで '+duration(a.end-t),
      active:true
    };

  }

  let n=nextWindow(b,t);

  return {

    label:

      n

        ? 'あと '+duration(n.start-t)

        : '該当なし',

    active:false

  };

}


function drawMetrics(entries){

  return '<div class="metrics">'+

    entries.map(
      ([label,value,extra])=>

        '<div class="metric">'+

          '<small>'+safe(label)+'</small>'+

          '<strong>'+safe(value)+'</strong>'+

          (

            extra

              ? '<div class="caption">'+
                  safe(extra)+
                '</div>'

              : ''

          )+

        '</div>'

    ).join('')+

  '</div>';

}


// ==========================================
// 時間帯の自動更新
// ==========================================

function updatePrep(full=false){

  if(!$('clock')){
    return;
  }

  let t=currentT();

  if(!Number.isFinite(t)){
    return;
  }

  let p=A.timeParts(t);

  $('clock').textContent=

    [p.h,p.m,p.s]

      .map(n=>String(n).padStart(2,'0'))

      .join(':');

  $('prepDate').textContent=

    A.dateKey(t)+' JST';

  $('locLabel').textContent=locLabel();

  $('locCoords').textContent=locText();


  let d=ephemeris(t);

  let s=skyAt(t);

  let minute=Math.floor(t/60000);


  if(!d||!s){

    $('currentHour').innerHTML=

      '<div class="status-hero">'+

        '<span class="caption">'+
          '現在の撮影時間帯'+
        '</span>'+

        '<div class="hour-name">'+
          '位置情報が必要です'+
        '</div>'+

        '<small>'+
          'GPSを許可するか、地点を指定してください。'+
        '</small>'+

      '</div>';

    $('daily').innerHTML='';

    return;

  }


  if(!full && lastMinute===minute){
    return;
  }

  lastMinute=minute;


  let active=d.windows.filter(
    b=>activeWindow(b,t)
  );


  let principal=active.find(

    b=>[
      'gold',
      'blue',
      'nautical',
      'astro',
      'night'
    ].includes(b.id)

  );


  let a=

    principal &&

    activeWindow(principal,t);


  let next=d.windows.filter(

    b=>[
      'gold',
      'blue',
      'pink',
      'night'
    ].includes(b.id)

  )

    .map(b=>({
      b,
      w:nextWindow(b,t)
    }))

    .filter(x=>x.w)

    .sort(
      (a,b)=>a.w.start-b.w.start
    )[0];


  let others=active.filter(

    b=>b!==principal &&

    ['pink','magic'].includes(b.id)

  );


  let main=A.regime(s.sun.alt);


  let color=

    principal

      ? 'var(--'+(

          {
            gold:'gold',
            blue:'blue',
            nautical:'sea',
            astro:'sea',
            night:'blue'
          }[principal.id]||'accent'

        )+')'

      : 'var(--text)';


  $('currentHour').innerHTML=

    '<div class="status-hero">'+

      '<div class="caption">'+

        (
          state.clock==='now'

            ? '現在の撮影時間帯'

            : '指定時刻の撮影時間帯'
        )+

      '</div>'+

      '<div class="hour-name" style="color:'+
        color+'">'+

        safe(main)+

      '</div>'+

      (

        others.length

          ? '<div class="caption">'+

              '同時に：'+

              others.map(

                b=>safe(b.name)+

                  (
                    b.id==='pink'

                      ? '（候補）'

                      : ''
                  )

              ).join(' ・ ')+

            '</div>'

          : ''

      )+

      (

        a

          ? '<div style="margin-top:4px"><b>'+

              '終了まで '+
              duration(a.end-t)+

            '</b></div>'+

            '<div class="progress"><i style="width:'+

              Math.max(
                0,
                Math.min(
                  100,
                  100*(t-a.start)/(a.end-a.start)
                )
              )+

            '%"></i></div>'

          : ''

      )+

      (

        next

          ? '<div class="caption" style="margin-top:7px">'+

              safe(next.b.name)+

              (
                next.b.id==='pink'
                  ? '（候補）'
                  : ''
              )+

              'まで あと'+

              duration(next.w.start-t)+

              '（'+
                A.fmt(next.w.start,t)+
              '）'+

            '</div>'

          : ''

      )+

    '</div>';


  let rows=d.windows.map(b=>{

    let st=hourStatus(b,t);

    let ww=b.today.map(
      w=>formatWindow(w,t)
    );

    return '<div class="hour-row" style="--c:'+
      b.color+'">'+

      '<div class="hour-bar"></div>'+

      '<div>'+

        '<b>'+safe(b.name)+

          (
            b.id==='pink'
              ? '（候補）'
              : ''
          )+

        '</b>'+

        (

          ww.length

            ? ww.map(
                v=>'<small>'+safe(v)+'</small>'
              ).join('')

            : '<small>本日該当なし</small>'

        )+

        '<small>'+
          safe(b.desc)+
        '</small>'+

      '</div>'+

      '<div class="hour-status '+

        (st.active?'active':'')+

      '">'+

        (st.active?'● ':'')+

        safe(st.label)+

      '</div>'+

    '</div>';

  }).join('');


  let phaseName=

    s.moon.phase<15 ||
    s.moon.phase>=345

      ? '新月付近'

    : s.moon.phase<75

      ? '満ちていく月'

    : s.moon.phase<105

      ? '上弦付近'

    : s.moon.phase<165

      ? '満ちていく月'

    : s.moon.phase<195

      ? '満月付近'

    : s.moon.phase<255

      ? '欠けていく月'

    : s.moon.phase<285

      ? '下弦付近'

    : '欠けていく月';


  $('daily').innerHTML=

    '<div class="card">'+

      '<div class="section-title">'+

        '<h2>本日の撮影時間帯</h2>'+

        '<small>JST</small>'+

      '</div>'+

      '<div class="timeline-wrap">'+

        '<div class="timeline">'+

          d.timeline.map(

            x=>'<div style="width:'+

              (x.n/144*100)+

              '%;background:'+

              x.color+

            '"></div>'

          ).join('')+

        '</div>'+

        '<i class="now-marker" style="left:'+

          ((t-d.base)/A.DAY*100)+

        '%"></i>'+

      '</div>'+

      '<div class="time-labels">'+
        '<span>00:00</span>'+
        '<span>06:00</span>'+
        '<span>12:00</span>'+
        '<span>18:00</span>'+
        '<span>24:00</span>'+
      '</div>'+

      '<div class="line"></div>'+

      rows+

    '</div>'+


    '<div class="prep-grid">'+

      '<div class="card">'+

        '<h2>太陽</h2>'+

        drawMetrics([

          [
            '日の出',
            A.fmt(d.sun.rise,t)
          ],

          [
            '日の入り',
            A.fmt(d.sun.set,t)
          ],

          [
            '太陽高度',
            s.sun.alt.toFixed(1)+'°'
          ],

          [
            '方角',
            s.sun.az.toFixed(0)+'°',
            direction(s.sun.az)
          ],

          [
            '天文薄明終了（夕）',
            A.fmt(d.astro.set,t)
          ],

          [
            '天文薄明開始（朝）',
            A.fmt(d.astro.rise,t)
          ]

        ])+

      '</div>'+


      '<div class="card">'+

        '<h2>月</h2>'+

        drawMetrics([

          [
            '月齢（概算）',
            s.moon.age.toFixed(1),
            phaseName
          ],

          [
            '照明率',
            Math.round(s.moon.illum*100)+'%'
          ],

          [
            '月の出',
            A.fmt(d.moon.rise,t)
          ],

          [
            '月の入り',
            A.fmt(d.moon.set,t)
          ],

          [
            '月高度',
            s.moon.alt.toFixed(1)+'°',

            s.moon.alt>0

              ? '地平線上'

              : '地平線下'
          ],

          [
            '方向',
            s.moon.az.toFixed(0)+'°',
            direction(s.moon.az)
          ]

        ])+

      '</div>'+

    '</div>'+


    '<div class="card" style="margin-top:13px">'+

      '<button id="gotoRec" class="primary" style="width:100%">'+

        'この撮影条件で推奨設定を確認'+

      '</button>'+

    '</div>';


  bind(
    'gotoRec',
    'click',
    ()=>go('recommend')
  );

}


// ==========================================
// 撮影機材と撮影条件
// ==========================================

function camera(){

  return state.gear.cameras.find(

    i=>i.id===state.condition.camera

  )||state.gear.cameras[0];

}


function phone(c){

  return c.profile==='iphone13' ||

    c.profile==='phone-generic';

}


function lensList(cam){

  return state.gear.lenses.filter(

    x=>!cam.mount ||

      x.mount===cam.mount ||

      cam.mount==='汎用' ||

      x.mount==='汎用'

  );

}


function validateCondition(){

  let c=state.condition;

  let cam=camera();

  c.camera=cam.id;


  if(!P.subjects[c.mode]){
    c.mode='p';
  }


  let subjects=P.subjects[c.mode];


  if(!subjects[c.subject]){

    c.subject=Object.keys(subjects)[0];

  }


  if(!subjects[c.subject].includes(c.intent)){

    c.intent=subjects[c.subject][0];

  }


  let ll=lensList(cam);


  if(!phone(cam)){

    let l=ll.find(
      x=>x.id===c.lens
    )||ll[0];

    c.lens=l?.id||'';

    if(l){

      c.mm=Math.max(

        l.min,

        Math.min(
          l.max,
          Number(c.mm)||l.min
        )

      );

    }

  }


  if(
    !state.gear.filters.some(
      x=>x.id===c.filter
    )
  ){

    c.filter='';

  }


  if(
    !state.gear.hoods.some(
      x=>x.id===c.hood
    )
  ){

    c.hood='';

  }

  return cam;

}


function chooseCondition(id,val){

  let c=state.condition;

  c[id]=val;


  if(id==='camera'){

    state.dict.camera=val;
    state.dict.search='';

  }


  if(id==='mode'){

    state.dict.mode=val;
    state.dict.search='';

  }


  if(id==='camera'||id==='lens'){

    let cam=camera();

    let l=lensList(cam).find(
      v=>v.id===val
    )||lensList(cam)[0];

    if(l){
      c.mm=l.min;
    }

    if(id==='camera'){
      c.filter='';
      c.hood='';
    }

  }


  if(id==='subject'){

    c.intent=

      P.subjects[c.mode][c.subject][0];

  }


  overrides={};

  save();

  renderRec();

}


// ==========================================
// 推奨設定タブ
// ==========================================

function showContext(){

  let t=currentT();

  let s=skyAt(t);

  return '<div class="flex wrap">'+

    '<span class="caption" id="recTime">'+

      safe(

        A.dateKey(t)+' '+

        A.fmt(t)+' JST · '+

        (

          state.clock==='now'

            ? '現在'

            : '指定日時'

        )

      )+

    '</span>'+

    '<button id="editContext" class="tiny outline">'+
      '日時・地点'+
    '</button>'+

    '<button id="recalc" class="tiny outline">'+
      '再計算'+
    '</button>'+

  '</div>'+

  '<div class="caption" id="recLocation">'+

    safe(locLabel())+

    (

      s

        ? ' ／ '+safe(A.regime(s.sun.alt))+

          ' ／ 太陽 '+s.sun.alt.toFixed(1)+'°'

        : '（未反映）'

    )+

  '</div>';

}


function renderRec(){

  let cam=validateCondition();

  let c=state.condition;

  let ph=phone(cam);

  let ll=lensList(cam);

  let l=ll.find(x=>x.id===c.lens);


  $('recommend').innerHTML=

    '<div class="flex">'+

      '<h1>推奨設定</h1>'+

      '<span class="pill">'+
        safe(cam.name)+
      '</span>'+

    '</div>'+

    '<div class="card">'+

      showContext()+

      '<div class="line"></div>'+

      seg(

        'captureMode',

        [
          ['p','静止画'],
          ['v','動画']
        ],

        c.mode

      )+

      '<div class="stack" style="margin-top:13px">'+

        select(

          'cameraSelect',

          state.gear.cameras.map(
            x=>[x.id,x.name]
          ),

          c.camera,

          '撮影機材'

        )+

        '<div class="controls-grid">'+

          select(

            'subject',

            Object.keys(P.subjects[c.mode]),

            c.subject,

            '撮影対象'

          )+

          select(

            'intent',

            P.subjects[c.mode][c.subject],

            c.intent,

            '撮影意図'

          )+

        '</div>'+


        (

          !ph

            ? select(

                'lens',

                ll.length

                  ? ll.map(x=>[x.id,x.name])

                  : [['','対応レンズ未登録']],

                c.lens,

                '使用レンズ'

              )+

              (

                l

                  ? '<div class="field">'+

                      '<div class="flex">'+

                        '<label for="focal" class="label">'+
                          '実焦点距離'+
                        '</label>'+

                        '<b id="focalLabel">'+
                          c.mm+' mm'+
                        '</b>'+

                      '</div>'+

                      '<input id="focal" type="range" min="'+
                        l.min+'" max="'+
                        l.max+'" step="1" value="'+
                        c.mm+'" '+

                        (l.min===l.max?'disabled':'')+

                      '>'+

                      '<small>'+

                        '推定開放F'+
                        P.lensAperture(l,c.mm)+

                        '・35mm判換算 '+

                        Math.round(c.mm*cam.crop)+
                        'mm'+

                      '</small>'+

                    '</div>'

                  : ''

              )+

              '<div class="controls-grid">'+

                select(
                  'filter',

                  [
                    ['','なし'],

                    ...state.gear.filters.map(
                      x=>[x.id,x.name]
                    )
                  ],

                  c.filter,

                  'フィルター'
                )+

                select(
                  'hood',

                  [
                    ['','なし'],

                    ...state.gear.hoods.map(
                      x=>[x.id,x.name]
                    )
                  ],

                  c.hood,

                  'フード'
                )+

              '</div>'

            : '<small>'+
                'iPhone標準カメラの操作を表示します。'+
              '</small>'

        )+


        '<div class="controls-grid">'+

          select(

            'support',

            ['手持ち','一脚','三脚'],

            c.support,

            '撮影方法'

          )+

          select(

            'weather',

            [
              '晴天',
              '薄曇り',
              '曇天',
              '雨',
              '雪',
              '霧'
            ],

            c.weather,

            '天候（手動）'

          )+

          select(

            'light',

            [
              '自然光・屋外',
              '街灯・照明あり',
              '室内',
              '暗い人工照明',
              '逆光'
            ],

            c.light,

            '光源・撮影環境'

          )+

          (

            c.mode==='v'

              ? select(

                  'quality',

                  [
                    ['4K','4K優先'],
                    ['FHD','Full HD優先']
                  ],

                  c.quality,

                  '希望画質'

                )

              : ''

          )+

        '</div>'+

      '</div>'+

    '</div>'+

    '<div id="recResult"></div>';


  bind(
    'editContext',
    'click',
    ()=>go('prep')
  );


  bind('recalc','click',()=>{

    overrides={};

    computeResult();

    drawResult();

    toast('現在の条件で再計算しました。');

  });


  bindSeg(

    'captureMode',

    v=>chooseCondition('mode',v)

  );


  const fields={

    cameraSelect:'camera',
    subject:'subject',
    intent:'intent',
    lens:'lens',
    filter:'filter',
    hood:'hood',
    support:'support',
    weather:'weather',
    light:'light',
    quality:'quality'

  };


  Object.entries(fields).forEach(

    ([id,key])=>bind(

      id,

      'change',

      e=>chooseCondition(key,e.target.value)

    )

  );


  bind('focal','input',e=>{

    $('focalLabel').textContent=

      e.target.value+' mm';

  });


  bind(

    'focal',

    'change',

    e=>chooseCondition(
      'mm',
      Number(e.target.value)
    )

  );


  computeResult();

  drawResult();

}


// ==========================================
// 対応する機種の辞典
// ==========================================

function dictList(profile,mode){

  const actual=

    profile==='r10' ||
    profile==='generic'

      ? 'r10'

      : 'iphone13';


  const generic=

    profile==='generic' ||

    profile==='phone-generic';


  let list=D.dictionary.filter(

    x=>x.profile===actual &&

      (
        x.scope==='b' ||
        x.scope===mode
      )

  );


  if(generic){

    let basic=

      profile==='generic'

        ? [

            'mode','ss','aperture',
            'iso','ec','wb',
            'meter','focus','hist',
            'level','quality','af',
            'drive','is'

          ]

        : [

            'phoneEV',
            'phoneLock',
            'phoneGrid',
            'phoneFormat'

          ];


    list=list.filter(

      x=>basic.includes(x.id)

    );

  }

  return list;

}


// ==========================================
// 推奨値の計算
// ==========================================

function computeResult(){

  let cam=camera();

  let c=state.condition;

  let l=state.gear.lenses.find(
    x=>x.id===c.lens
  );

  let f=state.gear.filters.find(
    x=>x.id===c.filter
  );

  let h=state.gear.hoods.find(
    x=>x.id===c.hood
  );


  if(!phone(cam)&&!l){

    result=null;

    return;

  }


  result=P.calculate(

    c,

    cam,

    phone(cam)?null:l,

    phone(cam)?null:f,

    phone(cam)?null:h,

    skyAt()

  );

}


// ==========================================
// 推奨値と詳細設定の表示
// ==========================================

function rowHTML(item,row){

  if(!row){
    return '';
  }


  const selected=

    overrides[item.id]??

    row.raw??

    row.value;


  const list=row.options||[];

  const showChoices=list.length>0;

  let inputHtml='';


  if(showChoices){

    let opts=[...list];


    if(

      !opts.some(
        v=>v.value===String(selected)
      )

    ){

      opts.unshift({

        value:String(selected),

        label:String(row.value)

      });

    }


    if(

      !opts.some(
        o=>o.value===String(row.raw??row.value)
      )

    ){

      opts.unshift({

        value:String(row.raw??row.value),

        label:String(row.value)

      });

    }


    inputHtml=

      '<label class="caption" for="override-'+
        item.id+'">'+

        '試しに変更'+

      '</label>'+

      '<select id="override-'+
        item.id+'" data-override="'+
        item.id+'">'+

        options(opts,selected)+

      '</select>'+

      '<p id="change-'+item.id+'">'+

        safe(

          overrides[item.id]!==undefined

            ? effectText(
                item.id,
                overrides[item.id]
              )

            : '変更時の影響： '+item.effect

        )+

      '</p>';

  }


  return '<div class="setting-row">'+

    '<div class="flex">'+

      '<b>'+safe(item.name)+'</b>'+

      '<span class="recval">'+
        safe(row.value)+
      '</span>'+

    '</div>'+

    '<p>'+safe(row.reason)+'</p>'+

    '<details>'+

      '<summary>'+
        '設定の意味・変更による影響'+
      '</summary>'+

      '<p>'+safe(item.role)+'</p>'+

      inputHtml+

      (

        !showChoices

          ? '<p>'+safe(item.effect)+'</p>'

          : ''

      )+

      '<p><b>注意：</b>'+
        safe(item.caution)+
      '</p>'+

      '<p><b>設定場所：</b>'+
        safe(item.where)+
      '</p>'+

      '<button type="button" class="tiny outline" data-dict-link="'+
        item.id+'">'+

        '辞典で確認'+

      '</button>'+

    '</details>'+

  '</div>';

}


// ==========================================
// 変更した場合の効果
// ==========================================

function effectText(id,val){

  let original=result?.rows[id];

  let e=result?.exposure;


  if(

    e &&

    ['ss','aperture','iso'].includes(id)

  ){

    let n=Number(val);

    let orig=Number(original.raw);

    let delta=

      id==='ss'

        ? Math.log2(n/orig)

      : id==='aperture'

        ? 2*Math.log2(orig/n)

      : Math.log2(n/orig);


    let detail=

      id==='ss'

        ? (

            n>orig

              ? '長い露光で動き・ブレが増えます。'

              : '短い露光で動き・ブレを抑えます。'

          )

      : id==='aperture'

        ? (

            n>orig

              ? '被写界深度が広くなり、入射光が減ります。'

              : '背景がぼけやすく、入射光が増えます。'

          )

      : 'ISOは入射光量を変えません。';


    return Math.abs(delta)<.001

      ? '推奨値と同じ。'

      : '他を固定した仕上がりの明るさ '+

        (delta>0?'+':'')+

        delta.toFixed(2)+'EV。'+

        detail;

  }


  if(id==='wb'){

    return Number(val)===Number(original.raw)

      ? '推奨値と同じ。'

      : Number(val)>Number(original.raw)

        ? '暖色寄りの色になります。'

        : '寒色寄りの色になります。';

  }


  if(
    id==='shutter' &&
    val==='電子シャッター'
  ){

    return '振動を抑えますが、ローリング歪み・縞・バルブ等の制限があります。';

  }


  if(id==='movieIS'&&val!=='切'){

    return '手ブレを抑えますが、画角が狭くなります。';

  }


  if(id==='longNR'&&val==='する'){

    return '長秒露光後に処理を行い、撮影間隔が約2倍になる場合があります。';

  }


  const item=D.dictionary.find(
    x=>x.id===id
  );


  return '選択：'+val+'。'+

    (item?.effect||'')+' '+

    (item?.caution||'');

}


// ==========================================
// 推奨設定結果
// ==========================================

function drawResult(){

  let out=$('recResult');

  let cam=camera();

  let c=state.condition;


  if(!result){

    out.innerHTML=

      '<div class="notice">'+

        '対応レンズが未登録です。右上の機材管理から追加してください。'+

      '</div>';

    return;

  }


  let entries=

    dictList(cam.profile,c.mode)

      .filter(i=>result.rows[i.id]);


  let groups=[

    ...new Set(entries.map(i=>i.group))

  ];


  let summary=result.summary.map(

    ([name,val])=>

      '<div class="value-box">'+

        '<span>'+safe(name)+'</span>'+

        '<strong>'+safe(val)+'</strong>'+

      '</div>'

  ).join('');


  out.innerHTML=

    '<div class="card hero">'+

      '<div class="section-title">'+

        '<h2>撮影開始時の推奨値</h2>'+

        '<span class="pill">'+
          safe(c.subject)+
        '</span>'+

      '</div>'+

      '<div id="resultSummary" class="value-grid">'+

        summary+

      '</div>'+

      '<div class="caption">'+

        safe(c.intent)+' ・ '+

        safe(c.support)+' ・ '+

        safe(c.weather)+

      '</div>'+

      '<div id="exposureDelta"></div>'+

      (

        result.exposure

          ? '<div class="line"></div>'+

            '<div class="cols">'+

              '<div>'+

                '<small>WB</small>'+

                '<div><b>'+
                  result.exposure.wb+'K'+
                '</b></div>'+

              '</div>'+

              '<div>'+

                '<small>'+
                  '環境光の推定（EV100）'+
                '</small>'+

                '<div><b>'+

                  result.exposure.ev.toFixed(1)+

                '</b></div>'+

              '</div>'+

            '</div>'

          : ''

      )+

      (

        result.exposure?.mbMin

          ? '<div class="caption" style="margin-top:8px">'+

              '標準IPB／タイムラプスALL-Iの概算 '+

              result.exposure.mbMin+

              ' MB/分（10分：約 '+

              (
                result.exposure.mbMin*10/1000
              ).toFixed(1)+

              ' GB、SDR基準）'+

            '</div>'

          : ''

      )+

    '</div>'+


    (

      result.warnings.length

        ? '<div class="notice">'+

            result.warnings.map(

              w=>'<p>• '+safe(w)+'</p>'

            ).join('')+

          '</div>'

        : ''

    )+


    '<div class="card">'+

      '<h2>現地での調整</h2>'+

      '<div class="stack">'+

        '<div>'+

          '<b>暗い／明るい</b>'+

          '<div class="caption">'+

            (

              phone(cam)

                ? '露出補正を上下し、明部と暗部を確認します。'

                : '露出計・ヒストグラムで調整。F値を小さく、SSを長くすると入射光が増えます。ISOを上げると仕上がりが明るくなります。'

            )+

          '</div>'+

        '</div>'+

        '<div>'+

          '<b>ブレる／流れる</b>'+

          '<div class="caption">'+

            (

              phone(cam)

                ? '1xと三脚を試し、AE/AFロックやナイトモードを確認。'

                : 'SSを短くし、必要ならISOを調整してください。三脚でも星の自転による移動は止まりません。'

            )+

          '</div>'+

        '</div>'+

        '<small>'+

          '日時・天候から現地の実際の照度は判断できません。'+
          '推奨値は撮影開始時の目安です。'+
          'アプリからカメラ本体の設定は変更しません。'+

        '</small>'+

      '</div>'+

    '</div>'+


    '<div class="flex">'+

      '<h2 style="margin:0">詳細設定</h2>'+

      '<button class="tiny outline" id="resetOverrides">'+

        '試し変更をリセット'+

      '</button>'+

    '</div>'+


    '<div class="caption">'+

      '各項目を開くと設定の役割・調整効果・場所を確認できます。'+

    '</div>'+


    groups.map(g=>

      '<details class="setting-group" '+

        (

          [
            '基本露出',
            '画角・露出',
            '動画'
          ].includes(g)

            ? 'open'

            : ''

        )+

      '>'+

        '<summary>'+

          safe(g)+

          ' <span class="caption">'+

            entries.filter(i=>i.group===g).length+

            '項目'+

          '</span>'+

        '</summary>'+

        entries.filter(i=>i.group===g)

          .map(i=>rowHTML(i,result.rows[i.id]))

          .join('')+

      '</details>'

    ).join('');


  bind('resetOverrides','click',()=>{

    overrides={};

    drawResult();

    toast('推奨値に戻しました。');

  });


  out.querySelectorAll('[data-override]')
    .forEach(e=>e.onchange=()=>{

      let id=e.dataset.override;

      overrides[id]=e.value;

      $('change-'+id).textContent=

        effectText(id,e.value);

      updateExposureDelta();

    });


  out.querySelectorAll('[data-dict-link]')
    .forEach(e=>e.onclick=()=>{

      state.dict.camera=cam.id;

      state.dict.mode=c.mode;

      state.dict.search=

        D.dictionary.find(

          i=>i.id===e.dataset.dictLink

        )?.name||'';

      go('dictionary');

    });


  updateExposureDelta();

}


// ==========================================
// 露出変更量・設定の組み合わせ確認
// ==========================================

function updateExposureDelta(){

  let e=result?.exposure;

  let box=$('exposureDelta');

  if(!box||!e){
    return;
  }


  let t=Number(overrides.ss??e.t);

  let f=Number(overrides.aperture??e.f);

  let iso=Number(overrides.iso??e.iso);

  let wb=Number(overrides.wb??e.wb);


  let ev=

    Math.log2(t/e.t)+

    2*Math.log2(e.f/f)+

    Math.log2(iso/e.iso);


  let has=[

    'ss','aperture','iso','wb',
    'shutter','fps','resolution',
    'hfr','htp','ec','mode',
    'bulb','quality','hdr'

  ].some(

    k=>overrides[k]!==undefined

  );


  let flags=[];


  if(

    state.condition.subject==='星空' &&

    state.condition.intent!=='星の軌跡を残す' &&

    t>e.starLimit

  ){

    flags.push(
      '星が流れやすい露光時間です。'
    );

  }


  if(

    overrides.shutter==='電子シャッター' &&

    overrides.bulb==='BULBタイマー使用'

  ){

    flags.push(
      '電子シャッターではBULB撮影不可。'
    );

  }


  if(

    overrides.shutter==='電子シャッター' &&

    overrides.flicker==='するを検討'

  ){

    flags.push(
      '電子シャッターではフリッカーレス撮影に制約があります。'
    );

  }


  if(

    overrides.htp==='する' &&

    iso<200

  ){

    flags.push(
      '高輝度側・階調優先ではISO100相当は使用できない場合があります。'
    );

  }


  if(e.video){

    let fps=parseFloat(

      overrides.fps??e.fps

    );

    let res=

      overrides.resolution??e.res;


    if(!e.timelapse && t>1/fps){

      flags.push(
        '露光時間が1フレームの時間を超えています。SSを短縮してください。'
      );

    }


    if(res==='4K' && fps>=59){

      flags.push(
        'R10の4K 59.94pはクロップ撮影です。'
      );

    }


    if(fps>=100 && res!=='FHD'){

      flags.push(
        'R10のハイフレームレートはFHDで使用します。'
      );

    }

  }


  box.innerHTML=

    has||flags.length

      ? '<div class="notice">'+

          '<b>試し変更（推奨値との差）</b>'+

          '<p>'+

            safe(

              P.formatSS(t)+' / F'+f+

              ' / ISO '+iso+

              ' / '+wb+'K'

            )+

          '</p>'+

          '<p>'+

            '仕上がりの明るさ差 '+

            (ev>=0?'+':'')+

            ev.toFixed(2)+

            'EV（他条件一定）'+

          '</p>'+

          flags.map(

            f=>'<p>⚠ '+safe(f)+'</p>'

          ).join('')+

          '<small>'+

            '変更は確認用です。他項目を自動連動変更しません。'+

          '</small>'+

        '</div>'

      : '';

}


// ==========================================
// 設定辞典タブ
// ==========================================

function renderDict(){

  let cam=

    state.gear.cameras.find(

      x=>x.id===state.dict.camera

    )||camera();


  state.dict.camera=cam.id;


  $('dictionary').innerHTML=

    '<div class="flex">'+

      '<h1>設定辞典</h1>'+

      '<span class="pill" id="dictCount"></span>'+

    '</div>'+

    '<div class="card">'+

      select(

        'dictCamera',

        state.gear.cameras.map(
          c=>[c.id,c.name]
        ),

        cam.id,

        '撮影機材'

      )+

      '<div style="margin-top:10px">'+

        seg(

          'dictMode',

          [
            ['p','静止画'],
            ['v','動画']
          ],

          state.dict.mode

        )+

      '</div>'+

      '<div class="searchbox">'+

        input(

          'dictSearch',

          '設定名・効果から検索',

          state.dict.search,

          'search',

          'placeholder="例：ISO、ノイズ、ピント"'

        )+

      '</div>'+

      '<small>'+

        '項目を開くと役割、変更効果、注意点、実機の設定場所を表示します。'+

      '</small>'+

    '</div>'+

    '<div id="dictResults"></div>'+


    '<div class="card">'+

      '<h2>公式資料</h2>'+

      '<p><a href="'+D.sources.canon+

        '" target="_blank" rel="noopener">'+

        'Canon EOS R10 詳細ガイド'+

      '</a></p>'+

      '<p><a href="'+D.sources.apple+

        '" target="_blank" rel="noopener">'+

        'Apple iPhone 13 技術仕様'+

      '</a></p>'+

      '<p><a href="'+D.sources.night+

        '" target="_blank" rel="noopener">'+

        'iPhone ナイトモード'+

      '</a></p>'+

      '<small>'+

        'リンク先は通信環境が必要です。実機の機能はファームウェア・iOS・撮影モードなどに依存します。'+

      '</small>'+

    '</div>';


  bind('dictCamera','change',e=>{

    state.dict.camera=e.target.value;

    save();

    renderDict();

  });


  bindSeg('dictMode',v=>{

    state.dict.mode=v;

    save();

    renderDict();

  });


  bind('dictSearch','input',e=>{

    state.dict.search=e.target.value;

    renderDictResults();

    save();

  });


  renderDictResults();

}


function renderDictResults(){

  let cam=

    state.gear.cameras.find(

      x=>x.id===state.dict.camera

    )||camera();


  let q=state.dict.search

    .trim()

    .toLowerCase();


  let list=dictList(

    cam.profile,

    state.dict.mode

  ).filter(

    x=>!q||

      [

        x.name,
        x.role,
        x.effect,
        x.caution,
        x.group,
        x.where

      ].join(' ')

        .toLowerCase()

        .includes(q)

  );


  $('dictCount').textContent=

    list.length+'項目';


  $('dictResults').innerHTML=

    list.length

      ? [...new Set(list.map(x=>x.group))]

        .map(g=>

          '<div class="dict-group">'+

            safe(g)+

          '</div>'+

          list.filter(x=>x.group===g)

            .map(x=>

              '<details class="dict-item" '+

                (list.length===1?'open':'')+

              '>'+

                '<summary>'+
                  safe(x.name)+
                '</summary>'+

                '<div class="dict-content">'+

                  '<p>'+
                    safe(x.role)+
                  '</p>'+

                  '<div class="pair">'+

                    '<b>変更するとどうなるか</b>'+

                    safe(x.effect)+

                  '</div>'+

                  '<div class="pair">'+

                    '<b>制約・注意</b>'+

                    safe(x.caution)+

                  '</div>'+

                  '<p><b>設定場所</b><br>'+

                    safe(x.where)+

                  '</p>'+

                '</div>'+

              '</details>'

            ).join('')

        ).join('')

      : '<div class="card">'+

          '検索に一致する項目がありません。'+

        '</div>';

}


// ==========================================
// 機材管理
// ==========================================

function gearKey(kind){

  return {

    camera:'cameras',

    lens:'lenses',

    filter:'filters',

    hood:'hoods',

    accessory:'accessories'

  }[kind];

}


const gearTitles={

  cameras:'カメラ・スマートフォン',

  lenses:'レンズ',

  filters:'フィルター',

  hoods:'フード',

  accessories:'撮影補助機材'

};


function renderGear(){

  $('equipment').innerHTML=

    '<div class="flex">'+

      '<h1>機材管理</h1>'+

      '<button class="tiny outline" id="closeGear">'+

        '戻る'+

      '</button>'+

    '</div>'+


    '<div class="card">'+

      '<h2>登録済み機材</h2>'+

      gearKeys.map(k=>

        '<div class="dict-group">'+

          gearTitles[k]+

        '</div>'+

        '<div class="gear-list">'+

          (

            state.gear[k].length

              ? state.gear[k].map(x=>{

                  let info=

                    k==='cameras'

                      ? (

                          x.profile==='r10' ||
                          x.profile==='iphone13'

                            ? '確認済みプロファイル'

                            : '汎用プロファイル'

                        )

                    : k==='lenses'

                      ? x.min+'–'+x.max+

                        'mm / F'+x.wide+'–'+x.tele+

                        (x.is?' / IS':'')

                    : k==='filters'

                      ? x.type+' / '+x.stops+'段'

                    : k==='hoods'

                      ? (

                          x.lensMatch

                            ? state.gear.lenses.find(
                                l=>l.id===x.lensMatch
                              )?.name||

                              '未登録レンズ'

                            : '汎用'

                        )

                    : x.type||'';


                  return '<div class="gear-item">'+

                    '<div>'+

                      '<strong>'+
                        safe(x.name)+
                      '</strong>'+

                      '<div class="caption">'+

                        safe(info)+

                      '</div>'+

                    '</div>'+

                    '<button data-edit="'+
                      safe(x.id)+'">'+

                      '編集'+

                    '</button>'+

                    '<button data-delete="'+
                      safe(x.id)+
                      '" class="danger">'+

                      '削除'+

                    '</button>'+

                  '</div>';

                }).join('')

              : '<small>未登録</small>'

          )+

        '</div>'

      ).join('')+

    '</div>'+


    '<div class="card" id="gearEditor">'+

      '<h2 id="gearEditorTitle">機材を追加</h2>'+

      select(

        'gearKind',

        [

          ['camera','カメラ'],

          ['lens','レンズ'],

          ['filter','フィルター'],

          ['hood','フード'],

          ['accessory','撮影補助機材']

        ],

        'camera',

        '種類'

      )+

      '<div id="gearForm"></div>'+

    '</div>'+


    '<div class="card">'+

      '<h2>バックアップと移行</h2>'+

      '<p class="caption">'+

        '登録機材、撮影条件、表示設定をJSONで保存できます。位置情報はバックアップに含めません。読み込み時は機材と設定を置き換えます。'+

      '</p>'+

      '<div class="stack">'+

        '<button id="exportGear">'+

          'バックアップを書き出す'+

        '</button>'+

        '<label for="importGear" class="label">'+

          'バックアップを読み込む'+

        '</label>'+

        '<input type="file" id="importGear" accept=".json,application/json">'+

        '<button id="restoreGear" class="danger">'+

          '初期機材に戻す'+

        '</button>'+

      '</div>'+

    '</div>'+


    '<div class="card">'+

      '<h2>新しいカメラについて</h2>'+

      '<small>'+

        '新しいカメラは一般露出計算用の汎用プロファイルで登録します。'+
        '機種固有のメニューや動画形式を追加する場合はcamera-data.jsとpresets.jsに機種別プロファイルを追加してください。'+
        '登録した仕様値は各機種の資料で確認してください。'+

      '</small>'+

    '</div>';


  bind(
    'closeGear',
    'click',
    ()=>go(lastMain)
  );


  bind('gearKind','change',()=>{

    editing=null;

    drawGearForm();

  });


  $('equipment')

    .querySelectorAll('[data-edit]')

    .forEach(b=>b.onclick=()=>{

      let v=gearKeys.flatMap(

        k=>state.gear[k]

      ).find(

        x=>x.id===b.dataset.edit

      );


      if(!v){
        return;
      }


      editing=v.id;

      $('gearKind').value=v.kind;

      drawGearForm(v);


      $('gearEditor').scrollIntoView({
        behavior:'smooth'
      });

    });


  $('equipment')

    .querySelectorAll('[data-delete]')

    .forEach(b=>b.onclick=()=>{

      let id=b.dataset.delete;

      let v=gearKeys.flatMap(

        k=>state.gear[k]

      ).find(x=>x.id===id);


      if(!v){
        return;
      }


      if(

        v.kind==='camera' &&

        state.gear.cameras.length===1

      ){

        toast('カメラは最低1台必要です。');

        return;

      }


      if(
        !confirm(v.name+' を削除しますか？')
      ){
        return;
      }


      let k=gearKey(v.kind);

      state.gear[k]=state.gear[k].filter(

        x=>x.id!==id

      );

      overrides={};

      validateCondition();

      save();

      renderGear();

    });


// ==========================================
// バックアップ書き出し
// ==========================================

  bind('exportGear','click',()=>{

    const data=JSON.stringify(

      {

        version:1,

        gear:state.gear,

        condition:state.condition,

        night:state.night

      },

      null,

      2

    );


    const blob=new Blob(

      [data],

      {type:'application/json'}

    );


    const url=URL.createObjectURL(blob);


    const a=document.createElement('a');

    a.href=url;

    a.download=

      'CameraApp-backup-'+

      A.dateKey(Date.now())+

      '.json';


    a.click();


    setTimeout(

      ()=>URL.revokeObjectURL(url),

      3000

    );


    toast('バックアップを作成しました。');

  });


// ==========================================
// バックアップ読み込み
// ==========================================

  bind('importGear','change',async e=>{

    const f=e.target.files?.[0];

    if(!f){
      return;
    }


    try{

      if(f.size>1024*1024){

        throw Error(
          '1MB以下のJSONを選んでください。'
        );

      }


      const b=JSON.parse(

        await f.text()

      );


      const g=validateGear(b.gear||b);


      if(

        !confirm(
          '現在の登録機材と設定を置き換えますか？'
        )

      ){
        return;
      }


      state.gear=g;


      state.condition={

        ...initial.condition,

        ...(b.condition||{})

      };


      state.night=!!b.night;

      setNight();

      validateCondition();

      overrides={};

      save();

      renderGear();

      toast('読み込みました。');


    }catch(err){

      toast(
        '読み込みエラー：'+err.message
      );

    }

  });


// ==========================================
// 初期機材への復元
// ==========================================

  bind('restoreGear','click',()=>{

    if(

      !confirm(
        '追加機材を削除し、初期機材に戻しますか？'
      )

    ){
      return;
    }


    state.gear=copy(D.gear);

    state.condition={

      ...initial.condition

    };

    overrides={};

    save();

    renderGear();

    toast('初期機材に戻しました。');

  });


  drawGearForm();

}


// ==========================================
// 機材の新規登録・編集画面
// ==========================================

function drawGearForm(item=null){

  let kind=$('gearKind').value;

  let profile=item?.profile||'generic';


  $('gearEditorTitle').textContent=

    item

      ? '機材を編集'

      : '機材を追加';


  let body=input(

    'gearName',

    '機材名',

    item?.name||''

  );


  // カメラ

  if(kind==='camera'){


    body+=select(

      'gearProfile',

      [

        ['generic','カメラ（汎用）'],

        ['phone-generic','スマートフォン（汎用）'],

        ...(item?.profile==='r10'

          ? [['r10','EOS R10（既存プロファイル）']]

          : []
        ),

        ...(item?.profile==='iphone13'

          ? [['iphone13','iPhone 13（既存プロファイル）']]

          : []
        )

      ],

      profile,

      'プロファイル'

    )+

    '<div id="cameraFields"></div>';



  // レンズ

  }else if(kind==='lens'){


    body+=input(

      'gearMount',

      'マウント',

      item?.mount||'RF'

    )+

    '<div class="cols">'+

      input(
        'gearMin',
        '最短焦点距離 mm',
        item?.min||18,
        'number',
        'min="1" step="any"'
      )+

      input(
        'gearMax',
        '最長焦点距離 mm',
        item?.max||45,
        'number',
        'min="1" step="any"'
      )+

      input(
        'gearWide',
        '広角端の開放F値',
        item?.wide||4.5,
        'number',
        'min="0.7" max="32" step="any"'
      )+

      input(
        'gearTele',
        '望遠端の開放F値',
        item?.tele||6.3,
        'number',
        'min="0.7" max="32" step="any"'
      )+

    '</div>'+

    input(
      'gearDiameter',
      'フィルター径 mm（任意）',
      item?.diameter||'',
      'number',
      'min="1" max="200"'
    )+

    '<label class="check">'+

      '<input type="checkbox" id="gearIS" '+

        (item?.is?'checked':'')+

      '>'+

      'レンズ内手ブレ補正あり'+

    '</label>'+

    '<small>'+

      'ズーム途中の開放F値は端点から推定します。正確な値はcamera-data.jsのpointsから追加できます。'+

    '</small>';



  // フィルター

  }else if(kind==='filter'){


    body+=select(

      'gearFilterType',

      [

        'ND',
        'CPL',
        '光害カット',
        'ソフト',
        'UV/保護',
        'その他'

      ],

      item?.type||'ND',

      '種類'

    )+

    input(
      'gearStops',
      '減光段数（EV、実測・仕様値）',
      item?.stops??0,
      'number',
      'min="0" max="30" step="any"'
    )+

    input(
      'gearDiameter',
      'フィルター径 mm（任意）',
      item?.diameter||'',
      'number',
      'min="1" max="200"'
    )+

    '<small>'+

      'ND8は3段、ND64は6段です。CPLは角度によって減光量が変化します。わからない場合は0段を仮入力し、現地の露出計で確認してください。'+

    '</small>';



  // フード

  }else if(kind==='hood'){


    body+=select(

      'gearHoodMatch',

      [

        ['','汎用／未指定'],

        ...state.gear.lenses.map(

          l=>[l.id,l.name]

        )

      ],

      item?.lensMatch||'',

      '対応レンズ'

    );



  // 撮影補助機材

  }else{


    body+=select(

      'gearAccessoryType',

      [
        '三脚',
        '一脚',
        'リモコン',
        '赤道儀',
        'その他'
      ],

      item?.type||'その他',

      '種類'

    )+

    '<small>'+

      '三脚・一脚は推奨設定の撮影方法から選択します。それ以外は機材台帳として管理します。'+

    '</small>';

  }


  $('gearForm').innerHTML=

    '<div class="stack" style="margin-top:10px">'+

      body+

      '<button class="primary" id="saveItem">'+

        (item?'更新':'追加')+

      '</button>'+

      (

        item

          ? '<button id="cancelEdit">'+

              '追加に戻る'+

            '</button>'

          : ''

      )+

    '</div>';


// ==========================================
// カメラの詳細仕様入力
// ==========================================

  function cameraFields(){

    let p=$('gearProfile').value;

    let manual=

      p==='generic' ||

      p==='r10';


    $('cameraFields').innerHTML=

      manual

        ? '<div class="stack">'+

            input(

              'gearMount',

              'マウント',

              item?.mount||'RF'

            )+

            '<div class="cols">'+

              input(
                'gearCrop',
                'クロップ係数',
                item?.crop||1.6,
                'number',
                'min="0.1" step="any"'
              )+

              input(
                'gearMega',
                '画素数 MP',
                item?.megapixels||24,
                'number',
                'min="1" step="any"'
              )+

              input(
                'gearIsoMin',
                '通常ISO下限',
                item?.isoMin||100,
                'number',
                'min="1"'
              )+

              input(
                'gearIsoMax',
                '通常ISO上限',
                item?.isoMax||32000,
                'number',
                'min="1"'
              )+

              input(
                'gearVideoIso',
                '動画ISO上限',
                item?.videoIsoMax||12800,
                'number',
                'min="1"'
              )+

              input(
                'gearShutterMax',
                '最速SSの分母（例 4000）',
                item?.shutterMax||4000,
                'number',
                'min="30"'
              )+

            '</div>'+

            '<small>'+

              '入力値は機種仕様に従ってください。汎用モデルは機種固有機能を保証しません。'+

            '</small>'+

          '</div>'

        : '<small>'+

            '汎用スマートフォンは基本操作の参考です。具体的な対応機能は機種ごとに確認してください。'+

          '</small>';

  }


  if(kind==='camera'){

    cameraFields();

    bind(
      'gearProfile',
      'change',
      cameraFields
    );

  }


  bind('cancelEdit','click',()=>{

    editing=null;

    renderGear();

  });


// ==========================================
// 登録機材の保存
// ==========================================

  bind('saveItem','click',()=>{

    let name=$('gearName').value.trim();


    if(!name){

      toast(
        '機材名を入力してください。'
      );

      return;

    }


    const n=id=>Number($(id)?.value);

    const v=id=>$(id)?.value||'';


    const id=item?.id||

      'custom-'+(

        crypto.randomUUID

          ? crypto.randomUUID()

          : Date.now()+'-'+

            Math.random().toString(36).slice(2)

      );


    const o={id,name,kind};


    if(kind==='camera'){

      o.profile=v('gearProfile');

      o.mount=

        o.profile.includes('phone')

          ? '内蔵'

          : v('gearMount')||'汎用';


      if(!o.profile.includes('phone')){

        Object.assign(o,{

          crop:n('gearCrop'),

          megapixels:n('gearMega'),

          isoMin:n('gearIsoMin'),

          isoMax:n('gearIsoMax'),

          videoIsoMax:n('gearVideoIso'),

          shutterMax:n('gearShutterMax')

        });

      }


      if(item?.source){

        o.source=item.source;

      }


      if(item?.sensorWidth){

        o.sensorWidth=item.sensorWidth;

      }

    }


    if(kind==='lens'){

      Object.assign(o,{

        mount:v('gearMount')||'汎用',

        min:n('gearMin'),

        max:n('gearMax'),

        wide:n('gearWide'),

        tele:n('gearTele'),

        diameter:n('gearDiameter')||null,

        is:$('gearIS').checked

      });


      if(

        item?.points &&

        o.min===item.min &&

        o.max===item.max &&

        o.wide===item.wide &&

        o.tele===item.tele

      ){

        o.points=item.points;

      }

    }


    if(kind==='filter'){

      Object.assign(o,{

        type:v('gearFilterType'),

        stops:n('gearStops'),

        diameter:n('gearDiameter')||null

      });

    }


    if(kind==='hood'){

      o.lensMatch=v('gearHoodMatch');

    }


    if(kind==='accessory'){

      o.type=v('gearAccessoryType');

    }


    let k=gearKey(kind);

    let g=copy(state.gear);


    if(item){

      g[k]=g[k].map(

        x=>x.id===item.id?o:x

      );

    }else{

      g[k].push(o);

    }


    try{

      validateGear(g);

      state.gear=g;

      validateCondition();

      overrides={};

      save();

      editing=null;

      renderGear();

      toast('機材を保存しました。');

    }catch(e){

      toast(e.message);

    }

  });

}


// ==========================================
// タブ操作
// ==========================================

let lastMain='prep';


function go(tab){

  if(tab!=='equipment'){

    lastMain=tab;

  }


  state.tab=tab;


  [

    'prep',
    'recommend',
    'dictionary',
    'equipment'

  ].forEach(x=>{

    $(x).hidden=x!==tab;

  });


  document.querySelectorAll('[data-tab]')

    .forEach(x=>{

      x.classList.toggle(

        'active',

        x.dataset.tab===tab

      );


      if(x.dataset.tab===tab){

        x.setAttribute(
          'aria-current',
          'page'
        );

      }else{

        x.removeAttribute(
          'aria-current'
        );

      }

    });


  if(tab==='prep'){

    renderPrep();

  }


  if(tab==='recommend'){

    renderRec();

  }


  if(tab==='dictionary'){

    renderDict();

  }


  if(tab==='equipment'){

    editing=null;

    renderGear();

  }


  window.scrollTo(0,0);

}


// ==========================================
// ナイトモード
// ==========================================

function setNight(){

  document.body.classList.toggle(

    'night',

    state.night

  );


  $('night').setAttribute(

    'aria-pressed',

    String(state.night)

  );


  document.querySelector(

    'meta[name=theme-color]'

  ).content=

    state.night

      ? '#100607'

      : '#11151c';

}


$('night').onclick=()=>{

  state.night=!state.night;

  setNight();

  save();

};


$('gear').onclick=()=>

  go(

    state.tab==='equipment'

      ? lastMain

      : 'equipment'

  );


document.querySelectorAll('[data-tab]')

  .forEach(b=>{

    b.onclick=()=>go(b.dataset.tab);

  });


// ==========================================
// アプリ起動
// ==========================================

setNight();

go('prep');


if(

  !state.location ||

  state.location.source==='saved'

){

  getGPS(false);

}


// ==========================================
// 現在時刻を1秒ごとに更新
// ==========================================

setInterval(()=>{

  if(state.tab==='prep'){

    updatePrep();

  }


  if(

    state.tab==='recommend' &&

    state.clock==='now' &&

    $('recTime')

  ){

    let t=currentT();

    let s=skyAt(t);


    $('recTime').textContent=

      A.dateKey(t)+' '+

      A.fmt(t)+' JST · 現在';


    if($('recLocation')){

      $('recLocation').textContent=

        locLabel()+

        (

          s

            ? ' ／ '+A.regime(s.sun.alt)+

              ' ／ 太陽 '+s.sun.alt.toFixed(1)+'°'

            : '（未反映）'

        );

    }


    if(

      result?.environment?.a!=null &&

      s &&

      A.regime(result.environment.a)!==

      A.regime(s.sun.alt) &&

      !Object.keys(overrides).length

    ){

      computeResult();

      drawResult();

    }

  }

},1000);


// ==========================================
// Service Worker・オフライン対応
// ==========================================

if(

  'serviceWorker' in navigator &&

  (

    location.protocol==='https:' ||

    location.hostname==='localhost' ||

    location.hostname==='127.0.0.1'

  )

){

  navigator.serviceWorker

    .register('./sw.js')

    .then(

      ()=>navigator.serviceWorker.ready

    )

    .then(()=>{

      offline='オフライン準備済';

      if($('offlineStatus')){

        $('offlineStatus').textContent=offline;

      }

    })

    .catch(()=>{

      offline='オフライン未準備';

      if($('offlineStatus')){

        $('offlineStatus').textContent=offline;

      }

    });


}else{

  offline='オフライン未準備';

  if($('offlineStatus')){

    $('offlineStatus').textContent=offline;

  }

}


})();
