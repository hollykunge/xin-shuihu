"""用本地 ComfyUI 里的 Qwen Image 2.1 出图（不走 Codex），写 out/qwen/<key>.png，再用 apply_qwen.py 导出进游戏。

和 run.py 的分工：run.py 调 Codex，画风和条目在 spec.py；这里是本地 Qwen 出的几组，条目在 qwen_spec.py：
- fb-<好汉 id> / fb-cls-<职业>：好汉战斗全身像（透明底、朝右），以他自己的 hr- 半身像为参考，脸、衣着、兵器对得上；
- sg-<敌人>：敌人战斗立绘（透明底、朝左），照旧图的人物和动作，改成现在的木刻画风；
- bg-<地图>：战斗背景，照 route- 出征图的地点改画；
- ui3-chief：主城左上角的寨主像。
Qwen Image 2.1 的 VAE 直接出带透明通道的图，提示词里说要透明背景即可，不用另外抠图。

用法: python qwen_gen.py [--force] [--seed N] [--steps N] [key 或前缀* ...]
  不写 key 就做 qwen_spec 里全部；已经有 out/qwen/<key>.png 的跳过，加 --force 重做。
需要 ComfyUI 在 http://127.0.0.1:8188 运行（环境变量 COMFY 可改地址），模型同 camp3/qwen_real.py。
"""
import fnmatch
import io
import json
import os
import sys
import time
import urllib.parse
import urllib.request
import uuid

from PIL import Image

from qwen_spec import ITEMS

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out', 'qwen')  # 与 Codex 原图分开放
COMFY = os.environ.get('COMFY', 'http://127.0.0.1:8188')


def http(path, data=None, headers=None):
    req = urllib.request.Request(COMFY + path, data=data, headers=headers or {})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


_uploaded = {}


def upload(path):
    """把参考图传给 ComfyUI；透明图铺在米黄纸色上（参考图只看人物和画风）"""
    if path in _uploaded:
        return _uploaded[path]
    im = Image.open(path)
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
        flat = Image.new('RGBA', im.size, (236, 222, 190, 255))
        flat.alpha_composite(im)
        im = flat
    im = im.convert('RGB')
    im.thumbnail((1024, 1024))
    buf = io.BytesIO()
    im.save(buf, 'PNG')
    name = 'luanshi_ref_' + os.path.basename(path).rsplit('.', 1)[0] + '.png'
    boundary = uuid.uuid4().hex
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n'
            f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\n'
            'Content-Type: image/png\r\n\r\n').encode() + buf.getvalue() + f'\r\n--{boundary}--\r\n'.encode()
    _uploaded[path] = json.loads(http('/upload/image', body, {'Content-Type': f'multipart/form-data; boundary={boundary}'}))['name']
    return _uploaded[path]


def graph(prompt, negative, refs, size, seed, steps, cfg):
    w, h = size
    g = {
        'unet': {'class_type': 'UNETLoader', 'inputs': {'unet_name': 'qwen_image_2.1_int8_convrot.safetensors', 'weight_dtype': 'default'}},
        'cache': {'class_type': 'QwenImage21Cache', 'inputs': {'model': ['unet', 0], 'device': 'auto', 'dtype': 'default'}},
        'clip': {'class_type': 'CLIPLoader', 'inputs': {'clip_name': 'qwen3vl_8b_int8_convrot.safetensors', 'type': 'qwen_image', 'device': 'default'}},
        'vae': {'class_type': 'VAELoader', 'inputs': {'vae_name': 'qwen_image_2.1_vae_bf16.safetensors'}},
        'enc': {'class_type': 'TextEncodeQwenImage21', 'inputs': {
            'clip': ['clip', 0], 'vae': ['vae', 0], 'prompt': prompt, 'negative_prompt': negative, 'resolution': 1024}},
        'lat': {'class_type': 'EmptyLatentImage', 'inputs': {'width': w, 'height': h, 'batch_size': 1}},
        'ks': {'class_type': 'KSampler', 'inputs': {
            'model': ['cache', 0], 'positive': ['enc', 0], 'negative': ['enc', 1], 'latent_image': ['lat', 0],
            'seed': seed, 'steps': steps, 'cfg': cfg, 'sampler_name': 'euler', 'scheduler': 'simple', 'denoise': 1.0}},
        'dec': {'class_type': 'VAEDecode', 'inputs': {'samples': ['ks', 0], 'vae': ['vae', 0]}},
        'save': {'class_type': 'SaveImageAdvanced', 'inputs': {
            'images': ['dec', 0], 'filename_prefix': 'luanshi/qwen',
            'format': 'png', 'format.bit_depth': '8-bit', 'format.input_color_space': 'sRGB', 'format.channels': 'RGBA (4 channels)'}},
    }
    for i, p in enumerate(refs, 1):
        g[f'ref{i}'] = {'class_type': 'LoadImage', 'inputs': {'image': upload(p)}}
        g['enc']['inputs'][f'images.image_{i}'] = [f'ref{i}', 0]
    return g


def run(g):
    pid = json.loads(http('/prompt', json.dumps({'prompt': g, 'client_id': 'luanshi'}).encode(), {'Content-Type': 'application/json'}))['prompt_id']
    while True:
        h = json.loads(http(f'/history/{pid}'))
        if pid in h:
            st = h[pid].get('status', {})
            if st.get('status_str') == 'error':
                raise RuntimeError(json.dumps(st.get('messages'), ensure_ascii=False)[:2000])
            im = h[pid]['outputs']['save']['images'][0]
            q = urllib.parse.urlencode({'filename': im['filename'], 'subfolder': im['subfolder'], 'type': im['type']})
            return Image.open(io.BytesIO(http('/view?' + q)))
        time.sleep(1)


def main():
    args = sys.argv[1:]
    opt = {'--seed': None, '--steps': '30', '--cfg': '1'}
    force, pats, i = '--force' in args, [], 0
    while i < len(args):
        if args[i] in opt:
            opt[args[i]] = args[i + 1]
            i += 2
        elif args[i] == '--force':
            i += 1
        else:
            pats.append(args[i])
            i += 1
    keys = [k for k in ITEMS if not pats or any(fnmatch.fnmatch(k, p) for p in pats)]
    os.makedirs(OUT, exist_ok=True)
    for k in keys:
        dst = os.path.join(OUT, k + '.png')
        if not force and os.path.exists(dst):
            continue
        it = ITEMS[k]
        seed = int(opt['--seed']) if opt['--seed'] is not None else it.get('seed', 7)
        t = time.time()
        try:
            im = run(graph(it['prompt'], it.get('negative', ''), it['refs'], it['size'], seed, int(opt['--steps']), float(opt['--cfg'])))
        except Exception as e:  # 一张失败不影响后面的
            print(k, 'FAILED', e, flush=True)
            continue
        im.save(dst)
        print(k, im.mode, im.size, f'{time.time() - t:.0f}s', flush=True)


if __name__ == '__main__':
    main()
