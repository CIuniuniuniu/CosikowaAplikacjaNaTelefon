import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const {viewRules,isNightTime}=runInNewContext(
 readFileSync(new URL('../../Usb/automations.js',import.meta.url),'utf8')+';({viewRules,isNightTime})'
);
const prefs={idleAfter:'30',onPlay:'music',onCall:'discord'};
const rules=viewRules('daily',0);
const screen=(at,name)=>assert.equal(rules.resolve(prefs,at),name);
screen(29999,'daily');screen(30000,'clock');
rules.touch(31000);screen(31000,'clock'); // Voice and playback buttons keep the clock open.
rules.touch(32000,true);screen(32000,'daily');
rules.spotify(true,35000);screen(35000,'music');
rules.discord(true,36000);screen(36000,'discord');
rules.discord(false,37000);screen(37000,'music');
rules.spotify(false,38000);screen(42999,'music');
rules.spotify(true,43000);screen(43001,'music');
rules.spotify(false,44000);rules.spotify(false,46000);screen(49000,'daily');
rules.spotify(true,50000);rules.discord(true,51000);
rules.manual('clock',52000);screen(52000,'clock');
rules.discord(false,53000);screen(53000,'clock');
rules.discord(true,54000);screen(54000,'discord');
rules.manual('daily',55000);screen(55500,'daily');
rules.change('onCall',56000);screen(56000,'discord');
rules.discord(false,57000);screen(57000,'daily');
rules.spotify(false,58000);screen(63000,'daily');
rules.spotify(true,64000);screen(64000,'music');
assert.equal(rules.resolve({},150000),'daily');
assert.equal(isNightTime(1320,420,1319),false);
assert.equal(isNightTime(1320,420,1320),true);
assert.equal(isNightTime(1320,420,0),true);
assert.equal(isNightTime(1320,420,420),false);
assert.equal(isNightTime(480,600,500),true);
assert.equal(isNightTime(480,600,600),false);
assert.equal(isNightTime(660,660,0),true);
console.log('PASS view priority, idle, touch, manual override, playback grace and night schedule');
