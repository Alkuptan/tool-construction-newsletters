<#
  Newsletter Studio - PDF / JPEG converter
  Opens PowerPoint ONCE and saves every .pptx under a folder as PDF and JPEG
  (next to the .pptx). Uses PowerPoint's own rendering, so output matches the
  template exactly. Nothing to install: needs only Windows PowerShell + Office.

  Usage:  convert.ps1 [-Folder <path>] [-Force] [-DpiScale 2]
          With no -Folder, a folder picker opens.
#>
param(
    [string]$Folder,
    [switch]$Force,          # re-convert even if PDF/JPEG are newer than the PPTX
    [double]$DpiScale = 2.0, # JPEG size multiplier (1 = 96 dpi, 2 = 192 dpi)
    [switch]$NoPdf,
    [switch]$NoJpeg
)

$ErrorActionPreference = 'Stop'

function Select-Folder([string]$start) {
    Add-Type -AssemblyName System.Windows.Forms
    $dlg = New-Object System.Windows.Forms.FolderBrowserDialog
    $dlg.Description = 'Choose the output folder created by Newsletter Studio (all .pptx files inside will be converted)'
    if ($start -and (Test-Path $start)) { $dlg.SelectedPath = $start }
    $owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
    if ($dlg.ShowDialog($owner) -eq 'OK') { return $dlg.SelectedPath }
    return $null
}

if (-not $Folder) {
    $root = Split-Path -Parent $PSScriptRoot
    $Folder = Select-Folder $root
    if (-not $Folder) { Write-Host 'No folder chosen. Nothing to do.'; exit 0 }
}
$Folder = (Resolve-Path -LiteralPath $Folder).Path

$files = @(Get-ChildItem -LiteralPath $Folder -Recurse -Filter *.pptx |
           Where-Object { -not $_.Name.StartsWith('~$') } | Sort-Object FullName)
if ($files.Count -eq 0) { Write-Host "No .pptx files found under $Folder"; exit 0 }

Write-Host "Converting $($files.Count) presentation(s) under:`n  $Folder`n"

# PowerPoint can reject COM calls while it is starting or busy (RPC_E_CALL_REJECTED
# 0x80010001 / RPC_E_SERVERCALL_RETRYLATER 0x8001010A). Retry those for a while.
function Invoke-Retry([scriptblock]$Action, [int]$Tries = 20) {
    for ($t = 1; ; $t++) {
        try { return & $Action }
        catch {
            $hr = $_.Exception.HResult
            $busy = ($hr -eq -2147418111) -or ($hr -eq -2147417846) -or ($_.Exception.Message -match '8001010A|80010001')
            if (-not $busy -or $t -ge $Tries) { throw }
            Start-Sleep -Milliseconds 750
        }
    }
}

$ppt = $null
$ok = 0; $skipped = 0; $failed = @()
try {
    $ppt = Invoke-Retry { New-Object -ComObject PowerPoint.Application }
    $i = 0
    foreach ($f in $files) {
        $i++
        $base   = [System.IO.Path]::Combine($f.DirectoryName, [System.IO.Path]::GetFileNameWithoutExtension($f.Name))
        $pdf    = "$base.pdf"
        $jpg    = "$base.jpg"
        $needPdf  = (-not $NoPdf)  -and ($Force -or -not (Test-Path -LiteralPath $pdf) -or (Get-Item -LiteralPath $pdf).LastWriteTime -lt $f.LastWriteTime)
        $needJpeg = (-not $NoJpeg) -and ($Force -or -not (Test-Path -LiteralPath $jpg) -or (Get-Item -LiteralPath $jpg).LastWriteTime -lt $f.LastWriteTime)
        $label = "[{0}/{1}] {2}" -f $i, $files.Count, $f.Name
        if (-not ($needPdf -or $needJpeg)) { Write-Host "$label  (up to date)"; $skipped++; continue }

        $pres = $null
        try {
            # Open(FileName, ReadOnly, Untitled, WithWindow)
            $path = $f.FullName
            $pres = Invoke-Retry { $ppt.Presentations.Open($path, -1, 0, 0) }
            if ($needPdf) { Invoke-Retry { $pres.SaveAs($pdf, 32) } }          # 32 = ppSaveAsPDF
            if ($needJpeg) {
                $w = [int]($pres.PageSetup.SlideWidth  / 72 * 96 * $DpiScale)
                $h = [int]($pres.PageSetup.SlideHeight / 72 * 96 * $DpiScale)
                Invoke-Retry { $pres.Slides.Item(1).Export($jpg, 'JPG', $w, $h) }
            }
            Write-Host "$label  OK" -ForegroundColor Green
            $ok++
        } catch {
            Write-Host "$label  FAILED: $($_.Exception.Message)" -ForegroundColor Red
            $failed += $f.FullName
        } finally {
            if ($pres) { $pres.Close(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($pres) }
        }
    }
} finally {
    if ($ppt) {
        if ($ppt.Presentations.Count -eq 0) { $ppt.Quit() }
        [void][Runtime.InteropServices.Marshal]::ReleaseComObject($ppt)
    }
    [GC]::Collect(); [GC]::WaitForPendingFinalizers()
}

Write-Host "`nDone. Converted: $ok   Up to date: $skipped   Failed: $($failed.Count)"
if ($failed.Count) { $failed | ForEach-Object { Write-Host "  failed: $_" -ForegroundColor Red }; exit 1 }
