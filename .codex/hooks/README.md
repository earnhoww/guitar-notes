# Project notifications

This repository's `.codex/hooks.json` sends silent Windows toast notifications for:

- `PermissionRequest`: Codex is about to request approval for an action.
- `Stop`: Codex ends a turn, whether it completed work or handed control back.
- `PostModelRequest` (also checked at `Stop`): either the 5-hour or weekly
  allowance falls below 10% remaining. Each quota gets one alert per reset window.

The hooks use Windows PowerShell 5.1 and the built-in Windows notification API.
They do not install modules or change global Codex settings. Windows lists the
notifications under Visual Studio Code; the toast title identifies this project.
This setup uses the VS Code installation already on this workstation.

Restart Codex after adding these hooks, then review and trust them in `/hooks`
(CLI) or Settings > Hooks (desktop). The project itself must also be trusted.
Hook edits require a fresh trust review. See the [official hook documentation](https://learn.chatgpt.com/docs/hooks).

Windows notification settings and Do not disturb can suppress toast banners.
If necessary, enable notifications for Visual Studio Code in Windows Settings.
There is no dedicated hook covering every mid-turn request for user input.

## Low-usage alerts

Codex does not expose quota percentages directly in lifecycle hooks. `usage.ps1`
reads the latest `token_count.rate_limits` snapshot from the current session's
`transcript_path`. This is an internal log format and can change with Codex
updates. No additional API requests or credentials are needed.

Checks run after model requests and again when a turn ends. They use only
snapshots from the last 15 minutes with unexpired 300-minute or 10080-minute
windows. Missing, malformed, or unavailable usage data produces no alert.
Exactly 10% remaining does not trigger an alert; less than 10% does.
This checks activity in this project, not usage while Codex is idle.

The ignored `.usage-state.json` cache prevents repeated alerts across chats in
this project. A quota's new reset time allows its next alert. Delete the cache
to allow alerts for the current windows again. Toasts report remaining allowance,
not the percentage already used.

To send a test toast from a PowerShell terminal at the repository root:

```powershell
'{"hook_event_name":"PermissionRequest"}' | powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File .codex/hooks/notify.ps1
```
