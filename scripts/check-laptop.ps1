# Construction Newsletters - laptop check. Only LOOKS; installs and changes nothing.
# Paste the whole thing into a PowerShell window and press Enter.
$results = @()
function Add-Row($area, $item, $ok, $found, $ifNot) {
  $script:results += [pscustomobject]@{
    Area = $area; Item = $item; Status = $(if ($ok) { 'OK' } else { 'MISSING / BLOCKED' })
    Found = $found; 'If it does not work' = $(if ($ok) { '' } else { $ifNot })
  }
}
function Get-Ver($cmd, $arg) {
  $c = Get-Command $cmd -ErrorAction SilentlyContinue
  if (-not $c) { return $null }
  try { $v = (& $c.Source $arg 2>$null | Select-Object -First 1); if ($v) { return "$v".Trim() } else { return 'present' } } catch { return 'present (would not run)' }
}

Write-Host "Checking programs..." -ForegroundColor Cyan
$v = Get-Ver git '--version'
Add-Row 'Program' 'Git' ([bool]$v) $v 'Ask IT for Git for Windows. Or: GitHub Desktop (includes Git). Or: Claude Code on the web (claude.ai/code), nothing to install.'

$v = Get-Ver node '--version'
$nodeOk = $false
if ($v -match 'v(\d+)\.') { $nodeOk = [int]$Matches[1] -ge 22 }
Add-Row 'Program' 'Node.js 22 or newer' $nodeOk $v 'Ask IT for Node.js 22 LTS. With IT OK: the Node.js .zip (no installer) unpacked in your user folder.'

$v = Get-Ver pnpm '--version'
if (-not $v) { $v = Get-Ver pnpm.cmd '--version' }
$cp = Get-Ver corepack '--version'
Add-Row 'Program' 'pnpm' ([bool]$v) $(if ($v) { $v } elseif ($cp) { "not yet (corepack $cp is there)" } else { $null }) 'Once Node.js is there: "npm install -g pnpm" (installs into your own user folder, no admin).'

$v = Get-Ver gh '--version'
Add-Row 'Program' 'GitHub CLI (gh)' ([bool]$v) $v 'Ask IT for GitHub CLI. With IT OK: the gh .zip unpacked in your user folder. Without it Claude can still work; only publishing commands need it.'

$v = Get-Ver docker '--version'
$dockerRun = $false
if ($v) { docker info *> $null; $dockerRun = ($LASTEXITCODE -eq 0) }
Add-Row 'Program' 'Docker installed' ([bool]$v) $v 'Ask IT for Docker Desktop (needs admin + WSL2). Without it: no test copy of the database on this laptop; everything else still works.'
Add-Row 'Program' 'Docker running' $dockerRun $(if ($dockerRun) { 'running' } else { 'not running' }) 'Start Docker Desktop. If it will not start, ask IT (WSL2 / virtualisation may be off).'

$v = Get-Ver claude '--version'
Add-Row 'Program' 'Claude Code (terminal)' ([bool]$v) $v 'Optional. The Claude desktop app (Code tab) or claude.ai/code in the browser work instead.'

Write-Host "Checking this account..." -ForegroundColor Cyan
$admin = [bool]((whoami /groups) -match 'S-1-5-32-544')
Add-Row 'Account' 'Administrator rights' $admin $(if ($admin) { 'yes' } else { 'no' }) 'Normal on company laptops. IT installs Git, Node.js, GitHub CLI and Docker; the rest needs no admin.'

$pol = Get-ExecutionPolicy
Add-Row 'Account' 'PowerShell scripts allowed' ($pol -notin @('Restricted', 'AllSigned')) "$pol" 'Use the .cmd versions (pnpm.cmd, npm.cmd), which are not blocked. Or ask IT to allow RemoteSigned for your user.'

$wsl = Get-Command wsl -ErrorAction SilentlyContinue
Add-Row 'Account' 'WSL (needed by Docker)' ([bool]$wsl) $(if ($wsl) { 'present' } else { $null }) 'Ask IT to enable WSL2 (only needed for Docker).'

Write-Host "Checking internet access (about a minute)..." -ForegroundColor Cyan
$sites = [ordered]@{
  'https://github.com'                                     = 'download the project, publish'
  'https://registry.npmjs.org'                             = 'download the project libraries'
  'https://api.supabase.com'                               = 'database commands'
  # /go-live adds the live database and the live tool's address here.
  'https://api.cloudflare.com'                             = 'site hosting'
  'https://fonts.googleapis.com'                           = 'building the site'
  'https://claude.ai'                                      = 'Claude'
  'https://api.anthropic.com'                              = 'Claude Code'
}
foreach ($u in $sites.Keys) {
  $ok = $false; $why = ''
  try {
    $r = Invoke-WebRequest -Uri $u -Method Get -UseBasicParsing -TimeoutSec 20 -ErrorAction Stop
    $ok = $true; $why = "answers ($($r.StatusCode))"
  } catch {
    $resp = $_.Exception.Response
    if ($resp) { $ok = $true; $why = "answers ($([int]$resp.StatusCode))" } else { $why = $_.Exception.Message }
  }
  Add-Row 'Internet' "$u  ($($sites[$u]))" $ok $why 'Ask IT to allow this address on the company network / proxy.'
}

Write-Host "Checking GitHub access..." -ForegroundColor Cyan
if (Get-Command gh -ErrorAction SilentlyContinue) {
  gh auth status *> $null; $signed = ($LASTEXITCODE -eq 0)
  Add-Row 'GitHub' 'gh signed in' $signed $(if ($signed) { 'yes' } else { 'no' }) 'Run: gh auth login --web  (sign in as the account that owns the project).'
  if ($signed) {
    gh repo view Alkuptan/tool-construction-newsletters --json name *> $null
    Add-Row 'GitHub' 'Can see the project' ($LASTEXITCODE -eq 0) '' 'Sign in with the GitHub account that has access to Alkuptan/tool-construction-newsletters.'
  }
}

$table = $results | Format-Table -AutoSize -Wrap | Out-String -Width 250
Write-Host $table
$bad = @($results | Where-Object { $_.Status -ne "OK" }).Count
Write-Host "$bad item(s) need attention." -ForegroundColor Yellow
# Save a copy where this laptop allows it (the Desktop may be on OneDrive or absent).
$saved = $null
foreach ($dir in @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("MyDocuments"), $env:TEMP, (Get-Location).Path)) {
  if (-not $dir -or -not (Test-Path $dir)) { continue }
  try { $p = Join-Path $dir "laptop-check.txt"; $table | Out-File -FilePath $p -Encoding utf8 -ErrorAction Stop; $saved = $p; break } catch { }
}
if ($saved) { Write-Host "Saved to $saved - send that file back." -ForegroundColor Yellow } else { Write-Host "Could not save a file - copy the table above instead." -ForegroundColor Yellow }
