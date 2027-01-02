"""Generate display copies for Pages. Never modify the source or full-view assets."""
from pathlib import Path
from PIL import Image, ImageOps

site = Path(__file__).resolve().parents[1] / '_site'
for group in ('architects', 'projects'):
    original_size = preview_size = count = 0
    for source in sorted((site / 'images' / group).rglob('*')):
        if not source.is_file() or source.suffix.lower() not in {'.jpg', '.jpeg', '.png', '.webp'}:
            continue
        target = site / 'previews' / (source.relative_to(site).as_posix() + '.webp')
        target.parent.mkdir(parents=True, exist_ok=True)
        portrait = group == 'architects'
        linework = any(tag in source.name for tag in ('drawing', 'map', 'diagram'))
        with Image.open(source) as image:
            display = ImageOps.exif_transpose(image)
            limit = 512 if portrait else (576 if linework else 640)
            display.thumbnail((limit, limit), Image.Resampling.LANCZOS)
            display.save(target, format='WEBP', quality=84 if linework else 80, method=4)
        count += 1
        original_size += source.stat().st_size
        preview_size += target.stat().st_size
    print(f'{group}: {count} previews, {original_size} -> {preview_size} bytes')
