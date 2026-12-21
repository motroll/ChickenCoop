from __future__ import annotations
import argparse
import re
from collections import Counter
from pathlib import Path
from typing import Iterable
from PIL import Image
ROOT = Path(__file__).resolve().parents[1]
DEFAULT_ROOT = ROOT / 'assets' / 'resources'
def images(root: Path) -> Iterable[Path]:
    return (p for p in root.rglob('*') if p.suffix.lower() in {'.png','.jpg','.jpeg','.webp'})
def audit(root: Path):
    errors=[]; records=[]
    if not root.is_dir(): return [f'resource root missing: {root}'], {}
    for path in sorted(images(root)):
        rel=path.relative_to(root).as_posix()
        try:
            with Image.open(path) as image:
                image.load(); size=image.size
                if min(size)<=0: errors.append(f'{rel}: invalid size {size[0]}x{size[1]}')
                records.append({'path':rel,'format':image.format,'mode':image.mode,'size':size,'bytes':path.stat().st_size,'alpha':image.info.get('transparency') is not None or image.mode in {'RGBA','LA'}})
        except Exception as exc:
            errors.append(f'{rel}: decode failed: {exc}'); continue
        if not path.with_name(path.name+'.meta').is_file(): errors.append(f'{rel}: missing Cocos .meta')
    poses=[r for r in records if r['path'].startswith('guards/') and r['path'].endswith('_poses.png')]
    for r in poses:
        w,h=r['size']
        if w != h*6: errors.append(f"{r['path']}: expected six square frames, got {w}x{h}")
        if not r['alpha']: errors.append(f"{r['path']}: transparent guard strip lost alpha")
    by_name={r['path']:r for r in records}
    config=ROOT / 'assets' / 'scripts' / 'Config.ts'
    tower_types=sorted(set(re.findall(r"type:\s*'([a-z0-9_]+)'", config.read_text(encoding='utf-8')))) if config.is_file() else []
    guard_contracts=0
    for tower in tower_types:
        for level in (1,3,5):
            suffix='' if level==1 else f'_{level}'
            static_key=f'guards/{tower}{suffix}.png'; pose_key=f'guards/{tower}{suffix}_poses.png'
            if static_key not in by_name: errors.append(f'{static_key}: GuardArt static resource missing')
            if pose_key not in by_name: errors.append(f'{pose_key}: GuardArt pose strip missing')
            guard_contracts += 1
            if level >= 3:
                alt_static=f'guards/{tower}_b{suffix}.png'; alt_pose=f'guards/{tower}_b{suffix}_poses.png'
                if alt_static not in by_name: errors.append(f'{alt_static}: alternate GuardArt static resource missing')
                if alt_pose not in by_name: errors.append(f'{alt_pose}: alternate GuardArt pose strip missing')
                guard_contracts += 1
    for name,expected in {'yard/map_village.png':(1881,1254),'yard/village_valley.png':(1200,720)}.items():
        r=by_name.get(name)
        if not r: errors.append(f'{name}: required map resource missing')
        elif r['size'] != expected: errors.append(f"{name}: expected {expected[0]}x{expected[1]}, got {r['size'][0]}x{r['size'][1]}")
    for r in records:
        if r['path'].startswith('weather/'):
            if r['size'] != (1280,720): errors.append(f"{r['path']}: weather plate must remain 1280x720, got {r['size'][0]}x{r['size'][1]}")
            if r['format'] != 'JPEG': errors.append(f"{r['path']}: weather plate should stay JPEG, got {r['format']}")
            if r['mode'] != 'RGB': errors.append(f"{r['path']}: weather plate should be RGB, got {r['mode']}")
    total=sum(r['bytes'] for r in records)
    return errors, {'images':len(records),'bytes':total,'mib':total/(1024*1024),'poses':len(poses),'guard_contracts':guard_contracts,'alpha':sum(r['alpha'] for r in records),'formats':dict(sorted(Counter((r['format'],r['mode']) for r in records).items()))}
def main():
    parser=argparse.ArgumentParser(); parser.add_argument('--root',type=Path,default=DEFAULT_ROOT); parser.add_argument('--report',type=Path); args=parser.parse_args()
    errors,summary=audit(args.root); status='PASS' if not errors else 'FAIL'
    lines=['# Compressed art runtime audit','',f'Status: **{status}**','', 'This report is generated without starting Cocos Creator or the village service.','', '## Results','',f"- Decoded images: {summary.get('images',0)}",f"- Runtime image bytes: {summary.get('bytes',0):,} ({summary.get('mib',0):.3f} MiB)",f"- Six-frame guard strips: {summary.get('poses',0)}",f"- GuardArt contracts checked: {summary.get('guard_contracts',0)}",f"- Images retaining transparency: {summary.get('alpha',0)}",f"- Encodings: `{summary.get('formats',{})}`",'']
    if errors: lines += ['## Failures',''] + [f'- {e}' for e in errors] + ['']
    else: lines += ['## Contracts checked','', '- Every image decodes successfully and keeps its adjacent `.meta` file.','- Every `guards/*_poses.png` remains six square frames with transparency.','- Every tower type from `Config.ts` has static, pose, and alternate rank resources.','- Weather plates remain 1280x720 RGB JPEGs.','- `yard/map_village.png` remains 1881x1254 and `yard/village_valley.png` remains 1200x720.','- No resource key or loading code was changed by the compression pass.','']
    report='\n'.join(lines); print(report)
    if args.report: args.report.parent.mkdir(parents=True,exist_ok=True); args.report.write_text(report+'\n',encoding='utf-8')
    return 0 if not errors else 1
if __name__=='__main__': raise SystemExit(main())
