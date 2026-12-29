#!/usr/bin/env node
import { authenticateBridge } from "./pairing.mjs";
import { readFile } from "node:fs/promises";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { BRIDGE_TOOLS, BRIDGE_CAPABILITIES } from "../src/bridge-contract.js";
const flag = process.argv.indexOf("--bridge-file"),
  bridgeFile =
    flag >= 0 ? process.argv[flag + 1] : process.env.ATLASWEAVE_BRIDGE_FILE;
if (!bridgeFile) {
  process.stderr.write(
    "Supply --bridge-file /path/to/vault/.obsidian/plugins/atlasweave/bridge.json\n",
  );
  process.exit(1);
}
const server = new Server(
  { name: "atlas-weave", version: "0.14.1" },
  { capabilities: { tools: {}, resources: {} } },
);
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: BRIDGE_TOOLS.map((tool) => ({
    ...tool,
    annotations: {
      readOnlyHint: [
        "board_get_capabilities",
        "board_list",
        "board_read",
        "board_wait_for_change",
        "board_search_notes",
        "board_note_targets",
        "board_read_note",
      ].includes(tool.name),
      destructiveHint: ["board_apply", "board_replace_source"].includes(
        tool.name,
      ),
      openWorldHint: false,
    },
  })),
}));
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    let config;
    try {
      config = JSON.parse(await readFile(bridgeFile, "utf8"));
    } catch {
      throw new Error(
        "Board bridge is unavailable. Open Obsidian and enable the external MCP bridge in AtlasWeave settings.",
      );
    }
    const token = authenticateBridge(config, process.env.ATLASWEAVE_BRIDGE_KEY);
    const { name, arguments: args = {} } = request.params;
    // Waiting for the person is the one call that is meant to take long.
    const wait =
      name === "board_wait_for_change"
        ? (Number(args.seconds) || 25) * 1000
        : 0;
    const response = await fetch(`http://127.0.0.1:${config.port}/rpc`, {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        arguments: args,
      }),
      signal: AbortSignal.timeout(20000 + wait),
    });
    const data = await response.json();
    if (!response.ok)
      throw new Error(data.error || `Bridge returned ${response.status}`);
    return { content: [{ type: "text", text: JSON.stringify(data.result) }] };
  } catch (e) {
    return { isError: true, content: [{ type: "text", text: e.message }] };
  }
});
server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: "board://capabilities",
      name: "Board capabilities and map patterns",
      mimeType: "application/json",
    },
  ],
}));
server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
  if (req.params.uri !== "board://capabilities")
    throw new Error("Unknown resource");
  return {
    contents: [
      {
        uri: req.params.uri,
        mimeType: "application/json",
        text: JSON.stringify(BRIDGE_CAPABILITIES),
      },
    ],
  };
});
await server.connect(new StdioServerTransport());
