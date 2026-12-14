'use strict';
const fs=require('node:fs'),path=require('node:path');
const {manifest}=require('./manifest.cjs');
const template=fs.readFileSync(path.join(__dirname,'launch.template.js'),'utf8');
if(template.split('__PINNED_MANIFEST__').length!==2)throw Error('Expected one manifest marker');
const repo=process.argv.slice(2).find(arg=>!arg.startsWith('--'))??path.join(__dirname,'../..');
const launch=template.replace('__PINNED_MANIFEST__',()=>JSON.stringify(manifest(repo)));
if(process.argv.includes('--check')){
 if(launch!==fs.readFileSync(path.join(__dirname,'launch.js'),'utf8'))throw Error('Stale trial manifest');
}else fs.writeFileSync(path.join(__dirname,'launch.js'),launch);
