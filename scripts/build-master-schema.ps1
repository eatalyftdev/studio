# ============================================================================
# EataLyft - BUILD + SELF-VERIFY supabase\schema\000_master_schema.sql
# Single source of truth: the FILESYSTEM (supabase\migrations\*.sql).
# There is NO hardcoded filename list to drift, type wrong, or corrupt: this
# script enumerates every forward migration on disk (excludes any file whose
# name contains '_reverse'), sorts lexically by name, concatenates byte-true,
# and THEN proves byte-containment of every source inside the master.
#
# Rule #1 honored by construction: nothing is dropped, renamed, retyped, or
# "consolidated". Every statement in the master is a byte-for-byte copy of a
# source forward migration. The only mechanical additions are ASCII separator
# comment lines between files (never inside a file's bytes).
#
# ASCII-7-bit only in this script.
# ============================================================================
$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
$srcDir = Join-Path $repoRoot 'supabase\migrations'
$outDir = Join-Path $repoRoot 'supabase\schema'
if (-not (Test-Path -LiteralPath $outDir)) { New-Item -ItemType Directory -Path $outDir | Out-Null }
$outFile = Join-Path $outDir '000_master_schema.sql'
$manifestFile = Join-Path $outDir '000_master_schema.sources.csv'

# --- Enumerate forward migrations from disk (the ONLY source of truth) -------
$sourceFiles = Get-ChildItem -LiteralPath $srcDir -Filter *.sql |
  Where-Object { $_.Name -notmatch '_reverse' } |
  Sort-Object Name

if ($sourceFiles.Count -eq 0) { throw 'No forward migrations found on disk - aborting, nothing written.' }

# Accumulated raw bytes for the purity report
$acc = 0
foreach ($sf in $sourceFiles) { $acc += $sf.Length }

# --- Build: byte-true concatenation ------------------------------------------
$sb = New-Object System.Text.StringBuilder
$hsep = ('=' * 78)
$sep  = ('-' * 78)

[void]$sb.AppendLine($hsep)
[void]$sb.AppendLine('EataLyft - Supabase MASTER SCHEMA (single authoritative baseline)')
[void]$sb.AppendLine($hsep)
[void]$sb.AppendLine('-- Built low-corruption guard: safe byte-true concatenation of every')
[void]$sb.AppendLine('-- FORWARD migration found on disk under supabase\migrations\ in')
[void]$sb.AppendLine('-- lexical (dependency) order. Reverse migrations are excluded by')
[void]$sb.AppendLine('-- filename (they are the historical undo path, not the baseline).')
[void]$sb.AppendLine('--')
[void]$sb.AppendLine('-- GUARANTEE (rule #1): no column is dropped, renamed, or retyped.')
[void]$sb.AppendLine('-- This file is a byte-true superset of the sources - each source')
[void]$sb.AppendLine('-- file appears verbatim. See supabase\schema\000_master_schema.sources.csv')
[void]$sb.AppendLine('-- for the exact source manifest used to build this file.')
[void]$sb.AppendLine($hsep)
[void]$sb.AppendLine('')

foreach ($sf in $sourceFiles) {
  $raw = [IO.File]::ReadAllText($sf.FullName)
  if ($raw.IndexOf([char]0xFFFD) -ge 0) {
    throw ("Source file contains replacement char (U+FFFD) - refusing to propagate corruption: " + $sf.Name)
  }
  [void]$sb.AppendLine('')
  [void]$sb.AppendLine($sep)
  [void]$sb.AppendLine('-- SOURCE: ' + $sf.Name + ' (byte-true)')
  [void]$sb.AppendLine($sep)
  [void]$sb.AppendLine('')
  [void]$sb.Append($raw)
  if (-not ($raw.EndsWith([char]10) -or $raw.EndsWith([char]13))) {
    [void]$sb.AppendLine('')
  }
  [void]$sb.AppendLine('')
}

[IO.File]::WriteAllText($outFile, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))

# --- Self-verify: byte-containment of every source in the master -------------
$master = [IO.File]::ReadAllText($outFile)
if ($master.IndexOf([char]0xFFFD) -ge 0) { throw 'MASTER CONTAINS U+FFFD - corrupted write. Aborting.' }

$manifest = New-Object System.Collections.Generic.List[string]
$ok = $true
foreach ($sf in $sourceFiles) {
  $raw = [IO.File]::ReadAllText($sf.FullName)
  if (-not $master.Contains($raw)) {
    Write-Output ('FAIL: master does not contain byte-true source: ' + $sf.Name)
    $ok = $false
  }
  $manifest.Add(($sf.Name + ',' + $sf.Length))
}
[IO.File]::WriteAllLines($manifestFile, $manifest, (New-Object System.Text.UTF8Encoding($false)))

Write-Output ('WROTE MASTER: ' + $outFile)
Write-Output ('SOURCES_ON_DISK: ' + $sourceFiles.Count)
Write-Output ('SOURCE_BYTES_TOTAL: ' + $acc)
Write-Output ('MASTER_LINES: ' + (($master -split "`r?`n").Count))
Write-Output ('MASTER_BYTES: ' + ((New-Object System.Text.UTF8Encoding($false)).GetByteCount($master)))
Write-Output ('BYTE_CONTAINMENT_VERIFIED: ' + $ok)
if (-not $ok) { throw 'MASTER IS NOT A BYTE-TRUE SUPERSET OF ALL SOURCES - aborting as FAILED.' }
Write-Output 'SUCCESS: master schema is a byte-true superset of every forward migration on disk.'
