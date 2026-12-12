"""Pack reviewed ComfyUI output and hand-authored masks into browser WebP layers."""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter


def regions(size, shapes, blur):
    supersampling = 3
    mask = Image.new("L", tuple(n * supersampling for n in size))
    draw = ImageDraw.Draw(mask)
    for shape in shapes:
        points = [(x * supersampling, y * supersampling) for x, y in shape]
        draw.polygon(points, fill=255)
    mask = mask.resize(size, Image.Resampling.LANCZOS)
    return mask.filter(ImageFilter.GaussianBlur(blur)) if blur else mask


def cutout(source, mask, chroma):
    if not chroma:
        return mask
    rgb = np.asarray(source, dtype=np.float32)
    excess = rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])
    start, end = chroma
    opacity = np.clip((end - excess) / (end - start), 0, 1)
    key = Image.fromarray(np.uint8(opacity * 255))
    return ImageChops.multiply(mask, key)


def pack(source_dir, output_dir, recipe):
    size = tuple(recipe["size"])
    for item in recipe["layers"]:
        source = Image.open(source_dir / item["source"]).convert("RGB")
        if "crop" in item:
            source = source.crop(item["crop"]).resize(size, Image.Resampling.LANCZOS)
        if source.size != size:
            raise ValueError(f"{item['source']}: expected {size}, got {source.size}")
        mask = regions(size, item["alpha"], item.get("feather", 0.5))
        mask = cutout(source, mask, item.get("chroma"))
        if "warm" in item:
            rgb = np.asarray(source, dtype=np.float32)
            warmth = np.minimum(rgb[..., 0], rgb[..., 1]) - rgb[..., 2]
            start, end = item["warm"]
            strength = np.clip((warmth - start) / (end - start), 0, 1)
            mask = ImageChops.multiply(mask, Image.fromarray(np.uint8(strength * 255)))
        path = output_dir / item["file"]
        path.parent.mkdir(parents=True, exist_ok=True)
        if mask.getextrema()[0] != 0 or mask.getextrema()[1] < 224:
            raise ValueError(f"{path.name}: malformed alpha mask")
        luminance = np.asarray(source.convert("L"), dtype=np.float32)
        source.putalpha(mask)
        source.save(path.with_suffix(".webp"), lossless=True, method=6)

        channels = item.get("dye")
        if channels is not None:
            weights = [regions(size, shapes, 0.8) for shapes in channels]
            for channel, (dark, light) in item.get("shadowDye", {}).items():
                strength = np.clip((light - luminance) / (light - dark), 0, 1)
                weights[int(channel)] = ImageChops.multiply(
                    weights[int(channel)], Image.fromarray(np.uint8(strength * 255))
                )
            weights.extend(Image.new("L", size) for _ in range(3 - len(weights)))
            Image.merge("RGB", weights).save(path.with_name(path.name + "-mask.webp"), lossless=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path, help="Directory containing the selected PNG renders")
    parser.add_argument("recipe", type=Path, help="JSON with source crops and layer masks")
    parser.add_argument("output", type=Path, help="Directory for the WebP layers")
    args = parser.parse_args()
    spec = json.loads(args.recipe.read_text(encoding="utf-8"))
    pack(args.sources, args.output, spec)


if __name__ == "__main__":
    main()
