// 回拼校验：裸山 + layout.json 里全部图层按次序叠回去，必须和母版一个像素都不差
const fs=require('fs'),{PNG}=require('pngjs')
const out=process.env.OUT+'/'
const read=f=>PNG.sync.read(fs.readFileSync(f))
const master=read(process.env.MASTER),{layers}=JSON.parse(fs.readFileSync(out+'layout.json','utf8'))
const w=master.width,h=master.height,res=read(out+'裸山.png')
for(const l of layers){
 const t=read(out+l.file)
 for(let j=0;j<l.height;j++)for(let i=0;i<l.width;i++){
  const p=((l.y+j)*w+l.x+i)*4,q=(j*l.width+i)*4,a=t.data[q+3]/255
  if(!a)continue
  const b=(1-a)*res.data[p+3]/255
  for(let k=0;k<3;k++)res.data[p+k]=Math.round((t.data[q+k]*a+res.data[p+k]*b)/(a+b))
  res.data[p+3]=Math.round(255*(a+b))
 }
}
let n=0
for(let i=0;i<w*h;i++)for(let k=0;k<3;k++)if(res.data[i*4+k]!==master.data[i*4+k]){n++;break}
console.log(`回拼：${layers.length} 层，${w}×${h}，和母版不同的像素 ${n} 个`)
if(n)process.exit(1)
