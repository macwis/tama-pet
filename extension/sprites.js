// Pixel-art sprites for tama-pet.
// Each sprite: list of equal-length rows; "." = transparent.
// chars: o outline | b body | l belly | a accent | e eye | w white | p cheek | k mouth | g green | r red | y yellow

export const SPRITES = {
"idle1": [
".......aa.......",
".......aa.......",
".......oo.......",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"....obbbbbbo....",
"...obwebbewbo...",
"...obeebbeebo...",
"..obbbbbbbbbbo..",
"..obpbbkkbbpbo..",
"..obbbllllbbbo..",
"...obbllllbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"idle2": [
"................",
".......aa.......",
".......aa.......",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"...obbbbbbbbo...",
"...obwebbewbo...",
"..obbbbbbbbbbo..",
"..obpbbkkbbpbo..",
"..obbbllllbbbo..",
"...obbllllbbo...",
"...obbllllbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"happy1": [
".......aa.......",
".......aa.......",
".......oo.......",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"....obbbbbbo....",
"...obbeebbebo...",
"...obeebbeebo...",
"..obbbbbbbbbbo..",
"..obpbbkkbbpbo..",
"..obbbllllbbbo..",
"...obbllllbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"sad1": [
".......aa.......",
".......aa.......",
".......oo.......",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"....obbbbbbo....",
"...obebebbebo...",
"...obeebbeebo...",
"..obbbbbbbbbbo..",
"..obpbbkkbbpbo..",
"..obbbllllbbbo..",
"...obbllllbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"sleep1": [
".......aa.......",
".......aa.......",
".......oo.......",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"....obbbbbbo....",
"...obbbbbbbbo...",
"...obeebbeebo...",
"..obbbbbbbbbbo..",
"..obpbbkkbbpbo..",
"..obbbllllbbbo..",
"...obbllllbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"eat1": [
".......aa.......",
".......aa.......",
".......oo.......",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"....obbbbbbo....",
"...obwebbewbo...",
"...obeebbeebo...",
"..obbbbbbbbbbo..",
"..obpbbkkkbpbo..",
"..obbbllkkbbbo..",
"...obbllllbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"blink1": [
".......aa.......",
".......aa.......",
".......oo.......",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"....obbbbbbo....",
"...obbbbbbbbo...",
"...obeebbeebo...",
"..obbbbbbbbbbo..",
"..obpbbkkbbpbo..",
"..obbbllllbbbo..",
"...obbllllbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"egg1": [
"................",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"....obabbbbo....",
"...obbbbbbbbo...",
"...obbabbbbbo...",
"..obbbbbbbbbbo..",
"..obbbbbbabbbo..",
"..obabbbbbbbbo..",
"..obbbbbbbbbbo..",
"...obbbbbbbbo...",
"...obabbabbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"egg2": [
"................",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"....obaobbbo....",
"...obbbbobbbo...",
"...obbaobbbbo...",
"..obbbbbbbbbbo..",
"..obbbbbbabbbo..",
"..obabbbbbbbbo..",
"..obbbbbbbbbbo..",
"...obbbbbbbbo...",
"...obabbabbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"egg3": [
"................",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"....obaobbbo....",
"...obbbbobbbo...",
"...obbaobbbbo...",
"..obbbobbbbbbo..",
"..obbobbbabbbo..",
"..obabobbbbbbo..",
"..obbbbbbbbbbo..",
"...obbbbbbbbo...",
"...obabbabbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"egg4": [
"................",
"......oooo......",
".....obbbbo.....",
"....obbbbbbo....",
"....obaobbbo....",
"...obbbbobbbo...",
"...obbaobobbo...",
"..obbbobbbobbo..",
"..obbobbbobbbo..",
"..obabobobbbbo..",
"..obbbbbbbbbbo..",
"...obbbbbbbbo...",
"...obabbabbbo...",
"....obbbbbbo....",
".....oooooo.....",
"................"
],
"heart": [
".aa.aa.",
"aaaaaaa",
"aaaaaaa",
".aaaaa.",
"..aaa..",
"...a..."
],
"zzz": [
"ooo.",
"..o.",
".o..",
"ooo.",
"....",
"..oo",
"...o",
"..o.",
".oo."
],
"bubble": [
".ll.",
"l..l",
"l..l",
".ll."
],
"sparkle": [
"..y..",
"..y..",
"yyyyy",
"..y..",
"..y.."
],
"apple": [
"..g..",
".gg..",
".rr.r",
"rrrrr",
"rrrrr",
".rrr."
]
};

export const PALETTE = {
"o": [
43,
40,
56
],
"b": [
110,
190,
250
],
"l": [
198,
231,
255
],
"a": [
250,
140,
165
],
"e": [
30,
28,
40
],
"w": [
255,
255,
255
],
"p": [
250,
150,
170
],
"k": [
150,
80,
90
],
"g": [
110,
190,
90
],
"r": [
235,
80,
90
],
"y": [
255,
230,
120
]
};
