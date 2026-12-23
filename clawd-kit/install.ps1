# Clawd for Claude Code on Windows PowerShell and PowerShell 7. Safe to rerun.
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1                asks for his colour and his strip
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 blue valley    or name them: orange or blue, simple or valley. One word changes only that one.
# -DocumentsDir puts the profiles elsewhere, for tests.
param([string]$Clawd = '', [string]$Second = '', [string]$Rest = '', [string]$DocumentsDir = [Environment]::GetFolderPath('MyDocuments'))

if ($IsMacOS -or $IsLinux) { Write-Host 'On macOS and Linux, run install.sh instead: bash install.sh'; exit 1 }
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$config = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME '.claude' }

if (-not (Get-Command claude -CommandType Application -ErrorAction SilentlyContinue)) {
  Write-Host "Claude Code isn't on the PATH in this PowerShell. Install it first, then run this again."
  exit 1
}

# His colour and his strip: the words given, else the answers, else what is installed now (orange and simple the first time).
$dest = Join-Path $config 'mods\clawd'
$pickFile = Join-Path $dest 'hooks\pick.ts'
$pick = @{ colour = 'orange'; strip = 'simple'; since = '0' }
if (Test-Path -LiteralPath $pickFile) {
  $line = [IO.File]::ReadAllText($pickFile)
  foreach ($k in 'colour', 'strip', 'since') { if ($line -match "(?m)^export const pick.*\b${k}: '?([a-z0-9]+)") { $pick[$k] = $Matches[1] } }
} elseif (Test-Path -LiteralPath (Join-Path $config 'mods\clawd-peaks')) { $pick.colour = 'blue' } # the blue Clawd was a mod of his own before 0.6.0
$words = @("$Clawd $Second $Rest" -split '\s+' | Where-Object { $_ })
if ($words.Count -eq 0 -and -not [Console]::IsInputRedirected) {
  Write-Host 'Which colour?'
  Write-Host '  1  orange'
  Write-Host '  2  blue'
  $answer = "$(Read-Host "Type 1 or 2, or press Enter for $($pick.colour)")".Trim()
  if ($answer -eq '1') { $answer = 'orange' } elseif ($answer -eq '2') { $answer = 'blue' }
  if ($answer) { $words += $answer }
  Write-Host 'Which strip above your prompt?'
  Write-Host '  1  simple: he runs and jumps while Claude works'
  Write-Host '  2  valley: he acts out what Claude is doing'
  $answer = "$(Read-Host "Type 1 or 2, or press Enter for $($pick.strip)")".Trim()
  if ($answer -eq '1') { $answer = 'simple' } elseif ($answer -eq '2') { $answer = 'valley' }
  if ($answer) { $words += $answer }
}
foreach ($word in $words) {
  $word = $word.ToLowerInvariant()
  if ($word -eq 'orange' -or $word -eq 'blue') { $pick.colour = $word }
  elseif ($word -eq 'simple' -or $word -eq 'valley') { $pick.strip = $word; $pick.since = [string][DateTimeOffset]::UtcNow.ToUnixTimeSeconds() } # tells the mod this strip is newer than one picked with /clawd
  else { Write-Host 'Pick orange or blue, and simple or valley, like this: powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 blue valley'; exit 1 }
}
if ($pick.colour -eq 'blue') { $theme = 'Clawd Blue'; $tint = '#0f1724' } else { $theme = 'Clawd'; $tint = '#211812' }
# whole names, since clawd also matches clawd-peaks (GOTCHAS 16), and as JSON, since the plain list looks different in each terminal (GOTCHAS 34)
function Test-ClawdMarket($name) { ((& claude plugin marketplace list --json 2>$null) -join "`n") -match "`"name`":\s*`"$name`"" }
function Test-ClawdPlugin($name) { ((& claude plugin list --json 2>$null) -join "`n") -match "`"id`":\s*`"$name@$name`"" }

# The blue Clawd of 0.5.0 and before comes out first: both would draw above the prompt and answer /clawd.
if (Test-ClawdPlugin 'clawd-peaks') { & claude plugin uninstall 'clawd-peaks@clawd-peaks' | Out-Null }
if (Test-ClawdMarket 'clawd-peaks') { & claude plugin marketplace remove 'clawd-peaks' | Out-Null }
$peaks = Join-Path $config 'mods\clawd-peaks'
if (Test-Path -LiteralPath $peaks) { Remove-Item -Recurse -Force -LiteralPath $peaks }

# A Clawd installed straight from GitHub comes out too: it has the same name, and it can't hold what was picked here.
$ours = ((& claude plugin marketplace list --json 2>$null) -join "`n") -match '"path":\s*"[^"]*mods[\\/]+clawd"'
if (-not $ours -and (Test-ClawdMarket 'clawd')) {
  if (Test-ClawdPlugin 'clawd') { & claude plugin uninstall 'clawd@clawd' | Out-Null }
  & claude plugin marketplace remove 'clawd' | Out-Null
}

# The mod installs from the config folder as a one-plugin marketplace.
New-Item -ItemType Directory -Force -Path (Join-Path $config 'mods'), (Join-Path $config 'themes') | Out-Null
if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
Copy-Item -Recurse (Join-Path $here 'clawd') $dest
$line = "export const pick: Pick = { strip: '$($pick.strip)', colour: '$($pick.colour)', since: $($pick.since) }"
[IO.File]::WriteAllText($pickFile, ([IO.File]::ReadAllText($pickFile) -replace '(?m)^export const pick: Pick = [^\r\n]*', $line), (New-Object System.Text.UTF8Encoding $false))
if (Test-ClawdMarket 'clawd') { & claude plugin marketplace update clawd } else { & claude plugin marketplace add $dest }
if ($LASTEXITCODE -ne 0) { Write-Host 'Adding the Clawd marketplace failed; the lines above say why.'; exit 1 }
if (-not (Test-ClawdPlugin 'clawd')) {
  & claude plugin install 'clawd@clawd'
  if ($LASTEXITCODE -ne 0) { Write-Host 'Installing Clawd failed; the lines above say why.'; exit 1 }
}
Copy-Item -Force (Join-Path $here 'clawd/looks/clawd.json') (Join-Path $config 'themes\clawd.json')
Copy-Item -Force (Join-Path $here 'clawd/looks/clawd-blue.json') (Join-Path $config 'themes\clawd-blue.json')

# Window colour: a claude wrapper in each PowerShell profile present.
$block = @'
# >>> clawd window colour (added by Clawd's install.ps1; delete this block to undo)
# Brown or navy while Claude Code runs, to go with your Clawd theme, in Windows Terminal and VS Code only.
# CLAWD_WINDOW=1 forces it, CLAWD_WINDOW=0 turns it off.
function claude {
  $exe = Get-Command claude -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $exe) { Write-Error 'Claude Code is not on the PATH.'; return }
  $night = '@TINT@'
  $settings = Join-Path $(if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME '.claude' }) 'settings.json'
  if ((Test-Path -LiteralPath $settings) -and [IO.File]::ReadAllText($settings) -match '"theme"\s*:\s*"custom:(?:clawd:)?(clawd|clawd-blue)"') {
    $night = if ($Matches[1] -eq 'clawd') { '#211812' } else { '#0f1724' }
  }
  $tint = $false
  if ($env:CLAWD_WINDOW -ne '0' -and -not [Console]::IsOutputRedirected) {
    if ($env:WT_SESSION -or $env:TERM_PROGRAM -eq 'vscode' -or $env:CLAWD_WINDOW -eq '1') { $tint = $true }
  }
  if ($tint) { [Console]::Write([char]27 + ']11;' + $night + [char]7) }
  # Clawd is told the colour, so his night sky can let it through; and these two show full colour without always saying so
  $told = $env:CLAWD_NIGHT; $full = $env:COLORTERM
  if ($tint) { $env:CLAWD_NIGHT = $night }
  if ($env:WT_SESSION -or $env:TERM_PROGRAM -eq 'vscode') { $env:COLORTERM = 'truecolor' }
  try {
    if ($MyInvocation.ExpectingInput) { $input | & $exe.Source @args } else { & $exe.Source @args }
  } finally {
    if ($tint) { [Console]::Write([char]27 + ']111' + [char]7) }
    $env:CLAWD_NIGHT = $told; $env:COLORTERM = $full
  }
}
# <<< clawd window colour
'@
$block = $block.Replace('@TINT@', $tint)

# Drop an old block and the blank lines above it.
function Remove-ClawdBlock([string[]]$lines) {
  $out = New-Object System.Collections.Generic.List[string]
  $skip = $false; $blank = 0; $above = 0; $held = New-Object System.Collections.Generic.List[string]
  foreach ($l in $lines) {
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
  return ,$out.ToArray()
}

# Read a profile in its own encoding; a no-BOM file with non-ASCII bytes is left alone (GOTCHAS 6).
function Read-ClawdProfile([string]$path) {
  if (-not (Test-Path $path)) { return @{ Text = ''; Enc = (New-Object System.Text.UTF8Encoding $false) } }
  $b = [IO.File]::ReadAllBytes($path)
  if ($b.Length -ge 3 -and $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF) { return @{ Text = [Text.Encoding]::UTF8.GetString($b, 3, $b.Length - 3); Enc = (New-Object System.Text.UTF8Encoding $true) } }
  if ($b.Length -ge 2 -and $b[0] -eq 0xFF -and $b[1] -eq 0xFE) { return @{ Text = [Text.Encoding]::Unicode.GetString($b, 2, $b.Length - 2); Enc = [Text.Encoding]::Unicode } }
  if ($b.Length -ge 2 -and $b[0] -eq 0xFE -and $b[1] -eq 0xFF) { return @{ Text = [Text.Encoding]::BigEndianUnicode.GetString($b, 2, $b.Length - 2); Enc = [Text.Encoding]::BigEndianUnicode } }
  foreach ($x in $b) { if ($x -gt 127) { return $null } }
  return @{ Text = [Text.Encoding]::ASCII.GetString($b); Enc = (New-Object System.Text.UTF8Encoding $false) }
}

$notes = New-Object System.Collections.Generic.List[string]
$targets = @(Join-Path $DocumentsDir 'WindowsPowerShell\profile.ps1')
if ((Get-Command pwsh -ErrorAction SilentlyContinue) -or (Test-Path (Join-Path $DocumentsDir 'PowerShell'))) { $targets += Join-Path $DocumentsDir 'PowerShell\profile.ps1' }
foreach ($p in $targets) {
  $f = Read-ClawdProfile $p
  if ($null -eq $f) { $notes.Add("$p has characters this script can't safely rewrite, so the window colour was left out of it. Paste the block from install.ps1 into it by hand if you want it."); continue }
  $kept = (Remove-ClawdBlock ($f.Text -split "\r?\n")) -join "`r`n"
  # their own claude command stays theirs
  if ($kept -match '(?im)^\s*(function\s+(global:)?claude\b|(Set|New)-Alias\s+(-Name\s+)?claude\b)') {
    $notes.Add("$p already has its own claude command, so the window colour was left out. Clawd and the theme work as usual.")
    $text = $kept
  } else {
    $text = $kept.TrimEnd("`r", "`n") + $(if ($kept.Trim()) { "`r`n`r`n" } else { '' }) + ($block -replace "\r?\n", "`r`n")
  }
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $p) | Out-Null
  [IO.File]::WriteAllText($p, $text + "`r`n", $f.Enc)
}

# Profiles load only when scripts are allowed (the lasting setting, not this run's Bypass).
$policy = 'Undefined'
foreach ($s in 'MachinePolicy', 'UserPolicy', 'CurrentUser', 'LocalMachine') {
  $v = [string](Get-ExecutionPolicy -Scope $s)
  if ($v -ne 'Undefined') { $policy = $v; break }
}
if ($policy -eq 'Undefined') { $policy = 'Restricted' }
if ($policy -eq 'Restricted' -or $policy -eq 'AllSigned') {
  $notes.Add("PowerShell is set to $policy, so it won't load the profile that holds the window colour. To allow it: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned")
}

Write-Host ''
Write-Host "Clawd is installed: $($pick.colour), with the $($pick.strip) strip. Open a new terminal tab, type claude, run /theme and pick $theme."
Write-Host 'Swap any time inside Claude Code: /clawd valley or /clawd simple for the strip, /theme for the colour.'
Write-Host 'In VS Code, start it in the terminal (View, Terminal). The Claude Code chat panel does not show him.'
foreach ($n in $notes) { Write-Host $n }
