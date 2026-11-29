param([Parameter(Mandatory)][string]$Archive)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$lengths = [Collections.Generic.List[int]]::new()
$sampled = 0
$topics = 0
$tmp = [IO.Path]::GetTempFileName()
try {
    $outer = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Archive))
    try {
        $entry = $outer.Entries | Where-Object FullName -like '*train.zip' | Select-Object -First 1
        if (!$entry) { throw 'Training ZIP missing' }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$tmp,$true)
    } finally { $outer.Dispose() }
    $train = [IO.Compression.ZipFile]::OpenRead($tmp)
    try {
        foreach ($entry in $train.Entries | Where-Object Name -like '*.json') {
            # Source files use four-space indentation around each dialogue object.
            $reader = [IO.StreamReader]::new($entry.Open())
            $taken = 0
            $block = $null
            try {
                while ($taken -lt 150 -and $null -ne ($line = $reader.ReadLine())) {
                    if ($line -eq '    {') { $block = [Text.StringBuilder]::new() }
                    if ($null -eq $block) { continue }
                    [void]$block.AppendLine($line)
                    if ($line -notmatch '^    \},?$') { continue }
                    $record = ConvertFrom-Json ($block.ToString().TrimEnd().TrimEnd(','))
                    $block = $null
                    if ($record.header.dialogueInfo.numberOfParticipants -lt 3) { continue }
                    $taken++
                    $previous = $null
                    foreach ($msg in $record.body) {
                        if ($previous -and $previous.participantID -ne $msg.participantID) {
                            $length = $msg.utterance.Trim().Length
                            if ($length -gt 0) {
                                $lengths.Add($length)
                            }
                        }
                        $previous = $msg
                    }
                }
            } finally { $reader.Dispose() }
            if (!$taken) { throw "No group chats read from $($entry.Name)" }
            $topics++
            $sampled += $taken
        }
    } finally { $train.Dispose() }
} finally { [IO.File]::Delete($tmp) }
$lengths.Sort()
if (!$lengths.Count) { throw 'Empty reply sample' }
$profile = [ordered]@{
    topics=$topics
    groupChats=$sampled
    messages=$lengths.Count
    median=$lengths[[int][Math]::Ceiling(0.5*$lengths.Count)-1]
    upperQuartile=$lengths[[int][Math]::Ceiling(0.75*$lengths.Count)-1]
}
$output = Join-Path $PSScriptRoot '../lib/sns-profile.json'
[IO.File]::WriteAllText($output, ($profile | ConvertTo-Json) + [Environment]::NewLine)
$profile | ConvertTo-Json
