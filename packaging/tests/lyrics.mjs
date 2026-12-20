import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const parse=runInNewContext(readFileSync(new URL('../../Usb/lyrics.js',import.meta.url),'utf8')+';timedVerses');
const lines=parse('[ar:Test]\n[01:03.005][00:13.12]Drugi\r\n[00:04.5]Pierwszy\n[00:17]\n');
assert.equal(lines.length,4);
assert.equal(lines[0].at,4.5);
assert.equal(lines[1].at,13.12);
assert.equal(lines[2].line,'•••');
assert.equal(lines[3].at,63.005);
assert.equal(lines[3].line,'Drugi');
assert.equal(parse('Brak znaczników').length,0);

const {lyricKey,lyricLookupChanged}=runInNewContext(
 readFileSync(new URL('../../Usb/lyrics.js',import.meta.url),'utf8')+';({lyricKey,lyricLookupChanged})'
);
const song={trackId:'first',title:'Mój utwór',artist:'Jeden, Dwa',album:'Noc',trackSeconds:200,progress:0};
const key=lyricKey(song);
assert.equal(key,lyricKey({...song,title:'  MÓJ   UTWÓR ',trackId:'new session',trackSeconds:0}));
for(const changed of [{title:'Mój utwór (live)'},{artist:'Jeden'},{album:'Noc 2'}]){
 assert.notEqual(key,lyricKey({...song,...changed}));
}
assert.notEqual(lyricKey({artist:'A|B',title:'C'}),lyricKey({artist:'A',title:'B|C'}));
assert.ok(lyricLookupChanged(null,song));
assert.ok(lyricLookupChanged({...song,trackSeconds:0},song));
assert.ok(lyricLookupChanged({...song,trackSeconds:0,progress:null},{...song,progress:null}));
assert.ok(lyricLookupChanged({...song,progress:null},song));
assert.ok(lyricLookupChanged({...song,trackSeconds:180},song));
assert.ok(!lyricLookupChanged({...song,trackSeconds:199.5,progress:1},song));
console.log('PASS LRC and automatic metadata refresh');
