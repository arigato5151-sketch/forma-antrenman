[CmdletBinding()]
param(
  [string]$SigningConfig = (Join-Path $env:USERPROFILE '.forma-signing\signing.json'),
  [string]$Architectures = 'arm64-v8a',
  [switch]$SkipApk,
  [switch]$SkipAab
)

$ErrorActionPreference = 'Stop'

if ($SkipApk -and $SkipAab) {
  Write-Error 'Hem -SkipApk hem -SkipAab seçilemez; en az bir çıktı üretilmelidir.'
  exit 1
}

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$androidDir = Join-Path $repoRoot 'android'

if (-not (Test-Path -LiteralPath $androidDir)) {
  Write-Error "Android klasörü bulunamadı: $androidDir"
  exit 1
}

# İmzalama bilgileri ortam değişkenlerinde yoksa güvenli JSON dosyasından yükle.
$hasEnvSigning =
  [bool]$env:FORMA_STORE_FILE -and
  [bool]$env:FORMA_STORE_PASSWORD -and
  [bool]$env:FORMA_KEY_ALIAS -and
  [bool]$env:FORMA_KEY_PASSWORD

if (-not $hasEnvSigning) {
  if (-not (Test-Path -LiteralPath $SigningConfig)) {
    Write-Error "İmzalama yapılandırması bulunamadı: $SigningConfig. FORMA_* ortam değişkenlerini tanımlayın veya -SigningConfig parametresini verin."
    exit 1
  }
  $cfg = Get-Content -LiteralPath $SigningConfig -Raw | ConvertFrom-Json
  if (-not $cfg.storeFile -or -not $cfg.storePassword -or -not $cfg.keyAlias -or -not $cfg.keyPassword) {
    Write-Error "İmzalama yapılandırması eksik alan içeriyor: $SigningConfig"
    exit 1
  }
  $env:FORMA_STORE_FILE = [string]$cfg.storeFile
  $env:FORMA_STORE_PASSWORD = [string]$cfg.storePassword
  $env:FORMA_KEY_ALIAS = [string]$cfg.keyAlias
  $env:FORMA_KEY_PASSWORD = [string]$cfg.keyPassword
}

if (-not (Test-Path -LiteralPath $env:FORMA_STORE_FILE)) {
  Write-Error "Keystore dosyası bulunamadı: $env:FORMA_STORE_FILE"
  exit 1
}

# JAVA_HOME ve ANDROID_HOME yollarını otomatik bul.
if (-not $env:JAVA_HOME -or -not (Test-Path -LiteralPath (Join-Path $env:JAVA_HOME 'bin\java.exe'))) {
  $jdkCandidates = @()
  $gradleJdks = Join-Path $env:USERPROFILE '.gradle\jdks'
  if (Test-Path -LiteralPath $gradleJdks) {
    $jdkCandidates += Get-ChildItem -LiteralPath $gradleJdks -Directory -Filter 'eclipse_adoptium-17*' -ErrorAction SilentlyContinue |
      Sort-Object Name -Descending |
      Select-Object -ExpandProperty FullName
  }
  $jdkCandidates += 'C:\Program Files\Android\Android Studio\jbr'
  $foundJdk = $jdkCandidates | Where-Object { Test-Path -LiteralPath (Join-Path $_ 'bin\java.exe') } | Select-Object -First 1
  if (-not $foundJdk) {
    Write-Error 'JDK 17 bulunamadı. Lütfen JAVA_HOME ortam değişkenini ayarlayın.'
    exit 1
  }
  $env:JAVA_HOME = $foundJdk
}

if (-not $env:ANDROID_HOME) {
  $defaultSdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
  if (Test-Path -LiteralPath $defaultSdk) {
    $env:ANDROID_HOME = $defaultSdk
  } else {
    Write-Error 'Android SDK bulunamadı. Lütfen ANDROID_HOME ortam değişkenini ayarlayın.'
    exit 1
  }
}
if (-not $env:ANDROID_SDK_ROOT) {
  $env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
}
$env:Path = "$env:JAVA_HOME\bin;$env:Path"

$tasks = @()
if (-not $SkipAab) { $tasks += 'bundleRelease' }
if (-not $SkipApk) { $tasks += 'assembleRelease' }

# Windows MAX_PATH (260 karakter) sınırı için geçici kısa kök bağlantısı.
$junction = Join-Path $env:USERPROFILE 'f'
$createdJunction = $false
$exitCode = 1

try {
  if (-not (Test-Path -LiteralPath $junction)) {
    New-Item -ItemType Junction -Path $junction -Target $repoRoot | Out-Null
    $createdJunction = $true
  }

  Push-Location $androidDir
  try {
    & .\gradlew.bat @tasks "-PreactNativeArchitectures=$Architectures"
    $exitCode = $LASTEXITCODE
  } finally {
    Pop-Location
  }

  if ($exitCode -ne 0) {
    Write-Error "Gradle release derlemesi başarısız oldu (exit=$exitCode)."
    exit $exitCode
  }

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $jarsigner = Join-Path $env:JAVA_HOME 'bin\jarsigner.exe'

  # AAB doğrulaması.
  if (-not $SkipAab) {
    $aabPath = Join-Path $androidDir 'app\build\outputs\bundle\release\app-release.aab'
    if (-not (Test-Path -LiteralPath $aabPath)) {
      Write-Error "AAB dosyası bulunamadı: $aabPath"
      exit 1
    }
    $aabInfo = Get-Item -LiteralPath $aabPath
    $aabMb = [math]::Round($aabInfo.Length / 1MB, 2)
    $aabZip = [System.IO.Compression.ZipFile]::OpenRead($aabPath)
    $aabMp4Count = ($aabZip.Entries | Where-Object { $_.FullName -like '*.mp4' }).Count
    $aabAbis = ($aabZip.Entries | Where-Object { $_.FullName -match 'base/lib/([^/]+)/' } | ForEach-Object { $Matches[1] } | Sort-Object -Unique) -join ','
    $aabZip.Dispose()

    $jarVerifyOut = (& $jarsigner -verify $aabPath 2>&1) -join "`n"
    if ($LASTEXITCODE -ne 0 -or $jarVerifyOut -notmatch 'jar verified') {
      Write-Error "AAB jarsigner doğrulaması başarısız:`n$jarVerifyOut"
      exit 1
    }

    Write-Output "AAB_PATH=$aabPath"
    Write-Output "AAB_MB=$aabMb"
    Write-Output "AAB_MTIME=$($aabInfo.LastWriteTime.ToString('dd.MM.yyyy HH:mm:ss'))"
    Write-Output "AAB_MP4_COUNT=$aabMp4Count"
    Write-Output "AAB_ABIS=$aabAbis"
    Write-Output 'AAB_SIGNATURE=jar verified'
  }

  # APK doğrulaması.
  if (-not $SkipApk) {
    $apkPath = Join-Path $androidDir 'app\build\outputs\apk\release\app-release.apk'
    if (-not (Test-Path -LiteralPath $apkPath)) {
      Write-Error "APK dosyası bulunamadı: $apkPath"
      exit 1
    }
    $apkInfo = Get-Item -LiteralPath $apkPath
    $apkMb = [math]::Round($apkInfo.Length / 1MB, 2)
    $apkZip = [System.IO.Compression.ZipFile]::OpenRead($apkPath)
    $apkMp4Count = ($apkZip.Entries | Where-Object { $_.FullName -like '*.mp4' }).Count
    $apkAbis = ($apkZip.Entries | Where-Object { $_.FullName -match '^lib/([^/]+)/' } | ForEach-Object { $Matches[1] } | Sort-Object -Unique) -join ','
    $apkZip.Dispose()

    $buildToolsRoot = Join-Path $env:ANDROID_HOME 'build-tools'
    $apksigner = Get-ChildItem -LiteralPath $buildToolsRoot -Directory -ErrorAction SilentlyContinue |
      Sort-Object { [version]($_.Name -replace '[^0-9.].*$', '') } -Descending |
      ForEach-Object { Join-Path $_.FullName 'apksigner.bat' } |
      Where-Object { Test-Path -LiteralPath $_ } |
      Select-Object -First 1

    if (-not $apksigner) {
      Write-Error "apksigner.bat bulunamadı: $buildToolsRoot"
      exit 1
    }

    $verifyLines = & $apksigner verify --verbose --print-certs $apkPath 2>&1
    $verifyText = $verifyLines -join "`n"
    if ($LASTEXITCODE -ne 0 -or $verifyText -notmatch 'Verifies') {
      Write-Error "APK apksigner doğrulaması başarısız:`n$verifyText"
      exit 1
    }
    if ($verifyText -match 'CN=Android Debug') {
      Write-Error 'APK yanlışlıkla debug anahtarıyla imzalanmış!'
      exit 1
    }

    Write-Output "APK_PATH=$apkPath"
    Write-Output "APK_MB=$apkMb"
    Write-Output "APK_MTIME=$($apkInfo.LastWriteTime.ToString('dd.MM.yyyy HH:mm:ss'))"
    Write-Output "APK_MP4_COUNT=$apkMp4Count"
    Write-Output "APK_ABIS=$apkAbis"
    Write-Output 'APK_APKSIGNER=Verifies'
    $verifyLines | Where-Object { $_ -match 'Signer #1 certificate (DN|SHA-256 digest|SHA-1 digest):|Verified using v[0-9]+ scheme' } | ForEach-Object {
      Write-Output ("APK_CERT=" + $_.ToString().Trim())
    }
  }
} finally {
  if ($createdJunction -and (Test-Path -LiteralPath $junction)) {
    cmd /c rmdir "$junction" | Out-Null
    Write-Output "JUNCTION_REMOVED=$(-not (Test-Path -LiteralPath $junction))"
  }
}

exit $exitCode
