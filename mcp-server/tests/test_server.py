"""The MCP layer: which tools are offered, and how API errors reach the model.

Runs with the MCP SDK environment (requirements.txt); the API is faked with
httpx.MockTransport, the real routers are covered by test_contract.py.
"""

import asyncio
import json
import sys
import unittest
import unittest.mock
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from hcai_mcp.client import AutoMLClient  # noqa: E402
from hcai_mcp.config import ConfigError, Settings  # noqa: E402
from hcai_mcp.server import build_server  # noqa: E402
from mcp.server.mcpserver.exceptions import ToolError  # noqa: E402

READ_TOOLS = {
    "list_projects",
    "list_experiments",
    "get_experiment",
    "compare_experiments",
    "get_group_analysis",
    "get_training_status",
    "explain_prediction",
}


def fake_api(handler):
    return AutoMLClient(
        httpx.Client(base_url="http://api", transport=httpx.MockTransport(handler))
    )


def text_of(result) -> str:
    return "".join(getattr(block, "text", "") for block in result.content)


class ServerTests(unittest.TestCase):
    def tool_names(self, allow_training):
        server = build_server(
            fake_api(lambda r: httpx.Response(200, json=[])), allow_training
        )
        return {t.name for t in asyncio.run(server.list_tools())}

    def test_read_only_by_default(self):
        self.assertEqual(self.tool_names(False), READ_TOOLS)

    def test_training_needs_the_explicit_flag(self):
        self.assertEqual(self.tool_names(True), READ_TOOLS | {"start_training"})

    def test_tool_call_sends_the_token_and_returns_data(self):
        seen = {}

        def handler(request):
            seen["auth"] = request.headers.get("authorization")
            return httpx.Response(
                200, json=[{"id": 1, "name": "Créditos", "status": "ready"}]
            )

        client = AutoMLClient.connect("http://api", "hcai_secreto")
        client._http._transport = httpx.MockTransport(handler)
        result = asyncio.run(build_server(client).call_tool("list_projects", {}))
        self.assertFalse(result.is_error)
        self.assertEqual(seen["auth"], "Bearer hcai_secreto")
        self.assertEqual(json.loads(text_of(result))["projects"][0]["name"], "Créditos")

    def test_api_errors_become_tool_errors_with_the_api_message(self):
        api = fake_api(
            lambda r: httpx.Response(404, json={"detail": "Proyecto no encontrado"})
        )
        # The MCP runtime turns a ToolError into an isError result with this text.
        with self.assertRaisesRegex(ToolError, "Proyecto no encontrado"):
            asyncio.run(
                build_server(api).call_tool("get_training_status", {"project_id": 9})
            )

    def test_settings_require_a_token_and_never_show_it(self):
        with unittest.mock.patch.dict(
            "os.environ", {"HCAI_API_TOKEN": ""}, clear=False
        ):
            with self.assertRaises(ConfigError):
                Settings.from_env()
        env = {"HCAI_API_TOKEN": "hcai_secreto", "HCAI_ALLOW_TRAINING": "1"}
        with unittest.mock.patch.dict("os.environ", env, clear=False):
            settings = Settings.from_env()
        self.assertTrue(settings.allow_training)
        self.assertNotIn("hcai_secreto", repr(settings))


if __name__ == "__main__":
    unittest.main()
