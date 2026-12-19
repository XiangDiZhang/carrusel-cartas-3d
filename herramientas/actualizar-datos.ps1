<#
  Descarga de TCGCSV (copia diaria de TCGplayer) las expansiones, cartas y precios de mercado
  y los deja en ficheros pequeños que la página consulta al cargar:
    <salida>/info.json            fecha de los precios
    <salida>/<juego>.json         lista de expansiones (de la más reciente a la más antigua)
    <salida>/<juego>/<grupo>.json las 50 cartas más caras de esa expansión
  Lo ejecuta la tarea de GitHub (.github/workflows/datos.yml) cada día. Funciona en PowerShell 5.1 y 7.
#>
param(
  [string]$salida = 'datos',
  [int]$maxCartas = 50,
  [int]$maxExpansiones = 0,  # 0 = todas (para probar en local, pon unas pocas)
  [int[]]$soloGrupos = @()   # para probar: solo estos groupId de TCGCSV
)
$ErrorActionPreference = 'Stop'
# ruta absoluta: [IO.File] escribe respecto a la carpeta del proceso, que no tiene por qué ser la de PowerShell
$salida = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($salida)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$JUEGOS = [ordered]@{ op = 68; pkm = 3 }
$utf8 = New-Object Text.UTF8Encoding $false
# TCGCSV pide que las descargas automáticas se identifiquen
$UA = 'carrusel-cartas-3d/1.0 (+https://github.com/XiangDiZhang/carrusel-cartas-3d)'

function Pedir($url){
  for($k = 1; ; $k++){
    try { return Invoke-RestMethod -Uri $url -TimeoutSec 60 -UserAgent $UA }
    catch { if($k -ge 4){ throw }; Start-Sleep -Seconds (3 * $k) }
  }
}
function Guardar($ruta, $obj){
  $dir = Split-Path $ruta
  if($dir -and -not (Test-Path $dir)){ New-Item -ItemType Directory -Force $dir | Out-Null }
  [IO.File]::WriteAllText($ruta, (ConvertTo-Json $obj -Depth 6 -Compress), $utf8)
}
function Dato($p, $nombre){
  foreach($e in $p.extendedData){ if($e.name -eq $nombre){ return [string]$e.value } }
  return ''
}

$fecha = (Invoke-WebRequest -Uri 'https://tcgcsv.com/last-updated.txt' -UseBasicParsing -TimeoutSec 60 -UserAgent $UA).Content.Trim()
$ahora = [DateTime]::UtcNow

# Pokémon: para poder pedir el precio de Cardmarket a TCGdex hace falta el código de cada carta allí.
# Las expansiones se emparejan por nombre; la página luego comprueba que el producto de TCGplayer coincide.
$normal = { param($s) ($s -replace '^[^:]*:\s*', '').ToLower() -replace '[^a-z0-9]', '' }
$tcgdexSets = @{}
try { foreach($s in (Pedir 'https://api.tcgdex.net/v2/en/sets')){ $tcgdexSets[(& $normal $s.name)] = $s.id } }
catch { Write-Host "TCGdex no responde: Pokémon irá solo con TCGplayer" }
$numero = { param($s) ($s.Split('/')[0].Trim().ToUpper()) -replace '^0+(?=\d)', '' }

# Pokémon: imágenes más grandes (733 × 1024) en pokemontcg.io; TCGplayer no da más de 600 × 838.
# Emparejado estricto (solo se quita un código en mayúsculas delante, «SV08: »), porque aquí no hay forma de comprobarlo.
$normalEstricto = { param($s) ($s -creplace '^[A-Z0-9 -]+:\s*', '').ToLower() -replace '[^a-z0-9]', '' }
$ptcgSets = @{}
try { foreach($s in (Pedir 'https://api.pokemontcg.io/v2/sets?pageSize=250&select=id,name').data){ $ptcgSets[(& $normalEstricto $s.name)] = $s.id } }
catch { Write-Host "pokemontcg.io no responde: Pokémon irá con las imágenes de TCGplayer" }
# pokemontcg.io devuelve una imagen de relleno (con 404) si no existe, y no siempre numera igual que TCGplayer:
# solo se usa su imagen si la carta con ese número tiene el mismo nombre que en TCGplayer
$nombreCarta = { param($s) (($s -split ' - ')[0] -replace '\([^)]*\)', '').ToLower() -replace '[^a-z0-9]', '' }
function CartasPtcg($setId){
  $mapa = @{}
  try { foreach($c in (Pedir "https://api.pokemontcg.io/v2/cards?q=set.id:$setId&pageSize=250&select=name,number").data){ $mapa[(& $numero $c.number)] = $c } }
  catch { return $null }
  return $mapa
}
# las expansiones recién salidas aún no tienen todas sus imágenes grandes en pokemontcg.io: contesta 404 con una de relleno
# que el navegador pinta igual. En esas (menos de 6 meses) se comprueba cada imagen antes de usarla.
function ExisteImagen($url){
  try { return (Invoke-WebRequest -Uri $url -Method Head -UseBasicParsing -TimeoutSec 30 -UserAgent $UA).StatusCode -eq 200 }
  catch { return $false }
}
function CartasTcgdex($nombreGrupo){
  $id = $tcgdexSets[(& $normal $nombreGrupo)]
  if(-not $id){ return $null }
  $mapa = @{}
  try { $set = Pedir "https://api.tcgdex.net/v2/en/sets/$id" } catch { return $null }
  foreach($c in $set.cards){ $mapa[(& $numero $c.localId)] = $c.id }
  return @{ cartas = $mapa; salida = $set.releaseDate }
}

# Cardmarket (One Piece): Cardmarket deja cada día en un S3 público su catálogo y su guía de precios, sin clave ni API de pago.
# El catálogo no dice qué versión es cada producto (normal, Alternate Art, Manga, SP…): ver EmparejarCardmarket.
$CM = 'https://downloads.s3.cardmarket.com/productCatalog'
$cmPorCodigo = @{}
$cmCodigosExp = @{}   # idExpansion -> códigos de carta que tiene
$cmFecha = ''
try {
  $guia = Pedir "$CM/priceGuide/price_guide_18.json"
  $tendencia = @{}
  foreach($g in $guia.priceGuides){ if($g.trend -gt 0){ $tendencia[[int]$g.idProduct] = [double]$g.trend } }
  # las ediciones de otro mercado son otra expansión en Cardmarket: «Asia Region Legal» y la japonesa («Non-English»;
  # p. ej. Romance Dawn 5484 tiene los mismos códigos que la inglesa 5229 y empataban). Fuera las expansiones cuyos
  # productos sellados son todos de esas ediciones; las de promos mezclan los dos idiomas y se quedan.
  $asia = @{}; $otras = @{}
  foreach($p in (Pedir "$CM/productList/products_nonsingles_18.json").products){
    if($p.name -match 'Asia|Non-English'){ $asia[[int]$p.idExpansion] = 1 } else { $otras[[int]$p.idExpansion] = 1 }
  }
  foreach($e in @($otras.Keys)){ $asia.Remove($e) }
  foreach($p in (Pedir "$CM/productList/products_singles_18.json").products){
    if($asia.ContainsKey([int]$p.idExpansion) -or $p.name -notmatch '\(([A-Z0-9]+-\d{3})\)\s*$'){ continue }
    $eur = $tendencia[[int]$p.idProduct]
    if(-not $eur){ continue }
    $cod = $Matches[1]
    if(-not $cmPorCodigo.ContainsKey($cod)){ $cmPorCodigo[$cod] = New-Object Collections.ArrayList }
    [void]$cmPorCodigo[$cod].Add([pscustomobject]@{ exp = [int]$p.idExpansion; eur = $eur })
    if(-not $cmCodigosExp.ContainsKey([int]$p.idExpansion)){ $cmCodigosExp[[int]$p.idExpansion] = @{} }
    $cmCodigosExp[[int]$p.idExpansion][$cod] = 1
  }
  # PowerShell 7 convierte solo las fechas al leer el JSON: se guarda siempre como 2026-12-19T01:44:40
  $cmFecha = if($guia.createdAt -is [DateTime]){ $guia.createdAt.ToString('yyyy-MM-ddTHH:mm:ss') } else { [string]$guia.createdAt }
} catch { Write-Host "Cardmarket no responde: One Piece irá solo con TCGplayer"; $cmPorCodigo = @{} }
$usdEur = 0.0
try { $usdEur = [double](Pedir 'https://api.frankfurter.dev/v1/latest?from=USD&to=EUR').rates.EUR } catch {}

# Empareja cada versión de TCGplayer de una expansión con su producto de Cardmarket y le pone m = tendencia en €.
#  1. La expansión de Cardmarket del grupo es la que más se parece en códigos de carta («OP17-118»): códigos en común
#     entre todos los de las dos (así las cartas de evento, «Release Event Cards», van con su expansión de promos de
#     Cardmarket y no con la principal, que también tiene esos códigos).
#  2. Si un código tiene tantas versiones con precio en las dos webs, se emparejan por orden de precio
#     (la más barata con la más barata…): las versiones de una carta suelen ir de céntimos a cientos.
#     Aquí se admite hasta ×6 de diferencia, porque la pareja la da la estructura, no el precio.
#  3. Si no, la de precio más parecido, solo si está a menos de ×2,5 y claramente más cerca que la siguiente; y si al
#     final se llevan más de ×4, no se usa: mejor sin Cardmarket que con otra versión.
function Distancia($eur, $usd){ [math]::Abs([math]::Log($eur / $usdEur / $usd)) }
function EmparejarCardmarket($todas){
  if(-not $cmPorCodigo.Count){ return }
  $codigos = @($todas | ForEach-Object { $_.id } | Sort-Object -Unique)
  $comunes = @{}
  foreach($cod in $codigos){ foreach($e in @($cmPorCodigo[$cod] | Where-Object { $_ } | ForEach-Object { $_.exp } | Sort-Object -Unique)){ $comunes[$e] = 1 + [int]$comunes[$e] } }
  if(-not $comunes.Count){ return }
  $expGrupo = ($comunes.GetEnumerator() | Sort-Object { $_.Value / ($codigos.Count + $cmCodigosExp[$_.Key].Count - $_.Value) } -Descending | Select-Object -First 1).Key
  foreach($cod in ($todas | Group-Object id)){
    $versiones = @($cod.Group | Sort-Object v)
    $todos = @($cmPorCodigo[$cod.Name] | Where-Object { $_ })
    $mismos = @($todos | Where-Object { $_.exp -eq $expGrupo } | Sort-Object eur)
    for($k = 0; $k -lt $versiones.Count; $k++){
      $v = $versiones[$k]; $elegido = $null; $tope = [math]::Log(4)
      if($mismos.Count -eq $versiones.Count){ $elegido = $mismos[$k]; $tope = [math]::Log(6) }
      elseif($usdEur -gt 0){
        $pool = if($mismos.Count){ $mismos } else { $todos }
        $orden = @($pool | Sort-Object { Distancia $_.eur $v.v })
        if($orden.Count){
          $d0 = Distancia $orden[0].eur $v.v
          $d1 = if($orden.Count -gt 1){ Distancia $orden[1].eur $v.v } else { 99 }
          if($d0 -lt [math]::Log(2.5) -and ($d1 - $d0) -gt [math]::Log(1.5)){ $elegido = $orden[0] }
        }
      }
      if($elegido -and $usdEur -gt 0 -and (Distancia $elegido.eur $v.v) -gt $tope){ $elegido = $null }
      if($elegido){ $v | Add-Member -NotePropertyName m -NotePropertyValue ([math]::Round($elegido.eur, 2)) -Force }
    }
  }
}

foreach($juego in $JUEGOS.Keys){
  $cat = $JUEGOS[$juego]
  $grupos = @((Pedir "https://tcgcsv.com/tcgplayer/$cat/groups").results |
    Where-Object { $_.publishedOn -and ([DateTime]$_.publishedOn) -le $ahora } |
    Sort-Object { [DateTime]$_.publishedOn } -Descending)
  # One Piece: fuera los mazos de inicio (ST-xx, también los Ultra Deck y las ediciones Super Pre-Release)
  if($juego -eq 'op'){ $grupos = @($grupos | Where-Object { $_.abbreviation -notmatch '^ST-' }) }
  if($soloGrupos.Count){ $grupos = @($grupos | Where-Object { $soloGrupos -contains $_.groupId }) }
  if($maxExpansiones -gt 0){ $grupos = @($grupos | Select-Object -First $maxExpansiones) }
  $lista = New-Object Collections.ArrayList
  foreach($g in $grupos){
    $base = "https://tcgcsv.com/tcgplayer/$cat/$($g.groupId)"
    $productos = (Pedir "$base/products").results
    $precios = (Pedir "$base/prices").results
    # una carta puede tener varios acabados (normal, foil…): se queda el más caro
    $max = @{}
    foreach($p in $precios){
      if($null -eq $p.marketPrice){ continue }
      $m = [double]$p.marketPrice
      if(-not $max.ContainsKey($p.productId) -or $m -gt $max[$p.productId]){ $max[$p.productId] = $m }
    }
    # solo cartas sueltas (llevan número) con imagen y precio; sin ventas = fuera del ranking
    $todas = @($productos | Where-Object { (Dato $_ 'Number') -and $_.imageCount -gt 0 -and $max.ContainsKey($_.productId) -and $max[$_.productId] -gt 0 } |
      ForEach-Object {
        $c = [ordered]@{ p = $_.productId; n = $_.name; id = (Dato $_ 'Number'); v = [math]::Round($max[$_.productId], 2) }
        if((Dato $_ 'CardType') -eq 'Leader'){ $c.l = 1 }
        # r = rareza («SR», «Special Illustration Rare»…): la web elige con ella el brillo «Como la real»
        $rareza = Dato $_ 'Rarity'
        if($rareza){ $c.r = $rareza }
        [pscustomobject]$c
      })
    # el emparejado necesita todas las versiones de cada carta, no solo las 50 más caras
    if($juego -eq 'op'){ EmparejarCardmarket $todas }
    $cartas = @($todas | Sort-Object v -Descending | Select-Object -First $maxCartas)
    if(-not $cartas.Count){ continue }
    $salidaSet = [DateTime]$g.publishedOn
    $fiable = $juego -ne 'pkm'
    if($juego -eq 'pkm'){
      $td = CartasTcgdex $g.name
      if($td){
        foreach($c in $cartas){ $t = $td.cartas[(& $numero $c.id)]; if($t){ $c | Add-Member -NotePropertyName t -NotePropertyValue $t } }
        # TCGplayer pone fechas de 2026 a expansiones antiguas: si TCGdex la conoce, manda su fecha de salida
        if($td.salida){ $salidaSet = [DateTime]$td.salida; $fiable = $true }
      }
      $ps = $ptcgSets[(& $normalEstricto $g.name)]
      $pm = if($ps){ CartasPtcg $ps } else { $null }
      if($pm){
        $reciente = ($ahora - $salidaSet).TotalDays -lt 183
        foreach($c in $cartas){
          $o = $pm[(& $numero $c.id)]
          # s = ruta de la imagen en images.pokemontcg.io («sv8/238»)
          if($o -and (& $nombreCarta $o.name) -eq (& $nombreCarta $c.n)){
            $ruta = "$ps/$($o.number)"
            if(-not $reciente -or (ExisteImagen "https://images.pokemontcg.io/${ruta}_hires.png")){ $c | Add-Member -NotePropertyName s -NotePropertyValue $ruta }
          }
        }
      }
    }
    # si el nombre ya lleva su código («SV08: Surging Sparks») no se repite
    $etiqueta = if($g.abbreviation -and $g.name -notmatch ":"){ "$($g.abbreviation): $($g.name)" } else { $g.name }
    [void]$lista.Add([pscustomobject][ordered]@{ code = [string]$g.groupId; label = $etiqueta; year = $salidaSet.Year; fecha = $salidaSet;
      grupo = [int]$g.groupId; fiable = $fiable; nombre = ($g.name -creplace '^[A-Z0-9 -]+:\s*', '').Trim(); cartas = $cartas; padre = $null })
    Write-Host "$juego $($g.groupId) $etiqueta ($($cartas.Count))"
  }

  # Sub-colecciones de una expansión (Classic Collection, Trainer Gallery, Release Event…): se juntan con ella.
  # Solo con estos añadidos: «Heroines Edition Vol. 2», «Base Set 2» o «EX Dragon Frontiers» son expansiones distintas.
  $SUBCOLECCIONES = @('Classic Collection', 'Trainer Gallery', 'Galarian Gallery', 'Shiny Vault', 'Radiant Collection',
                      'Release Event Cards', 'Pre-Release Cards')
  foreach($e in $lista){
    $padre = $lista | Where-Object { $_ -ne $e -and $e.nombre.Length -gt $_.nombre.Length -and $e.nombre.StartsWith($_.nombre) -and
      ($SUBCOLECCIONES -contains $e.nombre.Substring($_.nombre.Length).Trim(' ', ':', '-', '(', ')')) } |
      Sort-Object { $_.nombre.Length } -Descending | Select-Object -First 1
    if($padre){ $e.padre = $padre }
  }
  foreach($e in @($lista | Where-Object padre)){
    $p = $e.padre
    while($p.padre){ $p = $p.padre }
    $p.cartas = @(@($p.cartas) + @($e.cartas) | Sort-Object v -Descending | Select-Object -First $maxCartas)
    Write-Host "  junta $($e.label) con $($p.label)"
  }
  $lista = [Collections.ArrayList]@($lista | Where-Object { -not $_.padre })
  foreach($e in $lista){ Guardar (Join-Path $salida "$juego/$($e.code).json") @{ cartas = $e.cartas } }
  # las que TCGdex no conoce toman la fecha de la emparejada con el groupId más cercano (TCGplayer las creó a la vez),
  # si esa es de más de un año antes (las recién salidas que TCGdex aún no tiene se quedan con su fecha)
  $buenas = @($lista | Where-Object fiable)
  if($buenas.Count){
    foreach($e in @($lista | Where-Object { -not $_.fiable })){
      $cerca = $buenas | Sort-Object { [math]::Abs($_.grupo - $e.grupo) } | Select-Object -First 1
      if($cerca.fecha -lt $e.fecha.AddYears(-1)){ $e.fecha = $cerca.fecha; $e.year = $cerca.fecha.Year }
    }
  }
  $orden = @($lista | Sort-Object fecha -Descending | ForEach-Object { [ordered]@{ code = $_.code; label = $_.label; year = $_.year } })
  Guardar (Join-Path $salida "$juego.json") @{ expansiones = $orden }
}
Guardar (Join-Path $salida 'info.json') @{ fecha = $fecha; cardmarket = $cmFecha }
Write-Host "Listo: precios de TCGCSV del $fecha"
