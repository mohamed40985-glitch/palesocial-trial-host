'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const serverRoot=__dirname;
const root=path.resolve(serverRoot,'..');
const clientRoot=path.resolve(root,'../..');
const html=fs.readFileSync(path.join(clientRoot,'public/index.html'),'utf8');
const rootHtml=fs.readFileSync(path.join(clientRoot,'index.html'),'utf8');
const cityHtml=fs.readFileSync(path.join(clientRoot,'games/CityShadows/index.html'),'utf8');
const cityClient=fs.readFileSync(path.join(clientRoot,'games/CityShadows/city-client.js'),'utf8');
const engineScene=fs.readFileSync(path.join(clientRoot,'games/CityShadows/engine/assets/scenes/GameScene.js'),'utf8');
const enginePolice=fs.readFileSync(path.join(clientRoot,'games/CityShadows/engine/assets/police.js'),'utf8');
const sourceLicense=fs.readFileSync(path.join(clientRoot,'games/CityShadows/engine/LICENSE'),'utf8');
const licenses=fs.readFileSync(path.join(clientRoot,'games/CityShadows/LICENSES.md'),'utf8');
const cityServer=fs.readFileSync(path.join(root,'src/city.js'),'utf8');
const serverEntry=fs.readFileSync(path.join(root,'src/server.js'),'utf8');

assert.equal(html,rootHtml,'public/index.html and index.html must stay byte-identical');

// The first tap opens a full-screen city page rather than a server table.
assert.match(html,/data-city-game="ظلال المدينة"/);
assert.match(html,/id="cityPage" class="hidden"[^>]*position:fixed;inset:0/);
assert.match(html,/id="cityFrame"[^>]*src="about:blank"/);
assert.match(html,/'cityPage'\]/);
assert.match(html,/current==='cityPage'/);
assert.match(html,/frame\.src='\/games\/CityShadows\/index\.html'/);
assert.match(html,/d\.type==='city:token-request'/);
assert.match(html,/d\.type==='city:close'/);
assert.match(html,/function cityHasSessionToken\(\)/,'city tap must not call a function defined in a later script block');
assert.doesNotMatch(html,/data-city-game[^\n]*authRequired\(\)/,'city tap must use a same-script session check');
assert.match(html,/window\.PS_CITY_API_URL=apiUrl;window\.PS_CITY_TOKEN=\(\)=>token\(\)/,'city token bridge must expose later-script helpers globally');
assert.match(html,/Promise\.resolve\(document\.exitFullscreen/,'fullscreen exit rejections must not surface as page errors');

// First city screen and full-screen panels.
for(const label of ['اللعب مع الأصدقاء','خيارات اللعبة','الإعدادات','ابدء اللعبة','مغادرة اللعبة','اللعب انلاين الكل','اللاعبون المنضمون','الأعمال','المساعد الصوتي','ملء الشاشة','المايك','تعبئة السلاح','تبديل السلاح'])assert.ok(cityHtml.includes(label),'missing city label: '+label);
assert.equal((cityHtml.match(/class="fullscreen-panel/g)||[]).length,5,'start/settings/players/jobs/assistant panels must all be full-screen');
assert.match(cityHtml,/id="cityAnnouncer"[^>]*aria-live="polite"/);
assert.match(cityHtml,/id="gameFrame"[^>]*src="engine\/index\.html"/);

// Friends-only, public online, bots and real players coexist.
assert.match(cityClient,/MODES=\{online:'اللعب انلاين الكل/);
assert.match(cityClient,/if\(activeMode==='bots'\|\|activeMode==='online'\|\|!socket\?\.connected\)bots\.forEach/);
assert.match(cityClient,/if\(mode==='bots'\|\|mode==='online'\)startBots\(\)/);
assert.match(cityClient,/fetch\(apiBase\+'\/api\/city\/rooms'/);
assert.match(cityClient,/status==='accepted'/);
assert.match(cityClient,/city:voice:join/);
assert.match(cityClient,/new RTCPeerConnection/);
assert.match(cityClient,/voice\.stream\?\.getTracks\(\)\.forEach\(t=>pc\.addTrack/);
assert.match(cityClient,/data-city-voice/);

// Driver/passenger riding, jobs, realistic Arabic commentary and screen-reader output.
assert.match(cityClient,/commandToEngine\('passenger'\)/);
assert.match(cityClient,/commandToEngine\('driver'\)/);
assert.match(cityClient,/const JOBS=\[.*تنظيف الشوارع/);
assert.match(cityClient,/function speak\(text,opts/);
assert.match(cityClient,/u\.lang='ar'/);
assert.match(cityClient,/function announce\(text\)/);
assert.match(cityClient,/function comment\(text,opts\)/);
assert.match(cityClient,/function botSpeak\(bot,text\)\{comment\('تعليق '\+bot\.name/);
assert.doesNotMatch(cityClient,/bot\.name\+' says:'/,'city bot commentary must stay Arabic');
assert.match(cityClient,/gender:'female'/);
assert.match(cityClient,/gender:'male'/);
assert.match(cityClient,/function arabicVoice\(gender='female'\)/);
assert.match(cityClient,/\\\(Natural\\\)/);
assert.match(cityClient,/commandToEngine\('fire',0\)/,'a single assistant fire must be one shot');
assert.match(cityClient,/openGameMenu/);
assert.match(cityClient,/exitGameFixed/);
assert.match(cityClient,/role:d\.role/);
assert.match(cityClient,/p\.role\?p\.role/);

// Engine bridge: no proprietary GTA assets; state, commands, police and wanted events are shared.
assert.match(engineScene,/city:command/);
assert.match(engineScene,/keyMap=\{up:'w',down:'s',left:'a',right:'d'\}/);
assert.match(engineScene,/P\.passenger=true/);
assert.match(engineScene,/P\.passenger=false/);
assert.match(engineScene,/type:'city:state'/);
assert.match(enginePolice,/type:'city:event',event:'crime'/);
assert.match(enginePolice,/type:'city:event',event:'wanted'/);
assert.match(enginePolice,/type:'city:event',event:'shot'/);
assert.match(enginePolice,/const WEAPONS = \{/);
assert.match(enginePolice,/pistol:\{label:'مسدس',mag:17,reserve:100/);
assert.match(enginePolice,/shotgun:\{label:'بارودة',mag:30,reserve:120/);
assert.match(enginePolice,/this\.carried = \['pistol','shotgun'\]/);
assert.match(enginePolice,/Sfx\.weapon\(w\.sound/);
assert.match(engineScene,/else if\(c==='weapon'\)this\.switchWeapon\(d\.name\)/);
assert.match(engineScene,/this\.fire\(\);[\s\S]*ms>0/,'a remote fire command must not hold the trigger by default');
assert.match(engineScene,/setTimeout\(\(\) => \{ this\.fireHeld = true; \}, 240\)/,'touch tap fires once');
assert.match(engineScene,/btnWeapon/);
assert.match(engineScene,/btnReload/);
assert.match(sourceLicense,/MIT License/);
assert.ok(/MIT License/.test(licenses),'MIT attribution must be preserved');
assert.ok(/CC0/.test(licenses)&&/Vice City/.test(licenses),'CC0 audio sources and no-Vice-City note must be documented');

// Server rooms: accepted-friend filtering, public rooms, live positions/actions and voice rooms.
assert.match(cityServer,/const MODES=new Set\(\['friends','online','bots'\]\)/);
assert.match(cityServer,/status='accepted'/);
assert.match(cityServer,/\.mode!=='friends'\)return true/);
assert.match(cityServer,/router\.post\('\/rooms'/);
assert.match(cityServer,/router\.get\('\/rooms\/:id'/);
assert.match(cityServer,/socket\.on\('city:join'/);
assert.match(cityServer,/socket\.on\('city:state'/);
assert.match(cityServer,/socket\.on\('city:action'/);
assert.match(cityServer,/allowedActions=new Set\(\['shot','hit','horn','enter-car','exit-car','damage','wanted','assist'\]\)/);
assert.match(cityServer,/socket\.on\('city:voice:join'/);
assert.match(cityServer,/socket\.on\('city:voice:signal'/);
assert.match(cityServer,/cityvoice:'\+roomId/);
assert.match(cityServer,/role:String\(role\|\|'مشي'\)/);
assert.match(cityServer,/city:player-left',\{userId:socket\.user\.id,username:socket\.user\.username\}/);
assert.match(serverEntry,/app\.use\('\/api\/city',requireAuth,city\.router\)/);
assert.match(serverEntry,/city\.attachRealtime\(io\)/);
assert.match(serverEntry,/app\.use\('\/games',express\.static/);

console.log('ظلال المدينة launch, rooms, riding, voice, jobs, commentary and license tests passed');
