# Regenerates data.js from the public AniList GraphQL API (no API key needed).
# Usage:  powershell -NoProfile -ExecutionPolicy Bypass -File tools\fetch-anime-data.ps1
# Fetches real cover/banner art, official streaming platform pages, trailers and
# official episode lists for every anime listed below.
#
# ADD ANY ANIME: add one line  'my-id' = ANILIST_ID   to $animeIds and re-run.
# The site builds the card, genres, poster, servers and episodes automatically
# from data.js. (Or also add a hand-written Arabic entry to ANIME in app.js.)
# Find IDs at https://anilist.co  (the number in the anime page URL).

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dest = Join-Path $root 'data.js'

# catalog id in app.js -> AniList id (fixed so titles never drift between runs)
$animeIds = [ordered]@{
  'slayer'       = 101922   # Demon Slayer: Kimetsu no Yaiba
  'titan'        = 16498    # Attack on Titan
  'frieren'      = 154587   # Frieren: Beyond Journey's End
  'onepiece'     = 21       # One Piece
  'jjk'          = 113415   # Jujutsu Kaisen
  'naruto'       = 1735     # Naruto: Shippuden
  'spy'          = 140960   # SPY x FAMILY
  'fmab'         = 5114     # Fullmetal Alchemist: Brotherhood
  'deathnote'    = 1535     # Death Note
  'bleach'       = 269      # Bleach
  'hxh'          = 11061    # Hunter x Hunter (2011)
  'rezero'       = 21355    # Re:ZERO -Starting Life in Another World-
  'codegeass'    = 1575     # Code Geass: Lelouch of the Rebellion
  'conan'        = 235      # Detective Conan
  'kaiju'        = 153288   # Kaiju No. 8
  'violet'       = 21827    # Violet Evergarden
  'dandadan'     = 171018   # DAN DA DAN
  'sololeveling' = 151807   # Solo Leveling
  'blackclover'  = 97940    # Black Clover (TV, 170 eps)
  'blackclover2' = 195604   # Black Clover 2nd Season (TV, 13 eps, 2026)
  'blackclovermovie' = 131680 # Black Clover: Sword of the Wizard King (movie)
}
$prio = @('Crunchyroll','Netflix','Amazon Prime Video','Hulu','Disney Plus','HIDIVE','Bilibili TV','Tubi TV','iQ','Crackle','Hoopla','Star+','Bilibili','WeTV','Niconico Video','Adult Swim')
$fields = 'id idMal title{romaji english native} description(asHtml: false) coverImage{extraLarge large color} bannerImage episodes duration seasonYear averageScore genres format status streamingEpisodes{title thumbnail url site} externalLinks{site url type language} trailer{id site} siteUrl nextAiringEpisode{episode airingAt}'

function Get-CleanUrl([string]$u) {
  if (-not $u) { return '' }
  $u = $u.Trim()
  if ($u -match '^http://') { $u = 'https://' + $u.Substring(7) }
  return $u
}

function Invoke-AniList([string]$query) {
  $payload = @{ query = $query } | ConvertTo-Json -Compress
  $tmp = Join-Path $env:TEMP 'anilist-query.json'
  [System.IO.File]::WriteAllText($tmp, $payload, (New-Object System.Text.UTF8Encoding($false)))
  for ($try = 1; $try -le 6; $try++) {
    $raw = curl.exe -s -m 40 -H 'Content-Type: application/json' -H 'Accept: application/json' --data-binary "@$tmp" https://graphql.anilist.co
    try { $r = $raw | ConvertFrom-Json } catch { $r = $null }
    if ($r -and $r.data -and -not $r.errors) { return $r.data }
    if ($try -eq 6) { throw "AniList request failed: $raw" }
    Start-Sleep -Seconds (3 * $try)
  }
}

$data = @{}
$idList = @($animeIds.Values)
for ($b = 0; $b -lt $idList.Count; $b += 6) {
  $parts = @()
  for ($i = $b; $i -lt [Math]::Min($b + 6, $idList.Count); $i++) {
    $parts += "m$i`: Media(id: $($idList[$i]), type: ANIME) { $fields }"
  }
  $d = Invoke-AniList ('{ ' + ($parts -join ' ') + ' }')
  $d.PSObject.Properties | ForEach-Object { $data[$_.Name] = $_.Value }
  Start-Sleep -Milliseconds 900
}

$anime = [ordered]@{}
$i = 0
foreach ($cid in $animeIds.Keys) {
  $m = $data["m$i"]
  $i++
  if (-not $m) { Write-Warning "No data for $cid"; continue }

  # --- official episodes (from streamingEpisodes), parsed into {n, title, thumb, url, site} ---
  $stream = @()
  $seen = @{}
  $specialIdx = 0
  foreach ($se in @($m.streamingEpisodes)) {
    if (-not $se -or -not $se.url) { continue }
    $title = [string]$se.title
    $n = 0; $sub = $title
    if ($title -match '^(?:Episode|Ep\.?)\s*(\d+)\s*(?:-\s*(.*))?$') {
      $n = [int]$Matches[1]
      $sub = if ($Matches[2]) { $Matches[2].Trim() } else { '' }
      if ($sub -match '^Episode\s+\d') { $sub = '' }
    } else {
      $specialIdx++
      if (-not $sub) { $sub = "Special $specialIdx" }
    }
    $k = if ($n -gt 0) { "$n" } else { "s$specialIdx" }
    if ($seen.ContainsKey($k)) { continue }
    $seen[$k] = $true
    $stream += [pscustomobject]@{
      n     = $n
      title = $sub
      thumb = (Get-CleanUrl ([string]$se.thumbnail))
      url   = (Get-CleanUrl ([string]$se.url))
      site  = [string]$se.site
    }
  }
  $stream = @($stream | Sort-Object n, title)

  # --- total episode count: show total, next airing, or furthest official episode ---
  $maxN = 0; $countN = 0
  foreach ($s in $stream) { if ($s.n -gt $maxN) { $maxN = $s.n }; if ($s.n -gt 0) { $countN++ } }
  $epsTotal = [Math]::Max([int]($m.episodes), [Math]::Max($maxN, $countN))
  if ($m.nextAiringEpisode -and $m.nextAiringEpisode.episode) {
    $epsTotal = [Math]::Max($epsTotal, [int]$m.nextAiringEpisode.episode - 1)
  }

  # --- official streaming platforms (YouTube only kept when it is a playlist) ---
  $plats = @(); $used = @{}
  $raw = @()
  foreach ($l in @($m.externalLinks)) {
    if ($l.type -ne 'STREAMING' -or -not $l.url) { continue }
    if ($l.site -eq 'YouTube' -and $l.url -notmatch '/playlist') { continue }
    $raw += [pscustomobject]@{ site = [string]$l.site; url = (Get-CleanUrl ([string]$l.url)) }
  }
  $rawSorted = @($raw | Sort-Object @{ Expression = { $idx = [Array]::IndexOf($prio, $_.site); if ($idx -lt 0) { 999 } else { $idx } } })
  foreach ($p in $rawSorted) {
    if ($used.ContainsKey($p.site)) { continue }
    $used[$p.site] = $true
    $plats += [pscustomobject]@{ site = $p.site; url = $p.url }
  }

  $trailer = $null
  if ($m.trailer -and $m.trailer.site -eq 'youtube' -and $m.trailer.id) {
    $trailer = [pscustomobject]@{ site = 'youtube'; id = ([string]$m.trailer.id).Trim() }
  }

  # --- plain-text synopsis (AniList descriptions may contain HTML) ---
  $desc = ''
  if ($m.description) {
    $desc = [regex]::Replace([string]$m.description, '<[^>]+>', ' ')
    $desc = [regex]::Replace($desc, '\s+', ' ').Trim()
    if ($desc.Length -gt 420) { $desc = $desc.Substring(0, 417).TrimEnd() + '...' }
  }

  $anime[$cid] = [ordered]@{
    anilistId     = [int]$m.id
    malId         = if ($m.idMal) { [int]$m.idMal } else { $null }
    titleEn       = if ($m.title.english) { [string]$m.title.english } else { [string]$m.title.romaji }
    titleNative   = [string]$m.title.native
    description   = $desc
    genres        = @($m.genres | ForEach-Object { [string]$_ })
    color         = [string]$m.coverImage.color
    poster        = (Get-CleanUrl ([string]$m.coverImage.extraLarge))
    banner        = (Get-CleanUrl ([string]$m.bannerImage))
    score         = if ($m.averageScore) { [Math]::Round([double]$m.averageScore / 10, 1) } else { $null }
    year          = $m.seasonYear
    format        = [string]$m.format
    status        = [string]$m.status
    episodesTotal = [int]$epsTotal
    nextEpisode   = if ($m.nextAiringEpisode -and $m.nextAiringEpisode.episode) { [int]$m.nextAiringEpisode.episode } else { $null }
    duration      = $m.duration
    trailer       = $trailer
    anilistUrl    = "https://anilist.co/anime/$($m.id)"
    platforms     = @($plats)
    streamEps     = @($stream)
  }
  Write-Host ("{0,-12} episodes={1,-5} official={2,-4} platforms={3}" -f $cid, $epsTotal, $stream.Count, (($plats | ForEach-Object { $_.site }) -join ', '))
}

$out = [ordered]@{
  updated = (Get-Date).ToString('yyyy-MM-dd')
  source  = 'https://graphql.anilist.co'
  anime   = $anime
}
$json = $out | ConvertTo-Json -Depth 10 -Compress
$header = @"
/* ANINOVA catalog data - generated $(Get-Date -Format 'yyyy-MM-dd HH:mm') from the AniList GraphQL API.
   Real cover/banner art, official streaming platform pages, YouTube trailers and official episode lists.
   Add any anime: add its AniList id to `$animeIds in tools\fetch-anime-data.ps1 and re-run:
   powershell -NoProfile -ExecutionPolicy Bypass -File tools\fetch-anime-data.ps1 */
"@
[System.IO.File]::WriteAllText($dest, ($header + "`nwindow.ANINOVA_DATA = " + $json + ";`n"), (New-Object System.Text.UTF8Encoding($false)))
Write-Host "wrote $dest ($((Get-Item $dest).Length) bytes)"
