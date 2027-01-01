// Both names of every character an English release renamed (three series, mostly), packed as
// `<AniList id> <English>|<Japanese>`. Checked by hand against AniList, whose own
// name is the Japanese one. What it is for, and why it is its own file: dubNames.js.
//
// The Japanese column is given-name-first where familyFirst.js turns it round, and
// family-first already where that list cannot tell (an all-katakana name).
import { addDubNames, addFixedNames } from './dubNames.js';
import { addSpellings } from './longVowels.js';
// Whose long vowels are dropped. Here so that whoever has this table has that list too.
import './shortNames.js';

const ROWS = [
  // Pokémon
  '2473 Ash Ketchum|Satoshi;3936 James|Kojiro;3935 Jessie|Musashi;3854 Brock|Takeshi',
  '2909 Misty|Kasumi;3937 Meowth|Nyarth;53521 Togepi|Togepy;17783 Professor Oak|Okido Yukinari',
  '144635 Wobbuffet|Sonans;19852 Tracey Sketchit|Kenji;183414 Weezing|Matadogas;136296 Psyduck|Koduck',
  '180037 Charizard|Lizardon;17112 Sabrina|Natsume;181415 Squirtle|Zenigame;4848 Gary Oak|Okido Shigeru',
  '177037 Snorlax|Kabigon;177038 Bulbasaur|Fushigidane;7558 Nurse Joy|Joy;142475 Dragonite|Kairyu',
  '149754 Jigglypuff|Purin;26545 Officer Jenny|Junsa;29184 Delia Ketchum|Hanako;9881 Giovanni|Sakaki',
  '7042 Lance|Wataru;190816 Chikorita|Chicorita;18908 Jasmine|Mikan;7036 Blue Oak|Okido Green',
  '25680 Gengar|Gangar;87633 Clemont|Citron;87634 Bonnie|Eureka;146598 Korrina|Corni',
  '212867 Alain|Alan;6841 May|Haruka;6842 Max|Masato;135979 Eevee|Eievui',
  '27162 Steven Stone|Tsuwabuki Daigo;141916 Mudkip|Mizugorou;216225 Greninja|Gekkouga;3966 Dawn|Hikari',
  '133224 Piplup|Pocchama;17947 Cynthia|Shirona;12906 Paul|Shinji;169027 Chimchar|Hikozaru',
  '126016 Lana|Suiren;126014 Mallow|Mao;126017 Kiawe|Kaki;126019 Sophocles|Maamane',
  '131545 Gladion|Glazio;174858 Mimikyu|Mimikkyu;130120 Professor Kukui|Kukui Hakase;146667 Goh|Gou',
  '167619 Marnie|Mary;159784 Bea|Saito;184614 Raihan|Kibana;148260 Chloe Cerise|Sakuragi Koharu',
  '159780 Leon|Dande;159783 Allister|Onion;155650 Scorbunny|Hibanny;190467 Piers|Nezu',
  '35525 Cilan|Dent;177020 Axew|Kibago;177025 Pansage|Yanappu;49741 Elesa|Kamitsure',
  '176871 Oshawott|Mijumaru;56383 Skyla|Fuuro;37492 Bianca|Bel',
  // Yu-Gi-Oh!
  '1375 Yami Yugi|Yami Yugi;1377 Joey Wheeler|Katsuya Jonouchi;1374 Yugi Muto|Yugi Muto;1379 Téa Gardner|Anzu Mazaki',
  '1380 Tristan Taylor|Hiroto Honda;5991 Maximillion Pegasus|Pegasus Crawford;5994 Mai Valentine|Mai Kujaku;330657 Dark Magician Girl|Black Magician Girl',
  '5990 Duke Devlin|Ryuji Otogi;1300 Jaden Yuki|Judai Yuki;1301 Chazz Princeton|Jun Manjome;1305 Alexis Rhodes|Asuka Tenjoin',
  '1299 Syrus Truesdale|Sho Marufuji;1306 Tyranno Hassleberry|Tyranno Kenzan;1307 Zane Truesdale|Ryo Marufuji;7586 Jesse Anderson|Johan Andersen',
  '1303 Aster Phoenix|Edo Phoenix;12135 Jim Crocodile Cook|Jim Cook;9700 Yusei Fudo|Yusei Fudo;10236 Akiza Izinski|Aki Izayoi',
  '10812 Luna|Luca;10811 Leo|Lua;16591 Carly Carmine|Carly Nagisa;17519 Kalin Kessler|Kyosuke Kiryu',
  '39181 Tori Meadows|Kotori Mizuki;43687 Kite Tenjo|Kaito Tenjo;39182 Reginald Kastle|Ryoga Kamishiro;50285 Quattro|IV',
  '87762 Yuya Sakaki|Yuya Sakaki;121156 Zuzu Boyle|Yuzu Hiiragi;144126 Declan Akaba|Reiji Akaba;127232 Shay Obsidian|Shun Kurosaki',
  '127224 Yuto|Yuto;127223 Sora Perse|Sora Shiunin;127233 Yuri|Yuri;127226 Yugo|Yugo',
  '138949 Celina|Serena;121929 Yusaku Fujiki|Yusaku Fujiki;121931 Varis|Ryoken Kogami;121934 Skye Zaizen|Aoi Zaizen',
  '129508 Theodore Hamilton|Takeru Homura;121938 Cal Kolter|Shoichi Kusanagi',
  // Digimon
  '1907 Tai Kamiya|Taichi Yagami;1909 Matt Ishida|Yamato Ishida;1963 Kari Kamiya|Hikari Yagami;9954 Gatomon|Tailmon',
  '1961 T.K. Takaishi|Takeru Takaishi;2277 Izzy Izumi|Koshiro Izumi;2812 Joe Kido|Jo Kido;9949 Biyomon|Piyomon',
  '17188 Wizardmon|Wizarmon;1960 Davis Motomiya|Daisuke Motomiya;16295 Veemon|V-Mon;4165 Yolei Inoue|Miyako Inoue',
  '4166 Cody Hida|Iori Hida;18444 Armadillomon|Armadimon;3540 Rika Nonaka|Ruki Makino;4168 Takato Matsuki|Takato Matsuda',
  '4167 Henry Wong|Jianliang Lee;17568 Calumon|Culumon;70825 Beelzemon|Beelzebumon;1887 Koji Minamoto|Koji Minamoto',
  '1890 Zoe Orimoto|Izumi Orimoto;1886 Koichi Kimura|Koichi Kimura;1891 Tommy Himi|Tomoki Himi;1889 J.P. Shibayama|Junpei Shibayama',
  '3563 Marcus Damon|Masaru Daimon;3565 Yoshi Fujieda|Yoshino Fujieda;3564 Thomas Norstein|Toma Norstein;3566 Keenan Crier|Ikuto Noguchi',
  // A description rather than a name, which the English release translates
  '4318 Android 18|Jinzoningen 18-go;2147 Android 17|Jinzoningen 17-go;2099 Android 16|Jinzoningen 16-go',
  '132494 2B|YoRHa 2-go B-gata;133041 9S|YoRHa 9-go S-gata;138298 A2|YoRHa A-gata 2-go;127417 Platelet|Kesshoban',
  '126981 White Blood Cell U-1146|Hakkekkyu U-1146;156658 White Blood Cell U-1196|Hakkekkyu U-1196',
  '126975 Red Blood Cell AE3803|Sekkekkyu AE3803;156657 Red Blood Cell AA2153|Sekkekkyu AA2153',
  '126485 Guild Girl|Uketsuke-jo;155193 Combat Agent Six|Sentoin Roku-go;259598 Kaiju No. 9|Kaiju Kyu-go',
];

// Names AniList has in an order nobody says (addFixedNames). Found with
// `npm run generate:names -- --review <file>` on 2026-12-29 and read by hand.
const FIXED = [
  // One Piece, whose English release keeps the family name first
  '40 Monkey D. Luffy;62 Roronoa Zoro;61 Nico Robin;13767 Trafalgar Law;309 Tony Tony Chopper',
  '2072 Portgas D. Ace;16342 Boa Hancock;2754 Donquixote Doflamingo;2751 Edward Newgate',
  '120536 Donquixote Rosinante;124077 Charlotte Katakuri;726 Nefertari Vivi;7453 Bartholomew Kuma',
  '17142 Silvers Rayleigh;4883 Gol D. Roger;149797 Kozuki Oden;3331 Marshall D. Teach;14989 Eustass Kid',
  '127891 Vinsmoke Reiju;5677 Rob Lucci;146411 Rocks D. Xebec;22646 Emporio Ivankov;134006 Charlotte Pudding',
  '17178 Shimotsuki Ryuma;54495 Charlotte Linlin;17191 Montblanc Norland;21809 Fisher Tiger',
  '126184 Kozuki Momonosuke;354398 Manmayer Gunko;20292 Capone Bege;127845 Kozuki Toki;20330 Jaguar D. Saul',
  '139957 Shimotsuki Yasuie;7454 Gecko Moria;21613 Nico Olvia;32554 Curly Dadan;20289 X Drake',
  '9656 Victoria Cindry;20946 Boa Sandersonia;127894 Vinsmoke Sora;136036 Charlotte Smoothie',
  '181768 Charlotte Galette',
  // Iruma-kun, the same
  '135020 Azazel Ameri;135019 Valac Clara;135022 Asmodeus Alice;135021 Naberius Kalego;147760 Crocell Keroli',
  '148542 Shax Lead;151769 Balam Shichiro;151768 Amy Kiriwo;165664 Barbatos Bachiko;135024 Sabnock Sabro',
  '148552 Andro M. Jazz;155648 Purson Soi;148546 Ix Elizabetta;148548 Agares Picero;155689 Asmodeus Amuryllis',
  '154372 Balse Robin;151767 Ronove Romiere;150799 Stolas Suzie;148545 Garp Goemon',
  // Said family-first in English too
  '307 Might Guy;246 Son Goku;2093 Son Gohan;2104 Son Gohan;2551 Son Goten;35484 Biscuit Oliva',
  '80249 Retsu Kaioh;3082 Apachai Hopachai;2780 Yang Wen-li;207272 Lu Shaotang;40856 Huang Pao-Lin',
  '43815 Son Hak;90229 Lee Geun-Tae;124329 Kan Tae-Jun;152731 Son Mun-Deok;64573 Li Xin;65445 Qiang Lei',
  '65443 Wang Qi;64109 Ying Zheng;66701 Yang Duanhe;76788 Li Mu;66705 Lü Buwei;70195 Meng Wu',
  // Korean names, in the spelling Solo Leveling's English release uses and AniList's for the rest
  '129928 Sung Jinwoo;138789 Cha Hae-In;136074 Lee Joohee;138791 Sung Jinah;138792 Go Gunhee;136076 Yoo Jinho',
  '136077 Baek Yoonho;136819 Woo Jinchul;138794 Choi Jong-In;138790 Sung Il-Hwan;184538 Park Heejin',
  '138793 Han Song-Yi;136073 Song Chi-Yul;181155 Kang Taeshik;148789 Min Byung-Gu;326616 Lee Bora',
  '124136 Jin Mori;143291 Han Daewi;153293 Yu Mira;161450 Park Ilpyo;161457 Park Mu-Jin;181867 Jin Tae-Jin',
  '161453 Ma Mi-Sun;177044 Baek Seung-Chul;140382 Lee Eun-Tae;140381 Hong Jae-Yeol;140380 Park Hyung-Suk',
  '176781 Park Jong-Geon;140386 Lee Jin-Sung;174119 Seong Yo-Han;140384 Park Ha-Neul;140383 Choi Soo-Jung',
  '176777 Jin Ho-Bin;207491 Kang Da-Gyeom;174120 Park Bum-Jae;193930 Seong Tae-Hoon;193869 Yu Ho-Bin',
  '193929 Choi Bo-Mi;193867 U Ji-Hyeok;194328 Kim Mun-Seong;181138 Sin Yeong-U;141875 Seo Ju-Heon',
  '187178 Yu Jae-Ha;214287 Kwon Tae-Jun;49077 Han Sin-U;84781 Khun Aguero Agnis;135474 Khun Ran',
  '135469 Ha Jin-Seong;135475 Yeon Ehwa;135472 Ja Wangnan',
  // Chinese names
  '218266 Cheng Xiaoshi;218267 Lu Guang;218265 Qiao Ling;313877 Li Tianxi;313878 Li Tianchen;317321 Liu Xiao',
  '149594 Hua Cheng;149589 Xie Lian;175354 Shi Qingxuan;166979 Mu Qing;166980 Feng Xin;176990 Ling Wen',
  '204394 Ming Yi;220394 Pei Ming;127465 Wei Wuxian;127466 Lan Wangji;130267 Jiang Wanyin;142934 Wen Ning',
  '142847 Lan Sizhui;142850 Nie Huaisang;130266 Jiang Yanli;142852 Jin Ling;142849 Lan Xichen;143064 Wen Qing',
  '142848 Lan Jingyi;124093 Ye Xiu;124364 Su Mucheng;130027 Tang Rou;130028 Huang Shaotian;130025 Chen Guo',
  '132351 Mo Fan;126183 Feng Baobao;173574 Zhang Chulan;184553 Liu Zhigang',
  // Run together in the native spelling, and given-name-first all the same
  '124138 Endorsi Jahad;84777 Yuri Ha Jahad;124137 Urek Mazino;135470 Anaak Jahad;141286 Yu Han Sung',
  '161451 Je-Gal Taek',
  // Family-first in Japanese, though its spelling has a dot or is all katakana
  '88573 Subaru Natsuki|Natsuki Subaru;627 Haruko Haruhara|Haruhara Haruko',
  '632 Mamimi Samejima|Samejima Mamimi;630 Naota Nandaba|Nandaba Naota;631 Eri Ninamori|Ninamori Eri',
  '88241 Kofuku Ebisu|Ebisu Kofuku;142551 Haruhime Sanjouno|Sanjouno Haruhime',
  '142923 Mikoto Yamato|Yamato Mikoto;3497 Noriko Takaya|Takaya Noriko;3884 Kazumi Amano|Amano Kazumi',
  '3885 Koichiro Ota|Ota Koichiro;155191 Alice Kisaragi|Kisaragi Alice;198884 Mimi Kagari|Kagari Mimi',
  '198883 Sheena Totsuki|Totsuki Sheena;215101 Shia Kino|Kino Shia;89307 Kyoma Mabuchi|Mabuchi Kyoma',
  '183792 Mikoto Kibitsu|Kibitsu Mikoto;6796 Hideo Kuze|Kuze Hideo;76076 Kamito Kazehaya|Kazehaya Kamito',
  '300736 Karla Amatsu|Amatsu Karla;19242 Kazuya Aoi|Aoi Kazuya;341270 Dennosuke Uchimura|Uchimura Dennosuke',
  '134910 Homura Kogetsu|Kogetsu Homura;152426 Mei Shijima|Shijima Mei;142129 Naomi Katagaki|Katagaki Naomi',
  '88076 Kiriha Kurano|Kurano Kiriha;16971 Michiru Tsuki|Tsuki Michiru;88749 Eriri Sawamura|Sawamura Eriri',
  '40851 Kotetsu Kaburagi|Kaburagi Kotetsu',
];

// Official English spellings the long-vowel rule would get wrong (addSpellings, given
// name first), or that AniList spells some other way. Families whole: one Sohma
// beside a Soma is worse than either. Found on 2026-12-31 with `npm run generate:names
// -- --review <file>`, by reading the 420 most popular shortened names and every "?".
// Also the place to mend a name the rule shortened by mistake.
const SPELLINGS = [
  '144718 Hougetsu Shimamura;41026 Kou Mabuchi;257562 Hitori Gotoh;289057 Naoki Gotoh;289058 Michiyo Gotoh',
  '289059 Futari Gotoh;65259 Tohka Yatogami;15842 Yoh Takami;1012 Majin Buu;88890 Ryu Lion;496 Shirou Emiya',
  '498 Rin Tohsaka;500 Sakura Matou;16017 Tokiomi Tohsaka;16026 Kariya Matou;501 Shinji Matou',
  '206 Shigure Sohma;207 Tohru Honda;208 Yuki Sohma;209 Kyo Sohma;366 Kagura Sohma;367 Momiji Sohma',
  '368 Hatori Sohma;369 Hatsuharu Sohma;370 Ayame Sohma;371 Kisa Sohma;372 Hiro Sohma;373 Ritsu Sohma',
  '374 Akito Sohma;377 Kazuma Sohma;3892 Isuzu Sohma;4644 Kureno Sohma;168 Sousuke Sagara;88032 Chino Kafuu',
  '43278 Shu Ouma;60009 Gotoh;126754 Satou Matsuzaka;88708 Kumiko Oumae;88710 Reina Kousaka',
  '88920 Mamiko Oumae;137222 Kou Minamoto;141671 Sousuke Mitsuba;11222 Jolyne Cujoh;3105 Shiki Ryougi',
  '5266 Touko Aozaki;5267 Mikiya Kokutou;5268 Azaka Kokutou;137446 Ohma Tokita;244995 Loulan',
  '89848 You Watanabe;19 Tamaki Suoh;23 Kyoya Ohtori;18855 Tohru Adachi;8302 Boh;747 Utena Tenjou',
  '749 Akio Ohtori;753 Touga Kiryuu;754 Nanami Kiryuu;36828 Asuna Yuuki;64523 Yuuki Konno;89788 Ohta',
  '89793 Saya Ohta;87277 Touka Kirishima;199892 Ai Ohto;123528 Yuu Koito;123529 Touko Nanami',
];

addDubNames(ROWS);
addFixedNames(FIXED);
addSpellings(SPELLINGS);
