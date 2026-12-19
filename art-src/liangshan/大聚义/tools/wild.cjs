// 第二步：裸山换成自然山体，建筑脚下的院地、台基拆成「地面」图层随建筑出现；最后整图回拼，和母版逐像素比对。
const fs=require('fs'),{PNG}=require('pngjs')
const out=process.env.OUT+'/',src=process.env.STAGE+'/'
const read=f=>PNG.sync.read(fs.readFileSync(f))
const save=(file,img)=>fs.writeFileSync(out+file,PNG.sync.write(img))
const old=read(src+'裸山.png'),wild=read(__dirname+'/wild-1586.png')
const data=JSON.parse(fs.readFileSync(src+'layout.json','utf8')),{width:w,height:h}=data
const oldLayers=data.layers
const ground=[],buildings=[],roads=[],sites=[]
const hill=read(src+'裸山.png')
fs.mkdirSync(out+'地面',{recursive:true})
const bind={'堂前校场':'忠义堂','二坡台地':'二坡西前排','雁台石阶':'雁台石基','中轴石阶':'雁台正厅'}
for(const l of oldLayers){
 const name=l.file.split('/')[1].slice(0,-4)
 if(l.file.startsWith('道路/')&&bind[name]){
   fs.copyFileSync(src+l.file,out+'地面/'+name+'.png')
   sites.push({...l,file:'地面/'+name+'.png',with:'建筑/'+bind[name]+'.png'})
 }else if(l.file.startsWith('道路/'))roads.push(l)
 else buildings.push(l)
}
const cover=new Uint8Array(w*h)
for(const l of [...buildings,...sites]){
 if(!l.file.startsWith('建筑/')||/水寨|远岸|南岸|杏黄旗|红旗|兵器架|练武架|寨栅/.test(l.file))continue
 const tile=read(out+l.file)
 const radius=l.file.includes('忠义堂')?48:63
 const pad=l.file==="建筑/忠义堂.png"?110:radius; const x=Math.max(0,l.x-pad),y=Math.max(0,l.y-pad)
 const width=Math.min(w,l.x+l.width+pad)-x,height=Math.min(h,l.y+l.height+pad)-y
 const buf=new PNG({width,height})
 const d=new Float32Array(width*height).fill(1000)
 for(let j=0;j<l.height;j++)for(let i=0;i<l.width;i++)
 if(tile.data[(j*l.width+i)*4+3]>170)d[(j+l.y-y)*width+i+l.x-x]=0
 if(l.file==="建筑/忠义堂.png")for(let j=0;j<height;j++)for(let i=0;i<width;i++)if(Math.hypot((i+x-792)/145,(j+y-446)/60)<1)d[j*width+i]=0
 for(const sign of [1,-1])for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const p=sign===1?j*width+i:d.length-1-j*width-i
  if(i)d[p]=Math.min(d[p],d[p-sign]+1)
  if(j){
   d[p]=Math.min(d[p],d[p-sign*width]+1)
   if(i)d[p]=Math.min(d[p],d[p-sign*(width+1)]+1.414)
   if(i<width-1)d[p]=Math.min(d[p],d[p-sign*(width-1)]+1.414)
  }
 }
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const q=j*width+i,p=(y+j)*w+x+i
  const t=Math.min(1,Math.max(0,(radius-d[q])/22))
  if(!t)continue
  old.data.copy(buf.data,q*4,p*4,p*4+3)
  buf.data[q*4+3]=Math.round(255*t*t*(3-2*t))
  cover[p]=Math.max(cover[p],buf.data[q*4+3])
 }
 const file=l.file.replace('建筑/','地面/')
 save(file,buf)
 ground.push({file,x,y,width,height,with:l.file})
}
for(const [name,cx] of [["西仓前库",610],["东南厅",975]]){
 const x=cx-110,y=395,width=220,height=198,buf=new PNG({width,height})
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
 const p=(y+j)*w+x+i,q=j*width+i,t=Math.max(0,Math.min(1,(1-Math.hypot((i-110)/108,(j-98)/96))*5))
 old.data.copy(buf.data,q*4,p*4,p*4+3);buf.data[q*4+3]=Math.round(255*t);cover[p]=Math.max(cover[p],buf.data[q*4+3])
 }
 const file="地面/侧院-"+name+".png";save(file,buf);ground.push({file,x,y,width,height,with:"建筑/"+name+".png"})
}
for(let i=0;i<w*h;i++){
 let t=0; if(cover[i]===255){for(let j=-10;j<=10;j+=2)for(let k=-10;k<=10;k+=2)if(cover[i+j*w+k]===255)t+=1/121}
 for(let k=0;k<3;k++)hill.data[i*4+k]=Math.round(old.data[i*4+k]*(1-t)+wild.data[i*4+k]*t)
}

const core=ground.map(l=>l.with)
const plaza=sites.find(l=>l.file.includes('校场'))
const slab=read(out+plaza.file)
const segments=[]
const anchors=[
 ['忠义堂',792,436,126,80],['西仓前库',530,447,96,72],['东南厅',1060,461,98,66],
 ['西仓后库',606,394,92,58],['东配殿',980,388,92,65],
 ['山门',789,524,145,42],['西寨栅',638,519,106,50],['东寨栅',936,518,106,50],
 ['堂前西红旗',644,447,59,83],['堂前东红旗',938,448,59,83]
]
for(const [name,cx,cy,rx,ry] of anchors){
 const part=new PNG({width:plaza.width,height:plaza.height})
 for(let j=0;j<plaza.height;j++)for(let i=0;i<plaza.width;i++){
  const p=(j*plaza.width+i)*4
  if(!slab.data[p+3])continue
  const distances=anchors.map(([,x,y,a,b])=>Math.hypot((i+plaza.x-x)/a,(j+plaza.y-y)/b))
  const delta=Math.hypot((i+plaza.x-cx)/rx,(j+plaza.y-cy)/ry)-Math.min(...distances)
  const alpha=Math.min(1,Math.max(0,1.01-delta*3))
  slab.data.copy(part.data,p,p,p+3)
  part.data[p+3]=Math.round(slab.data[p+3]*alpha)
 }
 const file='地面/校场-'+name+'.png'
 save(file,part)
 segments.push({...plaza,file,with:'建筑/'+name+'.png'})
}
fs.unlinkSync(out+plaza.file)
save('裸山.png',hill)
data.layers=[...ground,...oldLayers.flatMap(l=>l.file==="道路/堂前校场.png"?segments:sites.find(s=>s.file===l.file.replace('道路/','地面/'))||l)]
function render(list,base){
 const result=new PNG({width:w,height:h})
 if(base)result.data.set(base.data)
 for(const l of list){
 const tile=read(out+l.file)
 for(let j=0;j<l.height;j++)for(let i=0;i<l.width;i++){
  const p=((l.y+j)*w+l.x+i)*4,q=(j*l.width+i)*4
  const a=tile.data[q+3]/255
  if(!a)continue
  const b=(1-a)*result.data[p+3]/255
  for(let k=0;k<3;k++)result.data[p+k]=Math.round((tile.data[q+k]*a+result.data[p+k]*b)/(a+b))
  result.data[p+3]=Math.round(255*(a+b))
 }
 }
 return result
}
save('道路合图.png',render(roads))
save('通路预览.png',render(roads,hill))
save('忠义堂试建.png',render(data.layers.filter(l=>/建筑\/忠义堂/.test(l.with||l.file)),hill))
const full=render(data.layers,hill)
console.log('compare',Buffer.compare(full.data,read(process.env.MASTER).data),ground.length,roads.length)
save('回拼全景.png',full)
fs.writeFileSync(out+'layout.json',JSON.stringify(data,null,2))
