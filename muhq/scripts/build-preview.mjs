import {readFileSync,writeFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
const css=read('style.css').replace(/url\("\/(fonts\/[^"]+\.ttf)"\)/g,(_,name)=>'url("data:font/ttf;base64,'+readFileSync(new URL('../public/'+name,import.meta.url)).toString('base64')+'")');
const license=read('fonts/OFL.txt').replaceAll('--','—');
let html=read('index.html').replace(/<link[^>]+>/g,'').replace('</head>',`<!-- Bundled font license:\n${license}\n--><style>${css}</style></head>`).replace('<p id="message"','<p class="muted">Personal planner · Your tasks stay in this browser. Export a backup to move or protect them.</p><p id="message"');
const logic=read('planner.js').replace(/\bexport /g,'')+'\n'+read('focus.js').replace(/^import .*\n/,'').replace(/\bexport /g,'')+'\n'+read('study.js').replace(/^import .*\n/gm,'').replace(/\bexport /g,'')+'\n'+read('commitments.js').replace(/\bexport /g,'')+'\n'+read('routine.js').replace(/\bexport /g,'')+'\n'+read('progress.js').replace(/\bexport /g,'')+'\n'+read('holidays.js').replace(/^import .*\n/gm,'').replace(/\bexport /g,'')+'\n'+read('quick-add.js').replace(/^import .*\n/gm,'').replace(/\bexport /g,'');
let ui=read('app.js').replace(/^import .*\n/gm,'');
const adapter=`async function api(path,method='GET',data){
 const key='muhq-local-v2';
 if(path==='state'&&method==='GET'){let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}');}catch{}return {email:'Personal workspace',personal:true,browserOnly:true,state:saved.state||{},revision:saved.revision||0};}
 if(path==='state'&&method==='PUT'){try{localStorage.setItem(key,JSON.stringify({state:data.state,revision:data.revision+1}));}catch{throw Error('Browser storage unavailable. Export a backup in Settings.');}return {revision:data.revision+1};}
 throw Error('This feature requires the personal Mac launcher.');
}`;
ui=ui.replace(/async function api\([^\n]+/,adapter);
const code=(logic+'\n'+ui).replace(/(?:globalThis\.)?crypto\.randomUUID\(\)/g,'makeId()');
const id=`function makeId(){return globalThis.crypto?.randomUUID?.()||Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');}\n`;
html=html.replace('<script type="module" src="/app.js"></script>',`<script>${id}${code}</script>`);
writeFileSync(new URL('../OPEN_MuHQ.html',import.meta.url),html);
