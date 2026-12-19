// 第三步：写交互预览（裸山 / 铺路 / 只建忠义堂 / 全景，单层开关），清掉已挪进「地面」的旧路段
const fs=require('fs'),dir=process.env.OUT+'/'
const data=JSON.parse(fs.readFileSync(dir+'layout.json','utf8'))
const header=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>水泊梁山 · 大聚义</title>
<style>body{margin:0;background:#242522;color:#eee6d2;font:16px system-ui}header{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:12px}button,select{padding:6px 10px;color:inherit;background:#383b32;border:1px solid #827761;border-radius:5px;font:inherit}button{cursor:pointer}main{position:relative;max-width:${data.width}px;margin:auto}img{position:absolute;width:100%;display:block}img:first-child{position:relative}img[hidden]{display:none}</style>
<header><b>水泊梁山</b><button>裸山</button><button>铺路</button><button>只建忠义堂</button><button>全景</button><select aria-label="选择单层"></select><label><input type="checkbox" checked>显示所选层</label></header>
<main><img src="裸山.png"></main>
<script>
`
fs.writeFileSync(dir+'分层预览.html',header+'const {width,height,layers}='+JSON.stringify(data)+`
const select=document.querySelector('select'),toggle=document.querySelector('input')
const images=layers.map(({file,x,y,width:w,height:h,with:parent})=>{
 const el=new Image()
 el.src=file
 Object.assign(el.style,{left:x/width*100+'%',top:y/height*100+'%',width:w/width*100+'%',height:h/height*100+'%'})
 document.querySelector('main').append(el)
 if(!parent)select.add(new Option(file.slice(0,-4),file))
 return {el,key:parent||file}
})
select.value='建筑/忠义堂.png'
select.onchange=()=>toggle.checked=!images.find(item=>item.key===select.value).el.hidden
toggle.onchange=()=>images.filter(item=>item.key===select.value).forEach(({el})=>el.hidden=!toggle.checked)
document.querySelectorAll('button').forEach((btn,n)=>btn.onclick=()=>{
 images.forEach(({el,key})=>el.hidden=!(n===3||n===2&&key==='建筑/忠义堂.png'||n===1&&key.startsWith('道路/')))
 select.onchange()
})
document.querySelector('button').click()
</script>`)
for(const f of ['堂前校场','雁台石阶','中轴石阶','二坡台地'])fs.rmSync(dir+'道路/'+f+'.png',{force:true})
const missing=data.layers.filter(l=>!fs.existsSync(dir+l.file))
if(missing.length)throw new Error('缺图层 '+missing.map(l=>l.file))
