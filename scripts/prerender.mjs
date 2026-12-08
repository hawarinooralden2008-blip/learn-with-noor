import fs from 'node:fs';
import { render } from '../dist-ssr/assets/app.js';

const html = render();
const p = 'dist/index.html';
let s = fs.readFileSync(p, 'utf8');
if (!s.includes('<div id="root"></div>')) throw new Error('root div not found in dist/index.html');
s = s.replace('<div id="root"></div>', `<div id="root">${html}</div>`);
// cache-bust the fixed-name assets so a new deploy is picked up immediately
const v = Date.now().toString(36);
s = s.replace(/\/assets\/(app\.js|index\.css|logo\.png)/g, '/assets/$1?v=' + v);
const boot = '<script>(function(){var S="' + v + '";fetch("./version.json?x="+Date.now(),{cache:"no-store"}).then(function(r){return r.json()}).then(function(d){if(d&&d.build&&d.build!==S&&location.search.indexOf(d.build)<0){location.replace(location.pathname+"?v="+d.build);}}).catch(function(){});})();</script>';
s = s.replace('</head>', boot + '</head>');
fs.writeFileSync('dist/version.json', JSON.stringify({ build: v }));
// stamp the service worker so each build gets its own cache and old ones are dropped
const swp = 'dist/sw.js';
if (fs.existsSync(swp)) {
  fs.writeFileSync(swp, fs.readFileSync(swp, 'utf8').replace(/__BUILD__/g, v));
}
fs.writeFileSync(p, s);
console.log('prerendered', html.length, 'chars into dist/index.html');
