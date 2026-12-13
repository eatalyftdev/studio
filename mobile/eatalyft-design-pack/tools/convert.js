// Usage: node convert.js <stitchDir> <outDir>  (needs: node-html-parser, @expo/vector-icons)
const fs=require('fs'),path=require('path'),{parse}=require('node-html-parser');
const [S,O]=process.argv.slice(2);
const glyphs=JSON.parse(fs.readFileSync(require.resolve('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialIcons.json')));
const TEXT=/^(dark:)?(text-|font-|tracking-|leading-|uppercase$|lowercase$|capitalize$|line-through$|underline$)/;
const WEB=/^(hover:|group|cursor-|transition|duration-|ease-|focus|select-|outline|backdrop-|animate-|active:scale|scrollbar|snap-|pointer-events)/;
const INLINE=new Set(['span','strong','em','b','i','small','br','sup','sub']);
const dec=s=>s.replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/&rarr;/g,'→').replace(/&bull;/g,'•').replace(/&middot;/g,'·').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n));
const lit=s=>`{${JSON.stringify(s)}}`;
const missing=new Set();
const classes=e=>(e.getAttribute('class')||'').split(/\s+/).filter(c=>c&&!WEB.test(c));
const dark=cs=>{for(const c of [...cs]){const m=c.match(/^(bg|text|border)-light-(.+)$/);if(m&&!cs.some(x=>x.startsWith(`dark:${m[1]}-dark-`)))cs.push(`dark:${m[1]}-dark-${m[2]}`)}return cs};
const cn=cs=>cs.length?` className=${JSON.stringify(dark(cs).join(' '))}`:'';
const cat=c=>{const d=c.startsWith('dark:')?'dark:':'',x=c.slice(d.length);
  if(/^text-(display|headline|title|body|label|mono)-(lg|md|sm)/.test(x)||/^text-(xs|sm|base|lg|[2-9]?xl|\[\d)/.test(x))return 'size';
  if(/^text-(center|left|right)$/.test(x))return 'align';
  if(x.startsWith('text-'))return 'color';
  if(/^font-(display|headline|title|body|label|mono)$/.test(x))return 'family';
  if(x.startsWith('font-'))return 'weight';
  return x.split('-')[0]};
const isIcon=e=>e.classList&&e.classList.contains('material-symbols-outlined');
const textOnly=e=>e.childNodes.every(c=>c.nodeType===3||c.nodeType===8||(INLINE.has(c.rawTagName)&&!isIcon(c)&&!/\b(flex|block|w-|h-)/.test(c.getAttribute('class')||'')&&textOnly(c)));
function walk(n,inh,d){
  const pad='  '.repeat(d);
  if(n.nodeType===3){const t=dec(n.rawText).replace(/\s+/g,' ').trim();return t?`${pad}<Text${cn([...inh])}>${lit(t)}</Text>\n`:''}
  if(n.nodeType!==1)return '';
  const tag=n.rawTagName;if(['script','style','link','meta'].includes(tag))return '';
  let cs=classes(n);const hidden=n.hasAttribute('hidden')||cs.includes('hidden');cs=cs.filter(c=>c!=='hidden');
  const own=cs.filter(c=>TEXT.test(c)),set=new Set(own.map(cat));const next=[...inh.filter(c=>!set.has(cat(c))&&!(set.has('color')&&cat(c)==='color')),...own];
  let out;
  if(isIcon(n)){let name=n.text.trim().replace(/_/g,'-');if(!(name in glyphs)){missing.add(name);name='help-outline'}
    out=`${pad}<MaterialIcons name="${name}" size={20}${cn(next.filter(c=>c!=='material-symbols-outlined'))} />\n`}
  else if(tag==='svg')out=`${pad}{/* TODO: port SVG with react-native-svg (see source HTML) */}\n`;
  else if(tag==='img')out=`${pad}<Image source={{ uri: ${JSON.stringify(n.getAttribute('src')||'')} }} accessibilityLabel=${lit(dec(n.getAttribute('alt')||''))}${cn(cs)} />\n`;
  else if(tag==='input'||tag==='textarea')out=`${pad}<TextInput placeholder=${lit(dec(n.getAttribute('placeholder')||''))} defaultValue=${lit(dec(n.getAttribute('value')||''))}${n.getAttribute('type')==='password'?' secureTextEntry':''}${cn(cs)} />\n`;
  else{
    const press=tag==='button'||tag==='a';
    if(cs.includes('grid'))cs=['flex-row','flex-wrap',...cs.filter(c=>c!=='grid')]; 
    else if((cs.includes('flex')||cs.includes('inline-flex'))&&!cs.includes('flex-col'))cs.unshift('flex-row');
    cs=cs.filter(c=>c!=='inline-flex'&&c!=='block'&&c!=='inline-block');
    const box=cs.filter(c=>!TEXT.test(c)),to=n.getAttribute('href');
    const route=to&&to.match(/([\w-]+)\/[\w-]+\.html/);
    const attrs=press?`${route?` onPress={() => router.push('/${route[1].toLowerCase()}')}`:''}${n.getAttribute('aria-label')?` accessibilityLabel=${lit(dec(n.getAttribute('aria-label')))}`:''}`:'';
    if(textOnly(n)&&n.text.trim()){const t=lit(dec(n.text).replace(/\s+/g,' ').trim());
      out=press?`${pad}<Pressable${attrs}${cn(box)}>\n${pad}  <Text${cn(next)}>${t}</Text>\n${pad}</Pressable>\n`:`${pad}<Text${cn([...box,...next])}>${t}</Text>\n`}
    else{const C=press?'Pressable':'View',kids=n.childNodes.map(c=>walk(c,next,d+1)).join('');
      out=kids?`${pad}<${C}${attrs}${cn(box)}>\n${kids}${pad}</${C}>\n`:`${pad}<${C}${attrs}${cn(box)} />\n`}
  }
  return hidden&&out?`${pad}{false && ( // hidden state in the design: wire to real state\n${out}${pad})}\n`:out;
}
fs.mkdirSync(O,{recursive:true});
for(const s of fs.readdirSync(S)){const f=path.join(S,s,'code.html');if(!fs.existsSync(f))continue;
  const body=parse(fs.readFileSync(f,'utf8'),{comment:false}).querySelector('body');
  const jsx=walk(body,[],3);
  const name=s.split('_').map(w=>w[0].toUpperCase()+w.slice(1)).join('')+'Screen';
  fs.writeFileSync(path.join(O,s+'.tsx'),`// DRAFT converted from ${s}/code.html. Match reference/${s}.png.\nimport { View, Text, Pressable, TextInput, Image, ScrollView } from 'react-native';\nimport { MaterialIcons } from '@expo/vector-icons';\nimport { router } from 'expo-router';\n\nexport default function ${name}() {\n  return (\n    <ScrollView contentContainerClassName="grow">\n${jsx}    </ScrollView>\n  );\n}\n`)}
console.log('icons without a match:',[...missing].join(', ')||'none');
