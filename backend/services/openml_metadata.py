"""Read column names and column descriptions of an OpenML task without downloading its data.

OpenML has no per-column description field: its feature metadata only holds name, type,
nominal values and missing counts. Column descriptions, when they exist, are written by the
uploader inside the free-text dataset description, in many different layouts. This module
extracts them on a best-effort basis:

1. By name: a line that starts with the column name (``age: ...``, ``1. loc : ...``,
   ``2 - job : ...``, ``on thyroxine:   f, t.``) describes that column.
2. By position: when the description has a numbered attribute list with one item per column
   (``1. Status of existing checking account``), item N describes column N. This covers
   generic or renamed columns (``V1``, ``V2``). It is only used when the numbering agrees
   with every column already found by name.

Anything not found stays ``None`` so the UI can ask the user to fill it in.
"""

import logging
import re
from dataclasses import dataclass

import openml

from schemas.project import OpenMLColumnInfo, OpenMLColumnsResponse

logger = logging.getLogger(__name__)

# Headings that open the attribute list, e.g. "### Attribute information", "* Attribute Information:",
# "Attribute description", "Variable description", "Feature information", "Input variables:".
_SECTION_HEADING = re.compile(
    r"(?:attribute|feature|variable)s?\s+(?:information|description|descriptions|info|list)"
    r"|input\s+variables",
    re.IGNORECASE,
)
# What usually follows the attribute list.
_SECTION_END = re.compile(
    r"^\s*(?:#{1,6}\s|\*\s*relevant\s+papers|relevant\s+papers|citation|references?\s*:)",
    re.IGNORECASE,
)
# "1. text", "1) text", "1 - text", "1: text", "(1) text", "1.  text".
_NUMBERED_ITEM = re.compile(r"^\s*\(?(\d{1,3})\s*(?:[.)]|-(?=\s)|:(?=\s))\s*(.*)$")
# "- text", "* text", "• text", ". . text" (tree layouts).
_BULLET = re.compile(r"^\s*(?:[-*•](?=\s)|(?:\.\s+)+)\s*")
# Separators that clearly end a column name: ":", "-", "–", "(", "=", "%" or a run of spaces.
_STRONG_SEPARATOR = re.compile(r"^(?:\s*[:\-–(=%|]|\s{2,}|\t)")
_MARKDOWN = re.compile(r"\*{1,2}|__|`+")

_MIN_DESCRIPTION_LENGTH = 3


@dataclass
class _Item:
    number: int | None
    text: str
    is_list_item: bool
    indent: int


def _normalize_name(value: str) -> str:
    return re.sub(r"[^0-9a-z]", "", value.lower())


def _clean(text: str) -> str:
    return " ".join(text.split()).strip(" .;:,-–")


def _split_items(text: str) -> list[_Item]:
    """Split text into list items; indented unnumbered lines continue the previous item."""
    items: list[_Item] = []
    for raw_line in text.splitlines():
        line = _MARKDOWN.sub("", raw_line).rstrip()
        if not line.strip():
            continue
        indent = len(line) - len(line.lstrip())
        numbered = _NUMBERED_ITEM.match(line)
        if numbered:
            items.append(_Item(int(numbered.group(1)), numbered.group(2), True, indent))
            continue
        bullet = _BULLET.match(line)
        if items and not bullet and indent > items[-1].indent:
            items[-1].text += " " + line.strip()
            continue
        if bullet:
            items.append(_Item(None, line[bullet.end() :], True, indent))
        else:
            items.append(_Item(None, line.strip(), False, indent))
    return items


def _find_section(description: str) -> str | None:
    heading = _SECTION_HEADING.search(description)
    if not heading:
        return None
    lines = description[heading.end() :].splitlines()
    # The rest of the heading line (e.g. ":") is lines[0]; stop at the next heading.
    kept = [lines[0]] if lines else []
    for line in lines[1:]:
        if _SECTION_END.match(_MARKDOWN.sub("", line)) and not _NUMBERED_ITEM.match(
            line
        ):
            break
        kept.append(line)
    return "\n".join(kept)


def _match_column_name(
    text: str, normalized_columns: list[tuple[str, str]]
) -> tuple[str, str] | None:
    """Return (column, remainder) when text starts with a column name followed by a boundary."""
    stripped = text.lstrip(" '\"")
    for column, normalized in normalized_columns:
        consumed = 0
        position = 0
        while position < len(stripped) and consumed < len(normalized):
            char = stripped[position].lower()
            if char.isalnum():
                if char != normalized[consumed]:
                    break
                consumed += 1
            elif char not in " _-.()'\"[]/":
                break
            position += 1
        if consumed != len(normalized):
            continue
        # Swallow closing characters that belong to the name, e.g. "v(g)" or "'age'".
        while position < len(stripped) and stripped[position] in ")]'\"":
            position += 1
        if position < len(stripped) and stripped[position].isalnum():
            continue
        return column, stripped[position:]
    return None


def _describe_by_name(items: list[_Item], columns: list[str]) -> dict[str, str]:
    # Longest names first so "v(g)" wins over "v" and "TSH measured" over "TSH".
    normalized_columns = sorted(
        (
            (column, _normalize_name(column))
            for column in columns
            if _normalize_name(column)
        ),
        key=lambda pair: len(pair[1]),
        reverse=True,
    )
    found: dict[str, str] = {}
    for item in items:
        match = _match_column_name(item.text, normalized_columns)
        if not match:
            continue
        column, remainder = match
        if column in found:
            continue
        has_strong_separator = (
            bool(_STRONG_SEPARATOR.match(remainder)) or not remainder.strip()
        )
        if not has_strong_separator and not item.is_list_item:
            # Plain prose that happens to start with a column name ("age of the ...").
            continue
        if has_strong_separator:
            description = _clean(remainder.lstrip(" \t:-–(=%|"))
        else:
            # "1. sepal length in cm": the whole item is the description.
            description = _clean(item.text)
        if len(description) >= _MIN_DESCRIPTION_LENGTH and re.search(
            r"[A-Za-z]", description
        ):
            found[column] = description
    return found


def _describe_by_position(items: list[_Item], columns: list[str]) -> dict[str, str]:
    """Map item N of a numbered list starting at 1 to column N."""
    numbered: list[str] = []
    for item in items:
        if item.number is None:
            continue
        if item.number != len(numbered) + 1:
            break
        numbered.append(item.text)
    # One item per column, optionally without the target (often listed apart or last).
    if not numbered or len(numbered) not in (len(columns), len(columns) - 1):
        return {}
    found: dict[str, str] = {}
    for column, text in zip(columns, numbered):
        description = _clean(text)
        if len(description) >= _MIN_DESCRIPTION_LENGTH:
            found[column] = description
    return found


def extract_column_descriptions(
    description: str | None, columns: list[str]
) -> dict[str, str]:
    """Best-effort column descriptions from a free-text OpenML dataset description.

    ``columns`` must be every feature of the dataset in OpenML order (positional matching
    relies on it). Returns only the columns for which a description was found.
    """
    if not description or not columns:
        return {}

    section = _find_section(description)
    # Name matching is safe on the whole text because it needs an exact column name at the
    # start of a line; positional matching only makes sense inside an attribute section.
    by_name = _describe_by_name(_split_items(section or description), columns)
    if section is not None and len(by_name) * 2 < len(columns):
        by_name_whole = _describe_by_name(_split_items(description), columns)
        if len(by_name_whole) > len(by_name):
            by_name = by_name_whole

    if section is None:
        return by_name

    by_position = _describe_by_position(_split_items(section), columns)
    # Trust the numbering only if it agrees with every column found by name.
    conflicts = [
        column
        for column, text in by_name.items()
        if column in by_position and text.lower() not in by_position[column].lower()
    ]
    if conflicts:
        return by_name
    return {**by_position, **by_name}


def get_openml_columns(task_id: int) -> OpenMLColumnsResponse:
    """Columns, target and best-effort descriptions of an OpenML task, from metadata only."""
    task = openml.tasks.get_task(task_id, download_splits=False)
    dataset = openml.datasets.get_dataset(
        task.dataset_id,
        download_data=False,
        download_qualities=False,
        download_features_meta_data=True,
    )

    # Same target as training (services.dataset_loader.load_from_openml).
    label = dataset.default_target_attribute
    all_features = [feature.name for _, feature in sorted(dataset.features.items())]

    excluded = set(_as_list(dataset.ignore_attribute)) | set(
        _as_list(dataset.row_id_attribute)
    )
    columns = [name for name in all_features if name not in excluded]
    if label and label not in columns:
        columns.append(label)

    dataset_description = (dataset.description or "").strip() or None
    descriptions = extract_column_descriptions(dataset_description, all_features)
    logger.info(
        "OpenML task %s: %d of %d column descriptions found",
        task_id,
        len(descriptions),
        len(columns),
    )

    return OpenMLColumnsResponse(
        columns=columns,
        label_column=label,
        columns_info=[
            OpenMLColumnInfo(name=column, description=descriptions.get(column))
            for column in columns
        ],
        dataset_description=dataset_description,
    )


def _as_list(value: str | list[str] | None) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        return [value]
    return list(value)
