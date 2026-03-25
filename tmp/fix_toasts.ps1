$files = Get-ChildItem -Path src -Include *.ts,*.tsx -Recurse
foreach ($file in $files) {
    $content = [System.IO.File]::ReadAllText($file.FullName)
    $changed = $false
    
    # Pattern 1: (error as Error).message, variant: 'destructive' });
    if ($content -match '\(error as Error\)\.message, variant: ''destructive'' \}\);') {
        $content = $content -replace '\(error as Error\)\.message, variant: ''destructive'' \}\);', 'toast({ title: "Error", description: (error as Error).message, variant: "destructive" });'
        $changed = $true
    }
    
    # Pattern 2: (error as Error).message });
    if ($content -match '\(error as Error\)\.message \}\);') {
        $content = $content -replace '\(error as Error\)\.message \}\);', 'toast({ title: "Error", description: (error as Error).message, variant: "destructive" });'
        $changed = $true
    }

    if ($changed) {
        [System.IO.File]::WriteAllText($file.FullName, $content)
        Write-Host "Repaired: $($file.FullName)"
    }
}
