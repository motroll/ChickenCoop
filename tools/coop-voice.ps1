$ErrorActionPreference='Stop'
$voice=New-Object -ComObject SAPI.SpVoice
$voice.Voice=$voice.GetVoices('Language=804').Item(0)
$voice.Rate=2
$lines=Get-Content -LiteralPath "$PSScriptRoot/coop-song.txt" -Encoding utf8
$folder=Join-Path $PSScriptRoot 'voices'
[void][System.IO.Directory]::CreateDirectory($folder)
for($i=0;$i -lt $lines.Count;$i++){
 $stream=New-Object -ComObject SAPI.SpFileStream
 $stream.Format.Type=22
 $stream.Open("$folder/$i.wav",3,$false)
 try {
  $voice.AudioOutputStream=$stream
  $words=$lines[$i]
  [void]$voice.Speak($words,16)
 } finally { $stream.Close() }
}
Write-Output "Recorded $($lines.Count) Mandarin guide phrases."

