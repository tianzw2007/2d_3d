"""生成适合 Coze 照片知识库的机械制图教材整页图文卡片。"""

from __future__ import annotations

import csv
import io
import json
import re
import shutil
from collections import Counter
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader


SOURCE = Path(r"D:\Google\机械制图 机类、近机类（第四版） (冯娟，杨惠英，王玉坤) (z-library.sk, 1lib.sk, z-lib.sk).pdf")
ROOT = Path(__file__).resolve().parents[1]
CACHE_DIR = ROOT / "tmp" / "pdfs" / "textbook-ocr-cache"
OUTPUT_DIR = ROOT / "output" / "机械制图教材图文页库"
FONT_PATH = Path(r"C:\Windows\Fonts\Deng.ttf")

TOPICS = [
    (1, "01_制图基础与投影法", 10, 25, "制图基础与投影法"),
    (2, "02_点线面投影与投影变换", 26, 67, "点线面投影与投影变换"),
    (3, "03_基本体截切与相贯", 68, 111, "基本体、截切与相贯"),
    (4, "04_组合体与机件表达", 112, 161, "组合体与机件表达"),
    (5, "05_轴测图与尺寸标注", 162, 193, "轴测图与尺寸标注"),
    (6, "06_螺纹与标准件", 194, 231, "螺纹与标准件"),
    (7, "07_零件图与技术要求", 232, 274, "零件图与技术要求"),
    (8, "08_装配图", 275, 298, "装配图"),
    (9, "09_制图技能与CAD建模", 299, 340, "制图技能与 CAD 建模"),
]

FIGURE_RE = re.compile(r"图\s*((?:[1-9]|1[0-8]))\s*[-一—]\s*(\d+)")


def load_ocr(pdf_page: int) -> dict[str, Any]:
    path = CACHE_DIR / f"page-{pdf_page:03d}.json"
    return json.loads(path.read_text(encoding="utf-8"))


def page_text(payload: dict[str, Any]) -> str:
    return "\n".join(line["text"].strip() for line in payload["lines"] if line["text"].strip())


def figure_ids(text: str) -> list[str]:
    found = {(int(chapter), int(number)) for chapter, number in FIGURE_RE.findall(text)}
    return [f"图{chapter}-{number}" for chapter, number in sorted(found)]


def figure_captions(payload: dict[str, Any]) -> list[str]:
    captions: list[str] = []
    for line in payload["lines"]:
        text = " ".join(line["text"].split()).strip()
        if FIGURE_RE.search(text) and text not in captions:
            captions.append(text)
    return captions


def topic_for_page(pdf_page: int) -> tuple[int, str, int, int, str]:
    for topic in TOPICS:
        if topic[2] <= pdf_page <= topic[3]:
            return topic
    raise ValueError(f"PDF 第 {pdf_page} 页不属于图文页库主题范围")


def largest_page_image(page: Any) -> Image.Image:
    images = list(page.images)
    if not images:
        raise ValueError("页面中没有扫描图像")
    image_file = max(images, key=lambda item: len(item.data))
    return Image.open(io.BytesIO(image_file.data)).convert("RGB")


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_width: int) -> list[str]:
    lines: list[str] = []
    current = ""
    for char in text:
        candidate = current + char
        if current and draw.textlength(candidate, font=font) > max_width:
            lines.append(current)
            current = char
        else:
            current = candidate
    if current:
        lines.append(current)
    return lines[:2]


def make_card(
    source_image: Image.Image,
    topic_name: str,
    printed_page: int,
    pdf_page: int,
    figures: list[str],
    captions: list[str],
) -> Image.Image:
    max_page_edge = 1800
    if max(source_image.size) > max_page_edge:
        scale = max_page_edge / max(source_image.size)
        source_image = source_image.resize(
            (round(source_image.width * scale), round(source_image.height * scale)),
            Image.Resampling.LANCZOS,
        )

    header_height = 142
    card = Image.new("RGB", (source_image.width, source_image.height + header_height), "white")
    card.paste(source_image, (0, header_height))
    draw = ImageDraw.Draw(card)
    title_font = ImageFont.truetype(str(FONT_PATH), 34)
    meta_font = ImageFont.truetype(str(FONT_PATH), 24)
    rule_color = (37, 99, 235)

    draw.rectangle((0, 0, card.width, 8), fill=rule_color)
    draw.text((30, 20), topic_name, fill=(15, 23, 42), font=title_font)
    meta = f"教材第 {printed_page} 页  |  PDF 第 {pdf_page} 页  |  {'、'.join(figures)}"
    draw.text((30, 65), meta, fill=(51, 65, 85), font=meta_font)
    caption_text = "；".join(captions)
    if caption_text:
        caption_lines = wrap_text(draw, caption_text, meta_font, card.width - 60)
        caption_line = caption_lines[0]
        if len(caption_lines) > 1:
            caption_line += "…"
        draw.text((30, 101), caption_line, fill=(71, 85, 105), font=meta_font)
    draw.line((0, header_height - 2, card.width, header_height - 2), fill=(203, 213, 225), width=2)
    return card


def main() -> None:
    if not SOURCE.exists():
        raise FileNotFoundError(SOURCE)
    if not FONT_PATH.exists():
        raise FileNotFoundError(FONT_PATH)
    if not CACHE_DIR.exists():
        raise FileNotFoundError(CACHE_DIR)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for _, folder, *_rest in TOPICS:
        (OUTPUT_DIR / folder).mkdir(parents=True, exist_ok=True)

    reader = PdfReader(str(SOURCE), strict=False)
    records: list[dict[str, Any]] = []

    for pdf_page in range(10, 341):
        payload = load_ocr(pdf_page)
        text = page_text(payload)
        figures = figure_ids(text)
        if not figures:
            continue

        topic_no, folder, _start, _end, topic_name = topic_for_page(pdf_page)
        printed_page = pdf_page - 9
        captions = figure_captions(payload)
        page_chapters = [int(match.group(1)) for match in FIGURE_RE.finditer(text)]
        chapter = Counter(page_chapters).most_common(1)[0][0] if page_chapters else topic_no
        filename = f"C{chapter:02d}_教材P{printed_page:03d}_PDFP{pdf_page:03d}.jpg"
        relative_path = Path(folder) / filename
        output_path = OUTPUT_DIR / relative_path

        image = largest_page_image(reader.pages[pdf_page - 1])
        card = make_card(image, topic_name, printed_page, pdf_page, figures, captions)
        card.save(output_path, "JPEG", quality=88, optimize=True, progressive=True, subsampling=1)

        previous_text = page_text(load_ocr(pdf_page - 1)) if pdf_page > 10 else ""
        next_text = page_text(load_ocr(pdf_page + 1)) if pdf_page < 361 else ""
        record = {
            "id": f"textbook_p{printed_page:03d}",
            "image_file": relative_path.as_posix(),
            "topic": topic_name,
            "chapter": chapter,
            "printed_page": printed_page,
            "pdf_page": pdf_page,
            "figure_ids": figures,
            "figure_captions": captions,
            "ocr_text": text,
            "context_previous": previous_text,
            "context_next": next_text,
            "retrieval_text": "\n".join([
                f"机械制图教材第{printed_page}页，PDF第{pdf_page}页。",
                f"主题：{topic_name}。",
                f"图号：{'、'.join(figures)}。",
                f"图注：{'；'.join(captions)}。" if captions else "",
                text,
            ]).strip(),
        }
        records.append(record)
        if len(records) == 1 or len(records) % 25 == 0:
            print(f"生成进度：{len(records)} 张；刚完成教材第 {printed_page} 页", flush=True)

    jsonl_path = OUTPUT_DIR / "metadata.jsonl"
    with jsonl_path.open("w", encoding="utf-8") as stream:
        for record in records:
            stream.write(json.dumps(record, ensure_ascii=False) + "\n")

    csv_path = OUTPUT_DIR / "metadata.csv"
    with csv_path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(
            stream,
            fieldnames=[
                "id", "image_file", "topic", "chapter", "printed_page", "pdf_page",
                "figure_ids", "figure_captions", "ocr_text",
            ],
        )
        writer.writeheader()
        for record in records:
            writer.writerow({
                **{key: record[key] for key in writer.fieldnames},
                "figure_ids": " | ".join(record["figure_ids"]),
                "figure_captions": " | ".join(record["figure_captions"]),
            })

    topic_counts = Counter(record["topic"] for record in records)
    readme = [
        "# 机械制图教材图文页库 - Coze 上传说明",
        "",
        f"共 {len(records)} 张整页图文卡片。每张卡片保留教材原页的图例与上下文，并在顶部增加主题、教材页码、PDF 页码和图号。",
        "",
        "## 推荐上传方式",
        "",
        "1. 在 Coze 智能体的“知识 - 照片”区域新建“机械制图教材图文页库”。",
        "2. 按本目录下的 9 个主题文件夹分批上传，每批建议不超过 50 张。",
        "3. 图片描述可先使用 Coze 自动描述；需要精确页码映射时，以 metadata.csv 或 metadata.jsonl 为准。",
        "4. 保留原来的 PDF 文字知识库。文字库用于召回概念与页码，照片库用于查看对应页面的图形和上下文。",
        "5. 工作流中先检索文字库，再根据教材页码或图号调用照片库，最后交给视觉模型综合回答。",
        "",
        "## 文件夹统计",
        "",
    ]
    for _, folder, _start, _end, topic_name in TOPICS:
        count = topic_counts.get(topic_name, 0)
        readme.append(f"- `{folder}`：{count} 张")
    readme.extend([
        "",
        "## 索引文件",
        "",
        "- metadata.csv：适合人工查看、筛选和核对。",
        "- metadata.jsonl：包含当前页 OCR、前后页上下文和 retrieval_text，适合后续工作流或程序接入。",
        "",
        "说明：自动 OCR 可能对复杂尺寸符号、希腊字母和细小表格产生误识别；回答工程细节时应同时查看页面图片。",
    ])
    (OUTPUT_DIR / "README_Coze图文页库上传说明.md").write_text("\n".join(readme), encoding="utf-8")

    archive_base = OUTPUT_DIR.parent / "机械制图教材图文页库_上传包"
    archive_path = Path(shutil.make_archive(str(archive_base), "zip", OUTPUT_DIR))
    total_size = sum(path.stat().st_size for path in OUTPUT_DIR.rglob("*.jpg"))
    print(
        f"完成：{len(records)} 张，图片总计 {total_size / 1024 / 1024:.1f} MB，压缩包 {archive_path.name}",
        flush=True,
    )


if __name__ == "__main__":
    main()
