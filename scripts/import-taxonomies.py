"""Download optional pinned public sources and materialize the SkillDex library."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import tempfile
from urllib.request import urlopen

from taxonomy_nice import parse_nice
from taxonomy_onet import parse_onet


REGISTRY = Path(__file__).resolve().parent.parent / "src" / "lib" / "taxonomy-sources.json"
PARSERS = {"onet": parse_onet, "nice": parse_nice}
MAX_DOWNLOAD_BYTES = 64 * 1024 * 1024


def verify_file(path, expected):
    with path.open("rb") as stream:
        actual = hashlib.file_digest(stream, "sha256").hexdigest()
    if actual != expected:
        raise ValueError(f"Pinned source checksum mismatch: {path.name}")
    return actual


def download_source(source, destination):
    descriptor, temporary_name = tempfile.mkstemp(prefix=destination.name + "-", dir=destination.parent)
    temporary = Path(temporary_name)
    try:
        with os.fdopen(descriptor, "wb") as output, urlopen(source["downloadUrl"], timeout=45) as response:
            size = 0
            while chunk := response.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_DOWNLOAD_BYTES:
                    raise ValueError(f"Public source download exceeded the size limit: {destination.name}")
                output.write(chunk)
        verify_file(temporary, source["sha256"])
        os.replace(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)


def validate(source, nodes, edges):
    identifiers = set()
    for node in nodes:
        if not all(isinstance(node.get(key), str) and node[key].strip() for key in ("id", "kind", "label")):
            raise ValueError(f"Invalid node in {source}")
        if node["id"] in identifiers:
            raise ValueError(f"Duplicate node identifier in {source}: {node['id']}")
        identifiers.add(node["id"])
    known_edges = set()
    for edge in edges:
        link = (edge["fromId"], edge["toId"], edge["type"])
        if link[0] not in identifiers or link[1] not in identifiers or not link[2].strip():
            raise ValueError(f"Invalid relationship in {source}: {link}")
        if link in known_edges:
            raise ValueError(f"Duplicate relationship in {source}: {link}")
        known_edges.add(link)
    if not nodes or not edges:
        raise ValueError(f"No usable relationships from {source}.")


def write_json(destination, payload):
    descriptor, temporary_name = tempfile.mkstemp(prefix=destination.name + "-", dir=destination.parent)
    temporary = Path(temporary_name)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as stream:
            json.dump(payload, stream, ensure_ascii=False, separators=(",", ":"))
            stream.write("\n")
        os.replace(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--data-dir", type=Path, default=os.environ.get("SKILLDEX_TAXONOMY_DIR", ".skilldex/taxonomy"),
                     help="Destination for sources and generated snapshots")
    cli.add_argument("--download", action="store_true", help="Fetch the pinned public source files if absent")
    args = cli.parse_args()
    source_dir = args.data_dir / "sources"
    snapshots = args.data_dir / "snapshots"
    source_dir.mkdir(parents=True, exist_ok=True)
    snapshots.mkdir(parents=True, exist_ok=True)
    sources = json.loads(REGISTRY.read_text(encoding="utf-8"))
    prepared = []
    for source in sources:
        archive = source_dir / source["archive"]
        if not archive.exists():
            if not args.download:
                raise FileNotFoundError(f"{archive} is missing. Run with --download or supply the pinned source file.")
            download_source(source, archive)
        checksum = verify_file(archive, source["sha256"])
        nodes, edges = PARSERS[source["id"]](archive)
        validate(source["id"], nodes, edges)
        name = f"{source['id']}-{source['version']}.json"
        payload = {
            "schemaVersion": 1,
            "source": source["id"],
            "version": source["version"],
            "inputSha256": checksum,
            "nodes": nodes,
            "edges": edges,
        }
        prepared.append((snapshots / name, payload))
    for destination, payload in prepared:
        write_json(destination, payload)
        print(f"{payload['source']} {payload['version']}: {len(payload['nodes']):,} concepts, "
              f"{len(payload['edges']):,} relationships ({destination})")


if __name__ == "__main__":
    main()
