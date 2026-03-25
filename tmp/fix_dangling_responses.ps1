$files = Get-ChildItem -Path src -Include *.ts,*.tsx -Recurse
foreach ($file in $files) {
    $content = [System.IO.File]::ReadAllText($file.FullName)
    $changed = $false
    
    # Pattern: (error as Error).message }, { status: 500 });
    # Specifically when it follows a 'catch (error) {' block
    if ($content -match 'catch \(error\) \{\r?\n\s*\(error as Error\)\.message \}, \{ status: 500 \}\);') {
        $content = $content -replace 'catch \(error\) \{\r?\n\s*\(error as Error\)\.message \}, \{ status: 500 \}\);', "catch (error) {`n    console.error('Operation failed:', (error as Error).message);`n    return NextResponse.json({ error: (error as Error).message }, { status: 500 });"
        $changed = $true
    }

    if ($changed) {
        [System.IO.File]::WriteAllText($file.FullName, $content)
        Write-Host "Repaired dangling NextResponse in: $($file.FullName)"
    }
}
