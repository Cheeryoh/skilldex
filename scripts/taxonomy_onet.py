"""Normalize the O*NET 31.0 CSV release without extracting its ZIP archive."""

from collections.abc import Iterator
import csv
from io import TextIOWrapper
from pathlib import Path, PurePosixPath
from zipfile import ZipFile, ZipInfo


OCCUPATION = "O*NET-SOC Code"
RATING_TABLES = (
    ("Essential Skills", "skill", "Has skill rating"),
    ("Transferable Skills", "skill", "Has skill rating"),
    ("Knowledge", "knowledge", "Has knowledge rating"),
    ("Work Activities", "activity", "Has work activity rating"),
)


def table_key(name: str) -> str:
    return name.casefold().replace("_", " ")


def tables(archive: ZipFile) -> dict[str, ZipInfo]:
    result = {}
    for member in archive.infolist():
        path = PurePosixPath(member.filename)
        if member.is_dir() or path.suffix.lower() != ".csv":
            continue
        key = table_key(path.stem)
        if key in result:
            raise ValueError(f"O*NET ZIP contains more than one {key} table")
        result[key] = member
    return result


def records(
    archive: ZipFile,
    index: dict[str, ZipInfo],
    name: str,
    *columns: str,
    required: bool = False,
) -> Iterator[dict[str, str]]:
    member = index.get(table_key(name))
    if member is None:
        if required:
            raise ValueError(f"O*NET ZIP is missing the {name} table")
        return

    with archive.open(member) as binary, TextIOWrapper(binary, encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, strict=True)
        missing = set(columns) - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"{member.filename} is missing columns {', '.join(sorted(missing))}")
        for row in reader:
            if None in row or any(row[column] is None for column in columns):
                raise ValueError(f"{member.filename} has an invalid row at line {reader.line_num}")
            yield {key: row[key] for key in columns}


def parse_onet(path: Path) -> tuple[list[dict], list[dict]]:
    """Return an O*NET source-local graph with published IDs and explicit links."""
    nodes: dict[str, dict[str, str]] = {}
    edges: set[tuple[str, str, str]] = set()
    task_owners: dict[str, str] = {}

    def add_node(identifier: str, kind: str, label: str, description: str = "") -> str:
        if not identifier or not label.strip():
            raise ValueError(f"O*NET {kind} node is missing an ID or a label")
        node = {"id": identifier, "kind": kind, "label": label}
        if description.strip():
            node["description"] = description
        if nodes.setdefault(identifier, node) != node:
            raise ValueError(f"O*NET has inconsistent records for {identifier}")
        return identifier

    def link(parent_id: str, child_id: str, relationship: str) -> None:
        for identifier in (parent_id, child_id):
            if identifier not in nodes:
                raise ValueError(f"O*NET {relationship!r} references missing node {identifier!r}")
        edges.add((parent_id, child_id, relationship))

    with ZipFile(path) as archive:
        index = tables(archive)
        for row in records(
            archive, index, "Occupation Data", OCCUPATION, "Title", "Description", required=True,
        ):
            add_node(row[OCCUPATION], "occupation", row["Title"], row["Description"])

        for row in records(
            archive, index, "Task Statements", OCCUPATION, "Task ID", "Task", required=True,
        ):
            task = row["Task ID"]
            if not task or task_owners.setdefault(task, row[OCCUPATION]) != row[OCCUPATION]:
                raise ValueError(f"O*NET task ID {task!r} is empty or has multiple occupations")
            node_id = add_node(f"task:{task}", "task", row["Task"])
            link(row[OCCUPATION], node_id, "Has task")

        reference: dict[str, tuple[str, str]] = {}
        has_reference = table_key("Content Model Reference") in index
        for row in records(
            archive, index, "Content Model Reference", "Element ID", "Element Name", "Description",
        ):
            identifier = row["Element ID"]
            element = (row["Element Name"], row["Description"])
            if not identifier or reference.setdefault(identifier, element) != element:
                raise ValueError(f"O*NET content model has an empty or conflicting ID {identifier!r}")

        def content_element(row: dict[str, str], prefix: str, kind: str) -> str:
            identifier = row[f"{prefix}Element ID"]
            if not identifier:
                raise ValueError(f"O*NET {kind} content element is missing an ID")
            if has_reference and identifier not in reference:
                raise ValueError(f"O*NET references missing content model element {identifier!r}")
            label, description = reference.get(identifier, (row[f"{prefix}Element Name"], ""))
            return add_node(f"element:{identifier}", kind, label, description)

        # One edge records that a rating exists, regardless of scale or value.
        for table, kind, relationship in RATING_TABLES:
            for row in records(archive, index, table, OCCUPATION, "Element ID", "Element Name"):
                link(row[OCCUPATION], content_element(row, "", kind), relationship)

        for row in records(
            archive, index, "GWAs to IWAs",
            "GWA Element ID", "GWA Element Name", "IWA Element ID", "IWA Element Name",
        ):
            general = content_element(row, "GWA ", "activity")
            intermediate = content_element(row, "IWA ", "activity")
            link(general, intermediate, "Has narrower work activity")

        for row in records(
            archive, index, "GWAs to IWAs to DWAs",
            "GWA Element ID", "GWA Element Name", "IWA Element ID", "IWA Element Name",
            "DWA Element ID", "DWA Element Name",
        ):
            general = content_element(row, "GWA ", "activity")
            intermediate = content_element(row, "IWA ", "activity")
            detailed = content_element(row, "DWA ", "activity")
            link(general, intermediate, "Has narrower work activity")
            link(intermediate, detailed, "Has narrower work activity")

        for row in records(
            archive, index, "Tasks to DWAs", OCCUPATION, "Task ID", "DWA Element ID", "DWA Element Name",
        ):
            task = row["Task ID"]
            if task_owners.get(task) != row[OCCUPATION]:
                raise ValueError(
                    f"O*NET task-to-activity table has an unknown task or mismatched occupation for {task!r}",
                )
            detailed = content_element(row, "DWA ", "activity")
            link(f"task:{task}", detailed, "Requires detailed work activity")

        for domain in ("Essential Skills", "Transferable Skills"):
            for row in records(
                archive, index, f"{domain} to Work Activities",
                f"{domain} Element ID", f"{domain} Element Name",
                "Work Activities Element ID", "Work Activities Element Name",
            ):
                skill = content_element(row, f"{domain} ", "skill")
                activity = content_element(row, "Work Activities ", "activity")
                link(skill, activity, "Linked to work activity")

    if not task_owners:
        raise ValueError("O*NET Task Statements table is empty")

    return (
        [nodes[identifier] for identifier in sorted(nodes)],
        [
            {"fromId": source, "toId": target, "type": relationship}
            for source, target, relationship in sorted(edges)
        ],
    )
