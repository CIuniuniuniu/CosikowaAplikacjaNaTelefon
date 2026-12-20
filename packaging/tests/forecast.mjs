import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const script=readFileSync(new URL('../../Usb/forecast.js',import.meta.url),'utf8');
const parse=runInNewContext(script.split('(()=>{')[0]+';forecastRows');
const hours=Array.from({length:48},(_,i)=>'2026-07-0'+(1+Math.floor(i/24))+'T'+String(i%24).padStart(2,'0')+':00');
const forecast={
 current:{time:'2026-07-01T23:45'},
 hourly:{time:hours,weather_code:hours.map(()=>0),temperature_2m:hours.map(()=>0),is_day:hours.map(()=>0),precipitation_probability:hours.map(()=>0)},
 daily:{time:Array.from({length:7},(_,i)=>'2026-07-0'+(1+i)),temperature_2m_max:[22,24,17,14,12,8,7],temperature_2m_min:[-2,11,null,7,5,4,0]}
};
const hourly=parse(forecast,false),daily=parse(forecast,true);
assert.equal(hourly.length,24);
assert.equal(hourly[0].label,'23:00');
assert.equal(hourly[0].night,true);
assert.equal(hourly[0].chance,0);
assert.equal(hourly[1].time,'2026-07-02T00:00');
assert.equal(daily.length,7);
assert.equal(daily[0].label,'Dzisiaj');
assert.equal(daily[0].low,-2);
assert.equal(daily[2].low,null);
assert.equal(daily[6].low,0);
assert.equal(parse({},false).length,0);
assert.equal(parse({daily:{time:[null,'bad']}},true).length,0);
