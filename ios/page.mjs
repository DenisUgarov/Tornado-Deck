// Страница для программы на iPad: та же сборка, что у Kindle (web/dist/kindle.html, KINDLE=1, Safari 12),
// плюс вид DEN E-Ink (ios/deck/kindle.css, копия из DEN-EINK-CONTROL-CENTER/frontend/deck) и строка состояния iPad.
// Запуск: node ios/page.mjs  ->  ios/www/index.html
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const R = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const rd = f => readFileSync(path.join(R, f), 'utf8');
const deck = rd('../web/dist/kindle.html');
const poly = rd('deck/polyfill.js'), css = rd('deck/kindle.css');
// Первый запуск: строгий прежний вид и дневная тема, как на Kindle (сменить можно в «Ещё»).
const first = "try{if(!localStorage.getItem('df.ipad')){var c=JSON.parse(localStorage.getItem('df.cfg')||'{}');c.skin='old';c.theme='day';localStorage.setItem('df.cfg',JSON.stringify(c));localStorage.setItem('df.ipad','1')}}catch(e){}";
// Строка состояния: связь с компьютером по USB, заряд, молния при зарядке. Данные даёт сама программа (/dev).
const sbar = `(function(){var e=document.getElementById('kst');if(!e)return;function h(d){var s='';
s+='<b class="n" title="Компьютер по USB">'+(d.usb?'ПК':'ПК—')+'</b>';
if(d.bat>=0){s+='<span class="bt"><i style="width:'+d.bat+'%"></i></span>';if(d.chg)s+='<svg class="chg" viewBox="0 0 9 15"><path d="M5 0L0 9h4l-1 6 6-9H5z"/></svg>';s+='<b class="n">'+d.bat+'%</b>';}
if(s!==e.innerHTML)e.innerHTML=s}
function p(){var x=new XMLHttpRequest();x.open('GET','/dev',true);x.timeout=5000;x.onload=function(){try{h(JSON.parse(x.responseText))}catch(_){}setTimeout(p,15000)};x.onerror=x.ontimeout=function(){setTimeout(p,30000)};x.send()}p()})();`;
const ipadCss = 'html,body{-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}*{animation:none!important;transition:none!important;box-shadow:none!important;text-shadow:none!important}';
let html = deck.replace('<head>', '<head><script>' + poly + first + '</script>', 1)
  .replace('</head>', '<style>' + css + ipadCss + '</style></head>', 1)
  .replace('<b id="clk"></b></header>', '<span class="sbar"><span id="kst"></span></span><b id="clk"></b></header>', 1)
  .replace('</body>', '<script>' + sbar + '</script></body>', 1);
if (!html.includes('id="kst"')) throw new Error('не нашёл шапку Tornado Deck: проверь <b id="clk"></b></header> в kindle.html');
mkdirSync(path.join(R, 'www'), { recursive: true });
writeFileSync(path.join(R, 'www/index.html'), html);
console.log('ios/www/index.html', Math.round(html.length / 1024), 'КБ');
