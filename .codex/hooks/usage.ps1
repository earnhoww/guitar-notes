# Local transcript rate_limits are an internal Codex format, not a public hook field.
param(
    [string]$TranscriptPath,
    [Parameter(Mandatory = $true)][scriptblock]$Notify,
    [string]$StatePath = (Join-Path $PSScriptRoot '.usage-state.json')
)

$ErrorActionPreference = 'Stop'
if (-not $TranscriptPath -or -not (Test-Path -LiteralPath $TranscriptPath -PathType Leaf)) {
    return
}

# Only inspect this session's recent records; never scan other conversations.
$lines = @(Get-Content -LiteralPath $TranscriptPath -Tail 256 -ErrorAction SilentlyContinue)
$record = $null
for ($index = $lines.Count - 1; $index -ge 0; $index--) {
    if ($lines[$index] -notmatch '"type"\s*:\s*"token_count"') { continue }
    try { $candidate = $lines[$index] | ConvertFrom-Json } catch { continue }
    if ($candidate.type -eq 'event_msg' -and $candidate.payload.type -eq 'token_count') {
        $record = $candidate
        break
    }
}
if (-not $record.payload.rate_limits) { return }

$now = [DateTimeOffset]::UtcNow
try { $observedAt = [DateTimeOffset]::Parse($record.timestamp) } catch { return }
if ($observedAt -lt $now.AddMinutes(-15) -or $observedAt -gt $now.AddMinutes(1)) { return }

$limits = $record.payload.rate_limits
$bucket = $limits.limit_id
if (-not $bucket) { $bucket = 'codex' }
$alerts = @(
    foreach ($windowName in @('primary', 'secondary')) {
        $window = $limits.$windowName
        if (-not $window -or $null -eq $window.used_percent -or $null -eq $window.resets_at) { continue }
        switch ($window.window_minutes) {
            300 { $label = '5-hour'; $tag = 'usage5h' }
            10080 { $label = 'Weekly'; $tag = 'usageweek' }
            default { continue }
        }
        # Ignore unknown durations and malformed values rather than guessing a quota.
        if ($window.window_minutes -notin @(300, 10080)) { continue }
        try {
            $used = [double]$window.used_percent
            $resetsAt = [long]$window.resets_at
        } catch { continue }
        if ([double]::IsNaN($used) -or $used -lt 0 -or $used -gt 100) { continue }
        if ($resetsAt -le $now.ToUnixTimeSeconds()) { continue }
        $remaining = 100 - $used
        if ($remaining -ge 10) { continue }
        [pscustomobject]@{
            Key = "$bucket/$($window.window_minutes)"
            Reset = [string]$resetsAt
            Label = $label
            Remaining = [Math]::Round($remaining, 1)
            Tag = $tag
        }
    }
)
if ($alerts.Count -eq 0) { return }

# Exclusive access prevents concurrent hooks from sending the same alert twice.
try {
    $stateStream = [IO.File]::Open($StatePath, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
} catch [IO.IOException] {
    return # Another hook can finish this check; retry on the next model request.
}
try {
    $reader = [IO.StreamReader]::new($stateStream, [Text.Encoding]::UTF8, $true, 1024, $true)
    try { $savedText = $reader.ReadToEnd() } finally { $reader.Dispose() }
    $notified = @{}
    if (-not [string]::IsNullOrWhiteSpace($savedText)) {
        try {
            $saved = $savedText | ConvertFrom-Json
            foreach ($property in $saved.PSObject.Properties) {
                $notified[$property.Name] = [string]$property.Value
            }
        } catch {
            # A damaged cache should not prevent a low-usage notification.
        }
    }

    foreach ($alert in $alerts) {
        if ($notified[$alert.Key] -eq $alert.Reset) { continue }
        & $Notify $alert.Label $alert.Remaining $alert.Tag
        # Only mark delivered after the toast API succeeds, so failures can retry.
        $notified[$alert.Key] = $alert.Reset
        $bytes = [Text.Encoding]::UTF8.GetBytes(($notified | ConvertTo-Json -Compress))
        $stateStream.Position = 0
        $stateStream.Write($bytes, 0, $bytes.Length)
        $stateStream.SetLength($bytes.Length)
        $stateStream.Flush()
    }
} finally {
    $stateStream.Dispose()
}
