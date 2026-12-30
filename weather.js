/* CameraApp v1.1.0 - Open-Meteo 気象情報 */

(function(root){
'use strict';

const KEY='CameraApp.weather.v1';
const TTL=15*60*1000;
const FRESH=30*60*1000;

const vars=(
  'temperature_2m,relative_humidity_2m,dew_point_2m,'+
  'weather_code,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,'+
  'wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,precipitation,pressure_msl'
).split(',');

const num=x=>
  typeof x==='number'&&Number.isFinite(x)?x:null;

const format=(x,unit='',digits=0)=>
  num(x)===null?'—':x.toFixed(digits)+unit;

const jstFormatter=new Intl.DateTimeFormat(
  'ja-JP',{
    timeZone:'Asia/Tokyo',
    month:'2-digit',
    day:'2-digit',
    hour:'2-digit',
    minute:'2-digit',
    hourCycle:'h23'
  }
);

const jst=t=>jstFormatter.format(t);

const windDir=x=>
  num(x)===null?'—':
  [
    '北','北東','東','南東',
    '南','南西','西','北西'
  ][Math.round(((x%360)+360)/45)%8];

const esc=x=>String(x??'').replace(
  /[&<>"']/g,
  c=>({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[c])
);


/* 位置情報 */

function locationKey(l){

  if(
    !l||
    num(l.lat)===null||
    num(l.lon)===null||
    Math.abs(l.lat)>90||
    Math.abs(l.lon)>180
  ){
    return null;
  }

  return l.lat.toFixed(3)+','+
    l.lon.toFixed(3);

}


/* 気象API */

function apiURL(key){

  const [lat,lon]=key.split(',');

  const p=new URLSearchParams({

    latitude:lat,
    longitude:lon,

    current:vars.join(','),
    hourly:vars.join(','),

    timezone:'Asia/Tokyo',
    timeformat:'unixtime',

    wind_speed_unit:'ms',

    forecast_days:'16',
    past_days:'1'

  });

  return
    'https://api.open-meteo.com/v1/forecast?'+p;
}


/* 天候区分 */

function weatherGroup(code,cloud){

  if(code===0)return '晴天';

  if(code===1||code===2){
    return '薄曇り';
  }

  if(code===3)return '曇天';

  if([45,48].includes(code)){
    return '霧';
  }

  if([71,73,75,77,85,86].includes(code)){
    return '雪';
  }

  if([
    51,53,55,56,57,
    61,63,65,66,67,
    80,81,82,95,96,99
  ].includes(code)){
    return '雨';
  }

  return num(cloud)===null
    ?null
    :cloud<=20?'晴天'
    :cloud<=65?'薄曇り'
    :'曇天';

}


/* 指定日時の気象データ */

function rowAt(data,ctx){

  if(!data||!Number.isFinite(ctx.time)){
    return null;
  }

  if(
    ctx.mode==='now'&&
    Number.isFinite(data.current?.time)
  ){

    return {
      time:data.current.time*1000,
      values:data.current,
      kind:'現在の気象モデル値'
    };

  }

  const times=data.hourly?.time;

  if(!Array.isArray(times)||!times.length){
    return null;
  }

  const target=ctx.time/1000;

  let index=-1;
  let diff=Infinity;

  times.forEach((v,i)=>{

    if(
      Number.isFinite(v)&&
      Math.abs(v-target)<diff
    ){
      diff=Math.abs(v-target);
      index=i;
    }

  });

  if(index<0||diff>1800){
    return null;
  }

  const values={};

  vars.forEach(k=>{
    values[k]=num(data.hourly[k]?.[index]);
  });

  return {
    time:times[index]*1000,
    values,
    kind:ctx.time>Date.now()
      ?'指定日時の予報'
      :'指定日時の気象モデル値'
  };

}


/* データの鮮度 */

function isFresh(record,row,ctx,now=Date.now()){

  return !!(
    record&&row&&
    Number.isFinite(record.fetched)&&
    now-record.fetched>=0&&
    now-record.fetched<=FRESH&&
    (
      ctx.mode!=='now'||
      Math.abs(row.time-now)<=FRESH
    )
  );

}


/* 結露リスクの目安 */

function dewHint(v){

  const t=num(v.temperature_2m);
  const d=num(v.dew_point_2m);

  if(t===null||d===null){
    return '露点情報なし';
  }

  const gap=t-d;

  return '気温と露点の差 '+
    format(gap,'℃',1)+'：'+

    (
      gap<=2?'結露に注意':
      gap<=4?'レンズの曇りを確認':
      '差が比較的大きい'
    );

}


/* 星空撮影の雲量目安 */

function cloudHint(v){

  const c=num(v.cloud_cover);

  return c===null?'雲量データなし':
    c<=20?'雲が少ない傾向':
    c<=50?'雲の切れ間を確認':
    c<=80?'雲が多い傾向':
    '雲による遮蔽に注意';

}


/* 設定と端末内保存 */

let prefs={
  enabled:false,
  auto:false,
  records:{}
};

let bridge=null;

let pending=new Set();
let retry={};
let errors={};
let lastEffective=null;

try{

  const s=JSON.parse(
    localStorage.getItem(KEY)||'null'
  );

  if(s&&typeof s==='object'){

    prefs={
      enabled:s.enabled===true,
      auto:s.auto===true,
      records:s.records||{}
    };

  }

}catch{}


function save(){

  try{

    localStorage.setItem(
      KEY,
      JSON.stringify(prefs)
    );

  }catch{}

}


/* 現在の気象データ */

function snapshot(){

  const ctx=bridge?.context()||{};

  const key=locationKey(ctx.location);

  const record=key&&prefs.records[key];

  const row=rowAt(record?.data,ctx);

  const fresh=isFresh(record,row,ctx);

  return {

    ctx,
    key,
    record,
    row,
    fresh,

    group:row
      ?weatherGroup(
        row.values.weather_code,
        row.values.cloud_cover
      )
      :null

  };

}


/* 推奨設定への連携 */

function effectiveWeather(fallback){

  const s=snapshot();

  return (
    prefs.enabled&&
    prefs.auto&&
    s.fresh&&
    s.group
  )?s.group:fallback;

}


/* 気象情報取得・更新 */

async function refresh(key,force=false){

  if(
    !prefs.enabled||
    !key||
    pending.has(key)||
    navigator.onLine===false
  ){
    return;
  }

  const now=Date.now();

  const old=prefs.records[key];

  if(
    !force&&(
      now-(old?.fetched||0)<TTL||
      now<(retry[key]||0)
    )
  ){
    return;
  }

  pending.add(key);
  delete errors[key];

  const controller=new AbortController();

  const timer=setTimeout(
    ()=>controller.abort(),
    12000
  );

  paint();

  try{

    const response=await fetch(
      apiURL(key),
      {
        signal:controller.signal,
        cache:'no-store',
        credentials:'omit'
      }
    );

    if(!response.ok){
      throw Error('HTTP '+response.status);
    }

    const data=await response.json();

    if(
      data.error||
      !Array.isArray(data.hourly?.time)||
      !data.hourly.time.length
    ){
      throw Error('invalid response');
    }

    prefs.records[key]={
      fetched:Date.now(),
      data
    };

    const newest=Object.entries(
      prefs.records
    ).sort(
      (a,b)=>b[1].fetched-a[1].fetched
    ).slice(0,3);

    prefs.records=Object.fromEntries(newest);

    delete retry[key];

    save();

  }catch{

    errors[key]=
      '気象情報を取得できませんでした。';

    retry[key]=Date.now()+120000;

  }finally{

    clearTimeout(timer);
    pending.delete(key);
    tick();

  }

}


/* 気象情報の表示 */

function cardHTML(s){

  const {
    ctx,key,record,row,fresh,group
  }=s;

  const waiting=key&&pending.has(key);

  const status=

    waiting?'取得中':
    !key?'地点未設定':
    !prefs.enabled?'自動取得停止':
    navigator.onLine===false?'オフライン':
    errors[key]?'取得失敗':
    row?(fresh?'取得済み':'前回の情報'):
    '未取得';


  let html=

    '<div class="section-title">'+

      '<h2>撮影地の気象情報</h2>'+

      '<span class="pill">'+
        esc(status)+
      '</span>'+

    '</div>'+

    '<p class="caption">'+
      '許可すると、地点の緯度・経度（小数第3位まで）をOpen-Meteoへ送信し、約15分間隔で更新します。'+
    '</p>'+

    '<div class="flex wrap">'+

      '<button class="'+
        (prefs.enabled?'tiny outline':'primary')+
        '" data-wx="toggle">'+

        (
          prefs.enabled
            ?'自動取得を停止'
            :'気象取得を許可'
        )+

      '</button>'+

      '<button class="tiny outline" data-wx="refresh" '+

        (
          !prefs.enabled||!key||waiting
            ?'disabled'
            :''
        )+

        '>今すぐ更新</button>'+

      '<label>'+

        '<input type="checkbox" data-wx="auto" '+

        (prefs.auto?'checked':'')+

        (!prefs.enabled?' disabled':'')+

        '> 天候を自動反映'+

      '</label>'+

    '</div>';


  if(!key){

    html+='<p class="caption">'+
      '先にGPSまたは手動で撮影地点を指定してください。'+
    '</p>';

  }else if(!row){

    html+='<p class="caption">'+

      esc(
        errors[key]||
        (
          record
            ?'指定日時は取得範囲外です（過去1日〜最大16日程度）。'
            :'気象情報はまだ取得されていません。'
        )
      )+

    '</p>';

  }


  if(row){

    const v=row.values;

    const items=[

      ['湿度',
        format(v.relative_humidity_2m,'%')],

      ['露点',
        format(v.dew_point_2m,'℃',1)],

      ['雲量',
        format(v.cloud_cover,'%')],

      ['低層雲',
        format(v.cloud_cover_low,'%')],

      ['中層雲',
        format(v.cloud_cover_mid,'%')],

      ['高層雲',
        format(v.cloud_cover_high,'%')],

      ['風速',
        format(v.wind_speed_10m,'m/s',1)],

      ['風向',
        windDir(v.wind_direction_10m)],

      ['最大瞬間風速の目安',
        format(v.wind_gusts_10m,'m/s',1)],

      ['視程',
        num(v.visibility)===null
          ?'—'
          :format(v.visibility/1000,'km',1)],

      ['降水量',
        format(v.precipitation,'mm',1)],

      ['海面気圧',
        format(v.pressure_msl,'hPa',1)]

    ];


    const star=

      Number.isFinite(ctx.sunAlt)&&ctx.sunAlt>-18

        ?'天文上の夜間ではありません。'

        :'星空：'+cloudHint(v);


    html+=

      '<div class="line"></div>'+

      '<span class="caption">'+

        esc(
          row.kind+' · '+jst(row.time)+' JST'
        )+

      '</span>'+

      '<div class="flex wrap">'+

        '<strong style="font-size:30px;color:var(--accent)">'+

          format(v.temperature_2m,'℃',1)+

        '</strong>'+

        '<b>'+esc(group||'天候不明')+'</b>'+

      '</div>'+

      '<div class="cols">'+

        items.map(([n,val])=>

          '<div class="value-box">'+

            '<span>'+esc(n)+'</span>'+

            '<strong style="font-size:20px">'+
              esc(val)+
            '</strong>'+

          '</div>'

        ).join('')+

      '</div>'+

      '<p class="caption">'+

        esc(star)+'<br>'+

        esc(dewHint(v))+'<br>'+

        '取得：'+
        esc(jst(record.fetched))+' JST'+

        (
          !fresh
            ?' ／ 古い可能性があるため自動反映しません。'
            :''
        )+

      '</p>'+

      '<button class="outline" data-wx="apply" '+

        (!group?'disabled':'')+

        '>この天候を手動で反映</button>'+

      '<p class="caption">'+

        '雲量・結露の評価は参考情報です。'+
        '風速は地上10mのモデル値、露点は地上2mの推定値です。'+
        'レンズ温度や光害などは測定していません。'+

      '</p>';

  }


  return html+

    '<div class="caption">'+

      '気象モデルによる推定・予報値（実測ではありません）。'+

      'データ提供：'+

      '<a href="https://open-meteo.com/" target="_blank" rel="noopener">'+

        'Open-Meteo'+

      '</a>'+

      '（'+

      '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">'+

        'CC BY 4.0'+

      '</a>）'+

    '</div>';

}


/* 表示場所の作成 */

function mount(id,before){

  let el=document.getElementById(id);

  const anchor=document.getElementById(
    before
  );

  if(!el&&anchor){

    el=document.createElement('div');

    el.id=id;

    el.className='card';

    anchor.before(el);

  }

  return el;

}


/* タブごとの表示 */

function paint(){

  if(!bridge)return;

  const s=snapshot();


  if(s.ctx.tab==='prep'){

    const el=mount(
      'weatherPanel',
      'daily'
    );

    if(!el)return;

    const next=cardHTML(s);

    if(el.dataset.weatherHTML!==next){

      el.innerHTML=next;

      el.dataset.weatherHTML=next;

    }

  }


  if(s.ctx.tab==='recommend'){

    const el=mount(
      'weatherRecNote',
      'recResult'
    );

    if(!el)return;

    const auto=prefs.enabled&&prefs.auto;

    const good=auto&&s.fresh&&s.group;

    const note=

      good

        ?'自動天候：'+s.group+
          '（'+jst(s.row.time)+' JST）'

        :auto

          ?'自動天候：データ未取得または古いため手動設定を使用'

          :'天候：手動設定を使用';


    const next=

      '<div class="flex wrap">'+

        '<div class="caption">'+

          esc(note)+

        '</div>'+

        '<button class="tiny outline" data-wx="prep">'+

          '気象情報の設定'+

        '</button>'+

      '</div>'+

      '<small>'+

        '設定を個別調整中は自動再計算を保留します。'+

        '手動で天候を選ぶと自動反映は停止します。'+

      '</small>';


    if(el.dataset.weatherHTML!==next){

      el.innerHTML=next;

      el.dataset.weatherHTML=next;

    }

  }

}


/* 自動更新 */

function tick(){

  if(!bridge)return;

  const s=snapshot();

  if(
    !document.hidden&&
    (
      s.ctx.tab==='prep'||
      s.ctx.tab==='recommend'
    )
  ){

    refresh(s.key);

  }

  const value=effectiveWeather(
    s.ctx.weather
  );

  const change=

    lastEffective!==null&&

    lastEffective!==value;

  lastEffective=value;

  if(change){

    bridge.recalculate();

  }

  paint();

}


/* 初期化 */

function start(api){

  if(bridge)return;

  bridge=api;

  lastEffective=effectiveWeather(
    bridge.context().weather
  );


  document.addEventListener(
    'click',
    e=>{

      const b=e.target.closest?.(
        '[data-wx]'
      );

      if(!b)return;

      const s=snapshot();


      switch(b.dataset.wx){

        case 'toggle':

          prefs.enabled=!prefs.enabled;

          if(!prefs.enabled){

            prefs.auto=false;

          }

          save();
          tick();

          break;


        case 'refresh':

          refresh(s.key,true);

          break;


        case 'apply':

          if(s.group){

            prefs.auto=false;

            save();

            bridge.setManualWeather(
              s.group
            );

            lastEffective=s.group;

            tick();

          }

          break;


        case 'prep':

          bridge.openPrep();

          break;

      }

    }
  );


  document.addEventListener(
    'change',
    e=>{

      if(e.target.dataset?.wx==='auto'){

        prefs.auto=

          prefs.enabled&&e.target.checked;

        save();
        tick();

      }else if(
        e.target.id==='weather'&&prefs.auto
      ){

        prefs.auto=false;

        save();

      }

    },
    true
  );


  window.addEventListener(
    'online',
    tick
  );

  window.addEventListener(
    'offline',
    tick
  );

  document.addEventListener(
    'visibilitychange',
    ()=>{

      if(!document.hidden){

        tick();

      }

    }
  );

  tick();

  setInterval(tick,1000);

}


/* 外部公開 */

const api={

  start,
  effectiveWeather,
  locationKey,
  apiURL,
  weatherGroup,
  rowAt,
  isFresh,
  dewHint,
  cloudHint

};

root.CameraWeather=api;

if(typeof module!=='undefined'){

  module.exports=api;

}

})(typeof window!=='undefined'
  ?window
  :globalThis);
