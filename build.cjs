'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8').replace(/\r\n/g,'\n').trimEnd();
const shell=JSON.parse(read('src/shell.json'));
// Only pack local instructions. Keep the publisher's account and online links
// out of both the blank HTML and its downloadable offline source bundle.
const project=Object.fromEntries(['test.cjs','.gitignore'].map(k=>[k,read(k)+'\n']));
const offline=read('README.md').replace(/<!-- online -->[\s\S]*?<!-- end online -->/g,'').trim();
if(/https?:\/\/|github\.io|<!-- online -->/i.test(offline)) throw Error('Remote link in offline guide');
project['README.md']=offline+'\n';
const safe=v=>JSON.stringify(v).replace(/</g,'\\u003c');
const source=['files','pdf','tracks','course','profile','feedback','scenarios','challenge'].map(k=>read('src/'+k+'.js')).join('\n;\n')+'\n;\nconst shell='+safe(shell)+';\nconst projectFiles='+safe(project)+';\n'+read('src/ui.js');
if(/<\/script/i.test(source))throw Error('Unsafe script boundary');
new Function(source);
const html=shell[0]+read('src/style.css')+'\n'+shell[1]+'null'+shell[2]+source+shell[3];
fs.writeFileSync(path.join(__dirname,'index.html'),html);
