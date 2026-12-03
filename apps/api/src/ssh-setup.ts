/** Builds the one-step PowerShell setup script for a Windows computer. Pure function so it can be tested. */
export function windowsSetupScript(opts: { name: string; username: string; authorizedLine: string; collector: string }): string {
  const name = opts.name.replace(/[^A-Za-z0-9._ -]/g, '').slice(0, 60) || 'device';
  // The username is restricted to letters, digits and . _ @ \ - by the API, so it is safe inside single quotes.
  if (!/^[A-Za-z0-9._@\\-]{1,64}$/.test(opts.username)) throw new Error('Invalid username');
  if (/^'@/m.test(opts.collector) || /^'@/m.test(opts.authorizedLine) || opts.authorizedLine.includes('\n')) throw new Error('Cannot embed this text safely');
  return `# Pulseboard setup for "${name}".
#
# Run this in PowerShell AS ADMINISTRATOR. Read it first: it does only four things.
#   1. Makes sure the OpenSSH Server is installed and running.
#   2. Installs Pulseboard's read-only collector script in C:\\ProgramData\\Pulseboard.
#   3. Lets Pulseboard's key log in as the user below (and, for a standard user, lets it read performance counters). The key is restricted to that one script:
#      it cannot open a shell, forward ports or run anything else.
#   4. Shows this computer's SSH host key fingerprints, to compare with what Pulseboard displays.
# Nothing else is changed. It is safe to run again.
#
# If Windows blocks the script because it was downloaded, run it like this instead:
#   powershell -ExecutionPolicy Bypass -File ".\\pulseboard-setup.ps1"

$ErrorActionPreference = 'Stop'
$user = '${opts.username}'

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Open PowerShell as Administrator (right-click Start, then Terminal (Admin)) and run this again.'
}

# The line Pulseboard gives you for this device. It is data for a file, not a command.
$keyLine = @'
${opts.authorizedLine}
'@

# The read-only collector script
$collector = @'
${opts.collector.replace(/\r\n/g, '\n').replace(/\n+$/, '')}
'@

Write-Host '1/4  OpenSSH Server...'
if (-not (Get-Service sshd -ErrorAction SilentlyContinue)) {
  Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0 | Out-Null
}
Set-Service sshd -StartupType Automatic
if ((Get-Service sshd).Status -ne 'Running') { Start-Service sshd }

Write-Host '2/4  Collector script...'
$dir = 'C:\\ProgramData\\Pulseboard'
New-Item -ItemType Directory -Force $dir | Out-Null
Set-Content -Path "$dir\\collect.ps1" -Value $collector -Encoding UTF8
# Only administrators can change it; the SSH user may read it
$short = $user.Split('\\')[-1]
icacls.exe $dir /inheritance:r /grant:r 'SYSTEM:(OI)(CI)F' 'Administrators:(OI)(CI)F' "$($short):(OI)(CI)RX" | Out-Null

Write-Host '3/4  Key for the SSH user...'
$isAdmin = $false
try { $isAdmin = [bool](Get-LocalGroupMember -Group 'Administrators' -ErrorAction SilentlyContinue | Where-Object { $_.Name.Split('\\')[-1] -ieq $short }) } catch { }
if (-not $isAdmin) {
  # Reading CPU and network counters needs administrator rights or membership of this group. The group is the least-privilege way.
  try { Add-LocalGroupMember -Group 'Performance Monitor Users' -Member $user -ErrorAction Stop; Write-Host '     added to the "Performance Monitor Users" group' }
  catch { if ($_.Exception.Message -notmatch 'already a member') { Write-Warning "Could not add $user to Performance Monitor Users: $($_.Exception.Message)" } }
}
if ($isAdmin) {
  # Windows OpenSSH reads administrators' keys from this file, not from their profile
  $file = 'C:\\ProgramData\\ssh\\administrators_authorized_keys'
  New-Item -ItemType Directory -Force 'C:\\ProgramData\\ssh' | Out-Null
  $acl = @('Administrators:F', 'SYSTEM:F')
} else {
  $profileDir = "C:\\Users\\$short"
  if (-not (Test-Path $profileDir)) { throw "There is no profile folder $profileDir. Sign in as $short once, or choose another user in Pulseboard." }
  New-Item -ItemType Directory -Force "$profileDir\\.ssh" | Out-Null
  $file = "$profileDir\\.ssh\\authorized_keys"
  $acl = @("$($short):F", 'SYSTEM:F', 'Administrators:F')
}
$existing = @()
if (Test-Path $file) { $existing = @(Get-Content $file) }
if ($existing -notcontains $keyLine) { Add-Content -Path $file -Value ("\`r\`n" + $keyLine) -Encoding ascii }
# Windows OpenSSH silently ignores a key file that other users can change
icacls.exe $file /inheritance:r ($acl | ForEach-Object { '/grant'; $_ }) | Out-Null
Write-Host "     key file: $file"

Write-Host '4/4  SSH host key fingerprints of this computer (compare with Pulseboard):'
$keygen = Join-Path $env:windir 'System32\\OpenSSH\\ssh-keygen.exe'
if (Test-Path $keygen) { Get-ChildItem 'C:\\ProgramData\\ssh\\ssh_host_*_key.pub' | ForEach-Object { & $keygen -lf $_.FullName } }
else { Write-Host '     (ssh-keygen was not found; the fingerprint is still shown in Pulseboard)' }

Write-Host ''
Write-Host 'Done. In Pulseboard, run Test connection and confirm the fingerprint.'
Write-Host 'If it cannot connect, check that Windows Firewall allows TCP port 22 (the OpenSSH Server install normally adds the rule).'
`;
}
