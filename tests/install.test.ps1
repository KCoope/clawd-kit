# install.ps1 and uninstall.ps1 in throwaway folders. Windows only. About 2 minutes.
#   powershell -NoProfile -ExecutionPolicy Bypass -File tests\install.test.ps1
$kit = (Resolve-Path (Join-Path $PSScriptRoot '..\clawd-kit')).Path
$Base = Join-Path ([IO.Path]::GetTempPath()) ('clawd-test-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force $Base | Out-Null
$realUser = $env:USERPROFILE; $realHome = $env:HOME; $realConfig = $env:CLAUDE_CONFIG_DIR
$script:pass = 0; $script:fail = 0
$env:WT_SESSION = 'x' # as in Windows Terminal, where Claude Code's plain lists look different from Git Bash's (GOTCHAS 34)
function Ok($name, [scriptblock]$test) { $r = $false; try { $r = [bool](& $test) } catch { $r = $false }; if ($r) { "PASS  $name"; $script:pass++ } else { "FAIL  $name"; $script:fail++ } }
function Home($n) { $h = Join-Path $Base $n; New-Item -ItemType Directory -Force (Join-Path $h 'Documents'), (Join-Path $h 'AppData/Local') | Out-Null; $h } # without the second, PowerShell drops its module cache in the repo
function Use($h) { $env:USERPROFILE = $h; $env:HOME = $h; $env:CLAUDE_CONFIG_DIR = Join-Path $h '.claude' }
# Input is always piped, so the installer never waits at its question (GOTCHAS 17); $answer is what it reads.
function Run($h, $s, $from = $kit, $choice = '', $answer = '') {
  Use $h
  $extra = @(); if ($choice) { $extra = @($choice -split ' ') }
  $out = $answer | & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $from $s) @extra -DocumentsDir (Join-Path $h 'Documents') 2>&1 | Out-String
  $script:code = $LASTEXITCODE
  Set-Content -Path (Join-Path $h 'out.txt') -Value $out
  $out
}
# The Clawd folders, plugins and marketplaces in a home, on one line.
function Clawds($h) {
  Use $h
  $p = @((& claude plugin list --json 2>$null) | ForEach-Object { if ($_ -match '^\s*"id": "(clawd[a-z-]*)@') { $Matches[1] } } | Sort-Object) -join ' '
  $m = @((& claude plugin marketplace list --json 2>$null) | ForEach-Object { if ($_ -match '^\s*"name": "(clawd[a-z-]*)"') { $Matches[1] } } | Sort-Object) -join ' '
  $d = @(Get-ChildItem -Directory (Join-Path $h '.claude\mods') -Filter 'clawd*' -ErrorAction SilentlyContinue | ForEach-Object { $_.Name } | Sort-Object) -join ' '
  "mods: $d | plugins: $p | markets: $m"
}
$One = 'mods: clawd | plugins: clawd | markets: clawd'
function Pick($h) { $m = [regex]::Match([IO.File]::ReadAllText((Join-Path $h '.claude\mods\clawd\hooks\pick.ts')), "(?m)^export const pick: Pick = \{ strip: '([a-z]*)', colour: '([a-z]*)', since: ([0-9]*) \}\r?$"); $script:since = [long]$m.Groups[3].Value; "$($m.Groups[2].Value) $($m.Groups[1].Value)" }
function Is($h, $o, $want) { $script:code -eq 0 -and $o -notmatch 'Failed' -and (Clawds $h) -eq $One -and (Pick $h) -eq $want -and (Blocks (Prof $h)) -eq 1 -and (Parses (Prof $h)) }
function Prof($h) { Join-Path $h 'Documents\WindowsPowerShell\profile.ps1' }
function Blocks($p) { if (Test-Path $p) { ([regex]::Matches([IO.File]::ReadAllText($p), '>>> clawd window colour')).Count } else { 0 } }
function Parses($p) { $e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile($p, [ref]$null, [ref]$e); -not $e }
function HasPlugin($h) { Use $h; ((& claude plugin list --json 2>$null) -join ' ') -match '"clawd@clawd"' }
function Markets($h) { Use $h; @((& claude plugin marketplace list --json 2>$null) | Where-Object { $_ -match '"name": "clawd"' }).Count }

try {
  $h = Home 'fresh'
  $o = Run $h 'install.ps1'
  Ok 'fresh: one block in the profile' { (Blocks (Prof $h)) -eq 1 }
  Ok 'fresh: the profile parses' { Parses (Prof $h) }
  Ok 'fresh: orange mod, both themes and plugin in place, says to pick Clawd' { (Test-Path (Join-Path $h '.claude\mods\clawd\hooks\register.tsx')) -and (Test-Path (Join-Path $h '.claude\themes\clawd.json')) -and (Test-Path (Join-Path $h '.claude\themes\clawd-blue.json')) -and (Clawds $h) -eq $One -and $o -match 'pick Clawd\.' }
  $o = Run $h 'install.ps1'
  Ok 'rerun: still one block, one marketplace, one plugin' { (Blocks (Prof $h)) -eq 1 -and (Markets $h) -eq 1 -and (HasPlugin $h) }

  # upgrade: a changed mod over the first install
  $next = Join-Path $Base 'next-kit'; Copy-Item -Recurse $kit $next
  Add-Content -Path (Join-Path $next 'clawd\hooks\register.tsx') -Value '// upgrade marker' -Encoding ascii
  $o = Run $h 'install.ps1' $next
  Ok 'upgrade: the new mod is in place' { [IO.File]::ReadAllText((Join-Path $h '.claude\mods\clawd\hooks\register.tsx')) -match 'upgrade marker' }
  Ok 'upgrade: nothing doubled' { (Blocks (Prof $h)) -eq 1 -and (Markets $h) -eq 1 -and (HasPlugin $h) }

  $h = Home 'bom'
  $p = Prof $h; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null
  [IO.File]::WriteAllText($p, "Set-Location C:\`r`n`$env:KEEP = 'caf" + [char]0xE9 + "'`r`n", (New-Object System.Text.UTF8Encoding $true))
  $o = Run $h 'install.ps1'
  $b = [IO.File]::ReadAllBytes($p)
  Ok 'UTF-8 profile: byte-order mark kept' { $b[0] -eq 0xEF -and $b[1] -eq 0xBB -and $b[2] -eq 0xBF }
  Ok 'UTF-8 profile: their lines kept, accent intact, one block' { ([IO.File]::ReadAllText($p) -match ("KEEP = 'caf" + [char]0xE9 + "'")) -and (Blocks $p) -eq 1 }

  $h = Home 'utf16'
  $p = Prof $h; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null
  [IO.File]::WriteAllText($p, "Set-Location C:\`r`n", [Text.Encoding]::Unicode)
  $o = Run $h 'install.ps1'
  $b = [IO.File]::ReadAllBytes($p)
  Ok 'UTF-16 profile: stays UTF-16 with its block' { $b[0] -eq 0xFF -and $b[1] -eq 0xFE -and ([Text.Encoding]::Unicode.GetString($b) -match '>>> clawd window colour') }

  $h = Home 'ansi'
  $p = Prof $h; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null
  [IO.File]::WriteAllBytes($p, [byte[]](0x23, 0x20, 0x63, 0x61, 0x66, 0xE9, 0x0D, 0x0A))
  $before = [IO.File]::ReadAllBytes($p)
  $o = Run $h 'install.ps1'
  Ok 'ANSI profile with an accent: left untouched, and says why' { ([IO.File]::ReadAllBytes($p) -join ',') -eq ($before -join ',') -and $o -match "characters this script can't safely rewrite" }

  $h = Home 'half'
  $p = Prof $h; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null
  [IO.File]::WriteAllText($p, "`$env:KEEP = 1`r`n`r`n# >>> clawd window colour (half of it was deleted by hand)`r`n`$env:AFTER = 1`r`n`r`n`$env:LAST = 1`r`n")
  $o = Run $h 'install.ps1'; $o = Run $h 'install.ps1'
  $t = [IO.File]::ReadAllText($p)
  Ok 'half-deleted block: everything after it is kept, with one whole block' { $t.Contains('$env:AFTER = 1') -and $t.Contains('$env:LAST = 1') -and [regex]::Matches($t, '(?m)^# <<< clawd window colour').Count -eq 1 }
  $o = Run $h 'uninstall.ps1'
  $t = [IO.File]::ReadAllText($p)
  Ok 'half-deleted block: uninstalling keeps it all too' { $t.Contains('$env:AFTER = 1') -and $t.Contains('$env:LAST = 1') -and -not $t.Contains('# <<< clawd window colour') }
  Ok 'half-deleted block: uninstalling says what is left' { $o -match 'still holds part of' }

  $h = Home 'ownfn'
  $p = Prof $h; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null
  [IO.File]::WriteAllText($p, "function claude { & claude.exe --verbose @args }`r`n")
  $o = Run $h 'install.ps1'
  Ok 'own function: no block, says why' { (Blocks $p) -eq 0 -and $o -match 'already has its own claude command' }

  $h = Home 'ownalias'
  $p = Prof $h; New-Item -ItemType Directory -Force (Split-Path $p) | Out-Null
  [IO.File]::WriteAllText($p, "Set-Alias claude C:\tools\claude.exe`r`n")
  $o = Run $h 'install.ps1'
  Ok 'own alias: no block, Clawd still installed' { (Blocks $p) -eq 0 -and (Test-Path (Join-Path $h '.claude\themes\clawd.json')) }

  # his colour and his strip, in any order, and one at a time
  $h = Home 'picks'
  $p = Prof $h
  $o = Run $h 'install.ps1' $kit 'blue'
  Ok 'blue: blue with the simple strip, says to pick Clawd Blue and how to swap' { (Is $h $o 'blue simple') -and $script:since -eq 0 -and $o -match 'pick Clawd Blue\.' -and $o -match '/clawd valley or /clawd simple' -and $o -match '/theme for the colour' }
  $o = Run $h 'install.ps1' $kit 'VALLEY'
  Ok 'then the valley, in capitals: still blue, and newer than any /clawd pick' { (Is $h $o 'blue valley') -and $script:since -gt 1000000000 }
  $was = $script:since; $o = Run $h 'install.ps1'
  Ok 'a rerun with no word keeps both, and leaves a later /clawd pick alone' { (Is $h $o 'blue valley') -and $script:since -eq $was }
  $o = Run $h 'install.ps1' $kit 'simple orange'
  Ok 'both at once, strip first' { (Is $h $o 'orange simple') -and $o -match 'pick Clawd\.' }
  [IO.File]::WriteAllText((Join-Path $h '.claude\mods\clawd\hooks\pick.ts'), "export const pick: Pick = { strip: 'valley' }`n"); $o = Run $h 'install.ps1'
  Ok 'a pick file with parts missing: keeps what it names, the rest as the first time' { (Is $h $o 'orange valley') -and $script:since -eq 0 }
  $o = Run $h 'install.ps1' $kit 'blue valley'
  Ok 'both, colour first' { Is $h $o 'blue valley' }
  foreach ($bad in 'green', 'orange vally', 'orange simple now') {
    $o = Run $h 'install.ps1' $kit $bad
    Ok "a wrong word ($bad): stops, says so, changes nothing" { $script:code -eq 1 -and $o -match 'Pick orange or blue, and simple or valley, like this: powershell -NoProfile -ExecutionPolicy Bypass -File \.\\install\.ps1 blue valley' -and (Pick $h) -eq 'blue valley' -and (Clawds $h) -eq $One }
  }

  # what the block hands to Claude Code in each theme, seen by a stand-in, and that none of it stays afterwards
  $fake = Join-Path $Base 'fake'; New-Item -ItemType Directory -Force $fake | Out-Null
  Set-Content -Path (Join-Path $fake 'claude.cmd') -Encoding ascii -Value '@echo off', 'echo night=%CLAWD_NIGHT% colour=%COLORTERM%'
  $blockFn = Join-Path $Base 'block-fn.ps1'
  [IO.File]::WriteAllText($blockFn, ([IO.File]::ReadAllText($p) -replace '-not \[Console\]::IsOutputRedirected', '$true'))
  $brownFn = Join-Path $Base 'brown-fn.ps1' # the block of someone who picked orange
  [IO.File]::WriteAllText($brownFn, [IO.File]::ReadAllText($blockFn).Replace("  `$night = '#0f1724'", "  `$night = '#211812'"))
  $look = Join-Path $Base 'look'; New-Item -ItemType Directory -Force $look | Out-Null
  function Gives($theme, $set, $fn = $blockFn) {
    if ($theme) { [IO.File]::WriteAllText((Join-Path $look 'settings.json'), "{`"model`":`"x`",`"theme`":`"$theme`"}") } else { Remove-Item (Join-Path $look 'settings.json') -ErrorAction SilentlyContinue }
    $o = & powershell.exe -NoProfile -Command "Remove-Item env:WT_SESSION, env:TERM_PROGRAM, env:CLAWD_WINDOW, env:COLORTERM, env:CLAWD_NIGHT -ErrorAction SilentlyContinue; `$env:CLAUDE_CONFIG_DIR = '$look'; `$env:PATH = '$fake;' + `$env:PATH; $set; . '$fn'; claude; 'after=' + `$env:CLAWD_NIGHT + `$env:COLORTERM" | Out-String
    $tint = [regex]::Match($o, '\x1b\]11;([^\x07]*)\x07').Groups[1].Value
    ("window=$tint " + ((($o -replace '\x1b\][^\x07]*\x07', '') -split '\r?\n' | Where-Object { $_ }) -join ' '))
  }
  Ok 'no marker left in the block' { -not [IO.File]::ReadAllText($p).Contains('@TINT@') }
  Ok 'Clawd theme: brown window, and he is told' { (Gives 'custom:clawd' "`$env:WT_SESSION = 'x'") -eq 'window=#211812 night=#211812 colour=truecolor after=' }
  Ok 'Clawd Blue theme: navy window, and he is told' { [IO.File]::ReadAllText($blockFn) -ne [IO.File]::ReadAllText($brownFn) -and (Gives 'custom:clawd-blue' "`$env:WT_SESSION = 'x'" $brownFn) -eq 'window=#0f1724 night=#0f1724 colour=truecolor after=' }
  Ok "the one-line install's themes: the same two window colours" { (Gives 'custom:clawd:clawd-blue' "`$env:WT_SESSION = 'x'" $brownFn) -eq 'window=#0f1724 night=#0f1724 colour=truecolor after=' -and (Gives 'custom:clawd:clawd' "`$env:WT_SESSION = 'x'") -eq 'window=#211812 night=#211812 colour=truecolor after=' }
  Ok 'another theme, or no settings yet: the colour picked here' { (Gives 'dark' "`$env:WT_SESSION = 'x'") -eq 'window=#0f1724 night=#0f1724 colour=truecolor after=' -and (Gives '' "`$env:WT_SESSION = 'x'") -eq 'window=#0f1724 night=#0f1724 colour=truecolor after=' }
  Ok 'the classic console: neither' { (Gives 'custom:clawd' "`$x = 1") -eq 'window= night= colour= after=' }

  # over the one-line install, which reads the repo itself: his pick was ignored there (2026-12-23)
  function ReadsFrom($h) { Use $h; [regex]::Match(((& claude plugin list --json 2>$null) -join "`n"), '"id": "clawd@clawd"[^}]*"readFromFolder": "([^"]*)"').Groups[1].Value.Replace('\\', '\') }
  $h = Home 'line'; Use $h
  & claude plugin install clawd --marketplace (Split-Path $kit) 2>&1 | Out-Null
  $had = ReadsFrom $h; $o = Run $h 'install.ps1' $kit 'blue valley'
  Ok 'over the one-line install: one Clawd, from the installer, as picked' { $had -like '*\clawd-kit\clawd' -and (Is $h $o 'blue valley') -and (ReadsFrom $h) -like '*\.claude\mods\clawd' }

  # from 0.5.0, where the blue Clawd was a mod of his own
  $zip = Join-Path $Base 'old.zip'; $old = Join-Path $Base 'old-kit'
  & git -C (Split-Path $kit) archive --format=zip -o $zip v0.5.0 clawd-kit 2>$null
  if (Test-Path $zip) {
    Expand-Archive $zip $old
    foreach ($was in 'orange', 'blue') {
      $h = Home "from-$was"
      $o = Run $h 'install.ps1' (Join-Path $old 'clawd-kit') $was
      $had = Clawds $h; $o = Run $h 'install.ps1'
      Ok "from 0.5.0 ${was}: stays $was, one mod, one new block" { $had -match 'plugins: clawd' -and (Is $h $o "$was simple") -and [IO.File]::ReadAllText((Prof $h)).Contains('CLAWD_NIGHT') }
    }
  } else { Ok "the 0.5.0 kit is in the repo's history" { $false } }

  # the questions, with the console check forced on; Read-Host takes the piped answers (its own line never reaches a pipe)
  $ask = Join-Path $Base 'ask-kit'; Copy-Item -Recurse $kit $ask
  $src = [IO.File]::ReadAllText((Join-Path $kit 'install.ps1'))
  [IO.File]::WriteAllText((Join-Path $ask 'install.ps1'), $src.Replace('$words.Count -eq 0 -and -not [Console]::IsInputRedirected', '$words.Count -eq 0'))
  $h = Home 'ask'
  $o = Run $h 'install.ps1' $ask '' @('', '')
  Ok 'questions: both asked, and Enter the first time gives orange and simple' { -not [IO.File]::ReadAllText((Join-Path $ask 'install.ps1')).Contains('IsInputRedirected') -and $o -match 'Which colour\?' -and $o -match 'Which strip' -and (Is $h $o 'orange simple') }
  $o = Run $h 'install.ps1' $ask '' @('2', '2')
  Ok 'questions: 2 and 2 give the blue valley' { Is $h $o 'blue valley' }
  $o = Run $h 'install.ps1' $ask '' @('', 'simple')
  Ok 'questions: Enter keeps the colour, and a word does as well as a number' { (Is $h $o 'blue simple') }
  $o = Run $h 'install.ps1' $ask '' @('7', '')
  Ok 'questions: a wrong answer changes nothing' { $script:code -eq 1 -and $o -match 'Pick orange or blue' -and (Pick $h) -eq 'blue simple' }

  # when the wrapper tints, with the console check forced on
  $h = Join-Path $Base 'fresh'
  $fnFile = Join-Path $Base 'fn.ps1'
  [IO.File]::WriteAllText($fnFile, ([IO.File]::ReadAllText((Prof $h)) -replace '-not \[Console\]::IsOutputRedirected', '$true'))
  function Tint($envs) {
    $set = ($envs.GetEnumerator() | ForEach-Object { "`$env:$($_.Key) = '$($_.Value)';" }) -join ' '
    $o = & powershell.exe -NoProfile -Command "Remove-Item env:WT_SESSION, env:TERM_PROGRAM, env:CLAWD_WINDOW -ErrorAction SilentlyContinue; $set . '$fnFile'; claude --version | Out-Null" | Out-String
    $o.Contains([string][char]27 + ']11;')
  }
  Ok 'tints in Windows Terminal' { Tint @{ WT_SESSION = 'x' } }
  Ok 'tints in VS Code' { Tint @{ TERM_PROGRAM = 'vscode' } }
  Ok 'leaves the classic console alone' { -not (Tint @{}) }
  Ok 'CLAWD_WINDOW=0 turns it off' { -not (Tint @{ WT_SESSION = 'x'; CLAWD_WINDOW = '0' }) }
  Ok 'CLAWD_WINDOW=1 forces it' { Tint @{ CLAWD_WINDOW = '1' } }
  $codes = Join-Path $Base 'codes.ps1'
  Set-Content -Path $codes -Encoding ascii -Value @(
    ". '$fnFile'",
    'claude --version | Out-Null; $a = $LASTEXITCODE',
    'claude --no-such-flag 2>$null | Out-Null; $b = $LASTEXITCODE',
    "'x' | claude --version | Out-Null; `$c = `$LASTEXITCODE",
    '"$a $b $c"')
  $env:WT_SESSION = $null # no window colour among the codes
  $exitCodes = (& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $codes | Out-String).Trim()
  Ok "keeps exit codes and takes piped input ($exitCodes)" { $exitCodes -match '^0 [1-9]\d* 0$' }

  $h = Join-Path $Base 'bom'
  $o = Run $h 'uninstall.ps1'
  $p = Prof $h; $b = [IO.File]::ReadAllBytes($p)
  Ok 'uninstall: block gone, their lines and mark kept' { (Blocks $p) -eq 0 -and $b[0] -eq 0xEF -and ([IO.File]::ReadAllText($p) -match 'KEEP') }
  Ok 'uninstall: mod, both themes, plugin and marketplace gone' { -not (Test-Path (Join-Path $h '.claude\mods\clawd')) -and -not (Test-Path (Join-Path $h '.claude\themes\clawd.json')) -and -not (Test-Path (Join-Path $h '.claude\themes\clawd-blue.json')) -and -not (HasPlugin $h) -and (Markets $h) -eq 0 }
  $o = Run $h 'uninstall.ps1'
  Ok 'uninstall twice: no error' { $o -match 'Clawd is gone' }
  $h = Join-Path $Base 'picks'
  $o = Run $h 'uninstall.ps1'
  Ok 'uninstall the blue valley: no Clawd, theme or block left' { (Clawds $h) -eq 'mods:  | plugins:  | markets: ' -and -not (Test-Path (Join-Path $h '.claude\themes\clawd-blue.json')) -and (Blocks (Prof $h)) -eq 0 }
} finally {
  $env:USERPROFILE = $realUser; $env:HOME = $realHome
  if ($realConfig) { $env:CLAUDE_CONFIG_DIR = $realConfig } else { Remove-Item env:CLAUDE_CONFIG_DIR -ErrorAction SilentlyContinue }
  Remove-Item -Recurse -Force $Base -ErrorAction SilentlyContinue
}
"install.ps1: $script:pass passed, $script:fail failed"
if ($script:fail -gt 0) { exit 1 }
