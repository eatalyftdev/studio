$files = Get-ChildItem -Path src -Include *.ts,*.tsx -Recurse
foreach ($file in $files) {
    $content = [System.IO.File]::ReadAllText($file.FullName)
    $changed = $false
    
    # Fix double toast pattern: toast({ ... description: toast({ ... })
    if ($content -match 'description: toast\(\{') {
        # This is tricky with regex if nested. Let's try a simpler replacement for the known pattern.
        $content = $content -replace 'description: toast\(\{ title: "Error", description: (\(error as Error\)\.message), variant: "destructive" \}\);', 'description: $1'
        $changed = $true
    }

    # Fix another potential double toast pattern if the above didn't catch it
    if ($content -match 'toast\(\{ title: ''[^'']+'', description: toast\(\{') {
         $content = $content -replace 'toast\(\{ title: ''([^'']*)'', description: toast\(\{ title: "Error", description: (\(error as Error\)\.message), variant: "destructive" \}\);', 'toast({ title: "$1", description: $2, variant: "destructive" });'
         $changed = $true
    }

    if ($changed) {
        [System.IO.File]::WriteAllText($file.FullName, $content)
        Write-Host "Fixed double toast in: $($file.FullName)"
    }
}
