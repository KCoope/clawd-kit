# Removes what install.ps1 added: Clawd, his marketplace, both themes and the window block.
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1
param([string]$DocumentsDir = [Environment]::GetFolderPath('MyDocuments'))

$config = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME '.claude' }
foreach ($mod in 'clawd', 'clawd-peaks') { # clawd-peaks: the blue one of 0.5.0 and before
  if (Get-Command claude -CommandType Application -ErrorAction SilentlyContinue) {
    & claude plugin uninstall "$mod@$mod" 2>$null | Out-Null
    & claude plugin marketplace remove $mod 2>$null | Out-Null
  }
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue (Join-Path $config "mods\$mod")
}
Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $config 'themes\clawd.json'), (Join-Path $config 'themes\clawd-blue.json')

foreach ($p in (Join-Path $DocumentsDir 'WindowsPowerShell\profile.ps1'), (Join-Path $DocumentsDir 'PowerShell\profile.ps1')) {
  if (-not (Test-Path $p)) { continue }
  $b = [IO.File]::ReadAllBytes($p)
  $enc = New-Object System.Text.UTF8Encoding $false; $skipBytes = 0
  if ($b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF) { $enc = New-Object System.Text.UTF8Encoding $true; $skipBytes = 3 }
  elseif ($b.Length -ge 2 -and $b[0] -eq 0xFF -and $b[1] -eq 0xFE) { $enc = [Text.Encoding]::Unicode; $skipBytes = 2 }
  elseif ($b.Length -ge 2 -and $b[0] -eq 0xFE -and $b[1] -eq 0xFF) { $enc = [Text.Encoding]::BigEndianUnicode; $skipBytes = 2 }
  elseif ($b | Where-Object { $_ -gt 127 } | Select-Object -First 1) { Write-Host "$p has characters this script can't safely rewrite; delete its clawd window colour block by hand."; continue }
  $text = $enc.GetString($b, $skipBytes, $b.Length - $skipBytes)
  if ($text -notmatch '# >>> clawd window colour') { continue }
  $out = New-Object System.Collections.Generic.List[string]
  $skip = $false; $blank = 0; $above = 0; $held = New-Object System.Collections.Generic.List[string]
  foreach ($l in ($text -split "\r?\n")) {
    if ($l -match '^# >>> clawd window colour') {
      if ($skip) { while ($above -gt 0) { $out.Add(''); $above-- }; $out.AddRange($held) } # no closing line: what followed is not ours
      $skip = $true; $above = $blank; $blank = 0; $held.Clear(); $held.Add($l); continue
    }
    if ($skip) { $held.Add($l); if ($l -match '^# <<< clawd window colour') { $skip = $false }; continue }
    if ($l -eq '') { $blank++; continue }
    while ($blank -gt 0) { $out.Add(''); $blank-- }
    $out.Add($l)
  }
  if ($skip) { while ($above -gt 0) { $out.Add(''); $above-- }; $out.AddRange($held) }
  while ($blank -gt 0) { $out.Add(''); $blank-- }
  if (@($out) -match '^# >>> clawd window colour') { Write-Host "$p still holds part of Clawd's window colour block. Its last line is missing, so what is left is yours to delete." }
  [IO.File]::WriteAllText($p, (($out -join "`r`n").TrimEnd("`r", "`n") + "`r`n"), $enc)
}

Write-Host 'Clawd is gone. Open a new terminal tab; if Claude Code still shows the Clawd colours, run /theme and pick another.'
