$ErrorActionPreference = "Stop"

$service = Get-CimInstance Win32_Service -Filter "Name='MongoDB'"
if (-not $service) {
  Write-Error "MongoDB Community Server must be installed before installing Wereb Pharmacy."
  exit 1
}

$configMatch = [regex]::Match(
  $service.PathName,
  '--config(?:\s+|=)(?:"([^"]+)"|(\S+))',
  [System.Text.RegularExpressions.RegexOptions]::IgnoreCase
)
if (-not $configMatch.Success) {
  Write-Error "Could not locate the MongoDB service configuration file."
  exit 1
}

$configPath = if ($configMatch.Groups[1].Success) {
  $configMatch.Groups[1].Value
} else {
  $configMatch.Groups[2].Value
}
if (-not (Test-Path -LiteralPath $configPath -PathType Leaf)) {
  Write-Error "MongoDB configuration file was not found: $configPath"
  exit 1
}

$configText = Get-Content -LiteralPath $configPath -Raw
$lines = [System.Collections.Generic.List[string]]::new()
$lines.AddRange([string[]]($configText -split "\r?\n"))
$replicationIndex = -1
$replicaSetConfigured = $false
for ($index = 0; $index -lt $lines.Count; $index++) {
  if ($lines[$index] -match '^replication:\s*(?:#.*)?$') {
    $replicationIndex = $index
    break
  }
}

if ($replicationIndex -ge 0) {
  for ($index = $replicationIndex + 1; $index -lt $lines.Count; $index++) {
    if ($lines[$index] -match '^\S') { break }
    if ($lines[$index] -match '^\s+replSetName:\s*(\S+)\s*(?:#.*)?$') {
      $replicaSetName = $Matches[1].Trim([char[]]@(34, 39))
      if ($replicaSetName -ne "rs0") {
        Write-Error "MongoDB already uses a different replica-set name; no changes were made."
        exit 1
      }
      $replicaSetConfigured = $true
      break
    }
  }
} else {
  $lines.Add("replication:")
  $lines.Add("  replSetName: rs0")
  $replicaSetConfigured = $true
}

if (-not $replicaSetConfigured) {
  $lines.Insert($replicationIndex + 1, "  replSetName: rs0")
}

$updatedConfig = $lines -join "`n"
if (
  ($configText -replace "`r`n", "`n").TrimEnd([char[]]@(10)) -ne
  $updatedConfig.TrimEnd([char[]]@(10))
) {
  $backupPath = "$configPath.pharmacy-backup-$(Get-Date -Format 'yyyyMMddHHmmss')"
  Copy-Item -LiteralPath $configPath -Destination $backupPath
  Set-Content -LiteralPath $configPath -Value $updatedConfig -Encoding utf8
  Restart-Service -Name $service.Name -Force
} elseif ($service.State -ne "Running") {
  Start-Service -Name $service.Name
}

$configuredService = Get-Service -Name $service.Name
$configuredService.WaitForStatus(
  [System.ServiceProcess.ServiceControllerStatus]::Running,
  [TimeSpan]::FromMinutes(1)
)
