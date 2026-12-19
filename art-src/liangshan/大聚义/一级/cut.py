"""能扩建的几处一级时的简陋样子：Codex 在「那处还没建」的画面红框里补画（<地块>/gen<pick>.png），
取红框附近变了的地方抠成 <地块>/layer.png，位置写回 items.json 的 layer。game.py 导出成 <地块>.l0。
用法：python3 cut.py
"""
import importlib.util
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('patchlib', HERE.parent / '补全' / 'cut.py')
lib = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lib)

items = json.loads((HERE / 'items.json').read_text())
for spot, it in items.items():
    if not (HERE / spot / f"gen{it.get('pick', 1)}.png").exists():
        continue
    it['layer'], err = lib.patch(HERE / spot, it)
    it['align'] = round(err, 2)
    print(f'{spot}: 对齐误差 {err:.1f}，图层 {it["layer"]}')
(HERE / 'items.json').write_text(json.dumps(items, ensure_ascii=False, indent=1) + '\n')
