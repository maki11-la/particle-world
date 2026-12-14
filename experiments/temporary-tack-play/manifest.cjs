'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const BASE='27abd541dedf4193ef8e776dff34c44715063c3b';
const scripts=[
 'particle-physics.js','expedition-environment.js','expedition-view.js','expedition-combat.js',
 'facility-art.js','expedition.js','world-layout.js','assets/characters/catalog.js',
 'character-portrait.js','expedition-ui.js','gunblade-body-motion.js'
];
const omit='facility-art.js'; // building/photo demos only, as in #97
const trial='experiments/temporary-tack/trial.js';
const files=['index.html','expedition.css',...scripts.filter(x=>x!==omit),trial];
const bytes=(repo,name)=>fs.readFileSync(path.resolve(repo,name));
const manifest=repo=>({base:BASE,scripts,omit,trial,assets:Object.fromEntries(files.map(f=>[f,createHash('sha256').update(bytes(repo,f)).digest('hex')]))});
module.exports={BASE,files,bytes,manifest};
