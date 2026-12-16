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
// Разметка та же, что у Kindle (DEN-EINK-CONTROL-CENTER/frontend/templates/_sbar.html): Wi-Fi, батарея, молния вплотную к процентам.
// Вместо Bluetooth — значок компьютера: связь с мостом по USB (перечёркнут, если моста нет).
const sbar = `(function(){var e=document.getElementById('kst');if(!e)return;function h(d){var s='';
s+='<span class="sb" aria-label="Компьютер по USB'+(d.usb?'':': нет связи')+'"><svg class="pc'+(d.usb?'':' off')+'" viewBox="0 0 24 22"><rect x="2" y="3" width="20" height="13" rx="1.5"/><path d="M8 20h8M12 16v4"/>'+(d.usb?'':'<path d="M3 21L21 1"/>')+'</svg></span>';
s+='<span class="sb" aria-label="Wi-Fi"><svg class="wf" viewBox="0 -2 24 20"><circle cx="12" cy="15.5" r="2"'+(d.wifi?'':' class="off"')+'/><path d="M7.8 11.3a6 6 0 0 1 8.4 0"'+(d.wifi?'':' class="off"')+'/><path d="M4.6 8.1a10.5 10.5 0 0 1 14.8 0"'+(d.wifi?'':' class="off"')+'/><path d="M1.4 4.9a15 15 0 0 1 21.2 0"'+(d.wifi?'':' class="off"')+'/></svg></span>';
if(d.bat>=0){s+='<span class="sb" aria-label="Питание"><span class="bt'+(d.bat<20?' lo':'')+'"><i style="width:'+d.bat+'%"></i></span>'+(d.chg?'<svg class="chg" viewBox="0 0 12 20"><path d="M7 1L1 11h4l-1 8 7-11H7z"/></svg>':'')+'<b class="n">'+d.bat+'%</b></span>';}
if(s!==e.innerHTML)e.innerHTML=s}
function p(){var x=new XMLHttpRequest();x.open('GET','/dev',true);x.timeout=5000;x.onload=function(){try{h(JSON.parse(x.responseText))}catch(_){}setTimeout(p,15000)};x.onerror=x.ontimeout=function(){setTimeout(p,30000)};x.send()}p()})();`;
const ipadCss = '.pc{width:24px;height:22px;fill:none;stroke:#000;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;overflow:visible}.pc.off{opacity:.35}.night .pc{stroke:#fff}html,body{-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}*{animation:none!important;transition:none!important;box-shadow:none!important;text-shadow:none!important}';
let html = deck.replace('<head>', '<head><script>' + poly + first + '</script>', 1)
  .replace('</head>', '<style>' + css + ipadCss + '</style></head>', 1)
  .replace('<b id="clk"></b></header>', '<span class="sbar"><span id="kst"></span></span><b id="clk"></b></header>', 1)
  .replace('</body>', '<script>' + sbar + '</script></body>', 1);
if (!html.includes('id="kst"')) throw new Error('не нашёл шапку Tornado Deck: проверь <b id="clk"></b></header> в kindle.html');
mkdirSync(path.join(R, 'www'), { recursive: true });
writeFileSync(path.join(R, 'www/index.html'), html);
console.log('ios/www/index.html', Math.round(html.length / 1024), 'КБ');
