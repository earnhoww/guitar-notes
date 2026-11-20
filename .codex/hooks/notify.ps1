# Run with Windows PowerShell 5.1; Codex supplies the hook event as JSON on stdin.
$ErrorActionPreference = 'Stop'

function Show-CodexToast {
    param([string]$Title, [string]$Message, [string]$Tag, [string]$ProjectName)
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
    [Windows.UI.Notifications.ToastNotification, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null

    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml('<toast><visual><binding template="ToastGeneric"><text/><text/></binding></visual><audio silent="true"/></toast>')
    $textNodes = $xml.GetElementsByTagName('text')
    $null = $textNodes.Item(0).AppendChild($xml.CreateTextNode($Title))
    $null = $textNodes.Item(1).AppendChild($xml.CreateTextNode($Message))

    # Reuse this workstation's VS Code identity; no registration needed.
    $appId = 'Microsoft.VisualStudioCode'
    $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId)
    $notificationSetting = $notifier.get_Setting()
    if ($notificationSetting -ne [Windows.UI.Notifications.NotificationSetting]::Enabled) {
        throw "Windows notifications for Visual Studio Code are disabled ($notificationSetting)."
    }

    $toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
    $toast.Tag = $Tag
    $toast.Group = $ProjectName
    $notifier.Show($toast)
}

try {
    $eventData = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $projectName = Split-Path -Leaf $projectRoot

    if ($eventData.hook_event_name -in @('PostModelRequest', 'Stop')) {
        & (Join-Path $PSScriptRoot 'usage.ps1') -TranscriptPath $eventData.transcript_path -Notify {
            param($label, $remaining, $tag)
            Show-CodexToast -Title "Codex / ${projectName}: usage running low" `
                -Message "$label allowance has $remaining% remaining. Return to Codex to check your usage." `
                -Tag $tag -ProjectName $projectName
        }
    }

    switch ($eventData.hook_event_name) {
        'PermissionRequest' {
            Show-CodexToast -Title "Codex / ${projectName}: approval needed" `
                -Message 'An action needs your approval. Return to Codex to review it.' `
                -Tag 'approval' -ProjectName $projectName
        }
        'Stop' {
            Show-CodexToast -Title "Codex / ${projectName}: turn finished" `
                -Message 'Codex has stopped working. Return to review the result or answer its question.' `
                -Tag 'complete' -ProjectName $projectName
        }
    }

    # Stop hooks require JSON output. No permission decision means normal approval flow.
    Write-Output '{}'
} catch {
    [Console]::Error.WriteLine("Codex toast notification failed: $($_.Exception.Message)")
    exit 1
}
