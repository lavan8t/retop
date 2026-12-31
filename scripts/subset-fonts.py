#!/usr/bin/env python3
"""
Subset Material Symbols Rounded (and Times New Roman Bold) into dist/fonts/
without touching the lossless source fonts in public/fonts/.
"""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
PUBLIC_FONTS = ROOT / "public" / "fonts"
DIST_FONTS = ROOT / "dist" / "fonts"

# Collect every literal token in non-test src/ files; intersecting with the
# font's GSUB ligature table ensures zero missed icons (including ternaries).
TOKEN_RE = re.compile(r"""['"`]([a-z][a-z0-9_]{1,40})['"`]""")
HTML_ICON_RE = re.compile(r""">\s*([a-z][a-z0-9_]{1,40})\s*<""")
EXTRA_ICON_NAMES = {
    "home",
    "search",
    "close",
    "menu",
    "menu_open",
    "check",
    "check_circle",
    "warning",
    "error",
    "info",
    "refresh",
    "download",
    "upload",
    "expand_more",
    "chevron_right",
    "arrow_back",
    "arrow_upward",
    "arrow_downward",
    "settings",
    "logout",
    "person",
    "account_circle",
    "star",
    "delete",
    "edit",
    "link",
    "language",
    "description",
    "menu_book",
    "swap_vert",
    "checklist",
    "apps",
    "query_stats",
    "analytics",
    "workspace_premium",
    "school",
    "schedule",
    "calendar_month",
    "person_raised_hand",
    "assignment",
    "book_4",
    "grading",
    "bar_chart_4_bars",
    "fingerprint",
    "history_edu",
    "dark_mode",
    "directions_walk",
    "receipt_long",
    "event",
    "co_present",
}


def collect_candidate_tokens() -> set[str]:
    tokens = set(EXTRA_ICON_NAMES)
    for path in SRC_DIR.rglob("*"):
        if path.suffix not in {".ts", ".tsx", ".css"}:
            continue
        if "__tests__" in path.parts or ".test." in path.name:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except Exception:
            continue
        for match in TOKEN_RE.finditer(text):
            tokens.add(match.group(1))
        for match in HTML_ICON_RE.finditer(text):
            tokens.add(match.group(1))
    return tokens


def prune_ligatures(font: TTFont, matched: set[str], inv_cmap: dict[str, str]) -> None:
    """Drop GSUB ligatures not in `matched` before subset closure runs."""
    for lookup in font["GSUB"].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            target = getattr(sub, "ExtSubTable", sub)
            if not hasattr(target, "ligatures"):
                continue
            new_ligs = {}
            for first_glyph, ligs in target.ligatures.items():
                first_ch = inv_cmap.get(first_glyph)
                kept = []
                for lig in ligs:
                    if first_ch and all(g in inv_cmap for g in lig.Component):
                        name = first_ch + "".join(inv_cmap[g] for g in lig.Component)
                        if name not in matched:
                            continue
                    kept.append(lig)
                if kept:
                    new_ligs[first_glyph] = kept
            target.ligatures = new_ligs


def extract_ligature_glyphs(font: TTFont, wanted: set[str]) -> tuple[set[str], set[str]]:
    """Return (matched_names, target_glyph_names) from GSUB Type 4 ligatures."""
    cmap = font.getBestCmap()
    inv_cmap: dict[str, str] = {}
    for cp, gname in cmap.items():
        if 32 <= cp < 127:
            inv_cmap[gname] = chr(cp)

    matched_names: set[str] = set()
    glyphs: set[str] = set()
    gsub = font["GSUB"].table
    for lookup in gsub.LookupList.Lookup:
        for sub in lookup.SubTable:
            target = getattr(sub, "ExtSubTable", sub)
            if not hasattr(target, "ligatures"):
                continue
            for first_glyph, ligs in target.ligatures.items():
                first_ch = inv_cmap.get(first_glyph)
                if not first_ch:
                    continue
                for lig in ligs:
                    rest = [inv_cmap.get(g) for g in lig.Component]
                    if any(r is None for r in rest):
                        continue
                    name = first_ch + "".join(rest)  # type: ignore[arg-type]
                    if name in wanted:
                        matched_names.add(name)
                        glyphs.add(lig.LigGlyph)
    # Also include SingleSubst targets for FILL=0 / FILL=1 alternates.
    changed = True
    while changed:
        changed = False
        for lookup in gsub.LookupList.Lookup:
            for sub in lookup.SubTable:
                target = getattr(sub, "ExtSubTable", sub)
                mapping = getattr(target, "mapping", None)
                if not mapping:
                    continue
                for src_g, dst_g in mapping.items():
                    if src_g in glyphs and dst_g not in glyphs:
                        glyphs.add(dst_g)
                        changed = True
    return matched_names, glyphs


def subset_material_symbols(src: Path, dst: Path) -> None:
    font = TTFont(src)
    cmap = font.getBestCmap()
    inv_cmap = {gname: chr(cp) for cp, gname in cmap.items() if 32 <= cp < 127}
    tokens = collect_candidate_tokens()
    matched, lig_glyphs = extract_ligature_glyphs(font, tokens)
    if not lig_glyphs:
        raise RuntimeError("No Material Symbols ligatures matched src/ tokens")

    # Prune GSUB ligatures BEFORE subsetting so ASCII closure only pulls matched icons.
    prune_ligatures(font, matched, inv_cmap)

    options = subset.Options()
    # Keep rclt/rlig (and FeatureVariations) so FILL=0/1 alternates stay intact.
    options.layout_features = ["*"]
    options.name_IDs = [0, 1, 2, 4, 6]
    options.desubroutinize = False
    options.flavor = "woff2"
    options.retain_gids = False
    options.notdef_outline = False

    # Keep ASCII letter/digit/underscore codepoints so GSUB ligatures match.
    ascii_chars = "abcdefghijklmnopqrstuvwxyz0123456789_"
    unicodes = [ord(c) for c in ascii_chars]

    # Subset first (before instancer) to avoid gvar LazyDict KeyErrors in fontTools.
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(glyphs=sorted(lig_glyphs), unicodes=unicodes)
    subsetter.subset(font)

    # Keep only FILL variation (0..1) and pin wght=700, GRAD=0, opsz=40
    # to match src/styles/fonts.css and src/utils/mtrlSetup.ts.
    font = instancer.instantiateVariableFont(
        font,
        {"FILL": (0, 1), "wght": 700, "GRAD": 0, "opsz": 40},
        inplace=False,
    )
    font.flavor = "woff2"

    font.save(dst)
    print(
        f"  subset material-symbols-rounded.woff2: {len(matched)} icons, "
        f"{len(font.getGlyphOrder())} glyphs, "
        f"{src.stat().st_size // 1024} KB -> {dst.stat().st_size // 1024} KB"
    )


def subset_gsf(src: Path, dst: Path) -> None:
    """Narrow Google Sans Flex to the variation ranges actually used in CSS."""
    font = TTFont(src)
    # Keep wght 400-900, wdth 70-151 (HomeRows uses 70, expanded uses 125, login uses 151),
    # GRAD 0-100, and slnt -10-0; pin unused opsz axis to default 18.
    font = instancer.instantiateVariableFont(
        font,
        {"wght": (400, 900), "wdth": (70, 151), "GRAD": (0, 100), "slnt": (-10, 0), "opsz": 18},
        inplace=False,
    )
    font.flavor = "woff2"
    font.save(dst)
    print(
        f"  subset {dst.name}: "
        f"{src.stat().st_size // 1024} KB -> {dst.stat().st_size // 1024} KB"
    )


def subset_times_face(src: Path, dst: Path) -> None:
    font = TTFont(src)
    options = subset.Options()
    options.layout_features = ["kern", "liga"]
    options.name_IDs = [0, 1, 2, 4, 6]
    options.flavor = "woff2"
    # Printable ASCII plus common typographic punctuation used in ID cards / headers.
    text = "".join(chr(c) for c in range(32, 127)) + "\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u00b7\u2026\u00a0"
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    font.save(dst)
    print(
        f"  subset {dst.name}: "
        f"{src.stat().st_size // 1024} KB -> {dst.stat().st_size // 1024} KB"
    )


def main() -> None:
    DIST_FONTS.mkdir(parents=True, exist_ok=True)
    ms_src = PUBLIC_FONTS / "material-symbols-rounded.woff2"
    ms_dst = DIST_FONTS / "material-symbols-rounded.woff2"
    if ms_src.exists():
        subset_material_symbols(ms_src, ms_dst)

    gsf_src = PUBLIC_FONTS / "gsf.subset.woff2"
    gsf_dst = DIST_FONTS / "gsf.subset.woff2"
    if gsf_src.exists():
        subset_gsf(gsf_src, gsf_dst)

    tnr_bold_src = PUBLIC_FONTS / "times_new_roman_bold.ttf"
    tnr_bold_dst = DIST_FONTS / "times_new_roman_bold.woff2"
    if tnr_bold_src.exists():
        subset_times_face(tnr_bold_src, tnr_bold_dst)
        old_ttf = DIST_FONTS / "times_new_roman_bold.ttf"
        if old_ttf.exists():
            os.remove(old_ttf)

    tnr_reg_src = PUBLIC_FONTS / "times_new_roman_regular.otf"
    tnr_reg_dst = DIST_FONTS / "times_new_roman_regular.woff2"
    if tnr_reg_src.exists():
        subset_times_face(tnr_reg_src, tnr_reg_dst)
        old_otf = DIST_FONTS / "times_new_roman_regular.otf"
        if old_otf.exists():
            os.remove(old_otf)


if __name__ == "__main__":
    main()
