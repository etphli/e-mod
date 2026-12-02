"""Apply a target longest dimension in meters to a centered, static catalog GLB.

Usage: python3 resize.py input.glb output.glb meters
The original conversion recipe is in the accompanying source archive.
"""
import json
import struct
import sys
from pathlib import Path


def resize(raw, meters):
    json_length = struct.unpack_from("<I", raw, 12)[0]
    document = json.loads(raw[20:20 + json_length])
    payload = bytearray(raw[28 + json_length:])
    primitive = document["meshes"][0]["primitives"][0]
    position = document["accessors"][primitive["attributes"]["POSITION"]]
    assert position["componentType"] == 5126 and position["type"] == "VEC3"
    view = document["bufferViews"][position["bufferView"]]
    offset = view.get("byteOffset", 0) + position.get("byteOffset", 0)
    stride = view.get("byteStride", 12)
    factor = meters / max(b - a for a, b in zip(position["min"], position["max"]))
    for index in range(position["count"]):
        address = offset + stride * index
        xyz = struct.unpack_from("<3f", payload, address)
        struct.pack_into("<3f", payload, address, *(x * factor for x in xyz))
    for bound in ("min", "max"):
        position[bound] = [x * factor for x in position[bound]]
    header = json.dumps(document, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    return (struct.pack("<III", 0x46546C67, 2, 28 + len(header) + len(payload))
            + struct.pack("<I4s", len(header), b"JSON") + header
            + struct.pack("<I4s", len(payload), b"BIN\0") + payload)


if __name__ == "__main__":
    Path(sys.argv[2]).write_bytes(resize(Path(sys.argv[1]).read_bytes(), float(sys.argv[3])))
