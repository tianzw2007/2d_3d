"""把扫描版机械制图教材拆分成带中文 OCR 文字层的知识库 PDF。"""

from __future__ import annotations

import argparse
import io
import json
import multiprocessing as mp
import os
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image
from pypdf import PdfReader, PdfWriter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.pdfgen import canvas


SOURCE = Path(r"D:\Google\机械制图 机类、近机类（第四版） (冯娟，杨惠英，王玉坤) (z-library.sk, 1lib.sk, z-lib.sk).pdf")
ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "output" / "pdf"
CACHE_DIR = ROOT / "tmp" / "pdfs" / "textbook-ocr-cache"

SECTIONS = [
    ("01_制图基础与投影法.pdf", 10, 25, "制图基础与投影法", "绪论、第1章：制图国家标准、绘图工具、几何作图与投影基础"),
    ("02_点线面投影与投影变换.pdf", 26, 67, "点线面投影与投影变换", "第2—3章：点、直线、平面的投影及投影变换"),
    ("03_基本体截切与相贯.pdf", 68, 111, "基本体截切与相贯", "第4—6章：基本体、截切体与相贯体"),
    ("04_组合体与机件表达.pdf", 112, 161, "组合体与机件表达", "第7—8章：组合体读图、画图及机件常用表达方法"),
    ("05_轴测图与尺寸标注.pdf", 162, 193, "轴测图与尺寸标注", "第9—10章：轴测图及尺寸标注"),
    ("06_螺纹与标准件.pdf", 194, 231, "螺纹与标准件", "第11—12章：螺纹、螺纹紧固件与常用标准件"),
    ("07_零件图与技术要求.pdf", 232, 274, "零件图与技术要求", "第13—14章：零件图、表面结构与技术要求"),
    ("08_装配图.pdf", 275, 298, "装配图", "第15章：装配图的表达、标注、阅读与拆画"),
    ("09_制图技能与CAD建模.pdf", 299, 340, "制图技能与CAD建模", "第4篇导读及第16—18章：徒手绘图、计算机绘图与三维建模"),
    ("10_常用机械数据附录.pdf", 341, 361, "常用机械数据附录", "附录与参考文献：常用机械制图数据和标准资料"),
]

_reader: PdfReader | None = None
_ocr: Any = None


def init_worker() -> None:
    global _reader, _ocr
    from rapidocr_onnxruntime import RapidOCR

    _reader = PdfReader(str(SOURCE), strict=False)
    _ocr = RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)


def largest_page_image(page: Any) -> Image.Image:
    images = list(page.images)
    if not images:
        raise ValueError("页面中没有可供 OCR 的图像")
    image_file = max(images, key=lambda item: len(item.data))
    image = Image.open(io.BytesIO(image_file.data)).convert("RGB")
    # 教材正文在 1000 像素长边下仍可稳定识别，同时可显著降低 352 页 OCR 耗时。
    max_edge = 1000
    if max(image.size) > max_edge:
        scale = max_edge / max(image.size)
        image = image.resize(
            (max(1, round(image.width * scale)), max(1, round(image.height * scale))),
            Image.Resampling.LANCZOS,
        )
    return image


def ocr_page(page_number: int) -> tuple[int, dict[str, Any]]:
    assert _reader is not None and _ocr is not None
    cache_path = CACHE_DIR / f"page-{page_number:03d}.json"
    if cache_path.exists():
        return page_number, json.loads(cache_path.read_text(encoding="utf-8"))

    image = largest_page_image(_reader.pages[page_number - 1])
    result, _ = _ocr(np.asarray(image), use_cls=False)
    lines = []
    for item in result or []:
        box, text, confidence = item
        cleaned = " ".join(str(text).split()).strip()
        if cleaned and float(confidence) >= 0.45:
            lines.append({
                "box": [[float(x), float(y)] for x, y in box],
                "text": cleaned,
                "confidence": round(float(confidence), 4),
            })
    payload = {"width": image.width, "height": image.height, "lines": lines}
    temp_path = cache_path.with_suffix(".tmp")
    temp_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    temp_path.replace(cache_path)
    return page_number, payload


def add_invisible_text(page: Any, payload: dict[str, Any]) -> None:
    page_width = float(page.mediabox.width)
    page_height = float(page.mediabox.height)
    image_width = max(1.0, float(payload["width"]))
    image_height = max(1.0, float(payload["height"]))

    stream = io.BytesIO()
    overlay_canvas = canvas.Canvas(stream, pagesize=(page_width, page_height), pageCompression=1)
    text_object = overlay_canvas.beginText()
    text_object.setTextRenderMode(3)

    for line in payload["lines"]:
        box = line["box"]
        xs = [point[0] for point in box]
        ys = [point[1] for point in box]
        x = min(xs) / image_width * page_width
        y = page_height - max(ys) / image_height * page_height
        box_height = (max(ys) - min(ys)) / image_height * page_height
        font_size = max(4.0, min(24.0, box_height * 0.88))
        text_object.setTextOrigin(x, y)
        text_object.setFont("STSong-Light", font_size)
        text_object.textOut(line["text"])

    overlay_canvas.drawText(text_object)
    overlay_canvas.save()
    stream.seek(0)
    overlay_page = PdfReader(stream).pages[0]
    page.merge_page(overlay_page, over=True)


def build_outputs() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    pdfmetrics.registerFont(UnicodeCIDFont("STSong-Light"))

    required_pages = list(range(SECTIONS[0][1], SECTIONS[-1][2] + 1))
    cached = sum((CACHE_DIR / f"page-{page:03d}.json").exists() for page in required_pages)
    print(f"OCR 页面：{len(required_pages)}；已有缓存：{cached}", flush=True)

    uncached = [page for page in required_pages if not (CACHE_DIR / f"page-{page:03d}.json").exists()]
    if uncached:
        # 每个实例限制为两个推理线程，两个进程并行处理页面。
        workers = 2
        completed = 0
        with mp.get_context("spawn").Pool(workers, initializer=init_worker) as pool:
            for page_number, _payload in pool.imap_unordered(ocr_page, uncached, chunksize=1):
                completed += 1
                if completed == 1 or completed % 10 == 0 or completed == len(uncached):
                    print(f"OCR 进度：{completed}/{len(uncached)}（刚完成 PDF 第 {page_number} 页）", flush=True)

    reader = PdfReader(str(SOURCE), strict=False)
    for filename, start_page, end_page, title, subject in SECTIONS:
        writer = PdfWriter()
        text_characters = 0
        for page_number in range(start_page, end_page + 1):
            page = reader.pages[page_number - 1]
            payload = json.loads((CACHE_DIR / f"page-{page_number:03d}.json").read_text(encoding="utf-8"))
            text_characters += sum(len(line["text"]) for line in payload["lines"])
            add_invisible_text(page, payload)
            writer.add_page(page)
        writer.add_metadata({
            "/Title": title,
            "/Subject": subject,
            "/Author": "冯娟、杨惠英、王玉坤",
            "/Keywords": "机械制图,工程制图,知识库,OCR",
            "/Creator": "启真问智教材知识库整理",
        })
        output_path = OUTPUT_DIR / filename
        with output_path.open("wb") as output_file:
            writer.write(output_file)
        print(
            f"已生成：{filename}（{end_page - start_page + 1} 页，OCR 字符 {text_characters}）",
            flush=True,
        )

    manifest = [
        "# Coze 知识库上传清单",
        "",
        "这 10 份 PDF 已按主题拆分，并保留原扫描页面、叠加可检索中文 OCR 文字层。建议全部上传到同一个知识库。",
        "",
    ]
    for filename, start_page, end_page, title, subject in SECTIONS:
        manifest.append(f"- `{filename}`：{title}；原 PDF 第 {start_page}—{end_page} 页；{subject}")
    manifest.extend([
        "",
        "知识库建议：分段长度约 600—900 字，重叠 100—150 字；召回 4—6 段；回答时要求引用知识库且资料不足时明确说明。",
        "",
        "说明：OCR 文字用于检索，教材原扫描图像未被重绘；公式、复杂图号和表格仍应结合原页面核对。",
    ])
    (OUTPUT_DIR / "README_Coze知识库上传说明.md").write_text("\n".join(manifest), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.parse_args()
    if not SOURCE.exists():
        raise FileNotFoundError(SOURCE)
    build_outputs()


if __name__ == "__main__":
    mp.freeze_support()
    try:
        main()
    except Exception as exc:
        print(f"构建失败：{exc}", file=sys.stderr, flush=True)
        raise
