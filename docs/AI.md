# Connect an AI

[Back to the front page](../README.md)

Claude and other AI apps can work in the window of Relief through the [Model Context Protocol](https://modelcontextprotocol.io) (MCP): open a photo, correct its light, select a surface, make the material, look at it, change it, paint its height, save and export. 18 tools, listed in `src/tools.json`. You see every step, and Undo takes it back. No tool deletes anything.

Press the gear, then Connect an AI: On. The buttons copy what each app asks for:

| | |
|---|---|
| Claude Code | `claude mcp add --scope user relief -- "C:\...\Relief.exe" --mcp` |
| Claude app | the same program and `--mcp`, for `claude_desktop_config.json` |
| Codex | `codex mcp add relief -- "C:\...\Relief.exe" --mcp`. The app, the terminal and the editor share it |
| DeepSeek | an entry for `cordis.patch.yml` of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), in `$DSH_HOME`. Add it to what is there. With DeepSeek as the model of Claude Code or Codex, use their line |
| Other app | the address `http://127.0.0.1:47815/mcp` and the header `Authorization: Bearer <key>` |

Codex stops waiting after a minute. If 8K takes longer on your computer, write `tool_timeout_sec = 180` under `[mcp_servers.relief]` in its `config.toml`.

It is off until you turn it on. It answers this computer only, and only with a key that Relief makes at random. With `--mcp` you never see the key: Relief hands it over itself, and opens when it is closed. "Change the key" is for the last way: it shuts out every app that has the old one.

An AI app sees the pictures that Relief shows it and may send them to its own service. It can open photos, models and lights from this computer when it knows their path, no other kind of file.
