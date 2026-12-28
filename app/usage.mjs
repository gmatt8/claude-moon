// Turns the usage box on or off by editing only "statusLine" in ~/.claude/settings.json. A backup is made first.
import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
const cfg=process.env.CLAUDE_CONFIG_DIR||path.join(os.homedir(),'.claude'),F=path.join(cfg,'settings.json'),D=path.join(os.homedir(),'Library/Application Support/Claude Moon'),O=path.join(D,'statusline-original'),V=path.join(D,'statusline-before.json');
const cmd=`bash "$HOME/Library/Application Support/Claude Moon/statusline.sh"`,s=fs.existsSync(F)?JSON.parse(fs.readFileSync(F,'utf8')):{},mine=s.statusLine?.command===cmd;
const write=()=>{const f=fs.existsSync(F)?fs.realpathSync(F):F;fs.writeFileSync(f+'.moon',JSON.stringify(s,null,2)+'\n',{mode:fs.existsSync(f)?fs.statSync(f).mode&0o777:0o600});fs.renameSync(f+'.moon',f)};
if(process.argv[2]==='on'){fs.mkdirSync(D,{recursive:true,mode:0o700});fs.copyFileSync(path.join(import.meta.dirname,'statusline.sh'),path.join(D,'statusline.sh'));
 if(!mine){fs.mkdirSync(cfg,{recursive:true});if(fs.existsSync(F))fs.copyFileSync(F,F+'.before-claude-moon');fs.writeFileSync(O,s.statusLine?.command||'',{mode:0o600});fs.writeFileSync(V,JSON.stringify(s.statusLine??null),{mode:0o600});s.statusLine={...s.statusLine,type:'command',command:cmd};write()}
 console.log('Usage box: on')}
else if(mine){const v=fs.existsSync(V)?JSON.parse(fs.readFileSync(V,'utf8')):null;if(v)s.statusLine=v;else delete s.statusLine;write();console.log('Status line restored')}
