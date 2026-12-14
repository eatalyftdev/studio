param(
    [switch]$SkipGitPull
)

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

if (-not $SkipGitPull) {
    Write-Host "=== STEP 1: PULL LATEST MAIN FROM GITHUB ==="
    git --no-pager checkout main
    if ($LASTEXITCODE -ne 0) { Write-Error "Failed to checkout main"; exit 1 }
    git --no-pager pull origin main
    if ($LASTEXITCODE -ne 0) { Write-Error "Failed to pull origin main"; exit 1 }
}

$CommitSha = (git --no-pager rev-parse --short HEAD).Trim()
Write-Host "Building commit: $CommitSha"

$BuildArgs = @()
if (Test-Path ".env.staging.build") {
    Write-Host "Loading public build args from .env.staging.build..."
    Get-Content ".env.staging.build" | ForEach-Object {
        $line = $_.Trim()
        if ($line -and -not $line.StartsWith("#") -and $line.StartsWith("NEXT_PUBLIC_")) {
            $BuildArgs += "--build-arg"
            $BuildArgs += $line
        }
    }
}

New-Item -ItemType Directory -Force -Path "dist-vps" | Out-Null

Write-Host "`n=== STEP 2: BUILD LINUX AMD64 DOCKER ARTIFACT ==="
$ImageTag = "eatalyft-vps-builder:$CommitSha"
docker build --platform linux/amd64 -f Dockerfile.vps-build -t $ImageTag @BuildArgs .
if ($LASTEXITCODE -ne 0) {
    Write-Error "Docker build failed with exit code $LASTEXITCODE"
    exit $LASTEXITCODE
}

Write-Host "`n=== STEP 3: EXTRACT ARTIFACT TARBALL ==="
$ContainerName = "eatalyft-extract-$CommitSha"
docker rm -f $ContainerName 2>$null | Out-Null
docker create --name $ContainerName $ImageTag | Out-Null
$ArtifactPath = "dist-vps\eatalyft-staging-$CommitSha.tar.gz"
docker cp "${ContainerName}:/out/eatalyft-staging-artifact.tar.gz" $ArtifactPath
$CpExit = $LASTEXITCODE
docker rm -f $ContainerName | Out-Null

if ($CpExit -ne 0 -or -not (Test-Path $ArtifactPath)) {
    Write-Error "Failed to extract artifact from Docker container"
    exit 1
}

Copy-Item $ArtifactPath "dist-vps\eatalyft-staging-latest.tar.gz" -Force
$Hash = (Get-FileHash "dist-vps\eatalyft-staging-latest.tar.gz" -Algorithm SHA256).Hash
$SizeMB = [Math]::Round((Get-Item "dist-vps\eatalyft-staging-latest.tar.gz").Length / 1MB, 2)

Write-Host "`n============================================================"
Write-Host "BUILD & PACKAGE SUCCEEDED"
Write-Host "Commit:   $CommitSha"
Write-Host "Artifact: dist-vps\eatalyft-staging-latest.tar.gz ($SizeMB MB)"
Write-Host "SHA256:   $Hash"
Write-Host "============================================================"