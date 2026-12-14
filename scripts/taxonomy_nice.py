"""Normalize a NIST NICE CPRT JSON export into source-local graph records."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any


_NON_SEMANTIC_KINDS = {
    "container",
    "document",
    "metadata",
    "opm-code",
    "sort",
}

_KIND_ALIASES = {
    "work_role": "work-role",
    "workrole": "work-role",
    "competency_area": "competency",
    "competencyarea": "competency",
}


def _require_list(payload: dict[str, Any], key: str) -> list[Any]:
    value = payload.get(key)
    if not isinstance(value, list):
        raise ValueError(f"NICE CPRT JSON field {key!r} must be an array")
    return value


def _required_text(record: dict[str, Any], key: str, context: str) -> str:
    value = record.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{context} has no non-empty {key!r}")
    return value.strip()


def _kind_slug(value: str) -> str:
    normalized = value.strip().lower().replace("-", "_").replace(" ", "_")
    normalized = "_".join(part for part in normalized.split("_") if part)
    return _KIND_ALIASES.get(normalized, normalized.replace("_", "-"))


def parse_nice(path: Path) -> tuple[list[dict], list[dict]]:
    """Parse a NICE Framework Components CPRT JSON file.

    Sort/container records and relationships to them are CPRT presentation details and
    are omitted. Official element identifiers and relationship direction are retained.
    Conflicting duplicate records, unknown relationship types, and dangling references
    raise ``ValueError`` rather than producing a partial graph.
    """

    with path.open("r", encoding="utf-8-sig") as source:
        payload = json.load(source)
    if not isinstance(payload, dict):
        raise ValueError("NICE CPRT JSON root must be an object")

    elements = _require_list(payload, "elements")
    relationships = _require_list(payload, "relationships")
    relationship_types = _require_list(payload, "relationship_types")

    known_relationship_types: set[str] = set()
    for index, raw_type in enumerate(relationship_types):
        if not isinstance(raw_type, dict):
            raise ValueError(f"relationship_types[{index}] must be an object")
        identifier = _required_text(
            raw_type, "relationship_identifier", f"relationship_types[{index}]"
        )
        known_relationship_types.add(identifier)

    all_elements: dict[tuple[str, str], str] = {}
    docs_by_id: dict[str, set[str]] = {}
    excluded_ids: set[str] = set()
    nodes_by_id: dict[str, dict[str, str]] = {}

    for index, raw_element in enumerate(elements):
        if not isinstance(raw_element, dict):
            raise ValueError(f"elements[{index}] must be an object")
        context = f"elements[{index}]"
        identifier = _required_text(raw_element, "element_identifier", context)
        document = _required_text(raw_element, "doc_identifier", context)
        raw_kind = _required_text(raw_element, "element_type", context)
        kind = _kind_slug(raw_kind)

        element_key = (document, identifier)
        prior_kind = all_elements.get(element_key)
        if prior_kind is not None and prior_kind != kind:
            raise ValueError(
                f"element {identifier!r} in {document!r} has conflicting kinds: "
                f"{prior_kind!r} and {kind!r}"
            )
        all_elements[element_key] = kind
        docs_by_id.setdefault(identifier, set()).add(document)

        if kind in _NON_SEMANTIC_KINDS:
            excluded_ids.add(identifier)
            continue

        title_value = raw_element.get("title", "")
        text_value = raw_element.get("text", "")
        if not isinstance(title_value, str) or not isinstance(text_value, str):
            raise ValueError(f"{context} title and text must be strings")
        title = title_value.strip()
        text = text_value.strip()
        label = title or text
        if not label:
            raise ValueError(f"semantic element {identifier!r} has no title or text")

        node: dict[str, str] = {"id": identifier, "kind": kind, "label": label}
        if text and text != label:
            node["description"] = text

        prior_node = nodes_by_id.get(identifier)
        if prior_node is not None and prior_node != node:
            documents = ", ".join(sorted(docs_by_id[identifier]))
            raise ValueError(
                f"official ID {identifier!r} has conflicting semantic records "
                f"across documents: {documents}"
            )
        nodes_by_id[identifier] = node

    edges_by_key: dict[tuple[str, str, str], dict[str, str]] = {}
    for index, raw_relationship in enumerate(relationships):
        if not isinstance(raw_relationship, dict):
            raise ValueError(f"relationships[{index}] must be an object")
        context = f"relationships[{index}]"
        from_id = _required_text(raw_relationship, "source_element_identifier", context)
        from_doc = _required_text(raw_relationship, "source_doc_identifier", context)
        to_id = _required_text(raw_relationship, "dest_element_identifier", context)
        to_doc = _required_text(raw_relationship, "dest_doc_identifier", context)
        edge_type = _required_text(raw_relationship, "relationship_identifier", context)

        if edge_type not in known_relationship_types:
            raise ValueError(
                f"{context} uses undeclared relationship type {edge_type!r}"
            )
        if (from_doc, from_id) not in all_elements:
            raise ValueError(
                f"{context} references unknown source {from_doc}:{from_id}"
            )
        if (to_doc, to_id) not in all_elements:
            raise ValueError(
                f"{context} references unknown destination {to_doc}:{to_id}"
            )

        # CPRT sort/container targets carry display order, not NICE semantics.
        if from_id in excluded_ids or to_id in excluded_ids:
            continue
        if from_id not in nodes_by_id or to_id not in nodes_by_id:
            raise ValueError(f"{context} does not resolve to two semantic nodes")

        edge_key = (from_id, to_id, edge_type)
        edges_by_key[edge_key] = {
            "fromId": from_id,
            "toId": to_id,
            "type": edge_type,
        }

    nodes = sorted(
        nodes_by_id.values(),
        key=lambda node: (node["kind"], node["id"], node["label"]),
    )
    edges = [edges_by_key[key] for key in sorted(edges_by_key)]
    return nodes, edges
