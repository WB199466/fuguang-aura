const fs = require('fs'), vm = require('vm'), path = require('path');
const repo = process.argv[2], demo = process.argv[3];
const ctx = {window:{}}; ctx.window = ctx; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(demo,'js/data.js'),'utf8'), ctx);
const G = ctx.FUGUANG;
const featured = ['tianque-xuanyu','zhusha-zhuang','xuanmao-wangyue'];
const works = G.works.map(w => ({...w, image:'/v2/gallery/'+path.basename(w.image), thumb:'/v2/thumbs/'+path.basename(w.thumb), legacy:w.slug.startsWith('legacy-'), featured:featured.includes(w.slug)}));
fs.writeFileSync(path.join(repo,'data/fuguang/works.json'), JSON.stringify(works,null,2));
fs.writeFileSync(path.join(repo,'data/fuguang/site.json'), JSON.stringify({meta:G.meta, categories:G.categories, devices:G.devices, colors:G.colors, styles:G.styles, collections:G.collections, featured:{main:'tianque-xuanyu', picks:['tianque-xuanyu','zhusha-zhuang','xuanmao-wangyue'], heroDesktop:'tianque-xuanyu', heroPhone:'xuanmao-wangyue'}},null,2));
console.log('wrote', works.length, 'works;', works.filter(w=>w.featured).map(w=>w.slug).join(','));
