// 第一步：按 map.txt 的轮廓从母版上切出建筑、舟船、道路，用 fill 补出底下的空地（裸山初稿）。
// 原为 Codex 在 /tmp/ls71 写的脚本，路径改成参数；由 run.sh 调用。
const {PNG}=require('pngjs'),{createCanvas,Path2D}=require('@napi-rs/canvas'),fs=require('fs')
const T=__dirname+'/',dir=process.env.STAGE+'/'
const read=file=>PNG.sync.read(fs.readFileSync(file))
const master=read(process.env.MASTER),fill=read(T+'fill-1586.png')
const {width:w,height:h,data:rgb}=master
const N=w*h
function blank(width=w,height=h){return new PNG({width,height})}
function write(name,png){fs.writeFileSync(dir+name+'.png',PNG.sync.write(png))}
const layers=[],owner=new Uint16Array(N)
let group
for(const line of fs.readFileSync(T+'map.txt','utf8').trim().split('\n')){
 if(line.startsWith('#')){group=line.slice(1);fs.mkdirSync(dir+group,{recursive:true});continue}
 const [name,...args]=line.split(' ')
 const c=createCanvas(w,h).getContext('2d')
 if(args[0].includes(','))c.fill(new Path2D('M'+args.join(' L')+'Z'))
 else{c.lineWidth=+args.shift();c.lineCap='round';c.lineJoin='round';c.stroke(new Path2D(args.join(' ')))}
 const pixels=c.getImageData(0,0,w,h).data
 layers.push({group,name})
 for(let i=0;i<N;i++)if(pixels[i*4+3]>64 && (!owner[i]||layers[owner[i]-1].group===group))owner[i]=layers.length
}
const base=blank(),map=blank(),combined=blank(),roads=blank()
// Include the narrow painted shoulders and gaps between nearby strokes.
const original=owner.slice()
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
 const i=y*w+x
 if(owner[i])continue
 const radius=(y>525&&y<815&&x>600&&x<920)?15:6
 let best=radius*radius+1
 for(let v=Math.max(0,y-radius);v<=Math.min(h-1,y+radius);v++)
 for(let u=Math.max(0,x-radius);u<=Math.min(w-1,x+radius);u++){
  const id=original[v*w+u]
  if(!id)continue
  const d=(v-y)**2+(u-x)**2
  if(d<best){owner[i]=id;best=d}
 }
}
const bounds=layers.map(()=>[w,h,0,0])
const canvas=createCanvas(w,h).getContext('2d')
for(let i=0;i<N;i++){
 const x=i%w,y=Math.floor(i/w),id=owner[i]
 if(id){
 const b=bounds[id-1]
 b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y)
 map.data[i*4+3]=255
 }
}
function blur(pic,amount){
 const tmp=createCanvas(pic.width,pic.height)
 const c=tmp.getContext('2d')
 const data=c.createImageData(pic.width,pic.height)
 data.data.set(pic.data);c.putImageData(data,0,0)
 const dst=createCanvas(pic.width,pic.height).getContext('2d')
 dst.filter='blur('+amount+'px)';dst.drawImage(tmp,0,0)
 return dst.getImageData(0,0,pic.width,pic.height).data
}
const smooth=blur(map,4)
for(let i=0;i<N;i++){
 const a=owner[i]?Math.min(1,Math.max(0,(smooth[4*i+3]-122)/110)):0
 for(let k=0;k<3;k++){
 const j=4*i+k
 base.data[j]=Math.round(rgb[j]*(1-a)+fill.data[j]*a)
 }
 base.data[4*i+3]=255
}
write('裸山',base)
combined.data.set(base.data)
const roadMasks=new Map()
for(const line of fs.readFileSync(T+'map.txt','utf8').split('#道路\n')[1].trim().split('\n')){
 const [name,...args]=line.split(' ')
 const c=createCanvas(w,h).getContext('2d')
 if(args[0].includes(','))c.fill(new Path2D('M'+args.join(' L')+'Z'))
 else{c.lineWidth=+args.shift();c.lineCap='round';c.lineJoin='round';c.stroke(new Path2D(args.join(' ')))}
 const alpha=c.getImageData(0,0,w,h).data
 const b=bounds[layers.findIndex(l=>l.name===name)]
 const mask=new Uint8Array(N)
 for(let i=0;i<N;i++)if(alpha[i*4+3]>64||layers[owner[i]-1]?.name===name){
  const x=i%w,y=Math.floor(i/w)
  mask[i]=1
  b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y)
 }
 roadMasks.set(name,mask)
}
function roadColor(x,y,k,name){
 const sx=736+(x%23),sy=462+(y%17)
 if(name==='二坡台地')return fill.data[(y*w+x)*4+k]
 if(name==='堂前校场')return rgb[4*(sy*w+sx)+k]
 if(name==='金沙滩栈桥')return rgb[4*((856+y%20)*w+777+x%12)+k]
 return Math.round(fill.data[(y*w+x)*4+k]*.12 + [239,207,163][k]*.88 + ((x*37+y*53+x*y)%11)-5)
}

const index=[]
for(const group of ['道路','舟船','建筑'])for(const [j,layer] of layers.entries()){
 if(layer.group!==group)continue
 const [left,top,right,bottom]=bounds[j]
 const x=Math.max(0,left-6),y=Math.max(0,top-6),width=Math.min(w,right+7)-x,height=Math.min(h,bottom+7)-y
 if(width<1||height<1){console.log("empty",layer.name);continue}
 const pic=blank(width,height)
 for(let v=0;v<height;v++)for(let u=0;u<width;u++){
 const i=(y+v)*w+x+u
 if(group==="道路"?roadMasks.get(layer.name)[i]:owner[i]===j+1)pic.data[(v*width+u)*4+3]=255
 }
 const soft=blur(pic,2)
 for(let v=0;v<height;v++)for(let u=0;u<width;u++){
 const i=(y+v)*w+x+u,p=(v*width+u)*4
 if(!owner[i])pic.data[p+3]=soft[p+3]
 if(!pic.data[p+3])continue
 for(let k=0;k<3;k++)pic.data[p+k]=rgb[i*4+k]
 if(group==='道路'){
   if(owner[i]&&layers[owner[i]-1].group!=='道路'){
     for(let k=0;k<3;k++)pic.data[p+k]=roadColor(x+u,y+v,k,layer.name)
   }
   if(pic.data[p+3]>=roads.data[i*4+3])pic.data.copy(roads.data,i*4,p,p+4)
 }
 }
 const file=group+'/'+layer.name
 write(file,pic)
 index.push({file:file+'.png',x,y,width,height})
}
write('道路合图',roads)
fs.writeFileSync(dir+'layout.json',JSON.stringify({width:w,height:h,base:'裸山.png',layers:index},null,2))
for(const {file,x,y,width,height} of index){
 const tile=read(dir+file)
 for(let v=0;v<height;v++)for(let u=0;u<width;u++){
 const p=(v*width+u)*4,a=tile.data[p+3]/255,pos=((y+v)*w+x+u)*4
 for(let k=0;k<3;k++)combined.data[pos+k]=Math.round(combined.data[pos+k]*(1-a)+tile.data[p+k]*a)
 }
}
write('回拼全景',combined)
console.log('different bytes',Buffer.compare(combined.data,rgb),w,h,fill.width,fill.height)
console.log(Object.groupBy(index.map(a=>a.file.split('/')[0]),x=>x)['建筑'].length,index.length)
