const fs=require('fs'),path=require('path'),assert=require('assert');
const client=fs.readFileSync(path.join(__dirname,'../../../public/assets/palesocial-client.js'),'utf8');
const tables=fs.readFileSync(path.join(__dirname,'../src/tables.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../../../public/index.html'),'utf8');
for(const key of ['mille','farkle','ludo','survival','scopa','domino','monopoly']){assert.match(client,new RegExp("'"+key+"'"),'online client should recognize '+key);assert.match(tables,new RegExp("'"+key+"'"),'table API should allow '+key);}
assert.match(client,/settings\.edition='us-classic'/,'Monopoly tables use US classic edition');
assert.match(client,/filter\(\(\[key\]\)=>key!=='snakes'\)/,'US Monopoly remains visible in join directory');
console.log('requested platform games and US Monopoly availability checks passed');
