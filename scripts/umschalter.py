"""Stand-in for Cloud Run during a deployment, for the browser test of E-67.

Forwards connections to a game server. ``GET /`` on the control port starts a new server and
sends new connections there; open ones stay with the old server, as on Cloud Run.

    uv run python scripts/umschalter.py --port 8127 --control 8128

Needs the Firestore emulator (scripts/firestore-emulator.sh).
"""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import os
import signal
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from scripts.acceptance import Server, free_port, http


class Switch:
    def __init__(self) -> None:
        os.environ.setdefault("FIRESTORE_EMULATOR_HOST", "localhost:8080")
        self.project = f"umschalter-{uuid.uuid4().hex[:8]}"
        self.servers: list[Server] = []

    async def next_server(self) -> str:
        server = Server(free_port(), self.project)
        await asyncio.to_thread(server.start)
        self.servers.append(server)
        url = f"http://127.0.0.1:{server.port}/api/status"
        return str(await asyncio.to_thread(http, "GET", url))

    async def forward(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        port = self.servers[-1].port
        to_reader, to_writer = await asyncio.open_connection("127.0.0.1", port)

        async def pipe(source: asyncio.StreamReader, target: asyncio.StreamWriter) -> None:
            with contextlib.suppress(OSError):
                while data := await source.read(65536):
                    target.write(data)
                    await target.drain()
            target.close()

        await asyncio.gather(pipe(reader, to_writer), pipe(to_reader, writer))

    async def control(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        await reader.readuntil(b"\r\n\r\n")
        body = (await self.next_server()).encode()
        head = f"HTTP/1.1 200 OK\r\nContent-Length: {len(body)}\r\nConnection: close\r\n\r\n"
        writer.write(head.encode() + body)
        await writer.drain()
        writer.close()


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8127)
    parser.add_argument("--control", type=int, default=8128)
    args = parser.parse_args()
    switch = Switch()
    ended = asyncio.Event()
    for name in (signal.SIGTERM, signal.SIGINT):
        asyncio.get_running_loop().add_signal_handler(name, ended.set)
    try:
        await switch.next_server()
        control = await asyncio.start_server(switch.control, "127.0.0.1", args.control)
        front = await asyncio.start_server(switch.forward, "localhost", args.port)
        await ended.wait()
        control.close()
        front.close()
    finally:
        for server in switch.servers:
            server.stop()


if __name__ == "__main__":
    asyncio.run(main())
