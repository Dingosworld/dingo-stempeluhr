#!/usr/bin/perl
# Macht aus logo-sw.png die Bilddaten für den Kopf der PDF-Seiten (16 Graustufen, gepackt, Base64).
# Aufruf in docs/logo: sh rendern.sh sw 360 logo-sw.png && perl pdf-logo.pl logo-sw.png > ../../custom_components/dingo_stempeluhr/frontend/pdf-logo.js
use strict; use warnings; use Compress::Zlib; use MIME::Base64;
binmode STDOUT;
open my $f, '<:raw', $ARGV[0] or die $!; local $/; my $p = <$f>;
my ($pos, $idat, $w, $h, $tiefe, $art) = (8, '');
while ($pos < length $p) {
  my ($l, $t) = unpack 'Na4', substr $p, $pos, 8; my $d = substr $p, $pos + 8, $l; $pos += 12 + $l;
  ($w, $h, $tiefe, $art) = unpack 'NNCC', $d if $t eq 'IHDR'; $idat .= $d if $t eq 'IDAT';
}
my $k = { 2 => 3, 6 => 4 }->{$art}; die "nur RGB oder RGBA mit 8 Bit" unless $k && $tiefe == 8;
my $roh = uncompress($idat); my $b = $w * $k; my @alt = (0) x $b; my $aus = '';
for my $y (0 .. $h - 1) {
  my ($filter, @z) = unpack 'C*', substr $roh, $y * ($b + 1), $b + 1;
  for my $i (0 .. $b - 1) {
    my ($l, $o, $lo) = ($i >= $k ? $z[$i - $k] : 0, $alt[$i], $i >= $k ? $alt[$i - $k] : 0), my $v = 0;
    if ($filter == 1) { $v = $l } elsif ($filter == 2) { $v = $o } elsif ($filter == 3) { $v = int(($l + $o) / 2) }
    elsif ($filter == 4) { my $q = $l + $o - $lo; my ($x, $u, $c) = map { abs($q - $_) } $l, $o, $lo; $v = $x <= $u && $x <= $c ? $l : $u <= $c ? $o : $lo }
    $z[$i] = ($z[$i] + $v) & 255;
  }
  my @g = map { my $a = $k == 4 ? $z[$_ * $k + 3] / 255 : 1; int(($z[$_ * $k] * $a + 255 * (1 - $a)) / 17 + .5) } 0 .. $w - 1; # auf Weiß
  push @g, 15 if $w % 2;
  $aus .= pack 'C*', map { $g[2 * $_] << 4 | $g[2 * $_ + 1] } 0 .. @g / 2 - 1;
  @alt = @z;
}
printf "// Logo einfarbig für den Kopf der PDF-Seiten: %d x %d Punkte, 16 Graustufen, gepackt. Erzeugt mit docs/logo/pdf-logo.pl.\nexport const LOGO_GROESSE = %d;\nexport const LOGO_DATEN = \"%s\";\n", $w, $h, $w, encode_base64(compress($aus, 9), '');
